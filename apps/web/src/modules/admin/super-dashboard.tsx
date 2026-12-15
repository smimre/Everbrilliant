'use client';
import { useState, useEffect } from 'react';
import { useLocaleStore } from '@/store/locale.store';
import { useUIStore } from '@/store';
import { api } from '@/lib/api-client';
import { authService } from '@/services/auth.service';

const ACTIVITY_ICON: Record<string, string> = { LOGIN: '🔑', LOGOUT: '🚪', CREATE: '➕', UPDATE: '✏️' };

const SHIPMENT_STATUS_META: Record<string, { label: string; labelEn: string; color: string }> = {
  booked:     { label: 'رزرو',          labelEn: 'Booked',     color: '#3b82f6' },
  picked_up:  { label: 'تحویل گرفته',   labelEn: 'Picked Up',  color: '#8b5cf6' },
  in_transit: { label: 'در راه',        labelEn: 'In Transit', color: '#f59e0b' },
  customs:    { label: 'گمرک',          labelEn: 'Customs',    color: '#06b6d4' },
  delivered:  { label: 'تحویل شده',     labelEn: 'Delivered',  color: '#10b981' },
  cancelled:  { label: 'لغو شده',       labelEn: 'Cancelled',  color: '#ef4444' },
};

const STATUS_COLORS: Record<string,string> = { pending:'#f59e0b', approved:'#3b82f6', delivered:'#10b981', cancelled:'#ef4444', paid:'#10b981' };

function fmtB(n: number) {
  if (n >= 1e9) return (n/1e9).toFixed(1) + 'B ﷼';
  if (n >= 1e6) return (n/1e6).toFixed(0) + 'M ﷼';
  return n.toLocaleString('fa-IR') + ' ﷼';
}

interface Overview {
  companies: { id: number; name: string; country: string; active: boolean; users: number; txCount: number; txValue: number }[];
  totals: { companiesCount: number; activeCompanies: number; totalUsers: number; totalTxs: number; pendingTxs: number; totalTrade: number; totalContracts: number; signedContracts: number };
  shipmentStatusCounts: { status: string; count: number }[];
  recentTransactions: { id: string; product: string; amount: number; status: string; buyer?: string; seller?: string }[];
}
const EMPTY_OVERVIEW: Overview = { companies: [], totals: { companiesCount: 0, activeCompanies: 0, totalUsers: 0, totalTxs: 0, pendingTxs: 0, totalTrade: 0, totalContracts: 0, signedContracts: 0 }, shipmentStatusCounts: [], recentTransactions: [] };

export function SuperDashboard() {
  const { lang } = useLocaleStore();
  const { toast } = useUIStore();
  const fa = lang === 'fa';
  const [overview, setOverview] = useState<Overview>(EMPTY_OVERVIEW);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [txFilter, setTxFilter]   = useState('');
  const [activity, setActivity]   = useState<any[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);

  const loadOverview = () => {
    setOverviewLoading(true);
    api.get<Overview>('/auth/platform/overview').then(setOverview).catch(() => {}).finally(() => setOverviewLoading(false));
  };

  useEffect(() => {
    loadOverview();
    api.get<any[]>('/auth/platform/audit-log', { limit: 7 }).then(setActivity).catch(() => {}).finally(() => setActivityLoading(false));
  }, []);

  const fmtAgo = (iso: string) => {
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return fa ? 'همین الان' : 'just now';
    if (mins < 60) return fa ? `${mins} دقیقه پیش` : `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return fa ? `${hrs} ساعت پیش` : `${hrs}h ago`;
    return new Date(iso).toLocaleDateString(fa ? 'fa-IR' : 'en-US');
  };

  const companies = overview.companies;
  const { totalTrade, totalTxs, pendingTxs, totalUsers, signedContracts, totalContracts } = overview.totals;
  const shipmentStatuses = overview.shipmentStatusCounts.map(s => ({ key: s.status, count: s.count, ...(SHIPMENT_STATUS_META[s.status] || { label: s.status, labelEn: s.status, color: '#64748b' }) }));
  const activeAccs    = companies.filter(c=>c.active).length;
  const totalShips    = shipmentStatuses.reduce((s,x)=>s+x.count,0);
  const activeShips   = shipmentStatuses.filter(s=>!['delivered','cancelled'].includes(s.key)).reduce((s,x)=>s+x.count,0);

  const topCompanies  = [...companies].sort((a,b)=>b.txValue-a.txValue).slice(0,5);
  const filteredTxs   = txFilter ? overview.recentTransactions.filter(r=>r.status===txFilter) : overview.recentTransactions;

  async function toggleCompany(id: number) {
    setTogglingId(id);
    try {
      await authService.togglePlatformCompany(id);
      loadOverview();
    } catch (e: any) {
      toast('error', e.message || (fa ? 'خطا' : 'Error'));
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">🛡️ {fa?'داشبورد مدیریت سیستم':'Super Admin Dashboard'}</h1>
        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">{fa?'نمای کلی کل سیستم — فقط برای سوپر ادمین':'Full system overview — Super Admin only'}</p>
      </div>

      {/* Hero KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[
          { ic:'🏢', label:fa?'شرکت‌های عضو':'Member Companies', val:companies.length, sub:activeAccs+(fa?' فعال':' active'),       color:'#3b82f6' },
          { ic:'📋', label:fa?'کل معاملات':'Total Transactions',  val:totalTxs,         sub:pendingTxs+(fa?' در انتظار':' pending'), color:'#8b5cf6' },
          { ic:'🚛', label:fa?'محموله فعال':'Active Shipments',   val:activeShips,      sub:totalShips+(fa?' کل':' total'),          color:'#06b6d4' },
          { ic:'💰', label:fa?'حجم کل معاملات':'Total Trade Vol', val:fmtB(totalTrade), sub:fa?'کل تراکنش‌ها':'all transactions',    color:'#10b981' },
          { ic:'📄', label:fa?'قراردادهای امضا':'Signed Contracts',val:signedContracts, sub:fa?`از ${totalContracts} قرارداد`:`of ${totalContracts} total`, color:'#10b981' },
          { ic:'👥', label:fa?'کل کاربران':'Total Users',         val:totalUsers, sub:fa?'در همه شرکت‌ها':'across all companies', color:'#f59e0b' },
        ].map((k,i) => (
          <div key={i} className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-4">
            <div className="text-2xl mb-2">{k.ic}</div>
            <div className="font-black text-lg" style={{color:k.color}}>{k.val}</div>
            <div className="text-xs text-[hsl(var(--muted-foreground))]">{k.label}</div>
            <div className="text-[10px] text-[hsl(var(--muted-foreground))] mt-0.5">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Top companies + Recent activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-4">
          <h2 className="font-semibold text-sm mb-3">🏆 {fa?'شرکت‌های پر معامله':'Top Companies'}</h2>
          <div className="space-y-2">
            {topCompanies.map((c,i) => (
              <div key={c.id} className="flex items-center gap-3 p-2 rounded-lg bg-[hsl(var(--muted)/0.3)]">
                <div className="w-6 h-6 rounded-full bg-[hsl(var(--primary))] text-white flex items-center justify-center text-xs font-bold shrink-0">{i+1}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{c.name}</div>
                  <div className="text-[10px] text-[hsl(var(--muted-foreground))]">{c.txCount} {fa?'معامله':'txns'} · {c.country}</div>
                </div>
                <div className="text-sm font-bold text-green-500 text-end">{fmtB(c.txValue)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-4">
          <h2 className="font-semibold text-sm mb-3">🕐 {fa?'آخرین رویدادها':'Recent Activity'}</h2>
          <div className="space-y-2">
            {activityLoading ? (
              <div className="text-xs text-[hsl(var(--muted-foreground))] py-4 text-center">{fa?'در حال بارگذاری…':'Loading…'}</div>
            ) : activity.length === 0 ? (
              <div className="text-xs text-[hsl(var(--muted-foreground))] py-4 text-center">{fa?'رویدادی ثبت نشده':'No activity yet'}</div>
            ) : activity.map((a,i) => (
              <div key={a.id ?? i} className="flex items-start gap-2 py-1.5 border-b border-[hsl(var(--border)/0.5)]">
                <span className="text-base shrink-0">{ACTIVITY_ICON[a.action] || '📌'}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">{a.description || a.module}{a.company?.name ? ` — ${a.company.name}` : ''}</div>
                  <div className="text-[10px] text-[hsl(var(--muted-foreground))]">{a.user?.name || (fa?'سیستم':'System')} · {fmtAgo(a.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Shipment status bar */}
      <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-4">
        <h2 className="font-semibold text-sm mb-3">🚛 {fa?'وضعیت محموله‌ها':'Shipment Status'}</h2>
        <div className="flex h-10 rounded-xl overflow-hidden gap-0.5 mb-3">
          {shipmentStatuses.map(s => {
            const pct = Math.round(s.count/totalShips*100);
            if (!pct) return null;
            return (
              <div key={s.key} title={`${fa?s.label:s.labelEn}: ${s.count}`}
                className="flex items-center justify-center text-white text-xs font-bold transition-all"
                style={{flex:pct, background:s.color, minWidth:pct>5?'auto':'4px'}}>
                {pct > 8 ? s.count : ''}
              </div>
            );
          })}
        </div>
        <div className="flex gap-3 flex-wrap">
          {shipmentStatuses.filter(s=>s.count>0).map(s => (
            <div key={s.key} className="flex items-center gap-1.5 text-xs">
              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{background:s.color}}/>
              <span className="text-[hsl(var(--muted-foreground))]">{fa?s.label:s.labelEn}:</span>
              <strong>{s.count}</strong>
            </div>
          ))}
        </div>
      </div>

      {/* Recent transactions */}
      <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-[hsl(var(--border))]">
          <h2 className="font-semibold text-sm">📋 {fa?'آخرین معاملات':'Recent Transactions'}</h2>
          <select value={txFilter} onChange={e=>setTxFilter(e.target.value)}
            className="text-xs border border-[hsl(var(--border))] bg-[hsl(var(--background))] rounded-lg px-2 py-1 outline-none">
            <option value="">{fa?'همه':'All'}</option>
            <option value="pending">{fa?'در انتظار':'Pending'}</option>
            <option value="approved">{fa?'تایید شده':'Approved'}</option>
            <option value="delivered">{fa?'تحویل شده':'Delivered'}</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[hsl(var(--muted)/0.5)]">
              <tr>
                {['ID', fa?'محصول':'Product', fa?'خریدار':'Buyer', fa?'فروشنده':'Seller', fa?'مبلغ':'Amount', fa?'وضعیت':'Status'].map(h=>(
                  <th key={h} className="text-start px-4 py-2.5 text-xs font-semibold text-[hsl(var(--muted-foreground))]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredTxs.map(r => (
                <tr key={r.id} className="border-t border-[hsl(var(--border))] hover:bg-[hsl(var(--muted)/0.2)]">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-[hsl(var(--primary))]">{r.id}</td>
                  <td className="px-4 py-3 font-semibold">{r.product}</td>
                  <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))]">{r.buyer}</td>
                  <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))]">{r.seller}</td>
                  <td className="px-4 py-3 font-bold text-xs">{fmtB(r.amount)}</td>
                  <td className="px-4 py-3">
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                      style={{background:(STATUS_COLORS[r.status]||'#64748b')+'20',color:STATUS_COLORS[r.status]||'#64748b'}}>
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Company management */}
      <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-[hsl(var(--border))]">
          <h2 className="font-semibold text-sm">🏢 {fa?'مدیریت شرکت‌ها':'Company Management'}</h2>
          <div className="flex gap-2 text-xs text-[hsl(var(--muted-foreground))]">
            <span>{companies.filter(c=>c.active).length} {fa?'فعال':'active'}</span>
            <span>/ {companies.length} {fa?'کل':'total'}</span>
          </div>
        </div>
        <div className="divide-y divide-[hsl(var(--border))]">
          {companies.map(c => (
            <div key={c.id} className="flex items-center gap-3 px-4 py-3">
              <div className="w-9 h-9 rounded-xl bg-[hsl(var(--primary)/0.1)] flex items-center justify-center text-base shrink-0">
                🏢
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">{c.name}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${c.active?'bg-green-500/10 text-green-500':'bg-gray-500/10 text-gray-400'}`}>
                    {c.active?(fa?'فعال':'Active'):(fa?'غیرفعال':'Inactive')}
                  </span>
                </div>
                <div className="text-xs text-[hsl(var(--muted-foreground))]">{c.country} · {c.users} {fa?'کاربر':'users'} · {c.txCount} {fa?'معامله':'txns'}</div>
              </div>
              <div className="text-end text-xs font-bold text-green-500">{fmtB(c.txValue)}</div>
              <div className="flex gap-1 shrink-0">
                <button disabled={togglingId===c.id} onClick={()=>toggleCompany(c.id)}
                  className={`text-xs px-2 py-1 rounded-lg border transition-colors disabled:opacity-50 ${c.active?'border-red-500/30 text-red-500 hover:bg-red-500/10':'border-green-500/30 text-green-500 hover:bg-green-500/10'}`}>
                  {togglingId===c.id ? '…' : c.active?(fa?'تعلیق':'Suspend'):(fa?'فعال':'Activate')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick actions */}
      <div>
        <h2 className="font-semibold text-sm mb-3">⚡ {fa?'اقدامات سریع':'Quick Actions'}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            { icon:'📊', label:fa?'گزارش سیستم':'System Report', color:'#3b82f6' },
            { icon:'💾', label:fa?'پشتیبان‌گیری':'Backup',        color:'#10b981' },
            { icon:'📋', label:fa?'لاگ سیستم':'System Logs',     color:'#06b6d4' },
            { icon:'⚙️', label:fa?'پیکربندی':'Config',           color:'#8b5cf6' },
            { icon:'📧', label:fa?'ارسال انبوه':'Mass Email',     color:'#f59e0b' },
            { icon:'🔄', label:fa?'پاک‌سازی کش':'Clear Cache',   color:'#ef4444' },
          ].map((a,i) => (
            <button key={i} onClick={()=>toast('info', a.label)}
              className="flex items-center gap-3 p-4 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] hover:bg-[hsl(var(--muted)/0.4)] transition-colors">
              <span className="text-2xl">{a.icon}</span>
              <span className="text-sm font-medium" style={{color:a.color}}>{a.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
