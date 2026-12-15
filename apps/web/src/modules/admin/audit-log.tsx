'use client';
import { useState, useEffect } from 'react';
import { useLocaleStore } from '@/store/locale.store';
import { api } from '@/lib/api-client';

interface AuditEntry {
  id: number;
  action: 'LOGIN' | 'LOGOUT' | 'CREATE' | 'UPDATE' | string;
  module: string;
  description: string | null;
  createdAt: string;
  user?: { name: string } | null;
}

const ACTION_META: Record<string, { label: string; labelEn: string; icon: string; color: string }> = {
  LOGIN:  { label: 'ورود',  labelEn: 'Login',  icon: '🔑', color: '#10b981' },
  LOGOUT: { label: 'خروج',  labelEn: 'Logout', icon: '🚪', color: '#64748b' },
  CREATE: { label: 'ایجاد', labelEn: 'Create', icon: '➕', color: '#3b82f6' },
  UPDATE: { label: 'ویرایش', labelEn: 'Update', icon: '✏️', color: '#8b5cf6' },
};

const PAGE_SIZE = 10;

export function AuditLogPage() {
  const { lang } = useLocaleStore();
  const fa = lang === 'fa';
  const [search, setSearch] = useState('');
  const [filterAction, setFilterAction] = useState('');
  const [page, setPage] = useState(1);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get<{ data: AuditEntry[]; total: number }>('/auth/audit-log', {
      page, limit: PAGE_SIZE,
      ...(filterAction && { action: filterAction }),
      ...(search && { search }),
    }).then(r => { setLogs(r.data); setTotal(r.total); }).catch(() => {}).finally(() => setLoading(false));
  }, [page, filterAction, search]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const fmt = (d: string) => new Date(d).toLocaleString(fa ? 'fa-IR' : 'en-US', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">📋 {fa?'تاریخچه رویدادها':'Audit Log'}</h1>
        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">{fa?'تمام فعالیت‌های سیستم به صورت کامل ثبت می‌شود':'All system activities are fully recorded'}</p>
      </div>

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        <input value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}
          placeholder={fa?'🔍 جستجو...':'🔍 Search...'}
          className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] text-sm focus:outline-none"/>
        <select value={filterAction} onChange={e=>{setFilterAction(e.target.value);setPage(1);}}
          className="px-3 py-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] text-sm focus:outline-none">
          <option value="">{fa?'همه رویدادها':'All Events'}</option>
          {Object.entries(ACTION_META).map(([k,v])=>(<option key={k} value={k}>{fa?v.label:v.labelEn}</option>))}
        </select>
        <button onClick={()=>{ const data = JSON.stringify(logs,null,2); const b=new Blob([data],{type:'application/json'}); const u=URL.createObjectURL(b); const a=document.createElement('a'); a.href=u; a.download='audit-log.json'; a.click(); }}
          className="px-3 py-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] text-sm hover:bg-[hsl(var(--muted)/0.5)] transition-colors">
          📥 {fa?'خروجی':'Export'}
        </button>
      </div>

      {/* Log list */}
      <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] overflow-hidden">
        {loading ? (
          <div className="text-center py-12 text-[hsl(var(--muted-foreground))]">{fa?'در حال بارگذاری…':'Loading…'}</div>
        ) : logs.length === 0 ? (
          <div className="text-center py-12 text-[hsl(var(--muted-foreground))]">
            <div className="text-3xl mb-2">📋</div>
            <p className="text-sm">{fa?'رویدادی یافت نشد':'No events found'}</p>
          </div>
        ) : (
          <div className="divide-y divide-[hsl(var(--border))]">
            {logs.map(l => {
              const meta = ACTION_META[l.action] || { label: l.action, labelEn: l.action, icon: '📌', color: '#64748b' };
              return (
                <div key={l.id} className="flex gap-3 p-4 items-start hover:bg-[hsl(var(--muted)/0.3)] transition-colors">
                  <div className="w-9 h-9 rounded-full flex items-center justify-center text-base shrink-0"
                    style={{background:meta.color+'18', border:`1px solid ${meta.color}30`}}>
                    {meta.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-sm" style={{color:meta.color}}>
                        {fa ? meta.label : meta.labelEn} <span className="font-normal text-[hsl(var(--muted-foreground))]">· {l.module}</span>
                      </span>
                      <span className="text-[10px] text-[hsl(var(--muted-foreground))] shrink-0">{fmt(l.createdAt)}</span>
                    </div>
                    {l.description && <div className="text-sm text-[hsl(var(--muted-foreground))] mt-0.5">{l.description}</div>}
                    {l.user?.name && <div className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1">👤 {l.user.name}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-[hsl(var(--muted-foreground))]">
            {fa?`${total} رویداد — صفحه ${page} از ${totalPages}`:`${total} events — page ${page} of ${totalPages}`}
          </span>
          <div className="flex gap-2">
            <button disabled={page===1} onClick={()=>setPage(p=>p-1)}
              className="px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] disabled:opacity-40 hover:bg-[hsl(var(--muted)/0.5)]">
              {fa?'قبلی':'Prev'}
            </button>
            <button disabled={page===totalPages} onClick={()=>setPage(p=>p+1)}
              className="px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] disabled:opacity-40 hover:bg-[hsl(var(--muted)/0.5)]">
              {fa?'بعدی':'Next'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
