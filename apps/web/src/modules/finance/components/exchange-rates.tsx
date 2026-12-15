'use client';
import { useState, useEffect } from 'react';
import { useLocaleStore } from '@/store/locale.store';
import { api } from '@/lib/api-client';

interface Rate {
  id: number;
  fromCurrency: string;
  toCurrency: string;
  rate: string | number;
  source: string | null;
  date: string;
}

const CURRENCIES = ['IRR', 'USD', 'EUR', 'AED', 'CNY', 'TRY'];

export function ExchangeRates() {
  const { lang } = useLocaleStore();
  const fa = lang === 'fa';
  const [latest, setLatest] = useState<Rate[]>([]);
  const [history, setHistory] = useState<Rate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ fromCurrency: 'USD', toCurrency: 'IRR', rate: '' });
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.get<Rate[]>('/finance/exchange-rates/latest'),
      api.get<{ data: Rate[] }>('/finance/exchange-rates', { limit: 50 }),
    ]).then(([l, h]) => { setLatest(l); setHistory(h.data); }).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);

  const addRate = async () => {
    if (!form.rate) return;
    setSaving(true);
    try {
      await api.post('/finance/exchange-rates', { ...form, rate: Number(form.rate) });
      setShowNew(false);
      setForm({ fromCurrency: 'USD', toCurrency: 'IRR', rate: '' });
      load();
    } finally { setSaving(false); }
  };

  const inp = "w-full px-3 py-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">💱 {fa ? 'نرخ ارز' : 'Exchange Rates'}</h1>
        <button onClick={() => setShowNew(true)} className="px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-medium">
          ➕ {fa ? 'ثبت نرخ' : 'Add Rate'}
        </button>
      </div>

      {loading ? (
        <div className="p-8 text-center text-[hsl(var(--muted-foreground))]">{fa?'در حال بارگذاری…':'Loading…'}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {latest.length === 0 && <div className="col-span-full text-center py-6 text-sm text-[hsl(var(--muted-foreground))]">{fa?'نرخی ثبت نشده':'No rates recorded yet'}</div>}
            {latest.map(r => (
              <div key={r.id} className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-4 text-center">
                <div className="text-xs text-[hsl(var(--muted-foreground))]">{r.fromCurrency} → {r.toCurrency}</div>
                <div className="text-lg font-bold text-[hsl(var(--primary))] mt-1">{Number(r.rate).toLocaleString(fa?'fa-IR':'en-US')}</div>
                <div className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1">{new Date(r.date).toLocaleDateString(fa?'fa-IR':'en-US')}</div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[hsl(var(--border))] overflow-hidden">
            <div className="p-4 border-b border-[hsl(var(--border))] bg-[hsl(var(--secondary))]">
              <h3 className="font-semibold text-sm">{fa?'تاریخچه':'History'}</h3>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-[hsl(var(--muted)/0.3)]">
                <tr>
                  {[fa?'جفت ارز':'Pair', fa?'نرخ':'Rate', fa?'منبع':'Source', fa?'تاریخ':'Date'].map(h => (
                    <th key={h} className="text-start px-4 py-2 text-xs font-semibold text-[hsl(var(--muted-foreground))]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map(r => (
                  <tr key={r.id} className="border-t border-[hsl(var(--border)/0.5)]">
                    <td className="px-4 py-2 font-medium">{r.fromCurrency} → {r.toCurrency}</td>
                    <td className="px-4 py-2">{Number(r.rate).toLocaleString(fa?'fa-IR':'en-US')}</td>
                    <td className="px-4 py-2 text-[hsl(var(--muted-foreground))]">{r.source || '—'}</td>
                    <td className="px-4 py-2 text-[hsl(var(--muted-foreground))]">{new Date(r.date).toLocaleDateString(fa?'fa-IR':'en-US')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-[hsl(var(--secondary))] rounded-2xl border border-[hsl(var(--border))] w-full max-w-md p-6 shadow-2xl">
            <h2 className="font-bold text-lg mb-4">➕ {fa?'ثبت نرخ ارز':'Add Exchange Rate'}</h2>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'از ارز':'From'}</label>
                <select value={form.fromCurrency} onChange={e => setForm(f => ({ ...f, fromCurrency: e.target.value }))} className={inp}>
                  {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select></div>
              <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'به ارز':'To'}</label>
                <select value={form.toCurrency} onChange={e => setForm(f => ({ ...f, toCurrency: e.target.value }))} className={inp}>
                  {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select></div>
            </div>
            <div className="mt-3"><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'نرخ':'Rate'}</label>
              <input type="number" value={form.rate} onChange={e => setForm(f => ({ ...f, rate: e.target.value }))} className={inp} /></div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowNew(false)} className="flex-1 px-4 py-2 rounded-lg border border-[hsl(var(--border))] text-sm">{fa?'انصراف':'Cancel'}</button>
              <button disabled={saving || !form.rate} onClick={addRate} className="flex-1 px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-medium disabled:opacity-50">
                {saving ? '…' : (fa?'ذخیره':'Save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
