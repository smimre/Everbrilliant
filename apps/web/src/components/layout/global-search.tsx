'use client';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { useLocaleStore } from '@/store/locale.store';
import { api } from '@/lib/api-client';

interface SearchResults {
  requests: { id: string; product: string; status: string }[];
  contracts: { id: string; title: string; status: string }[];
  invoices: { id: string; status: string; total: string | number }[];
  tenders: { id: string; title: string; status: string }[];
  companies: { id: number; name: string; country: string }[];
}

const EMPTY: SearchResults = { requests: [], contracts: [], invoices: [], tenders: [], companies: [] };

export function GlobalSearch() {
  const { lang } = useLocaleStore();
  const fa = lang === 'fa';
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<SearchResults>(EMPTY);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) { setResults(EMPTY); return; }
    const t = setTimeout(() => {
      setLoading(true);
      api.get<SearchResults>('/dashboard/search', { q }).then(setResults).catch(() => {}).finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const total = results.requests.length + results.contracts.length + results.invoices.length + results.tenders.length + results.companies.length;

  const goTo = (href: string) => { setOpen(false); setQ(''); router.push(href); };

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(o => !o)}
        className="p-2 rounded-lg text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))] transition-colors"
        title={fa ? 'جستجو' : 'Search'}>
        <Search className="h-4 w-4" />
      </button>

      {open && (
        <div className="absolute end-0 mt-2 w-80 sm:w-96 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] shadow-xl z-50 overflow-hidden">
          <div className="flex items-center gap-2 p-3 border-b border-[hsl(var(--border))]">
            <Search className="h-4 w-4 text-[hsl(var(--muted-foreground))] shrink-0" />
            <input autoFocus value={q} onChange={e => setQ(e.target.value)}
              placeholder={fa ? 'جستجو در درخواست‌ها، قراردادها، فاکتورها، مزایده‌ها، شرکت‌ها...' : 'Search requests, contracts, invoices, tenders, companies...'}
              className="flex-1 bg-transparent text-sm outline-none" />
            {q && <button onClick={() => setQ('')}><X className="h-3.5 w-3.5 text-[hsl(var(--muted-foreground))]" /></button>}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <div className="p-4 text-center text-xs text-[hsl(var(--muted-foreground))]">{fa ? 'در حال جستجو…' : 'Searching…'}</div>
            ) : q.trim().length < 2 ? (
              <div className="p-4 text-center text-xs text-[hsl(var(--muted-foreground))]">{fa ? 'حداقل ۲ کاراکتر وارد کنید' : 'Type at least 2 characters'}</div>
            ) : total === 0 ? (
              <div className="p-4 text-center text-xs text-[hsl(var(--muted-foreground))]">{fa ? 'نتیجه‌ای یافت نشد' : 'No results found'}</div>
            ) : (
              <div className="divide-y divide-[hsl(var(--border))]">
                {results.requests.length > 0 && (
                  <Section title={fa ? '📋 درخواست‌ها' : '📋 Requests'}>
                    {results.requests.map(r => (
                      <Row key={r.id} onClick={() => goTo('/requests')} label={r.product} sub={r.status} />
                    ))}
                  </Section>
                )}
                {results.contracts.length > 0 && (
                  <Section title={fa ? '📄 قراردادها' : '📄 Contracts'}>
                    {results.contracts.map(c => (
                      <Row key={c.id} onClick={() => goTo('/contracts')} label={c.title} sub={c.status} />
                    ))}
                  </Section>
                )}
                {results.invoices.length > 0 && (
                  <Section title={fa ? '🧾 فاکتورها' : '🧾 Invoices'}>
                    {results.invoices.map(i => (
                      <Row key={i.id} onClick={() => goTo('/finance/invoices')} label={i.id} sub={i.status} />
                    ))}
                  </Section>
                )}
                {results.tenders.length > 0 && (
                  <Section title={fa ? '🏷️ مزایده‌ها' : '🏷️ Tenders'}>
                    {results.tenders.map(t => (
                      <Row key={t.id} onClick={() => goTo('/tenders')} label={t.title} sub={t.status} />
                    ))}
                  </Section>
                )}
                {results.companies.length > 0 && (
                  <Section title={fa ? '🏢 شرکت‌ها' : '🏢 Companies'}>
                    {results.companies.map(c => (
                      <Row key={c.id} onClick={() => goTo('/connections')} label={c.name} sub={c.country} />
                    ))}
                  </Section>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="px-3 pt-2 pb-1 text-[10px] font-semibold text-[hsl(var(--muted-foreground))] uppercase">{title}</div>
      {children}
    </div>
  );
}

function Row({ label, sub, onClick }: { label: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="w-full text-start px-3 py-2 text-sm hover:bg-[hsl(var(--muted)/0.5)] flex items-center justify-between gap-2">
      <span className="truncate">{label}</span>
      <span className="text-[10px] text-[hsl(var(--muted-foreground))] shrink-0">{sub}</span>
    </button>
  );
}
