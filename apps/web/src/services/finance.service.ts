import { api } from '@/lib/api-client';
import type { Invoice, InvoiceItem, Employee, InventoryItem, PaginatedResponse, PaginationQuery } from '@/types';

interface CreateInvoiceDto {
  invoiceType: 'type1' | 'type2' | 'type3';
  buyerCompanyId: number;
  requestId?: string;
  isProforma?: boolean;
  items: Omit<InvoiceItem, 'id'>[];
  issuedAt: string;
  dueAt?: string;
  note?: string;
}

export const financeService = {
  // Invoices
  getInvoices: (query?: PaginationQuery & { status?: string; type?: 'sale' | 'purchase' }) =>
    api.get<PaginatedResponse<Invoice>>('/finance/invoices', query as Record<string, unknown>),
  getInvoiceStats: (query?: { type?: 'sale' | 'purchase' }) =>
    api.get<{ total: number; counts: Record<string, number> }>('/finance/invoices/stats', query as Record<string, unknown>),
  getInvoice: (id: string) => api.get<Invoice>(`/finance/invoices/${id}`),
  convertProforma: (id: string) => api.patch<Invoice>(`/finance/invoices/${id}/convert-proforma`),
  createInvoice: (dto: CreateInvoiceDto) => api.post<Invoice>('/finance/invoices', dto),
  markPaid: (id: string, dto: { amount: number; paymentMethod?: string; referenceNo?: string }) =>
    api.patch(`/finance/invoices/${id}/pay`, dto),
  getInvoicePdf: (id: string) => api.get<Blob>(`/finance/invoices/${id}/pdf`),

  // Employees
  getEmployees: (query?: PaginationQuery) => api.get<PaginatedResponse<Employee>>('/finance/employees', query as Record<string, unknown>),
  createEmployee: (dto: Omit<Employee, 'id' | 'companyId' | 'createdAt'>) => api.post<Employee>('/finance/employees', dto),
  updateEmployee: (id: string, dto: Partial<Employee>) => api.patch<Employee>(`/finance/employees/${id}`, dto),

  // Inventory
  getInventory: (query?: PaginationQuery & { category?: string }) =>
    api.get<PaginatedResponse<InventoryItem>>('/finance/inventory', query as Record<string, unknown>),
  addInventory: (dto: Omit<InventoryItem, 'id' | 'companyId' | 'createdAt' | 'updatedAt'>) =>
    api.post<InventoryItem>('/finance/inventory', dto),
  stockIn: (id: string, qty: number, ref?: string) => api.post(`/finance/inventory/${id}/stock-in`, { qty, ref }),
  stockOut: (id: string, qty: number, ref?: string) => api.post(`/finance/inventory/${id}/stock-out`, { qty, ref }),

  // Accounts (chart of accounts)
  getAccounts: (query?: { limit?: number; type?: string }) =>
    api.get<PaginatedResponse<any>>('/finance/accounts', query as Record<string, unknown>),

  // Journal entries
  getJournalEntries: (query?: PaginationQuery & { status?: string; book?: 'LEGAL' | 'INTERNAL' }) =>
    api.get<PaginatedResponse<any>>('/finance/journal-entries', query as Record<string, unknown>),
  createJournalEntry: (dto: any) => api.post<any>('/finance/journal-entries', dto),
  getJournalEntryStats: (query?: { book?: 'LEGAL' | 'INTERNAL' }) =>
    api.get<{ count: number; totalDebit: number; totalCredit: number; counts: Record<string, number> }>(
      '/finance/journal-entries/stats', query as Record<string, unknown>),

  // General ledger for one account
  getAccountLedger: (accountId: string | number, query?: { page?: number; limit?: number; from?: string; to?: string }) =>
    api.get<any>(`/finance/accounts/${accountId}/ledger`, query as Record<string, unknown>),

  // Treasury
  getBankAccounts: () => api.get<any[]>('/finance/treasury/accounts'),
  createBankAccount: (dto: any) => api.post<any>('/finance/treasury/accounts', dto),
  getBankTransactions: (query?: { accountId?: string; page?: number; limit?: number }) =>
    api.get<PaginatedResponse<any>>('/finance/treasury/transactions', query as Record<string, unknown>),
  createBankTransaction: (dto: any) => api.post<any>('/finance/treasury/transactions', dto),

  // Checks
  getChecks: (query?: { type?: string }) => api.get<any[]>('/finance/checks', query as Record<string, unknown>),
  createCheck: (dto: any) => api.post<any>('/finance/checks', dto),
  updateCheckStatus: (id: string, status: string) => api.patch<any>(`/finance/checks/${id}/status`, { status }),

  // Reports
  getBalanceSheet: () => api.get<any>('/finance/reports/balance-sheet'),
  getIncomeStatement: (from?: string, to?: string) =>
    api.get<any>('/finance/reports/income-statement', (from && to ? { from, to } : {}) as Record<string, unknown>),
  getCashFlow: (from?: string, to?: string) =>
    api.get<any>('/finance/reports/cash-flow', (from && to ? { from, to } : {}) as Record<string, unknown>),
  getTrialBalance: () => api.get<any>('/finance/reports/trial-balance'),
};
