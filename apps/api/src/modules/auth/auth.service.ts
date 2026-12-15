import { Injectable, UnauthorizedException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { LoginDto, RegisterDto, RefreshDto, ForgotPasswordDto, ResetPasswordDto, ChangePasswordDto, UpdateProfileDto, UpdateCompanyDto, CreateCompanyUserDto, CreateCompanyDto } from './auth.dto';
import { EmailService } from '../notifications/email.service';
import { SmsService } from '../notifications/sms.service';
import { WhatsAppService } from '../notifications/whatsapp.service';

@Injectable()
export class AuthService {
  private loginAttempts = new Map<string, { count: number; lockedUntil: number }>();

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private email: EmailService,
    private sms: SmsService,
    private whatsapp: WhatsAppService,
  ) {}

  private async audit(params: {
    userId?: number;
    companyId?: number;
    action: 'LOGIN' | 'LOGOUT' | 'CREATE' | 'UPDATE';
    module: string;
    description: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    await this.prisma.auditLog.create({ data: { ...params } }).catch(() => {});
  }

  async login(dto: LoginDto, meta?: { ip?: string; ua?: string }) {
    const key = dto.phone.toLowerCase();
    const attempt = this.loginAttempts.get(key) || { count: 0, lockedUntil: 0 };

    if (attempt.lockedUntil > Date.now()) {
      const rem = Math.ceil((attempt.lockedUntil - Date.now()) / 60000);
      throw new ForbiddenException(`Account locked. Retry in ${rem} minutes.`);
    }

    const user = await this.prisma.user.findFirst({
      where: { phone: { equals: dto.phone.trim(), mode: 'insensitive' } },
      include: {
        company: true,
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });

    const valid = user && await bcrypt.compare(dto.password, user.password);

    if (!valid) {
      attempt.count++;
      if (attempt.count >= 5) {
        attempt.lockedUntil = Date.now() + 15 * 60 * 1000;
        attempt.count = 0;
      }
      this.loginAttempts.set(key, attempt);
      await this.audit({
        userId: user?.id,
        companyId: user?.companyId ?? undefined,
        action: 'LOGIN',
        module: 'auth',
        description: `Failed login attempt for phone ${dto.phone}`,
        ipAddress: meta?.ip,
        userAgent: meta?.ua,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    this.loginAttempts.delete(key);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const permissions = user.role.permissions.map((rp: any) => rp.permission.key);
    const payload = { sub: user.id, phone: user.phone, companyId: user.companyId, role: user.role.name, permissions };
    const accessToken = this.jwt.sign(payload, { expiresIn: '8h' });
    const refreshToken = this.jwt.sign({ sub: user.id }, { expiresIn: '7d' });

    await this.prisma.session.create({
      data: { userId: user.id, token: accessToken, expiresAt: new Date(Date.now() + 8 * 3600 * 1000) },
    });

    await this.audit({
      userId: user.id,
      companyId: user.companyId ?? undefined,
      action: 'LOGIN',
      module: 'auth',
      description: `User ${user.name} logged in`,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });

    return {
      accessToken, refreshToken,
      user: { id: user.id, name: user.name, phone: user.phone, email: user.email, role: user.role.name, companyId: user.companyId, company: user.company, permissions },
    };
  }

  async sendOtp(phone: string) {
    const code = this.sms.generateOTP(phone);
    if (WhatsAppService.isIranian(phone)) {
      await this.sms.sendOTP(phone, code);
    } else {
      // International: try WhatsApp first, fall back to SMS
      if (this.whatsapp.isEnabled) {
        await this.whatsapp.sendOTPMessage(phone, code);
      } else {
        await this.sms.sendOTP(phone, code);
      }
    }
    return { message: 'OTP sent' };
  }

  async register(dto: RegisterDto, meta?: { ip?: string; ua?: string }) {
    const exists = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
    if (exists) throw new BadRequestException('Phone already registered');

    // When SMS is configured, OTP verification is required
    if (this.sms.isEnabled) {
      if (!dto.otpCode) throw new BadRequestException('Phone verification code is required');
      const valid = this.sms.verifyOTP(dto.phone, dto.otpCode);
      if (!valid) throw new BadRequestException('Invalid or expired verification code');
    }

    const role = await this.prisma.role.findFirst({ where: { name: 'company_admin' } });
    if (!role) throw new BadRequestException('System roles not initialized');

    const hashed = await bcrypt.hash(dto.password, 12);
    const company = await this.prisma.company.create({ data: { name: dto.companyName || dto.name, country: dto.country } });
    const user = await this.prisma.user.create({
      data: { name: dto.name, phone: dto.phone, email: dto.email ?? null, password: hashed, companyId: company.id, roleId: role.id, isCompanyAdmin: true },
      include: { role: { include: { permissions: { include: { permission: true } } } } },
    });

    const permissions = user.role.permissions.map((rp: any) => rp.permission.key);
    const accessToken = this.jwt.sign({ sub: user.id, phone: user.phone, companyId: company.id, role: user.role.name, permissions }, { expiresIn: '8h' });
    await this.prisma.session.create({
      data: { userId: user.id, token: accessToken, expiresAt: new Date(Date.now() + 8 * 3600 * 1000) },
    });

    await this.audit({
      userId: user.id,
      companyId: company.id,
      action: 'CREATE',
      module: 'auth',
      description: `New account registered: ${user.name} (${user.phone})`,
      ipAddress: meta?.ip,
      userAgent: meta?.ua,
    });

    this.email.sendWelcomeEmail(
      { name: user.name, email: user.email, phone: user.phone },
      { name: company.name, country: company.country },
    ).catch(() => {});
    if (WhatsAppService.isIranian(user.phone)) {
      this.sms.sendWelcomeSMS(user.phone, user.name).catch(() => {});
    } else {
      this.whatsapp.sendWelcomeMessage(user.phone, user.name).catch(() => {});
    }

    return { accessToken, user: { id: user.id, name: user.name, phone: user.phone } };
  }

  async refresh(dto: RefreshDto) {
    let payload: any;
    try {
      payload = this.jwt.verify(dto.refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { role: { include: { permissions: { include: { permission: true } } } } },
    });
    if (!user || !user.isActive) throw new UnauthorizedException('User not found or inactive');

    const permissions = user.role.permissions.map((rp: any) => rp.permission.key);
    const accessToken = this.jwt.sign(
      { sub: user.id, phone: user.phone, companyId: user.companyId, role: user.role.name, permissions },
      { expiresIn: '8h' },
    );
    const refreshToken = this.jwt.sign({ sub: user.id }, { expiresIn: '7d' });

    await this.prisma.session.deleteMany({ where: { userId: user.id } });
    await this.prisma.session.create({
      data: { userId: user.id, token: accessToken, expiresAt: new Date(Date.now() + 8 * 3600 * 1000) },
    });

    return { accessToken, refreshToken };
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');

    const valid = await bcrypt.compare(dto.currentPassword, user.password);
    if (!valid) throw new BadRequestException('Current password is incorrect');

    const hashed = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashed, passwordChangedAt: new Date() },
    });

    await this.audit({
      userId,
      companyId: user.companyId ?? undefined,
      action: 'UPDATE',
      module: 'auth',
      description: `User ${user.name} changed their password`,
    });

    return { message: 'Password changed successfully' };
  }

  async updateProfile(userId: number, dto: UpdateProfileDto) {
    if (dto.email) {
      const existing = await this.prisma.user.findFirst({
        where: { email: dto.email, NOT: { id: userId } },
      });
      if (existing) throw new BadRequestException('Email already in use');
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.name  ? { name: dto.name }   : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
      },
    });

    const { password, twoFactorSecret, resetToken, resetTokenExpiry, ...safe } = user as any;
    return safe;
  }

  async getCompany(companyId: number) {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new BadRequestException('Company not found');
    return company;
  }

  async updateCompany(companyId: number, dto: UpdateCompanyDto) {
    const data: any = {};
    if (dto.name !== undefined)         data.name = dto.name;
    if (dto.legalName !== undefined)    data.legalName = dto.legalName;
    if (dto.nationalId !== undefined)   data.nationalId = dto.nationalId;
    if (dto.economicCode !== undefined) data.economicCode = dto.economicCode;
    if (dto.regNo !== undefined)        data.regNo = dto.regNo;
    if (dto.phone !== undefined)        data.phone = dto.phone;
    if (dto.email !== undefined)        data.email = dto.email;
    if (dto.address !== undefined)      data.address = dto.address;
    if (dto.city !== undefined)         data.city = dto.city;
    if (dto.province !== undefined)     data.province = dto.province;
    if (dto.country !== undefined)      data.country = dto.country;
    if (dto.postalCode !== undefined)   data.postalCode = dto.postalCode;
    if (dto.website !== undefined)      data.website = dto.website;
    if (dto.logo !== undefined)         data.logo = dto.logo;
    if (dto.stamp !== undefined)        data.stamp = dto.stamp;
    return this.prisma.company.update({ where: { id: companyId }, data });
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ phone: dto.identifier }, { email: dto.identifier }] },
    });

    // Always respond the same way to prevent account enumeration
    if (!user) return { message: 'If an account exists, a reset code has been sent.' };

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 min

    await this.prisma.user.update({
      where: { id: user.id },
      data: { resetToken: code, resetTokenExpiry: expiry },
    });

    this.email.sendPasswordResetEmail(
      { name: user.name, email: user.email, phone: user.phone },
      code,
    ).catch(() => {});
    this.sms.sendPasswordResetSMS(user.phone, code).catch(() => {});

    return { message: 'If an account exists, a reset code has been sent.' };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        resetToken: dto.token,
        resetTokenExpiry: { gt: new Date() },
      },
    });

    if (!user) throw new BadRequestException('Invalid or expired reset code');

    const hashed = await bcrypt.hash(dto.password, 12);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashed,
        resetToken: null,
        resetTokenExpiry: null,
        passwordChangedAt: new Date(),
      },
    });

    await this.prisma.session.deleteMany({ where: { userId: user.id } });

    return { message: 'Password reset successfully' };
  }

  async logout(token: string, userId?: number, companyId?: number) {
    await this.prisma.session.deleteMany({ where: { token } }).catch(() => {});
    if (userId) {
      await this.audit({
        userId,
        companyId,
        action: 'LOGOUT',
        module: 'auth',
        description: `User logged out`,
      });
    }
    return { success: true };
  }

  private generatePassword(len = 14): string {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const symbols = '!@#%^&*-_=+';
    const all = upper + lower + digits + symbols;
    const pick = (set: string) => set[crypto.randomInt(set.length)];
    const pw = [pick(upper), pick(lower), pick(digits), pick(symbols)];
    for (let i = pw.length; i < len; i++) pw.push(pick(all));
    for (let i = pw.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [pw[i], pw[j]] = [pw[j], pw[i]];
    }
    return pw.join('');
  }

  // ── Company-scoped user management (company_admin / owner) ──────────────

  async getCompanyUsers(companyId: number) {
    const users = await this.prisma.user.findMany({
      where: { companyId },
      include: { role: true },
      orderBy: { id: 'asc' },
    });
    return users.map(({ password, twoFactorSecret, ...safe }) => safe);
  }

  async createCompanyUser(companyId: number, dto: CreateCompanyUserDto) {
    const exists = await this.prisma.user.findFirst({ where: { phone: { equals: dto.phone.trim(), mode: 'insensitive' } } });
    if (exists) throw new BadRequestException('Phone/username already exists');

    const roleName = dto.role || 'viewer';
    const role = await this.prisma.role.findFirst({ where: { name: roleName, companyId: null } });
    if (!role) throw new BadRequestException('Unknown role');

    const password = this.generatePassword();
    const hashed = await bcrypt.hash(password, 12);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        phone: dto.phone.trim(),
        password: hashed,
        companyId,
        roleId: role.id,
        jobTitle: dto.title,
        department: dto.department,
        isCompanyAdmin: roleName === 'company_admin',
      },
      include: { role: true },
    });
    const { password: _pw, twoFactorSecret, ...safe } = user;
    return { ...safe, tempPassword: password };
  }

  async toggleCompanyUserActive(companyId: number, userId: number) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, companyId } });
    if (!user) throw new BadRequestException('User not found');
    const updated = await this.prisma.user.update({ where: { id: userId }, data: { isActive: !user.isActive } });
    const { password, twoFactorSecret, ...safe } = updated;
    return safe;
  }

  async deleteCompanyUser(companyId: number, userId: number) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, companyId } });
    if (!user) throw new BadRequestException('User not found');
    try {
      await this.prisma.user.delete({ where: { id: userId } });
      return { deleted: true };
    } catch {
      // Referenced elsewhere (approvals, audit logs, etc.) — deactivate instead of losing history
      await this.prisma.user.update({ where: { id: userId }, data: { isActive: false } });
      return { deleted: false, deactivated: true };
    }
  }

  async getAuditLog(companyId: number, query: any) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const where: any = {
      companyId,
      ...(query.action && { action: query.action }),
      ...(query.search && { description: { contains: query.search, mode: 'insensitive' } }),
    };
    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { name: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  // ── Platform-wide company management (sys_admin only) ───────────────────

  async getPlatformOverview() {
    const [companies, totalUsers, requests, contracts, shipmentGroups, recentRequests] = await Promise.all([
      this.prisma.company.findMany({
        select: { id: true, name: true, country: true, isActive: true, _count: { select: { users: true } } },
      }),
      this.prisma.user.count(),
      this.prisma.tradeRequest.findMany({
        select: { buyerCompanyId: true, sellerCompanyId: true, amountIRR: true, status: true },
      }),
      this.prisma.contract.findMany({ select: { signedBuyer: true, signedSeller: true } }),
      this.prisma.logisticsShipment.groupBy({ by: ['status'], _count: true }),
      this.prisma.tradeRequest.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: {
          buyerCompany: { select: { name: true } },
          sellerCompany: { select: { name: true } },
        },
      }),
    ]);

    const byCompany = new Map<number, { txCount: number; txValue: number }>();
    for (const r of requests) {
      const amt = Number(r.amountIRR ?? 0);
      for (const cid of [r.buyerCompanyId, r.sellerCompanyId].filter((x): x is number => x != null)) {
        const cur = byCompany.get(cid) || { txCount: 0, txValue: 0 };
        cur.txCount++;
        cur.txValue += amt;
        byCompany.set(cid, cur);
      }
    }

    const companiesOut = companies.map(c => ({
      id: c.id, name: c.name, country: c.country, active: c.isActive,
      users: c._count.users,
      txCount: byCompany.get(c.id)?.txCount || 0,
      txValue: byCompany.get(c.id)?.txValue || 0,
    }));

    const totalTrade = requests.reduce((s, r) => s + Number(r.amountIRR ?? 0), 0);
    const pendingTxs = requests.filter(r => r.status === 'PENDING').length;
    const signedContracts = contracts.filter(c => c.signedBuyer && c.signedSeller).length;

    return {
      companies: companiesOut,
      totals: {
        companiesCount: companies.length,
        activeCompanies: companies.filter(c => c.isActive).length,
        totalUsers,
        totalTxs: requests.length,
        pendingTxs,
        totalTrade,
        totalContracts: contracts.length,
        signedContracts,
      },
      shipmentStatusCounts: shipmentGroups.map(g => ({ status: g.status, count: g._count })),
      recentTransactions: recentRequests.map(r => ({
        id: r.id, product: r.product, amount: Number(r.amountIRR ?? 0), status: r.status.toLowerCase(),
        buyer: r.buyerCompany?.name, seller: r.sellerCompany?.name,
      })),
    };
  }

  async getPlatformAuditLog(query: any) {
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10));
    return this.prisma.auditLog.findMany({
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true } }, company: { select: { name: true } } },
    });
  }

  async listAllCompanies() {
    return this.prisma.company.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { id: 'asc' },
    });
  }

  async createCompanyWithAdmin(dto: CreateCompanyDto) {
    const exists = await this.prisma.user.findFirst({ where: { phone: { equals: dto.adminPhone.trim(), mode: 'insensitive' } } });
    if (exists) throw new BadRequestException('Admin phone already exists');

    const role = await this.prisma.role.findFirst({ where: { name: 'company_admin', companyId: null } });
    if (!role) throw new BadRequestException('System roles not initialized');

    const password = this.generatePassword();
    const hashed = await bcrypt.hash(password, 12);
    const company = await this.prisma.company.create({
      data: { name: dto.name, phone: dto.phone, country: dto.country || 'Iran' },
    });
    const admin = await this.prisma.user.create({
      data: {
        name: dto.adminName,
        phone: dto.adminPhone.trim(),
        password: hashed,
        companyId: company.id,
        roleId: role.id,
        isCompanyAdmin: true,
      },
    });
    const { password: _pw, twoFactorSecret, ...safeAdmin } = admin;
    return { company, admin: { ...safeAdmin, tempPassword: password } };
  }

  async toggleCompanyActive(companyId: number) {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company) throw new BadRequestException('Company not found');
    return this.prisma.company.update({ where: { id: companyId }, data: { isActive: !company.isActive } });
  }

  async validateToken(token: string) {
    const session = await this.prisma.session.findUnique({
      where: { token },
      include: { user: { include: { role: { include: { permissions: { include: { permission: true } } } }, company: true } } },
    });
    if (!session || session.expiresAt < new Date()) return null;
    return session.user;
  }
}
