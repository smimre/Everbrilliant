import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async getStats(companyId: number) {
    const now = new Date();
    const mtdStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const companyFilter = (a: string, b: string) => ({
      OR: [{ [`${a}Id`]: companyId }, { [`${b}Id`]: companyId }],
    });

    const [
      pendingRequests,
      activeContracts,
      unpaidInvoices,
      overdueCount,
      revenueMTD,
      activeConnections,
      recentActivity,
    ] = await Promise.all([
      this.prisma.tradeRequest.count({
        where: { ...companyFilter('buyerCompany', 'sellerCompany'), status: 'PENDING' },
      }),
      this.prisma.contract.count({
        where: { ...companyFilter('buyerCompany', 'sellerCompany'), status: 'ACTIVE' },
      }),
      this.prisma.invoice.aggregate({
        where: {
          ...companyFilter('buyerCompany', 'sellerCompany'),
          status: { in: ['SENT', 'PARTIAL', 'OVERDUE'] },
        },
        _count: true,
        _sum: { remaining: true },
      }),
      this.prisma.invoice.count({
        where: { ...companyFilter('buyerCompany', 'sellerCompany'), status: 'OVERDUE' },
      }),
      this.prisma.invoice.aggregate({
        where: {
          sellerCompanyId: companyId,
          status: { in: ['PAID', 'PARTIAL'] },
          createdAt: { gte: mtdStart },
        },
        _sum: { paid: true },
      }),
      this.prisma.companyConnection.count({
        where: {
          OR: [{ companyAId: companyId }, { companyBId: companyId }],
          status: 'active',
        },
      }),
      this.prisma.auditLog.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { action: true, entityType: true, module: true, description: true, createdAt: true, userId: true, user: { select: { name: true } } },
      }),
    ]);

    return {
      pendingRequests,
      activeContracts,
      unpaidInvoicesCount: unpaidInvoices._count,
      unpaidAmount: Number(unpaidInvoices._sum.remaining ?? 0),
      overdueCount,
      totalRevenueMTD: Number(revenueMTD._sum.paid ?? 0),
      activeConnections,
      recentActivity,
    };
  }

  async globalSearch(companyId: number, q: string) {
    if (!q || q.trim().length < 2) return { requests: [], contracts: [], invoices: [], tenders: [], companies: [] };
    const term = q.trim();
    const companyFilter = { OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }] };

    const [requests, contracts, invoices, tenders, companies] = await Promise.all([
      this.prisma.tradeRequest.findMany({
        where: { ...companyFilter, OR: [{ id: { contains: term, mode: 'insensitive' } }, { product: { contains: term, mode: 'insensitive' } }] },
        take: 8, orderBy: { createdAt: 'desc' },
        select: { id: true, product: true, status: true, createdAt: true },
      }),
      this.prisma.contract.findMany({
        where: { ...companyFilter, OR: [{ id: { contains: term, mode: 'insensitive' } }, { title: { contains: term, mode: 'insensitive' } }] },
        take: 8, orderBy: { createdAt: 'desc' },
        select: { id: true, title: true, status: true, createdAt: true },
      }),
      this.prisma.invoice.findMany({
        where: { OR: [{ sellerCompanyId: companyId }, { buyerCompanyId: companyId }], id: { contains: term, mode: 'insensitive' } },
        take: 8, orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, total: true, createdAt: true },
      }),
      this.prisma.tender.findMany({
        where: { companyId, title: { contains: term, mode: 'insensitive' } },
        take: 8, orderBy: { createdAt: 'desc' },
        select: { id: true, title: true, status: true, createdAt: true },
      }),
      this.prisma.company.findMany({
        where: { name: { contains: term, mode: 'insensitive' } },
        take: 8,
        select: { id: true, name: true, country: true },
      }),
    ]);

    const ser = (v: any) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? x.toString() : x)));
    return ser({ requests, contracts, invoices, tenders, companies });
  }
}
