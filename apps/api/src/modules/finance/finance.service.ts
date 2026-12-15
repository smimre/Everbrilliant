import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { EmailService } from '../notifications/email.service';
import { SmsService } from '../notifications/sms.service';
import { WhatsAppService } from '../notifications/whatsapp.service';

@Injectable()
export class FinanceService {
  constructor(
    protected prisma: PrismaService,
    protected email?: EmailService,
    protected sms?: SmsService,
    protected whatsapp?: WhatsAppService,
  ) {}

  private paginate(query: any) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    return { skip: (page - 1) * limit, take: limit, page, limit };
  }

  private async paginatedResponse<T>(data: T[], total: number, page: number, limit: number) {
    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  // ── Invoices ──────────────────────────────
  async getInvoices(companyId: number, query: any) {
    const { skip, take, page, limit } = this.paginate(query);
    const where: Prisma.InvoiceWhereInput = {
      OR: [{ sellerCompanyId: companyId }, { buyerCompanyId: companyId }],
      ...(query.status && { status: query.status.toUpperCase() }),
      ...(query.search && {
        OR: [{ id: { contains: query.search, mode: 'insensitive' } }],
      }),
    };

    const [data, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where, skip, take, orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          sellerCompany: { select: { id: true, name: true } },
          buyerCompany:  { select: { id: true, name: true } },
        },
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return this.paginatedResponse(data, total, page, limit);
  }

  async getInvoice(companyId: number, id: string) {
    const inv = await this.prisma.invoice.findFirst({
      where: { id, OR: [{ sellerCompanyId: companyId }, { buyerCompanyId: companyId }] },
      include: { items: true, payments: true, sellerCompany: true, buyerCompany: true },
    });
    if (!inv) throw new NotFoundException('Invoice not found');
    return inv;
  }

  async convertProforma(companyId: number, id: string) {
    const inv = await this.prisma.invoice.findFirst({ where: { id, sellerCompanyId: companyId } });
    if (!inv) throw new NotFoundException('Invoice not found');
    if (!inv.isProforma) throw new BadRequestException('Not a proforma invoice');
    return this.prisma.invoice.update({ where: { id }, data: { isProforma: false } });
  }

  async createInvoice(companyId: number, userId: number, dto: any) {
    const VAT = 9, TOL = 1;
    let subtotal = BigInt(0), discountTotal = BigInt(0), vatAmount = BigInt(0), tolAmount = BigInt(0);

    const items = dto.items.map((item: any, i: number) => {
      const qty = Number(item.qty);
      const unitPrice = BigInt(Math.round(Number(item.unitPrice)));
      const sub = BigInt(Math.round(qty * Number(unitPrice)));
      const disc = BigInt(Math.round(Number(sub) * (item.discountPct || 0) / 100));
      const net = sub - disc;
      const vat = BigInt(Math.round(Number(net) * VAT / 100));
      const tol = BigInt(Math.round(Number(net) * TOL / 100));
      subtotal += net;
      discountTotal += disc;
      vatAmount += vat;
      tolAmount += tol;
      return {
        row: i + 1, desc: item.desc, qty, unit: item.unit,
        unitPrice, discount: disc, discountPct: item.discountPct || 0,
        netPrice: net, subtotalRow: net,
        vatPct: VAT, tolPct: TOL, taxPct: VAT + TOL,
        vatAmount: vat, tolAmount: tol, taxAmount: vat + tol, totalRow: net + vat + tol,
        hsCode: item.hsCode,
      };
    });

    const taxAmount = vatAmount + tolAmount;
    const total = subtotal + taxAmount;
    const remaining = total;

    const date = new Date();
    const isProforma = !!dto.isProforma;
    const prefix = isProforma ? 'PRO' : 'TINV';
    const id = `${prefix}-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2,'0')}${String(date.getDate()).padStart(2,'0')}-${Math.random().toString(36).slice(2,7).toUpperCase()}`;

    const invoice = await this.prisma.invoice.create({
      data: {
        id,
        invoiceType: (dto.invoiceType || 'type1').toUpperCase() as any,
        isProforma,
        sellerCompanyId: companyId,
        buyerCompanyId: dto.buyerCompanyId || companyId,
        requestId: dto.requestId,
        subtotal, discountTotal, vatAmount, tolAmount, taxAmount, total,
        paid: BigInt(0), remaining,
        status: 'DRAFT' as any,
        currency: dto.currency || 'IRR',
        issuedAt: dto.issuedAt,
        dueAt: dto.dueAt,
        note: dto.note,
        items: { create: items },
      },
      include: {
        items: true,
        sellerCompany: { select: { name: true } },
        buyerCompany: { select: { name: true, country: true } },
      },
    });

    if (this.email) {
      this.email.sendInvoiceEmail({
        id: invoice.id,
        total: invoice.total,
        currency: invoice.currency,
        status: invoice.status,
        issuedAt: invoice.issuedAt ?? undefined,
        dueAt: invoice.dueAt ?? undefined,
        sellerCompany: invoice.sellerCompany,
        buyerCompany: invoice.buyerCompany,
        buyerContactEmail: dto.buyerEmail ?? null,
      }).catch(() => {});
    }

    if (dto.buyerCompanyId && dto.buyerCompanyId !== companyId) {
      this.prisma.user.findFirst({
        where: { companyId: Number(dto.buyerCompanyId), isCompanyAdmin: true },
        select: { phone: true },
      }).then((admin) => {
        if (!admin?.phone) return;
        const phone = admin.phone;
        if (WhatsAppService.isIranian(phone)) {
          this.sms?.sendInvoiceSMS(phone, invoice.id, String(invoice.total), invoice.currency).catch(() => {});
        } else {
          this.whatsapp?.sendInvoiceNotification(phone, invoice.id, String(invoice.total), invoice.currency).catch(() => {});
        }
      }).catch(() => {});
    }

    return invoice;
  }

  async payInvoice(companyId: number, id: string, dto: any) {
    const inv = await this.getInvoice(companyId, id);
    const amount = BigInt(Math.round(Number(dto.amount)));
    const newPaid = BigInt(Number(inv.paid)) + amount;
    const newRemaining = BigInt(Number(inv.total)) - newPaid;
    const newStatus = newRemaining <= BigInt(0) ? 'PAID' : 'PARTIAL';

    await this.prisma.payment.create({
      data: { invoiceId: id, amount, currency: inv.currency,
        method: (dto.paymentMethod || 'BANK_TRANSFER').toUpperCase() as any,
        referenceNo: dto.referenceNo, paidAt: new Date() },
    });

    return this.prisma.invoice.update({
      where: { id }, data: { paid: newPaid, remaining: newRemaining > BigInt(0) ? newRemaining : BigInt(0), status: newStatus as any },
    });
  }

  // ── Employees ─────────────────────────────
  async getEmployees(companyId: number, query: any) {
    const { skip, take, page, limit } = this.paginate(query);
    const where: Prisma.EmployeeWhereInput = {
      companyId,
      ...(query.search && { name: { contains: query.search, mode: 'insensitive' } }),
    };
    const [data, total] = await Promise.all([
      this.prisma.employee.findMany({ where, skip, take, orderBy: { name: 'asc' } }),
      this.prisma.employee.count({ where }),
    ]);
    return this.paginatedResponse(data, total, page, limit);
  }

  async createEmployee(companyId: number, dto: any) {
    return this.prisma.employee.create({
      data: { ...dto, companyId, baseSalary: BigInt(dto.baseSalary || 0) },
    });
  }

  // ── Inventory ─────────────────────────────
  async getInventory(companyId: number, query: any) {
    const { skip, take, page, limit } = this.paginate(query);
    const where: Prisma.InventoryItemWhereInput = {
      companyId,
      ...(query.search && { product: { contains: query.search, mode: 'insensitive' } }),
      ...(query.category && { category: query.category }),
    };
    const [data, total] = await Promise.all([
      this.prisma.inventoryItem.findMany({ where, skip, take, orderBy: { product: 'asc' } }),
      this.prisma.inventoryItem.count({ where }),
    ]);
    return this.paginatedResponse(data, total, page, limit);
  }

  async addInventory(companyId: number, dto: any) {
    return this.prisma.inventoryItem.create({
      data: { ...dto, companyId, qty: Number(dto.qty), minQty: Number(dto.minQty || 0) },
    });
  }

  async stockMove(companyId: number, itemId: string, type: 'in' | 'out', qty: number, userId: number, ref?: string) {
    const item = await this.prisma.inventoryItem.findFirst({ where: { id: itemId, companyId } });
    if (!item) throw new NotFoundException('Item not found');

    const currentQty = Number(item.qty);
    if (type === 'out' && currentQty < qty) throw new BadRequestException('Insufficient stock');

    const newQty = type === 'in' ? currentQty + qty : currentQty - qty;

    await this.prisma.inventoryMovement.create({
      data: { itemId, type, qty, balanceAfter: newQty, ref, createdById: userId },
    });

    return this.prisma.inventoryItem.update({ where: { id: itemId }, data: { qty: newQty } });
  }

  // ── Finance Reports ───────────────────────────────────────────

  private ser(v: any): any {
    return JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? x.toString() : x)));
  }

  async getAccounts(companyId: number, query: any) {
    const { skip, take, page, limit } = this.paginate(query);
    const where: any = { companyId, isActive: true, ...(query.type && { type: query.type }) };
    const [data, total] = await Promise.all([
      this.prisma.account.findMany({ where, skip, take, orderBy: [{ type: 'asc' }, { code: 'asc' }] }),
      this.prisma.account.count({ where }),
    ]);
    return this.ser(await this.paginatedResponse(data, total, page, limit));
  }

  async createAccount(companyId: number, dto: any) {
    const account = await this.prisma.account.create({
      data: {
        companyId,
        code: dto.code,
        name: dto.name,
        nameFa: dto.nameFa,
        type: dto.type,
        parentId: dto.parentId ?? null,
        balance: dto.balance ? BigInt(dto.balance) : BigInt(0),
        isActive: dto.isActive !== false,
      },
    });
    return this.ser(account);
  }

  async getJournalEntries(companyId: number, query: any) {
    const { skip, take, page, limit } = this.paginate(query);
    const where: any = { companyId, ...(query.status && { status: query.status }) };
    const [data, total] = await Promise.all([
      this.prisma.journalEntry.findMany({ where, skip, take, orderBy: { date: 'desc' }, include: { lines: true } }),
      this.prisma.journalEntry.count({ where }),
    ]);
    return this.ser(await this.paginatedResponse(data, total, page, limit));
  }

  async createJournalEntry(companyId: number, userId: number, dto: any) {
    const entry = await this.prisma.journalEntry.create({
      data: {
        companyId,
        createdById: userId,
        date: dto.date,
        description: dto.description,
        ref: dto.ref,
        totalDebit: BigInt(dto.totalDebit ?? 0),
        totalCredit: BigInt(dto.totalCredit ?? 0),
        currency: dto.currency || 'IRR',
        source: dto.source,
        status: dto.status || 'DRAFT',
        lines: dto.lines ? {
          create: dto.lines.map((l: any) => ({
            debitAccountId: l.debitAccountId ?? null,
            creditAccountId: l.creditAccountId ?? null,
            debit: BigInt(l.debit ?? 0),
            credit: BigInt(l.credit ?? 0),
            description: l.description ?? null,
          })),
        } : undefined,
      },
      include: { lines: true },
    });
    return this.ser(entry);
  }

  async getBalanceSheet(companyId: number) {
    const accounts = await this.prisma.account.findMany({
      where: { companyId, isActive: true },
      orderBy: [{ type: 'asc' }, { code: 'asc' }],
    });

    const byType = (t: string) => accounts.filter(a => a.type === t);
    const sum = (list: typeof accounts) => list.reduce((s, a) => s + a.balance, BigInt(0));

    const assets      = byType('ASSET');
    const liabilities = byType('LIABILITY');
    const equity      = byType('EQUITY');
    const totalA      = sum(assets);
    const totalL      = sum(liabilities);
    const totalE      = sum(equity);

    return this.ser({
      assets:      assets.map(a => ({ code: a.code, name: a.name, nameFa: a.nameFa, balance: a.balance })),
      liabilities: liabilities.map(a => ({ code: a.code, name: a.name, nameFa: a.nameFa, balance: a.balance })),
      equity:      equity.map(a => ({ code: a.code, name: a.name, nameFa: a.nameFa, balance: a.balance })),
      totalAssets: totalA,
      totalLiabilities: totalL,
      totalEquity: totalE,
      isBalanced:  totalA === totalL + totalE,
      generatedAt: new Date().toISOString(),
    });
  }

  async getIncomeStatement(companyId: number, from?: string, to?: string) {
    const dateFilter = from && to
      ? { createdAt: { gte: new Date(from), lte: new Date(to) } }
      : {};

    // Fetch all accounts then filter in JS — avoids Prisma enum string mismatch
    const [allAccounts, invoices, buyerInvoices] = await Promise.all([
      this.prisma.account.findMany({ where: { companyId, isActive: true }, orderBy: { code: 'asc' } }),
      // Sales invoices as revenue source
      this.prisma.invoice.findMany({
        where: { sellerCompanyId: companyId, status: { in: ['PAID', 'PARTIAL'] as any }, ...dateFilter },
        select: { total: true, paid: true, vatAmount: true },
      }),
      // Purchase invoices as COGS source
      this.prisma.invoice.findMany({
        where: { buyerCompanyId: companyId, status: { in: ['PAID', 'PARTIAL'] as any }, ...dateFilter },
        select: { total: true, paid: true },
      }),
    ]);
    const revenueAccounts = allAccounts.filter(a => String(a.type) === 'REVENUE');
    const expenseAccounts = allAccounts.filter(a => String(a.type) === 'EXPENSE');

    const acctRevenue = revenueAccounts.reduce((s, a) => s + a.balance, BigInt(0));
    const acctExpense = expenseAccounts.reduce((s, a) => s + a.balance, BigInt(0));
    const invoiceRevenue = invoices.reduce((s, i) => s + i.paid, BigInt(0));
    const invoiceCOGS    = buyerInvoices.reduce((s, i) => s + i.paid, BigInt(0));

    // Use account balances if they exist, otherwise derive from invoices
    const totalRevenue  = acctRevenue > BigInt(0) ? acctRevenue : invoiceRevenue;
    const totalExpenses = acctExpense > BigInt(0) ? acctExpense : invoiceCOGS;
    const grossProfit   = totalRevenue - totalExpenses;
    const tax           = grossProfit > BigInt(0) ? grossProfit * BigInt(25) / BigInt(100) : BigInt(0);
    const netProfit     = grossProfit - tax;

    return this.ser({
      revenue:  revenueAccounts.map(a => ({ code: a.code, name: a.name, nameFa: a.nameFa, amount: a.balance })),
      expenses: expenseAccounts.map(a => ({ code: a.code, name: a.name, nameFa: a.nameFa, amount: a.balance })),
      invoiceSalesCount:    invoices.length,
      invoicePurchaseCount: buyerInvoices.length,
      totalRevenue,
      totalExpenses,
      grossProfit,
      tax,
      netProfit,
      period: { from: from ?? null, to: to ?? null },
      generatedAt: new Date().toISOString(),
    });
  }

  async getCashFlow(companyId: number, from?: string, to?: string) {
    const dateFilter = from && to
      ? { date: { gte: new Date(from), lte: new Date(to) } }
      : {};

    const bankAccounts = await this.prisma.bankAccount.findMany({
      where: { companyId },
      include: { transactions: { where: dateFilter, orderBy: { date: 'asc' } } },
    });

    let totalInflow  = BigInt(0);
    let totalOutflow = BigInt(0);
    const monthly: Record<string, { in: bigint; out: bigint }> = {};

    for (const acct of bankAccounts) {
      for (const tx of acct.transactions) {
        const month = tx.date.toISOString().slice(0, 7); // YYYY-MM
        if (!monthly[month]) monthly[month] = { in: BigInt(0), out: BigInt(0) };

        if (tx.type === 'credit' || tx.type === 'deposit' || tx.type === 'transfer_in') {
          totalInflow += tx.amount;
          monthly[month].in += tx.amount;
        } else {
          totalOutflow += tx.amount;
          monthly[month].out += tx.amount;
        }
      }
    }

    // Paid invoices as operating cash flow proxy when no bank transactions
    const [salesPaid, purchPaid] = await Promise.all([
      this.prisma.invoice.aggregate({
        where: { sellerCompanyId: companyId, status: 'PAID' as any },
        _sum: { paid: true },
      }),
      this.prisma.invoice.aggregate({
        where: { buyerCompanyId: companyId, status: 'PAID' as any },
        _sum: { paid: true },
      }),
    ]);

    const hasBankData = totalInflow > BigInt(0) || totalOutflow > BigInt(0);
    const effectiveInflow  = hasBankData ? totalInflow  : (salesPaid._sum.paid  ?? BigInt(0));
    const effectiveOutflow = hasBankData ? totalOutflow : (purchPaid._sum.paid  ?? BigInt(0));
    const netFlow          = effectiveInflow - effectiveOutflow;

    const totalBalance = bankAccounts.reduce((s, a) => s + a.balance, BigInt(0));
    const openingCash  = totalBalance - netFlow;

    return this.ser({
      totalInflow:  effectiveInflow,
      totalOutflow: effectiveOutflow,
      netFlow,
      openingCash,
      closingCash: totalBalance,
      hasBankData,
      bankAccounts: bankAccounts.map(a => ({
        id: a.id, bankName: a.bankName, accountNo: a.accountNo,
        currency: a.currency, balance: a.balance,
      })),
      monthlyBreakdown: Object.entries(monthly)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, v]) => ({ month, inflow: v.in, outflow: v.out, net: v.in - v.out })),
      period: { from: from ?? null, to: to ?? null },
      generatedAt: new Date().toISOString(),
    });
  }

  async getTrialBalance(companyId: number) {
    const accounts = await this.prisma.account.findMany({
      where: { companyId, isActive: true },
      include: {
        debitLines:  { select: { debit: true } },
        creditLines: { select: { credit: true } },
      },
      orderBy: [{ type: 'asc' }, { code: 'asc' }],
    });

    const rows = accounts.map(a => {
      const totalDebit  = a.debitLines.reduce((s, l) => s + l.debit,  BigInt(0));
      const totalCredit = a.creditLines.reduce((s, l) => s + l.credit, BigInt(0));
      return { code: a.code, name: a.name, nameFa: a.nameFa, type: a.type, totalDebit, totalCredit, balance: a.balance };
    });

    const sumDebit  = rows.reduce((s, r) => s + r.totalDebit,  BigInt(0));
    const sumCredit = rows.reduce((s, r) => s + r.totalCredit, BigInt(0));

    return this.ser({ accounts: rows, totalDebit: sumDebit, totalCredit: sumCredit, isBalanced: sumDebit === sumCredit });
  }

  // ── Data export (CSV) ────────────────────

  private toCsv(rows: Record<string, any>[]): string {
    if (!rows.length) return '';
    const cols = Object.keys(rows[0]);
    const esc = (v: any) => {
      if (v === null || v === undefined) return '';
      const s = typeof v === 'bigint' ? v.toString() : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
  }

  async exportInvoicesCsv(companyId: number, query: any) {
    const where: Prisma.InvoiceWhereInput = {
      OR: [{ sellerCompanyId: companyId }, { buyerCompanyId: companyId }],
      ...(query.status && { status: query.status.toUpperCase() }),
    };
    const invoices = await this.prisma.invoice.findMany({
      where, orderBy: { createdAt: 'desc' },
      select: { id: true, invoiceNo: true, status: true, isProforma: true, currency: true, total: true, paid: true, remaining: true, issuedAt: true, dueAt: true },
    });
    return this.toCsv(invoices);
  }

  async exportInventoryCsv(companyId: number) {
    const items = await this.prisma.inventoryItem.findMany({
      where: { companyId },
      select: { id: true, product: true, category: true, qty: true, unit: true, minQty: true, maxQty: true, location: true },
    });
    return this.toCsv(items);
  }

  // ── Exchange Rates (global, not company-scoped) ──

  async getExchangeRates(query: any) {
    const { skip, take, page, limit } = this.paginate(query);
    const where: any = {
      ...(query.fromCurrency && { fromCurrency: query.fromCurrency.toUpperCase() }),
      ...(query.toCurrency && { toCurrency: query.toCurrency.toUpperCase() }),
    };
    const [data, total] = await Promise.all([
      this.prisma.exchangeRate.findMany({ where, skip, take, orderBy: { date: 'desc' } }),
      this.prisma.exchangeRate.count({ where }),
    ]);
    return this.ser(await this.paginatedResponse(data, total, page, limit));
  }

  async getLatestExchangeRates() {
    const rates = await this.prisma.exchangeRate.findMany({ orderBy: { date: 'desc' }, take: 200 });
    const latest = new Map<string, typeof rates[number]>();
    for (const r of rates) {
      const key = `${r.fromCurrency}_${r.toCurrency}`;
      if (!latest.has(key)) latest.set(key, r);
    }
    return this.ser(Array.from(latest.values()));
  }

  async createExchangeRate(dto: { fromCurrency: string; toCurrency: string; rate: number; source?: string }) {
    if (!dto.fromCurrency || !dto.toCurrency || !dto.rate) throw new BadRequestException('fromCurrency, toCurrency and rate are required');
    const rate = await this.prisma.exchangeRate.create({
      data: {
        fromCurrency: dto.fromCurrency.toUpperCase(),
        toCurrency: dto.toCurrency.toUpperCase(),
        rate: dto.rate,
        source: dto.source || 'manual',
      },
    });
    return this.ser(rate);
  }

  // ── Budget ────────────────────────────────

  async getBudgets(companyId: number, query: any) {
    const { skip, take, page, limit } = this.paginate(query);
    const where: Prisma.BudgetWhereInput = {
      companyId,
      ...(query.year && { year: Number(query.year) }),
      ...(query.status && { status: query.status }),
    };
    const [data, total] = await Promise.all([
      this.prisma.budget.findMany({ where, skip, take, orderBy: { year: 'desc' }, include: { lines: true } }),
      this.prisma.budget.count({ where }),
    ]);
    return this.ser(await this.paginatedResponse(data, total, page, limit));
  }

  async getBudget(companyId: number, id: string) {
    const budget = await this.prisma.budget.findFirst({ where: { id, companyId }, include: { lines: true } });
    if (!budget) throw new NotFoundException('Budget not found');
    return this.ser(budget);
  }

  async createBudget(companyId: number, dto: any) {
    const lines = (dto.lines || []) as { category: string; type?: 'revenue' | 'expense'; allocated: number; month?: number }[];
    // "total"/"remaining" track the spending cap, so only expense lines count toward it —
    // revenue lines are budgeted income, not something to track "remaining" against.
    const total = lines.filter(l => l.type !== 'revenue').reduce((s, l) => s + BigInt(Math.round(l.allocated)), BigInt(0));
    const budget = await this.prisma.budget.create({
      data: {
        companyId,
        title: dto.title,
        year: Number(dto.year),
        currency: dto.currency || 'IRR',
        total,
        remaining: total,
        lines: {
          create: lines.map(l => ({
            category: l.category,
            type: l.type || 'expense',
            allocated: BigInt(Math.round(l.allocated)),
            remaining: BigInt(Math.round(l.allocated)),
            month: l.month ?? null,
          })),
        },
      },
      include: { lines: true },
    });
    return this.ser(budget);
  }

  async addBudgetLine(companyId: number, budgetId: string, dto: { category: string; type?: 'revenue' | 'expense'; allocated: number; month?: number }) {
    const budget = await this.prisma.budget.findFirst({ where: { id: budgetId, companyId } });
    if (!budget) throw new NotFoundException('Budget not found');
    const allocated = BigInt(Math.round(dto.allocated));
    const [line] = await this.prisma.$transaction([
      this.prisma.budgetLine.create({
        data: { budgetId, category: dto.category, type: dto.type || 'expense', allocated, remaining: allocated, month: dto.month ?? null },
      }),
      ...(dto.type !== 'revenue' ? [this.prisma.budget.update({ where: { id: budgetId }, data: { total: { increment: allocated }, remaining: { increment: allocated } } })] : []),
    ]);
    return this.ser(line);
  }

  async updateBudgetStatus(companyId: number, id: string, status: string) {
    const budget = await this.prisma.budget.findFirst({ where: { id, companyId } });
    if (!budget) throw new NotFoundException('Budget not found');
    const updated = await this.prisma.budget.update({ where: { id }, data: { status }, include: { lines: true } });
    return this.ser(updated);
  }

  async recordBudgetSpend(companyId: number, lineId: number, amount: number) {
    const line = await this.prisma.budgetLine.findUnique({ where: { id: lineId }, include: { budget: true } });
    if (!line || line.budget.companyId !== companyId) throw new NotFoundException('Budget line not found');
    const add = BigInt(Math.round(amount));
    const [updatedLine, updatedBudget] = await this.prisma.$transaction([
      this.prisma.budgetLine.update({
        where: { id: lineId },
        data: { spent: { increment: add }, remaining: { decrement: add } },
      }),
      this.prisma.budget.update({
        where: { id: line.budgetId },
        data: { spent: { increment: add }, remaining: { decrement: add } },
      }),
    ]);
    return this.ser({ line: updatedLine, budget: updatedBudget });
  }
}
