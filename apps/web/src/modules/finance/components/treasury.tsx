'use client';
import { useState, useEffect } from 'react';
import { useLocaleStore } from '@/store/locale.store';
import { useBankAccounts, useCreateBankAccount, useBankTransactions, useCreateBankTransaction } from '@/hooks/use-finance';
import { Pagination } from '@/components/ui/pagination';

const PAGE_SIZE = 100;

const CATEGORY_OPTIONS = [
  { value: 'Sales', fa: 'فروش کالا/خدمات', en: 'Sales' },
  { value: 'Purchases', fa: 'خرید کالا/مواد اولیه', en: 'Purchases' },
  { value: 'Payroll', fa: 'حقوق و دستمزد', en: 'Payroll' },
  { value: 'Rent', fa: 'اجاره', en: 'Rent' },
  { value: 'General', fa: 'هزینه‌های عمومی', en: 'General Expenses' },
  { value: 'Investment', fa: 'سرمایه‌گذاری', en: 'Investment' },
  { value: 'Loan', fa: 'وام', en: 'Loan' },
  { value: 'Other', fa: 'سایر', en: 'Other' },
];

export function Treasury() {
  const { lang } = useLocaleStore();
  const fa = lang === 'fa';
  const [showNewAcc, setShowNewAcc] = useState(false);
  const [showNewTxn, setShowNewTxn] = useState(false);
  const [selectedAcc, setSelectedAcc] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const inp = "w-full px-3 py-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary)/0.3)]";

  useEffect(() => { setPage(1); }, [selectedAcc]);

  const { data: accounts = [] } = useBankAccounts();
  const { data: txnData, isLoading: txnLoading } = useBankTransactions({ accountId: selectedAcc || undefined, page, limit: PAGE_SIZE });
  const txns = txnData?.data ?? [];

  const totalCash = accounts.reduce((s: number, a: any) => s + Number(a.balance), 0);
  const totalIn = txns.filter((t: any) => t.type === 'IN').reduce((s: number, t: any) => s + Number(t.amount), 0);
  const totalOut = txns.filter((t: any) => t.type === 'OUT').reduce((s: number, t: any) => s + Number(t.amount), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">🏦 {fa ? 'خزانه و بانک' : 'Treasury & Bank'}</h1>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">{accounts.length} {fa ? 'حساب' : 'accounts'}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowNewTxn(true)} className="px-3 py-2 rounded-lg border border-[hsl(var(--border))] text-sm hover:bg-[hsl(var(--muted)/0.5)]">
            💸 {fa ? 'تراکنش جدید' : 'New Transaction'}
          </button>
          <button onClick={() => setShowNewAcc(true)} className="px-3 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-medium">
            🏦 {fa ? 'حساب جدید' : 'New Account'}
          </button>
        </div>
      </div>

      {/* Total Cash Banner */}
      <div className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-800 p-5 text-white">
        <div className="text-sm opacity-80 mb-1">{fa ? 'کل نقدینگی' : 'Total Liquidity'}</div>
        <div className="text-3xl font-bold">{totalCash.toLocaleString('fa-IR')}</div>
        <div className="text-sm opacity-70 mt-1">{fa ? 'ریال — همه حساب‌ها' : 'IRR — All accounts'}</div>
      </div>

      {/* Account Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {accounts.map((acc: any) => (
          <div key={acc.id} onClick={() => setSelectedAcc(selectedAcc === acc.id ? null : acc.id)}
            className={`rounded-xl border p-4 cursor-pointer transition-all ${
              selectedAcc === acc.id ? 'border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.05)]' : 'border-[hsl(var(--border))] bg-[hsl(var(--secondary))] hover:border-[hsl(var(--primary)/0.3)]'
            }`}>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xl">{acc.type === 'cash' ? '💵' : acc.type === 'petty' ? '👛' : '🏦'}</span>
              <div>
                <div className="text-sm font-semibold">{acc.name || acc.bankName}</div>
                <div className="text-xs text-[hsl(var(--muted-foreground))]">{acc.bankName}</div>
              </div>
            </div>
            <div className="text-lg font-bold" style={{ color: Number(acc.balance) >= 0 ? '#10b981' : '#ef4444' }}>
              {Number(acc.balance).toLocaleString('fa-IR')}
            </div>
            <div className="text-xs text-[hsl(var(--muted-foreground))] mt-1">{acc.currency} | {acc.accountNo}</div>
          </div>
        ))}
        <button onClick={() => setShowNewAcc(true)}
          className="rounded-xl border-2 border-dashed border-[hsl(var(--border))] p-4 text-center text-[hsl(var(--muted-foreground))] hover:border-[hsl(var(--primary)/0.5)] hover:text-[hsl(var(--primary))] transition-colors">
          <div className="text-2xl mb-1">➕</div>
          <div className="text-xs">{fa ? 'افزودن حساب' : 'Add Account'}</div>
        </button>
      </div>

      {/* Transactions */}
      <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">💳 {fa ? 'تراکنش‌ها' : 'Transactions'}</h3>
          <div className="flex gap-4 text-sm">
            <span className="text-green-600">📥 {totalIn.toLocaleString('fa-IR')}</span>
            <span className="text-red-500">📤 {totalOut.toLocaleString('fa-IR')}</span>
          </div>
        </div>
        {txnLoading ? (
          <div className="text-center py-8 text-[hsl(var(--muted-foreground))] text-sm">{fa ? 'در حال بارگذاری...' : 'Loading...'}</div>
        ) : txns.length === 0 ? (
          <div className="text-center py-8 text-[hsl(var(--muted-foreground))]">
            <div className="text-3xl mb-2">💸</div>
            <p className="text-sm">{fa ? 'تراکنشی ثبت نشده' : 'No transactions'}</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[hsl(var(--muted)/0.5)]">
                  <tr>
                    {[fa?'تاریخ':'Date', fa?'شرح':'Description', fa?'نوع':'Type', fa?'مبلغ':'Amount', fa?'مرجع':'Ref'].map(h => (
                      <th key={h} className="text-start px-4 py-2 text-xs font-semibold text-[hsl(var(--muted-foreground))]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {txns.map((t: any) => (
                    <tr key={t.id} className="border-t border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.3)]">
                      <td className="px-4 py-2">{String(t.date).slice(0, 10)}</td>
                      <td className="px-4 py-2">{t.description}</td>
                      <td className="px-4 py-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${t.type === 'IN' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                          {t.type === 'IN' ? (fa ? '📥 دریافت' : '📥 In') : (fa ? '📤 پرداخت' : '📤 Out')}
                        </span>
                      </td>
                      <td className={`px-4 py-2 font-bold ${t.type === 'IN' ? 'text-green-600' : 'text-red-500'}`}>
                        {t.type === 'IN' ? '+' : '-'}{Number(t.amount).toLocaleString('fa-IR')}
                      </td>
                      <td className="px-4 py-2 text-xs text-[hsl(var(--muted-foreground))]">{t.ref}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} totalPages={txnData?.totalPages ?? 1} onPageChange={setPage}
              showInfo total={txnData?.total} limit={PAGE_SIZE} className="mt-3"
            />
          </>
        )}
      </div>

      {/* New Account Modal */}
      {showNewAcc && <NewAccountModal lang={lang} inp={inp} onClose={() => setShowNewAcc(false)} />}

      {/* New Transaction Modal */}
      {showNewTxn && <NewTransactionModal lang={lang} inp={inp} accounts={accounts} onClose={() => setShowNewTxn(false)} />}
    </div>
  );
}

function NewAccountModal({ lang, inp, onClose }: { lang: string; inp: string; onClose: () => void }) {
  const fa = lang === 'fa';
  const createAccount = useCreateBankAccount();
  const [form, setForm] = useState({ type: 'bank', name: '', bankName: '', accountNo: '', currency: 'IRR', iban: '', balance: '0' });
  const [error, setError] = useState('');

  const handleSave = () => {
    if (!form.name.trim()) {
      setError(fa ? 'نام حساب الزامی است' : 'Account name is required');
      return;
    }
    createAccount.mutate({
      name: form.name, bankName: form.bankName, accountNo: form.accountNo,
      currency: form.currency, type: form.type, iban: form.iban || undefined,
      balance: Number(form.balance) || 0,
    }, { onSuccess: onClose, onError: (e: any) => setError(e.message) });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-[hsl(var(--secondary))] rounded-2xl border border-[hsl(var(--border))] w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-bold text-lg">🏦 {fa ? 'حساب جدید' : 'New Account'}</h2>
          <button onClick={onClose} className="text-xl text-[hsl(var(--muted-foreground))]">✕</button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'نوع حساب':'Account Type'}</label>
            <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))} className={inp}>
              <option value="bank">{fa?'🏦 حساب بانکی':'🏦 Bank Account'}</option>
              <option value="cash">{fa?'💵 صندوق نقد':'💵 Cash Box'}</option>
              <option value="petty">{fa?'👛 تنخواه':'👛 Petty Cash'}</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'نام حساب *':'Account Name *'}</label>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className={inp} placeholder={fa?'مثال: حساب جاری ملت':'e.g. Bank Mellat Current'} />
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'نام بانک':'Bank Name'}</label>
            <input value={form.bankName} onChange={e => setForm(f => ({ ...f, bankName: e.target.value }))} className={inp} placeholder={fa?'بانک ملت، ملی، صادرات...':'Bank name'} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'شماره حساب':'Account No.'}</label>
              <input value={form.accountNo} onChange={e => setForm(f => ({ ...f, accountNo: e.target.value }))} className={inp} />
            </div>
            <div>
              <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'ارز':'Currency'}</label>
              <select value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} className={inp}>
                <option value="IRR">ریال (IRR)</option>
                <option value="AED">درهم (AED)</option>
                <option value="USD">دلار (USD)</option>
                <option value="EUR">یورو (EUR)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'شماره شبا (IBAN)':'IBAN'}</label>
            <input value={form.iban} onChange={e => setForm(f => ({ ...f, iban: e.target.value }))} className={inp} placeholder="IR..." />
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'موجودی اولیه':'Opening Balance'}</label>
            <input type="number" value={form.balance} onChange={e => setForm(f => ({ ...f, balance: e.target.value }))} className={inp} />
          </div>
        </div>
        {error && <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-500 mt-3">⚠️ {error}</div>}
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-lg border border-[hsl(var(--border))] text-sm">{fa?'انصراف':'Cancel'}</button>
          <button onClick={handleSave} disabled={createAccount.isPending} className="flex-1 px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-medium disabled:opacity-50">
            ✅ {createAccount.isPending ? (fa?'در حال ذخیره...':'Saving...') : (fa?'ذخیره':'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}

function NewTransactionModal({ lang, inp, accounts, onClose }: { lang: string; inp: string; accounts: any[]; onClose: () => void }) {
  const fa = lang === 'fa';
  const createTxn = useCreateBankTransaction();
  const [form, setForm] = useState({ type: 'IN', accountId: '', amount: '', date: '', description: '', ref: '', category: 'Sales' });
  const [error, setError] = useState('');

  const handleSave = () => {
    if (!form.accountId) {
      setError(fa ? 'انتخاب حساب الزامی است' : 'Please select an account');
      return;
    }
    if (!form.amount || Number(form.amount) <= 0) {
      setError(fa ? 'مبلغ باید بزرگتر از صفر باشد' : 'Amount must be greater than zero');
      return;
    }
    if (!form.date) {
      setError(fa ? 'تاریخ الزامی است' : 'Date is required');
      return;
    }
    createTxn.mutate({
      accountId: form.accountId, type: form.type, amount: Number(form.amount),
      date: form.date, description: form.description, ref: form.ref || undefined, category: form.category,
    }, { onSuccess: onClose, onError: (e: any) => setError(e.message) });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-[hsl(var(--secondary))] rounded-2xl border border-[hsl(var(--border))] w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-bold text-lg">💸 {fa ? 'تراکنش جدید' : 'New Transaction'}</h2>
          <button onClick={onClose} className="text-xl text-[hsl(var(--muted-foreground))]">✕</button>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'نوع':'Type'}</label>
              <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))} className={inp}>
                <option value="IN">📥 {fa?'دریافت':'Income'}</option>
                <option value="OUT">📤 {fa?'پرداخت':'Expense'}</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'حساب *':'Account *'}</label>
              <select value={form.accountId} onChange={e => setForm(f => ({ ...f, accountId: e.target.value }))} className={inp}>
                <option value="">{fa?'انتخاب حساب':'Select account'}</option>
                {accounts.map(a => <option key={a.id} value={a.id}>{a.name || a.bankName}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'مبلغ *':'Amount *'}</label>
            <input type="number" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className={inp} />
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'تاریخ *':'Date *'}</label>
            <input value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className={inp} placeholder="2026-07-03" />
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'شرح':'Description'}</label>
            <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className={inp} />
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'شماره مرجع/چک':'Reference/Check No.'}</label>
            <input value={form.ref} onChange={e => setForm(f => ({ ...f, ref: e.target.value }))} className={inp} />
          </div>
          <div>
            <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'دسته‌بندی':'Category'}</label>
            <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className={inp}>
              {CATEGORY_OPTIONS.map(c => <option key={c.value} value={c.value}>{fa ? c.fa : c.en}</option>)}
            </select>
          </div>
        </div>
        {error && <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-500 mt-3">⚠️ {error}</div>}
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-lg border border-[hsl(var(--border))] text-sm">{fa?'انصراف':'Cancel'}</button>
          <button onClick={handleSave} disabled={createTxn.isPending} className="flex-1 px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-medium disabled:opacity-50">
            ✅ {createTxn.isPending ? (fa?'در حال ثبت...':'Saving...') : (fa?'ثبت تراکنش':'Save')}
          </button>
        </div>
      </div>
    </div>
  );
}
