'use client';
import { useState, useEffect } from 'react';
import { useLocaleStore } from '@/store/locale.store';
import { api } from '@/lib/api-client';

interface BudgetLine {
  id: number;
  category: string;
  type: 'revenue' | 'expense';
  allocated: string | number;
  spent: string | number;
  remaining: string | number;
  month: number | null;
}
interface BudgetRecord {
  id: string;
  title: string;
  year: number;
  currency: string;
  total: string | number;
  spent: string | number;
  remaining: string | number;
  status: string;
  lines: BudgetLine[];
}

const num = (v: string | number) => Number(v);

export function Budget() {
  const { lang } = useLocaleStore();
  const fa = lang === 'fa';
  const [budgets, setBudgets] = useState<BudgetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [showNewBudget, setShowNewBudget] = useState(false);
  const [tab, setTab] = useState<'summary' | 'detail' | 'monthly'>('summary');
  const [saving, setSaving] = useState(false);
  const inp = "w-full px-3 py-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary)/0.3)]";

  const currentYear = new Date().getFullYear();
  const load = () => {
    setLoading(true);
    api.get<{ data: BudgetRecord[] }>('/finance/budgets', { year: currentYear }).then(r => setBudgets(r.data || [])).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const budget = budgets[0];
  const lines = budget?.lines || [];
  const revItems = lines.filter(l => l.type === 'revenue');
  const expItems = lines.filter(l => l.type === 'expense');
  const totalBudgetRev = revItems.reduce((s, i) => s + num(i.allocated), 0);
  const totalActualRev = revItems.reduce((s, i) => s + num(i.spent), 0);
  const totalBudgetExp = expItems.reduce((s, i) => s + num(i.allocated), 0);
  const totalActualExp = expItems.reduce((s, i) => s + num(i.spent), 0);
  const budgetedProfit = totalBudgetRev - totalBudgetExp;
  const actualProfit = totalActualRev - totalActualExp;

  const months = fa ? ['فر','ارد','خر','تیر','مر','شه','مه','آب','آذ','دی','به','اس'] : ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const monthlyCategories = Array.from(new Set(lines.filter(l => l.month).map(l => l.category)));

  const createBudget = async (title: string) => {
    setSaving(true);
    try {
      await api.post('/finance/budgets', { title, year: currentYear, lines: [] });
      setShowNewBudget(false);
      load();
    } finally { setSaving(false); }
  };

  const addLine = async (form: { category: string; type: 'revenue' | 'expense'; allocated: number; month: string }) => {
    if (!budget) return;
    setSaving(true);
    try {
      await api.post(`/finance/budgets/${budget.id}/lines`, {
        category: form.category, type: form.type, allocated: form.allocated,
        month: form.month ? Number(form.month) : undefined,
      });
      setShowNew(false);
      load();
    } finally { setSaving(false); }
  };

  if (loading) return <div className="p-8 text-center text-[hsl(var(--muted-foreground))]">{fa?'در حال بارگذاری…':'Loading…'}</div>;

  if (!budget) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold">🎯 {fa ? 'بودجه‌بندی' : 'Budget'}</h1>
        <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-8 text-center">
          <p className="text-sm text-[hsl(var(--muted-foreground))] mb-4">{fa?`هنوز بودجه‌ای برای سال ${currentYear} ثبت نشده.`:`No budget set up for ${currentYear} yet.`}</p>
          <button onClick={() => setShowNewBudget(true)} className="px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-medium">
            ➕ {fa?'ایجاد بودجه':'Create Budget'}
          </button>
        </div>
        {showNewBudget && (
          <NewBudgetModal fa={fa} saving={saving} onClose={() => setShowNewBudget(false)} onSave={createBudget} />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">🎯 {fa ? 'بودجه‌بندی' : 'Budget'} — {budget.title} ({budget.year})</h1>
        <button onClick={() => setShowNew(true)} className="px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-medium">
          ➕ {fa ? 'آیتم بودجه' : 'Add Item'}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { icon: '📈', label: fa?'بودجه درآمد':'Budget Revenue', budget: totalBudgetRev, actual: totalActualRev, color: '#10b981' },
          { icon: '📉', label: fa?'بودجه هزینه':'Budget Expense', budget: totalBudgetExp, actual: totalActualExp, color: '#ef4444' },
          { icon: '💰', label: fa?'سود بودجه شده':'Budgeted Profit', budget: budgetedProfit, actual: actualProfit, color: '#3b82f6' },
          { icon: '📊', label: fa?'اجرای بودجه':'Budget Execution', budget: 100, actual: totalBudgetExp ? Math.round(totalActualExp / totalBudgetExp * 100) : 0, color: '#8b5cf6', isPct: true },
        ].map((s, i) => {
          const pct = s.isPct ? s.actual : (s.budget ? Math.round(s.actual / s.budget * 100) : 0);
          const over = pct > 100;
          return (
            <div key={i} className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-4">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xl">{s.icon}</span>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">{s.label}</span>
              </div>
              <div className="text-lg font-bold" style={{ color: s.color }}>
                {s.isPct ? pct + '%' : (s.actual / 1_000_000).toFixed(0) + 'M'}
              </div>
              <div className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                {fa ? 'بودجه: ' : 'Budget: '}{s.isPct ? '100%' : (s.budget / 1_000_000).toFixed(0) + 'M'}
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-[hsl(var(--muted)/0.5)]">
                <div className="h-1.5 rounded-full transition-all" style={{ width: Math.min(pct, 100) + '%', background: over ? '#ef4444' : s.color }} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex gap-1 border-b border-[hsl(var(--border))]">
        {[
          { id: 'summary', label: fa?'خلاصه':'Summary' },
          { id: 'detail',  label: fa?'جزئیات':'Detail' },
          { id: 'monthly', label: fa?'ماهانه':'Monthly' },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id as any)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === t.id ? 'border-[hsl(var(--primary))] text-[hsl(var(--primary))]' : 'border-transparent text-[hsl(var(--muted-foreground))]'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'summary' && (
        <div className="space-y-4">
          {[
            { title: fa?'📈 درآمدها':'📈 Revenue', items: revItems, color: '#10b981' },
            { title: fa?'📉 هزینه‌ها':'📉 Expenses', items: expItems, color: '#ef4444' },
          ].map(group => (
            <div key={group.title} className="rounded-xl border border-[hsl(var(--border))] overflow-hidden">
              <div className="px-4 py-3 font-semibold text-sm" style={{ background: group.color + '10', color: group.color }}>{group.title}</div>
              {group.items.length === 0 && <div className="px-4 py-4 text-xs text-[hsl(var(--muted-foreground))]">{fa?'موردی ثبت نشده':'No items'}</div>}
              {group.items.map(item => {
                const allocated = num(item.allocated), spent = num(item.spent);
                const pct = allocated ? Math.round(spent / allocated * 100) : 0;
                const over = item.type === 'expense' && pct > 100;
                return (
                  <div key={item.id} className="px-4 py-3 border-t border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.3)]">
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="font-medium">{item.category}</span>
                      <div className="flex items-center gap-3 text-xs">
                        <span className="text-[hsl(var(--muted-foreground))]">{fa?'بودجه:':'Budget:'} {(allocated/1e6).toFixed(0)}M</span>
                        <span className="font-bold" style={{ color: over ? '#ef4444' : group.color }}>{fa?'واقعی:':'Actual:'} {(spent/1e6).toFixed(0)}M</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded-full ${over ? 'bg-red-100 text-red-600' : pct >= 90 ? 'bg-amber-100 text-amber-600' : 'bg-green-100 text-green-700'}`}>{pct}%</span>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-[hsl(var(--muted)/0.5)]">
                      <div className="h-1.5 rounded-full transition-all" style={{ width: Math.min(pct, 100) + '%', background: over ? '#ef4444' : group.color, opacity: 0.8 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {tab === 'detail' && (
        <div className="rounded-xl border border-[hsl(var(--border))] overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-[hsl(var(--muted)/0.5)]">
              <tr>
                {[fa?'ردیف':'Item', fa?'نوع':'Type', fa?'بودجه سالانه':'Annual Budget',
                  fa?'تحقق تاکنون':'YTD Actual', fa?'مانده':'Remaining', fa?'%':'%'].map(h => (
                  <th key={h} className="text-start px-4 py-3 text-xs font-semibold text-[hsl(var(--muted-foreground))]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map(item => {
                const allocated = num(item.allocated), spent = num(item.spent), remaining = num(item.remaining);
                const pct = allocated ? Math.round(spent / allocated * 100) : 0;
                const over = item.type === 'expense' && pct > 100;
                return (
                  <tr key={item.id} className="border-t border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.3)]">
                    <td className="px-4 py-3 font-medium">{item.category}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${item.type === 'revenue' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                        {item.type === 'revenue' ? (fa?'درآمد':'Revenue') : (fa?'هزینه':'Expense')}
                      </span>
                    </td>
                    <td className="px-4 py-3">{allocated.toLocaleString(fa?'fa-IR':'en-US')}</td>
                    <td className="px-4 py-3 font-medium">{spent.toLocaleString(fa?'fa-IR':'en-US')}</td>
                    <td className={`px-4 py-3 font-medium ${remaining < 0 ? 'text-red-500' : 'text-green-600'}`}>
                      {remaining.toLocaleString(fa?'fa-IR':'en-US')}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${over ? 'bg-red-100 text-red-600' : pct >= 90 ? 'bg-amber-100 text-amber-600' : 'bg-green-100 text-green-700'}`}>
                        {pct}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'monthly' && (
        monthlyCategories.length === 0 ? (
          <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-8 text-center text-sm text-[hsl(var(--muted-foreground))]">
            {fa?'هنوز هیچ آیتمی با تفکیک ماهانه ثبت نشده — هنگام ساخت بودجه، ماه هر ردیف را مشخص کنید.':'No line items have a month set yet — specify a month per line when creating the budget to see a monthly breakdown.'}
          </div>
        ) : (
          <div className="rounded-xl border border-[hsl(var(--border))] overflow-x-auto">
            <table className="w-full text-xs min-w-[800px]">
              <thead className="bg-[hsl(var(--muted)/0.5)]">
                <tr>
                  <th className="text-start px-4 py-3 font-semibold sticky left-0 bg-[hsl(var(--muted)/0.5)]">{fa?'ردیف':'Item'}</th>
                  {months.map(m => <th key={m} className="px-3 py-3 font-semibold text-center min-w-[60px]">{m}</th>)}
                  <th className="px-4 py-3 font-semibold text-center">{fa?'جمع':'Total'}</th>
                </tr>
              </thead>
              <tbody>
                {monthlyCategories.map(cat => {
                  const catLines = lines.filter(l => l.category === cat && l.month);
                  const byMonth = Array.from({ length: 12 }, (_, i) => catLines.find(l => l.month === i + 1));
                  const total = catLines.reduce((s, l) => s + num(l.allocated), 0);
                  return (
                    <tr key={cat} className="border-t border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.3)]">
                      <td className="px-4 py-2.5 font-medium sticky left-0 bg-[hsl(var(--secondary))]">{cat}</td>
                      {byMonth.map((l, i) => (
                        <td key={i} className="px-3 py-2.5 text-center">{l ? (num(l.allocated) / 1_000_000).toFixed(0) + 'M' : '—'}</td>
                      ))}
                      <td className="px-4 py-2.5 text-center font-bold">{(total / 1_000_000).toFixed(0)}M</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {showNew && <NewLineModal fa={fa} saving={saving} onClose={() => setShowNew(false)} onSave={addLine} />}
    </div>
  );
}

function NewLineModal({ fa, saving, onClose, onSave }: { fa: boolean; saving: boolean; onClose: () => void; onSave: (f: { category: string; type: 'revenue' | 'expense'; allocated: number; month: string }) => void }) {
  const [form, setForm] = useState({ category: '', type: 'expense' as 'revenue' | 'expense', allocated: '', month: '' });
  const inp = "w-full px-3 py-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--primary)/0.3)]";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-[hsl(var(--secondary))] rounded-2xl border border-[hsl(var(--border))] w-full max-w-md p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-bold text-lg">➕ {fa?'آیتم بودجه جدید':'New Budget Item'}</h2>
          <button onClick={onClose} className="text-xl text-[hsl(var(--muted-foreground))]">✕</button>
        </div>
        <div className="space-y-3">
          <div><label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'عنوان *':'Category *'}</label>
            <input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className={inp} /></div>
          <div><label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'نوع':'Type'}</label>
            <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as any }))} className={inp}>
              <option value="revenue">{fa?'درآمد':'Revenue'}</option><option value="expense">{fa?'هزینه':'Expense'}</option>
            </select></div>
          <div><label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'مبلغ بودجه (ریال)':'Budget Amount (IRR)'}</label>
            <input type="number" value={form.allocated} onChange={e => setForm(f => ({ ...f, allocated: e.target.value }))} className={inp} /></div>
          <div><label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'ماه (اختیاری — برای تفکیک ماهانه)':'Month (optional — for monthly breakdown)'}</label>
            <select value={form.month} onChange={e => setForm(f => ({ ...f, month: e.target.value }))} className={inp}>
              <option value="">{fa?'کل سال':'Whole year'}</option>
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select></div>
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-lg border border-[hsl(var(--border))] text-sm">{fa?'انصراف':'Cancel'}</button>
          <button disabled={saving || !form.category || !form.allocated} onClick={() => onSave({ ...form, allocated: Number(form.allocated) })}
            className="flex-1 px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-medium disabled:opacity-50">
            {saving ? '…' : `✅ ${fa?'ذخیره':'Save'}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function NewBudgetModal({ fa, saving, onClose, onSave }: { fa: boolean; saving: boolean; onClose: () => void; onSave: (title: string) => void }) {
  const [title, setTitle] = useState('');
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-[hsl(var(--secondary))] rounded-2xl border border-[hsl(var(--border))] w-full max-w-md p-6 shadow-2xl">
        <h2 className="font-bold text-lg mb-4">➕ {fa?'ایجاد بودجه':'Create Budget'}</h2>
        <label className="text-xs font-medium text-[hsl(var(--muted-foreground))] mb-1 block">{fa?'عنوان *':'Title *'}</label>
        <input value={title} onChange={e => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none" />
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-lg border border-[hsl(var(--border))] text-sm">{fa?'انصراف':'Cancel'}</button>
          <button disabled={saving || !title} onClick={() => onSave(title)} className="flex-1 px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-medium disabled:opacity-50">
            {saving ? (fa?'در حال ایجاد…':'Creating…') : (fa?'ایجاد':'Create')}
          </button>
        </div>
      </div>
    </div>
  );
}
