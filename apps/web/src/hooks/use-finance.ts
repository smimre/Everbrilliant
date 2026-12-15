import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { financeService } from '@/services';
import { useUIStore } from '@/store';
import type { PaginationQuery } from '@/types';

export const financeKeys = {
  all: ['finance'] as const,
  invoices: (query?: PaginationQuery & { status?: string; type?: string }) => [...financeKeys.all, 'invoices', query] as const,
  invoiceStats: (query?: { type?: string }) => [...financeKeys.all, 'invoice-stats', query] as const,
  invoice: (id: string) => [...financeKeys.all, 'invoice', id] as const,
  employees: (query?: PaginationQuery) => [...financeKeys.all, 'employees', query] as const,
  inventory: (query?: PaginationQuery) => [...financeKeys.all, 'inventory', query] as const,
  accounts: (query?: { limit?: number; type?: string }) => [...financeKeys.all, 'accounts', query] as const,
  journalEntries: (query?: PaginationQuery & { status?: string; book?: string }) => [...financeKeys.all, 'journal-entries', query] as const,
  journalEntryStats: (query?: { book?: string }) => [...financeKeys.all, 'journal-entry-stats', query] as const,
  accountLedger: (accountId: string | number, query?: { page?: number; limit?: number; from?: string; to?: string }) =>
    [...financeKeys.all, 'account-ledger', accountId, query] as const,
  bankAccounts: () => [...financeKeys.all, 'bank-accounts'] as const,
  bankTransactions: (query?: { accountId?: string; page?: number; limit?: number }) =>
    [...financeKeys.all, 'bank-transactions', query] as const,
  checks: (query?: { type?: string }) => [...financeKeys.all, 'checks', query] as const,
  balanceSheet: () => [...financeKeys.all, 'balance-sheet'] as const,
  incomeStatement: (from?: string, to?: string) => [...financeKeys.all, 'income-statement', from, to] as const,
  cashFlow: (from?: string, to?: string) => [...financeKeys.all, 'cash-flow', from, to] as const,
  trialBalance: () => [...financeKeys.all, 'trial-balance'] as const,
};

export function useInvoices(query?: PaginationQuery & { status?: string; type?: 'sale' | 'purchase' }) {
  return useQuery({
    queryKey: financeKeys.invoices(query),
    queryFn: () => financeService.getInvoices(query),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useInvoiceStats(query?: { type?: 'sale' | 'purchase' }) {
  return useQuery({
    queryKey: financeKeys.invoiceStats(query),
    queryFn: () => financeService.getInvoiceStats(query),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useInvoice(id: string) {
  return useQuery({
    queryKey: financeKeys.invoice(id),
    queryFn: () => financeService.getInvoice(id),
    enabled: !!id,
  });
}

export function usePayInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...dto }: { id: string; amount: number; paymentMethod?: string; referenceNo?: string }) =>
      financeService.markPaid(id, dto),
    onSuccess: () => qc.invalidateQueries({ queryKey: financeKeys.all }),
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  const { toast } = useUIStore();
  return useMutation({
    mutationFn: financeService.createInvoice,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: financeKeys.all });
      toast('success', 'Invoice created');
    },
    onError: (err: Error) => toast('error', err.message),
  });
}

export function useEmployees(query?: PaginationQuery) {
  return useQuery({
    queryKey: financeKeys.employees(query),
    queryFn: () => financeService.getEmployees(query),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useInventory(query?: PaginationQuery) {
  return useQuery({
    queryKey: financeKeys.inventory(query),
    queryFn: () => financeService.getInventory(query),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useAddInventory() {
  const qc = useQueryClient();
  const { toast } = useUIStore();
  return useMutation({
    mutationFn: (dto: any) => financeService.addInventory(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: financeKeys.inventory() });
      toast('success', 'Item added');
    },
    onError: (err: Error) => toast('error', err.message),
  });
}

export function useStockMove() {
  const qc = useQueryClient();
  const { toast } = useUIStore();
  return useMutation({
    mutationFn: ({ id, type, qty, ref }: { id: string; type: 'in' | 'out'; qty: number; ref?: string }) =>
      type === 'in' ? financeService.stockIn(id, qty, ref) : financeService.stockOut(id, qty, ref),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: financeKeys.inventory() });
      toast('success', 'Stock updated');
    },
    onError: (err: Error) => toast('error', err.message),
  });
}

export function useAccounts(query?: { limit?: number; type?: string }) {
  return useQuery({
    queryKey: financeKeys.accounts(query),
    queryFn: () => financeService.getAccounts(query),
    staleTime: 60_000,
  });
}

export function useAccountLedger(accountId: string | number | undefined, query?: { page?: number; limit?: number; from?: string; to?: string }) {
  return useQuery({
    queryKey: financeKeys.accountLedger(accountId ?? '', query),
    queryFn: () => financeService.getAccountLedger(accountId as string | number, query),
    enabled: !!accountId,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useJournalEntries(query?: PaginationQuery & { status?: string; book?: 'LEGAL' | 'INTERNAL' }) {
  return useQuery({
    queryKey: financeKeys.journalEntries(query),
    queryFn: () => financeService.getJournalEntries(query),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useJournalEntryStats(query?: { book?: 'LEGAL' | 'INTERNAL' }) {
  return useQuery({
    queryKey: financeKeys.journalEntryStats(query),
    queryFn: () => financeService.getJournalEntryStats(query),
    staleTime: 30_000,
  });
}

export function useCreateJournalEntry() {
  const qc = useQueryClient();
  const { toast } = useUIStore();
  return useMutation({
    mutationFn: (dto: any) => financeService.createJournalEntry(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: financeKeys.all });
      toast('success', 'Journal entry posted');
    },
    onError: (err: Error) => toast('error', err.message),
  });
}

export function useBankAccounts() {
  return useQuery({
    queryKey: financeKeys.bankAccounts(),
    queryFn: () => financeService.getBankAccounts(),
    staleTime: 30_000,
  });
}

export function useCreateBankAccount() {
  const qc = useQueryClient();
  const { toast } = useUIStore();
  return useMutation({
    mutationFn: (dto: any) => financeService.createBankAccount(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: financeKeys.bankAccounts() });
      toast('success', 'Account created');
    },
    onError: (err: Error) => toast('error', err.message),
  });
}

export function useBankTransactions(query?: { accountId?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: financeKeys.bankTransactions(query),
    queryFn: () => financeService.getBankTransactions(query),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export function useCreateBankTransaction() {
  const qc = useQueryClient();
  const { toast } = useUIStore();
  return useMutation({
    mutationFn: (dto: any) => financeService.createBankTransaction(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: financeKeys.bankAccounts() });
      qc.invalidateQueries({ queryKey: [...financeKeys.all, 'bank-transactions'] });
      toast('success', 'Transaction recorded');
    },
    onError: (err: Error) => toast('error', err.message),
  });
}

export function useChecks(query?: { type?: string }) {
  return useQuery({
    queryKey: financeKeys.checks(query),
    queryFn: () => financeService.getChecks(query),
    staleTime: 30_000,
  });
}

export function useCreateCheck() {
  const qc = useQueryClient();
  const { toast } = useUIStore();
  return useMutation({
    mutationFn: (dto: any) => financeService.createCheck(dto),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...financeKeys.all, 'checks'] });
      toast('success', 'Check saved');
    },
    onError: (err: Error) => toast('error', err.message),
  });
}

export function useUpdateCheckStatus() {
  const qc = useQueryClient();
  const { toast } = useUIStore();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => financeService.updateCheckStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...financeKeys.all, 'checks'] });
      toast('success', 'Check status updated');
    },
    onError: (err: Error) => toast('error', err.message),
  });
}

export function useBalanceSheet() {
  return useQuery({
    queryKey: financeKeys.balanceSheet(),
    queryFn: () => financeService.getBalanceSheet(),
    staleTime: 60_000,
    retry: false,
  });
}

export function useIncomeStatement(from?: string, to?: string) {
  return useQuery({
    queryKey: financeKeys.incomeStatement(from, to),
    queryFn: () => financeService.getIncomeStatement(from, to),
    staleTime: 60_000,
    retry: false,
  });
}

export function useCashFlow(from?: string, to?: string) {
  return useQuery({
    queryKey: financeKeys.cashFlow(from, to),
    queryFn: () => financeService.getCashFlow(from, to),
    staleTime: 60_000,
    retry: false,
  });
}

export function useTrialBalance() {
  return useQuery({
    queryKey: financeKeys.trialBalance(),
    queryFn: () => financeService.getTrialBalance(),
    staleTime: 60_000,
    retry: false,
  });
}
