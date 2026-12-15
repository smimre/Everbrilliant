import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { EmailService } from '../notifications/email.service';
import { SmsService } from '../notifications/sms.service';
import { WhatsAppService } from '../notifications/whatsapp.service';

@Injectable()
export class TradingService {
  constructor(
    protected prisma: PrismaService,
    protected email?: EmailService,
    protected sms?: SmsService,
    protected whatsapp?: WhatsAppService,
  ) {}

  private paginate(q: any) {
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(100, Number(q.limit) || 20);
    return { skip: (page - 1) * limit, take: limit, page, limit };
  }

  private page<T>(data: T[], total: number, page: number, limit: number) {
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  // ── Requests ──────────────────────────────
  async getRequests(companyId: number, q: any) {
    const { skip, take, page, limit } = this.paginate(q);
    const where: Prisma.TradeRequestWhereInput = {
      OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }],
      ...(q.status && { status: q.status.toUpperCase() as any }),
      ...(q.search && { product: { contains: q.search, mode: 'insensitive' } }),
    };
    const [data, total] = await Promise.all([
      this.prisma.tradeRequest.findMany({
        where, skip, take, orderBy: { createdAt: 'desc' },
        include: { buyerCompany: { select: { id:true, name:true } }, sellerCompany: { select: { id:true, name:true } }, _count: { select: { quotes: true } } },
      }),
      this.prisma.tradeRequest.count({ where }),
    ]);
    return this.page(data, total, page, limit);
  }

  async getRequest(companyId: number, id: string) {
    const req = await this.prisma.tradeRequest.findFirst({
      where: { id, OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }] },
      include: { quotes: true, contract: true, invoice: { include: { items: true } }, shipment: true, qualityChecks: true, followUps: true },
    });
    if (!req) throw new NotFoundException('Request not found');
    return req;
  }

  async createRequest(companyId: number, userId: number, dto: any) {
    const request = await this.prisma.tradeRequest.create({
      data: {
        buyerCompanyId: companyId,
        sellerCompanyId: dto.sellerCompanyId ? Number(dto.sellerCompanyId) : undefined,
        product: dto.product,
        qty: dto.qty ?? 0,
        unit: dto.unit || 'unit',
        amountIRR: dto.amountIRR ? BigInt(dto.amountIRR) : undefined,
        currency: dto.currency || 'IRR',
        status: 'PENDING', priority: (dto.priority || 'NORMAL').toUpperCase() as any,
        deadline: dto.deadline ? new Date(dto.deadline) : undefined,
        note: dto.note, hsCode: dto.hsCode,
        createdById: userId,
      },
      include: {
        buyerCompany: { select: { name: true, country: true } },
        sellerCompany: {
          select: { name: true, country: true, users: { select: { email: true, phone: true } } },
        },
      },
    });

    if (this.email && request.sellerCompany) {
      this.email.sendTradeRequestEmail({
        id: request.id,
        product: request.product,
        qty: Number(request.qty),
        unit: request.unit,
        currency: request.currency,
        deadline: request.deadline,
        note: request.note,
        buyerCompany: request.buyerCompany,
        sellerCompany: request.sellerCompany as any,
      }).catch(() => {});
    }

    if (request.sellerCompany?.users) {
      for (const u of request.sellerCompany.users as Array<{ phone?: string | null }>) {
        if (!u.phone) continue;
        if (WhatsAppService.isIranian(u.phone)) {
          this.sms?.sendTradeRequestSMS(u.phone, request.product, request.buyerCompany.name).catch(() => {});
        } else {
          this.whatsapp?.sendTradeRequestNotification(u.phone, request.buyerCompany.name, request.product).catch(() => {});
        }
      }
    }

    return request;
  }

  async createContractDirect(companyId: number, userId: number, dto: any) {
    if (!dto.counterpartyId) throw new BadRequestException('counterpartyId is required');
    const counterpartyId = Number(dto.counterpartyId);
    const isBuyer = dto.role !== 'seller';
    const buyerCompanyId  = isBuyer ? companyId : counterpartyId;
    const sellerCompanyId = isBuyer ? counterpartyId : companyId;

    return this.prisma.$transaction(async (tx) => {
      const req = await tx.tradeRequest.create({
        data: {
          buyerCompanyId,
          sellerCompanyId,
          product: dto.product || dto.title,
          qty: dto.qty ? Number(dto.qty) : 0,
          unit: dto.unit || 'unit',
          currency: dto.currency || 'IRR',
          status: 'COMPLETED' as any,
          priority: 'NORMAL' as any,
          createdById: userId,
          note: dto.paymentTerms || undefined,
        },
      });
      return tx.contract.create({
        data: {
          requestId: req.id,
          buyerCompanyId,
          sellerCompanyId,
          title: dto.title,
          amountIRR: dto.totalPrice ? BigInt(Math.round(Number(dto.totalPrice))) : BigInt(0),
          currency: dto.currency || 'IRR',
          status: 'DRAFT' as any,
          deliveryDate: dto.deliveryDate ? new Date(dto.deliveryDate) : undefined,
          terms: dto.paymentTerms || undefined,
        },
      });
    });
  }

  async updateRequest(companyId: number, id: string, dto: any) {
    await this.getRequest(companyId, id);
    return this.prisma.tradeRequest.update({
      where: { id },
      data: { ...dto, ...(dto.amountIRR && { amountIRR: BigInt(dto.amountIRR) }) },
    });
  }

  async cancelRequest(companyId: number, id: string) {
    await this.getRequest(companyId, id);
    return this.prisma.tradeRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
  }

  async issueHavaleh(companyId: number, id: string) {
    const req = await this.prisma.tradeRequest.findFirst({
      where: { id, sellerCompanyId: companyId },
    });
    if (!req) throw new NotFoundException('Request not found');
    if (req.status !== 'PAID' as any) throw new BadRequestException('Request must be PAID before issuing havaleh');

    const seq = await this.prisma.tradeRequest.count({ where: { sellerCompanyId: companyId, havNo: { not: null } } });
    const havNo = `HAV-${String(seq + 1).padStart(4, '0')}-${id.slice(-4).toUpperCase()}`;

    return this.prisma.tradeRequest.update({
      where: { id },
      data: { status: 'ISSUED' as any, havNo, issuedAt: new Date() },
    });
  }

  async confirmReceipt(companyId: number, id: string) {
    const req = await this.prisma.tradeRequest.findFirst({
      where: { id, buyerCompanyId: companyId },
    });
    if (!req) throw new NotFoundException('Request not found');
    if (req.status !== 'ISSUED' as any) throw new BadRequestException('Request must be ISSUED to confirm receipt');
    return this.prisma.tradeRequest.update({ where: { id }, data: { status: 'COMPLETED' as any } });
  }

  async markPaid(companyId: number, id: string) {
    const req = await this.prisma.tradeRequest.findFirst({
      where: { id, buyerCompanyId: companyId },
    });
    if (!req) throw new NotFoundException('Request not found');
    if (req.status !== 'APPROVED' as any) throw new BadRequestException('Request must be APPROVED before marking paid');
    return this.prisma.tradeRequest.update({ where: { id }, data: { status: 'PAID' as any } });
  }

  // ── Quotes ────────────────────────────────
  async getAllQuotes(companyId: number, q: any) {
    const { skip, take, page, limit } = this.paginate(q);
    const where = {
      OR: [
        { sellerCompanyId: companyId },
        { request: { buyerCompanyId: companyId } },
      ],
    };
    const [data, total] = await Promise.all([
      this.prisma.quote.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: { request: { select: { id: true, product: true, status: true } } } }),
      this.prisma.quote.count({ where }),
    ]);
    return this.page(data, total, page, limit);
  }

  async getQuotes(companyId: number, requestId: string) {
    return this.prisma.quote.findMany({
      where: { requestId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createQuote(companyId: number, userId: number, dto: any) {
    const quote = await this.prisma.quote.create({
      data: {
        requestId: dto.requestId,
        sellerCompanyId: companyId,
        unitPrice: dto.unitPrice, currency: dto.currency || 'IRR',
        totalPrice: dto.totalPrice ?? dto.unitPrice,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
        deliveryDays: dto.deliveryDays,
        note: dto.note, status: 'PENDING', createdById: userId,
      },
    });
    // Notify buyer by moving request to QUOTED and stamping the offered amount
    await this.prisma.tradeRequest.update({
      where: { id: dto.requestId },
      data: {
        status: 'QUOTED',
        amountIRR: dto.unitPrice ? BigInt(Math.round(Number(dto.unitPrice))) : undefined,
      },
    });
    return quote;
  }

  async acceptQuote(companyId: number, id: string) {
    const quote = await this.prisma.quote.findUnique({ where: { id }, include: { request: true } });
    if (!quote || quote.request.buyerCompanyId !== companyId) throw new ForbiddenException();
    await this.prisma.quote.updateMany({ where: { requestId: quote.requestId }, data: { status: 'REJECTED' } });
    const updated = await this.prisma.quote.update({ where: { id }, data: { status: 'ACCEPTED' } });
    await this.prisma.tradeRequest.update({ where: { id: quote.requestId }, data: { status: 'APPROVED', sellerCompanyId: quote.sellerCompanyId } });
    return updated;
  }

  // ── Contracts ─────────────────────────────
  async getContracts(companyId: number, q: any) {
    const { skip, take, page, limit } = this.paginate(q);
    const where: Prisma.ContractWhereInput = {
      OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }],
    };
    const [data, total] = await Promise.all([
      this.prisma.contract.findMany({ where, skip, take, orderBy: { createdAt: 'desc' } }),
      this.prisma.contract.count({ where }),
    ]);
    return this.page(data, total, page, limit);
  }

  async signContract(companyId: number, id: string) {
    const contract = await this.prisma.contract.findUnique({ where: { id } });
    if (!contract) throw new NotFoundException();

    const isBuyer = contract.buyerCompanyId === companyId;
    const isSeller = contract.sellerCompanyId === companyId;
    if (!isBuyer && !isSeller) throw new ForbiddenException();

    const update: any = {};
    if (isBuyer) { update.signedBuyer = true; update.signedBuyerAt = new Date(); }
    if (isSeller) { update.signedSeller = true; update.signedSellerAt = new Date(); }

    const updated = await this.prisma.contract.update({ where: { id }, data: update });
    if (updated.signedBuyer && updated.signedSeller) {
      await this.prisma.contract.update({ where: { id }, data: { status: 'ACTIVE' } });
    }
    return updated;
  }

  // ── Tenders ───────────────────────────────
  async getTenders(q: any, ownerCompanyId?: number) {
    const { skip, take, page, limit } = this.paginate(q);
    const where: Prisma.TenderWhereInput = ownerCompanyId
      ? { companyId: ownerCompanyId, ...(q.status && { status: q.status.toUpperCase() as any }) }
      : { status: q.status ? q.status.toUpperCase() as any : 'OPEN', ...(q.type && { type: q.type.toUpperCase() as any }) };
    const [data, total] = await Promise.all([
      this.prisma.tender.findMany({
        where, skip, take, orderBy: { createdAt: 'desc' },
        include: {
          products: true,
          company: { select: { id: true, name: true } },
          _count: { select: { bids: true } },
        },
      }),
      this.prisma.tender.count({ where }),
    ]);
    return this.page(data.map(t => ({ ...t, bidsCount: t._count.bids })), total, page, limit);
  }

  async createTender(companyId: number, userId: number, dto: any) {
    const type = (dto.type || '').toUpperCase();
    if (!['AUCTION', 'TENDER'].includes(type))
      throw new BadRequestException('type must be AUCTION or TENDER');
    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    const endDate = dto.endDate ? new Date(dto.endDate) : new Date(Date.now() + 30 * 86400_000);
    return this.prisma.tender.create({
      data: {
        type: type as any,
        title: dto.title,
        description: dto.description || undefined,
        companyId,
        startDate,
        endDate,
        isPublic: dto.isPublic !== false,
        status: 'OPEN' as any,
        createdById: userId,
        products: { create: (dto.products || []).map((p: any) => ({ name: p.name, qty: p.qty || p.qtyMax || 0, unit: p.unit || 'unit' })) },
      },
      include: { products: true, company: { select: { id: true, name: true } } },
    });
  }

  async placeBid(companyId: number, userId: number, tenderId: string, dto: any) {
    const tender = await this.prisma.tender.findUnique({ where: { id: tenderId } });
    if (!tender || tender.status !== 'OPEN') throw new BadRequestException('Tender not accepting bids');
    return this.prisma.bid.create({
      data: { tenderId, bidderId: userId, companyId, totalPrice: dto.totalPrice, currency: dto.currency || 'IRR', note: dto.note, status: 'PENDING' },
    });
  }

  async getTenderBids(companyId: number, tenderId: string) {
    const tender = await this.prisma.tender.findFirst({ where: { id: tenderId, companyId } });
    if (!tender) throw new NotFoundException('Tender not found');
    return this.prisma.bid.findMany({
      where: { tenderId },
      orderBy: { totalPrice: 'asc' },
      include: { tender: { select: { id: true, title: true } } },
    });
  }

  async closeTender(companyId: number, id: string) {
    const t = await this.prisma.tender.findFirst({ where: { id, companyId } });
    if (!t) throw new NotFoundException('Tender not found');
    if (t.status !== 'OPEN') throw new BadRequestException('Tender is not open');
    return this.prisma.tender.update({ where: { id }, data: { status: 'CLOSED' } });
  }

  async awardTender(companyId: number, id: string) {
    const t = await this.prisma.tender.findFirst({ where: { id, companyId } });
    if (!t) throw new NotFoundException('Tender not found');
    if (t.status !== 'CLOSED') throw new BadRequestException('Tender must be closed first');

    const holders = await this.prisma.tenderKeyHolder.findMany({ where: { tenderId: id } });
    if (holders.length > 0 && holders.some(h => !h.submittedAt)) {
      throw new ForbiddenException('All designated key-holders must submit their key before this tender can be awarded');
    }

    return this.prisma.tender.update({ where: { id }, data: { status: 'AWARDED', awardDate: new Date() } });
  }

  // ── Key Ceremony ──────────────────────────────────────────────
  // Each key-holder sets their OWN key password (separate from their login
  // password) once, privately — the assigning admin never sees it, only
  // whether it's been set. All holders must then submit it to unlock award.

  private keyHolderDto(h: { id: number; user: { id: number; name: string; phone: string }; keyPasswordHash: string | null; assignedAt: Date; submittedAt: Date | null }) {
    return {
      id: h.id, user: h.user, hasPassword: !!h.keyPasswordHash,
      submitted: !!h.submittedAt, assignedAt: h.assignedAt, submittedAt: h.submittedAt,
    };
  }

  async getKeyHolders(companyId: number, tenderId: string) {
    const t = await this.prisma.tender.findFirst({ where: { id: tenderId, companyId } });
    if (!t) throw new NotFoundException('Tender not found');
    const holders = await this.prisma.tenderKeyHolder.findMany({
      where: { tenderId },
      include: { user: { select: { id: true, name: true, phone: true } } },
      orderBy: { id: 'asc' },
    });
    return holders.map(h => this.keyHolderDto(h));
  }

  async setKeyHolders(companyId: number, tenderId: string, userIds: number[]) {
    const t = await this.prisma.tender.findFirst({ where: { id: tenderId, companyId } });
    if (!t) throw new NotFoundException('Tender not found');
    if (t.status === 'AWARDED') throw new BadRequestException('Tender already awarded');

    const validUsers = await this.prisma.user.findMany({ where: { id: { in: userIds }, companyId } });
    if (validUsers.length !== userIds.length) throw new BadRequestException('All key-holders must belong to your company');

    await this.prisma.$transaction([
      this.prisma.tenderKeyHolder.deleteMany({ where: { tenderId, userId: { notIn: userIds } } }),
      ...userIds.map(userId =>
        this.prisma.tenderKeyHolder.upsert({
          where: { tenderId_userId: { tenderId, userId } },
          create: { tenderId, userId },
          update: {},
        })
      ),
    ]);
    return this.getKeyHolders(companyId, tenderId);
  }

  async setMyKeyPassword(userId: number, tenderId: string, password: string) {
    if (!password || password.length < 6) throw new BadRequestException('Password must be at least 6 characters');
    const holder = await this.prisma.tenderKeyHolder.findUnique({ where: { tenderId_userId: { tenderId, userId } } });
    if (!holder) throw new ForbiddenException('You are not a designated key-holder for this tender');
    if (holder.submittedAt) throw new BadRequestException('Key already submitted for this ceremony');
    const hash = await bcrypt.hash(password, 12);
    await this.prisma.tenderKeyHolder.update({ where: { id: holder.id }, data: { keyPasswordHash: hash } });
    return { saved: true };
  }

  async submitKey(userId: number, tenderId: string, password: string) {
    const holder = await this.prisma.tenderKeyHolder.findUnique({ where: { tenderId_userId: { tenderId, userId } } });
    if (!holder) throw new ForbiddenException('You are not a designated key-holder for this tender');
    if (holder.submittedAt) throw new BadRequestException('Key already submitted');
    if (!holder.keyPasswordHash) throw new BadRequestException('Set your key password first');

    const valid = await bcrypt.compare(password, holder.keyPasswordHash);
    if (!valid) throw new ForbiddenException('Incorrect key password');

    await this.prisma.tenderKeyHolder.update({ where: { id: holder.id }, data: { submittedAt: new Date() } });
    const remaining = await this.prisma.tenderKeyHolder.count({ where: { tenderId, submittedAt: null } });
    return { submitted: true, allSubmitted: remaining === 0 };
  }

  async getMyKeyAssignments(companyId: number, userId: number) {
    const holders = await this.prisma.tenderKeyHolder.findMany({
      where: { userId, tender: { companyId } },
      include: { tender: { select: { id: true, title: true, status: true } } },
      orderBy: { assignedAt: 'desc' },
    });
    const counts = await this.prisma.tenderKeyHolder.groupBy({
      by: ['tenderId'],
      where: { tenderId: { in: holders.map(h => h.tenderId) } },
      _count: { _all: true },
    });
    const submittedCounts = await this.prisma.tenderKeyHolder.groupBy({
      by: ['tenderId'],
      where: { tenderId: { in: holders.map(h => h.tenderId) }, submittedAt: { not: null } },
      _count: { _all: true },
    });
    const totalByTender = Object.fromEntries(counts.map(c => [c.tenderId, c._count._all]));
    const submittedByTender = Object.fromEntries(submittedCounts.map(c => [c.tenderId, c._count._all]));

    return holders.map(h => ({
      tenderId: h.tenderId,
      tender: h.tender,
      hasPassword: !!h.keyPasswordHash,
      submitted: !!h.submittedAt,
      progress: { submitted: submittedByTender[h.tenderId] || 0, total: totalByTender[h.tenderId] || 0 },
    }));
  }

  async createTenderInvite(companyId: number, tenderId: string) {
    const t = await this.prisma.tender.findFirst({ where: { id: tenderId, companyId } });
    if (!t) throw new NotFoundException('Tender not found');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
    const invite = await (this.prisma as any).tenderInvite.create({
      data: { tenderId, inviterCompanyId: companyId, expiresAt },
      include: { tender: { select: { title: true, endDate: true, type: true } } },
    });
    return { ...invite, inviteUrl: `/invite/${invite.token}` };
  }

  async getTenderInvite(token: string) {
    const invite = await (this.prisma as any).tenderInvite.findUnique({
      where: { token },
      include: {
        tender: { select: { id: true, title: true, description: true, endDate: true, type: true, status: true, products: true } },
        inviterCompany: { select: { id: true, name: true, logo: true } },
      },
    });
    if (!invite) throw new NotFoundException('Invite not found or expired');
    if (invite.expiresAt < new Date()) throw new BadRequestException('Invite link has expired');
    return invite;
  }

  async getAllFollowUps(companyId: number, q: any) {
    const { skip, take, page, limit } = this.paginate(q);
    const where = {
      request: { OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }] },
      ...(q.done !== undefined && { isDone: q.done === 'true' }),
    };
    const [data, total] = await Promise.all([
      this.prisma.followUp.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: { request: { select: { id: true, product: true } } } }),
      this.prisma.followUp.count({ where }),
    ]);
    return this.page(data, total, page, limit);
  }

  async getFollowUps(companyId: number, requestId: string) {
    const req = await this.prisma.tradeRequest.findFirst({ where: { id: requestId, OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }] } });
    if (!req) throw new NotFoundException('Request not found');
    return this.prisma.followUp.findMany({ where: { requestId }, orderBy: { createdAt: 'desc' } });
  }

  async createFollowUp(companyId: number, userId: number, requestId: string, dto: any) {
    const req = await this.prisma.tradeRequest.findFirst({ where: { id: requestId, OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }] } });
    if (!req) throw new NotFoundException('Request not found');
    return this.prisma.followUp.create({
      data: { requestId, userId, note: dto.note || '', nextDate: dto.nextDate ? new Date(dto.nextDate) : null },
    });
  }

  async markFollowUpDone(companyId: number, id: string) {
    const fu = await this.prisma.followUp.findUnique({
      where: { id },
      include: { request: { select: { buyerCompanyId: true, sellerCompanyId: true } } },
    });
    if (!fu || (fu.request.buyerCompanyId !== companyId && fu.request.sellerCompanyId !== companyId))
      throw new NotFoundException('Follow-up not found');
    return this.prisma.followUp.update({ where: { id }, data: { isDone: true } });
  }

  async getCRMStats(companyId: number) {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd   = new Date(todayStart.getTime() + 86400_000);

    const [overdue, todayCount, openCount, wonCount, totalCount] = await Promise.all([
      this.prisma.followUp.count({
        where: { isDone: false, nextDate: { lt: todayStart }, request: { OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }] } },
      }),
      this.prisma.followUp.count({
        where: { isDone: false, nextDate: { gte: todayStart, lt: todayEnd }, request: { OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }] } },
      }),
      this.prisma.tradeRequest.count({
        where: { OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }], status: { notIn: ['COMPLETED', 'REJECTED', 'CANCELLED'] } },
      }),
      this.prisma.tradeRequest.count({
        where: { OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }], status: { in: ['COMPLETED', 'PAID'] } },
      }),
      this.prisma.tradeRequest.count({
        where: { OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }] },
      }),
    ]);
    return { overdue, today: todayCount, open: openCount, won: wonCount, total: totalCount, convRate: totalCount ? Math.round(wonCount / totalCount * 100) : 0 };
  }

  async getConnections(companyId: number, q: any) {
    const { skip, take, page, limit } = this.paginate(q);
    const where = { OR: [{ companyAId: companyId }, { companyBId: companyId }] };
    const [data, total] = await Promise.all([
      this.prisma.companyConnection.findMany({
        where, skip, take, orderBy: { connectedAt: 'desc' },
        include: {
          companyA: { select: { id: true, name: true, country: true } },
          companyB: { select: { id: true, name: true, country: true } },
        },
      }),
      this.prisma.companyConnection.count({ where }),
    ]);
    return this.page(data, total, page, limit);
  }

  // ── Company Blacklist ─────────────────────────────────

  async getBlacklist(companyId: number, q: any) {
    const { skip, take, page, limit } = this.paginate(q);
    const where: any = {
      ownerCompanyId: companyId,
      ...(q.status   && { status:   q.status.toUpperCase() }),
      ...(q.severity && { severity: q.severity.toUpperCase() }),
      ...(q.search   && { companyName: { contains: q.search, mode: 'insensitive' } }),
    };
    const [data, total] = await Promise.all([
      this.prisma.companyBlacklist.findMany({
        where, skip, take, orderBy: { createdAt: 'desc' },
        include: { addedBy: { select: { id: true, name: true } } },
      }),
      this.prisma.companyBlacklist.count({ where }),
    ]);
    return this.page(data, total, page, limit);
  }

  async addToBlacklist(companyId: number, userId: number, dto: any) {
    return this.prisma.companyBlacklist.create({
      data: {
        ownerCompanyId: companyId,
        companyName:    dto.companyName,
        companyCode:    dto.companyCode   ?? null,
        reason:         dto.reason,
        reasonFa:       dto.reasonFa      ?? null,
        severity:       (dto.severity ?? 'MEDIUM').toUpperCase() as any,
        status:         'ACTIVE' as any,
        tenderId:       dto.tenderId      ?? null,
        tenderTitle:    dto.tenderTitle   ?? null,
        addedById:      userId,
      },
      include: { addedBy: { select: { id: true, name: true } } },
    });
  }

  async appealBlacklist(companyId: number, id: number) {
    const entry = await this.prisma.companyBlacklist.findFirst({
      where: { id, ownerCompanyId: companyId },
    });
    if (!entry) throw new BadRequestException('Entry not found');
    return this.prisma.companyBlacklist.update({
      where: { id },
      data:  { status: 'APPEALING' as any },
    });
  }

  async removeFromBlacklist(companyId: number, id: number) {
    const entry = await this.prisma.companyBlacklist.findFirst({
      where: { id, ownerCompanyId: companyId },
    });
    if (!entry) throw new BadRequestException('Entry not found');
    return this.prisma.companyBlacklist.delete({ where: { id } });
  }
}
