'use client';
import { useState, useEffect } from 'react';
import { useLocaleStore } from '@/store/locale.store';
import { useAccounts, useAccountLedger } from '@/hooks/use-finance';
import { Pagination } from '@/components/ui/pagination';

const PAGE_SIZE = 100;

export function Ledger() {
  const { lang } = useLocaleStore();
  const fa = lang === 'fa';
  const [selected, setSelected] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  const { data: accountsData } = useAccounts({ limit: 2000 });
  const accounts = accountsData?.data ?? [];
  const acc = accounts.find((a: any) => String(a.id) === selected);

  useEffect(() => { setPage(1); }, [selected, dateFrom, dateTo]);

  const { data: ledger, isLoading } = useAccountLedger(selected || undefined, {
    page, limit: PAGE_SIZE, from: dateFrom || undefined, to: dateTo || undefined,
  });
  const rows = ledger?.data ?? [];

  const inp = "px-3 py-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary)/0.3)]";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">📔 {fa ? 'دفتر کل' : 'General Ledger'}</h1>
        <button className="px-4 py-2 rounded-lg border border-[hsl(var(--border))] text-sm hover:bg-[hsl(var(--muted)/0.5)]">
          🖨️ {fa ? 'چاپ' : 'Print'}
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <select value={selected} onChange={e => setSelected(e.target.value)} className={inp + " flex-1 min-w-[200px]"}>
          <option value="">{fa ? '-- انتخاب حساب --' : '-- Select Account --'}</option>
          {accounts.map((a: any) => (
            <option key={a.id} value={String(a.id)}>{a.code} — {fa ? (a.nameFa || a.name) : a.name}</option>
          ))}
        </select>
        <input value={dateFrom} onChange={e => setDateFrom(e.target.value)} className={inp} placeholder={fa ? 'از تاریخ' : 'From date'} />
        <input value={dateTo} onChange={e => setDateTo(e.target.value)} className={inp} placeholder={fa ? 'تا تاریخ' : 'To date'} />
      </div>

      {!selected ? (
        <div className="text-center py-16 text-[hsl(var(--muted-foreground))]">
          <div className="text-4xl mb-3">📔</div>
          <p className="font-medium">{fa ? 'یک حساب انتخاب کنید' : 'Select an account to view ledger'}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Account Header */}
          <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--primary)/0.05)] p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold">{acc?.code} — {fa ? (acc?.nameFa || acc?.name) : acc?.name}</div>
                <div className="text-xs text-[hsl(var(--muted-foreground))] mt-1">{fa ? 'نوع: ' : 'Type: '}{acc?.type}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-[hsl(var(--muted-foreground))]">{fa ? 'مانده ابتدای دوره' : 'Opening Balance'}</div>
                <div className="text-xl font-bold text-[hsl(var(--primary))]">{(ledger?.openingBalance ?? 0).toLocaleString('fa-IR')}</div>
              </div>
            </div>
          </div>

          {/* Ledger Table */}
          <div className="rounded-xl border border-[hsl(var(--border))] overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-[hsl(var(--muted)/0.5)]">
                <tr>
                  {[fa?'ردیف':'Row', fa?'تاریخ':'Date', fa?'شرح':'Description', fa?'مرجع':'Ref',
                    fa?'بدهکار':'Debit', fa?'بستانکار':'Credit', fa?'مانده':'Balance'].map(h => (
                    <th key={h} className="text-start px-4 py-3 text-xs font-semibold text-[hsl(var(--muted-foreground))]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* Opening balance row */}
                <tr className="border-t border-[hsl(var(--border)/0.5)] bg-[hsl(var(--muted)/0.2)]">
                  <td className="px-4 py-2 text-xs text-[hsl(var(--muted-foreground))]">—</td>
                  <td className="px-4 py-2 text-xs">—</td>
                  <td className="px-4 py-2 text-xs font-medium">{fa ? 'مانده ابتدای دوره' : 'Opening Balance'}</td>
                  <td className="px-4 py-2 text-xs">—</td>
                  <td className="px-4 py-2 text-xs">—</td>
                  <td className="px-4 py-2 text-xs">—</td>
                  <td className="px-4 py-2 font-bold">{(ledger?.openingBalance ?? 0).toLocaleString('fa-IR')}</td>
                </tr>
                {isLoading ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-[hsl(var(--muted-foreground))] text-sm">{fa ? 'در حال بارگذاری...' : 'Loading...'}</td></tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[hsl(var(--muted-foreground))] text-sm">
                      {fa ? 'سندی برای این حساب ثبت نشده' : 'No transactions for this account'}
                    </td>
                  </tr>
                ) : rows.map((r: any, i: number) => (
                  <tr key={r.id} className="border-t border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.3)]">
                    <td className="px-4 py-2 text-xs text-[hsl(var(--muted-foreground))]">{(page - 1) * PAGE_SIZE + i + 1}</td>
                    <td className="px-4 py-2 text-xs">{r.date}</td>
                    <td className="px-4 py-2 text-xs">{r.description || r.entryDescription}</td>
                    <td className="px-4 py-2 text-xs text-[hsl(var(--muted-foreground))]">{r.ref || r.entryNo}</td>
                    <td className="px-4 py-2 text-xs text-green-600">{r.debit ? Number(r.debit).toLocaleString('fa-IR') : '—'}</td>
                    <td className="px-4 py-2 text-xs text-red-500">{r.credit ? Number(r.credit).toLocaleString('fa-IR') : '—'}</td>
                    <td className="px-4 py-2 font-bold">{Number(r.balance).toLocaleString('fa-IR')}</td>
                  </tr>
                ))}
                {/* Closing balance row */}
                <tr className="border-t-2 border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.3)] font-bold">
                  <td colSpan={4} className="px-4 py-3">{fa ? 'جمع و مانده پایان دوره' : 'Totals & Closing Balance'}</td>
                  <td className="px-4 py-3 text-green-600">{(ledger?.totalDebit ?? 0).toLocaleString('fa-IR')}</td>
                  <td className="px-4 py-3 text-red-500">{(ledger?.totalCredit ?? 0).toLocaleString('fa-IR')}</td>
                  <td className="px-4 py-3 text-[hsl(var(--primary))]">{(ledger?.closingBalance ?? 0).toLocaleString('fa-IR')}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <Pagination page={page} totalPages={ledger?.totalPages ?? 1} onPageChange={setPage}
            showInfo total={ledger?.total} limit={PAGE_SIZE}
          />
        </div>
      )}
    </div>
  );
}
