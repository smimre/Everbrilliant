'use client';
export const dynamic = 'force-dynamic';
import { useState, useRef, useEffect } from 'react';
import { useLocaleStore } from '@/store/locale.store';
import { useAuthStore } from '@/store/auth.store';
import { useUIStore } from '@/store/ui.store';
import { authService } from '@/services/auth.service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CountrySelector } from '@/components/ui/country-selector';
import { Settings, User, Bell, Palette, Shield, Globe, Users, Building2, Key, UserCog, Plus, Trash2, Check, X, BookOpen, Cpu, FileText, CreditCard, ImagePlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { AuditLogPage } from '@/modules/admin/audit-log';
import { ApiKeysPage }  from '@/modules/admin/api-keys';
import { SuperDashboard } from '@/modules/admin/super-dashboard';
import { LetterheadPage } from '@/modules/trading/components/letterhead';
import { PricingPlansPage } from '@/modules/saas/billing/pricing-plans';

type SettingsTab = 'profile'|'appearance'|'notifications'|'security'|'language'|'users'|'company'|'roles'|'admin'|'audit-log'|'api-keys'|'super-admin'|'letterhead'|'pricing';

// Real system roles (matches the `roles` table — company_admin/owner/finance/purchase/sales/logistics_mgr/viewer;
// sys_admin is platform-wide and not assignable to company staff from here).
const REAL_ROLES: Record<string,{labelFa:string;labelEn:string;color:string}> = {
  company_admin: {labelFa:'ادمین شرکت',       labelEn:'Company Admin',    color:'#f59e0b'},
  owner:         {labelFa:'مدیرعامل',          labelEn:'Owner',            color:'#ef4444'},
  finance:       {labelFa:'مدیر مالی',         labelEn:'Finance',          color:'#3b82f6'},
  purchase:      {labelFa:'کارشناس خرید',      labelEn:'Buyer',            color:'#10b981'},
  sales:         {labelFa:'کارشناس فروش',      labelEn:'Sales',            color:'#06b6d4'},
  logistics_mgr: {labelFa:'مدیر حمل‌ونقل',     labelEn:'Logistics Manager',color:'#8b5cf6'},
  viewer:        {labelFa:'ناظر',              labelEn:'Viewer',           color:'#6b7280'},
};
function Avatar({name, color='#3b82f6'}: {name:string;color?:string}) {
  return (
    <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0" style={{background:color}}>
      {name?.[0]?.toUpperCase()||'U'}
    </div>
  );
}

function UserRow({u,fa,isSelf,onToggle,onDelete}: {u:any;fa:boolean;isSelf:boolean;onToggle:()=>void;onDelete:()=>void}) {
  const roleName = u.role?.name;
  const role = REAL_ROLES[roleName];
  const roleLabel = fa ? (u.role?.labelFa || role?.labelFa) : (role?.labelEn || u.role?.label);
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]">
      <Avatar name={u.name} color={role?.color}/>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-sm">{u.name}</span>
          {u.isCompanyAdmin && <span className="text-[10px] bg-amber-500/20 text-amber-500 px-1.5 py-0.5 rounded-full">{fa?'ادمین':'Admin'}</span>}
          {roleLabel && <span className="text-[10px] px-1.5 py-0.5 rounded-full font-medium" style={{background:(role?.color||'#6b7280')+'22',color:role?.color||'#6b7280'}}>{roleLabel}</span>}
        </div>
        <div className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">{u.jobTitle}{u.department?' | '+u.department:''} | {u.phone}</div>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <span className={'text-[10px] px-1.5 py-0.5 rounded-full '+(u.isActive?'bg-green-500/10 text-green-500':'bg-gray-500/10 text-gray-400')}>
          {u.isActive?(fa?'فعال':'Active'):(fa?'غیرفعال':'Inactive')}
        </span>
        {!isSelf && <>
          <button onClick={onToggle} className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted)/0.5)]">
            {u.isActive ? <X className="w-3.5 h-3.5"/> : <Check className="w-3.5 h-3.5"/>}
          </button>
          <button onClick={onDelete} className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-400"><Trash2 className="w-3.5 h-3.5"/></button>
        </>}
      </div>
    </div>
  );
}

function AddUserModal({fa,saving,onClose,onSave}: {fa:boolean;saving:boolean;onClose:()=>void;onSave:(u:{name:string;phone:string;title:string;department:string;role:string})=>void}) {
  const { toast } = useUIStore();
  const [form,setForm] = useState({name:'',phone:'',title:'',department:'',role:'viewer'});
  const set = (k:string) => (e:any) => setForm(f=>({...f,[k]:e.target.value}));
  const role = REAL_ROLES[form.role];
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-[hsl(var(--background))] rounded-2xl p-6 w-full max-w-lg border border-[hsl(var(--border))] max-h-[90vh] overflow-y-auto">
        <h3 className="font-bold text-lg mb-4">{fa?'کاربر جدید':'New User'}</h3>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'نام':'Name'} *</label>
              <input value={form.name} onChange={set('name')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none"/></div>
            <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'موبایل / نام کاربری':'Phone / Username'} *</label>
              <input value={form.phone} onChange={set('phone')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none"/></div>
            <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'عنوان شغلی':'Title'}</label>
              <input value={form.title} onChange={set('title')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none"/></div>
            <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'دپارتمان':'Dept'}</label>
              <input value={form.department} onChange={set('department')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none"/></div>
          </div>
          <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'نقش':'Role'}</label>
            <select value={form.role} onChange={set('role')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none">
              {Object.entries(REAL_ROLES).map(([k,v])=><option key={k} value={k}>{fa?v.labelFa:v.labelEn}</option>)}
            </select></div>
          {role && <p className="text-xs text-[hsl(var(--muted-foreground))]">{fa?'دسترسی‌های این کاربر بر اساس نقش انتخابی تعیین می‌شود.':"This user's permissions are determined by the selected role."}</p>}
        </div>
        <div className="flex gap-2 mt-4 justify-end">
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-[hsl(var(--border))] text-sm">{fa?'انصراف':'Cancel'}</button>
          <button disabled={saving} onClick={()=>{
            if(!form.name||!form.phone){toast('error', fa?'فیلدهای الزامی':'Required');return;}
            onSave(form);
          }} className="px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-bold disabled:opacity-50">{saving?(fa?'در حال ثبت…':'Adding…'):(fa?'ثبت کاربر':'Add')}</button>
        </div>
      </div>
    </div>
  );
}

function AddCompanyModal({fa,saving,onClose,onSave}: {fa:boolean;saving:boolean;onClose:()=>void;onSave:(c:{name:string;phone:string;country:string;adminName:string;adminPhone:string})=>void}) {
  const { toast } = useUIStore();
  const [form,setForm] = useState({name:'',phone:'',country:'Iran',adminName:'',adminPhone:''});
  const set = (k:string) => (e:any) => setForm(f=>({...f,[k]:e.target.value}));
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-[hsl(var(--background))] rounded-2xl p-6 w-full max-w-lg border border-[hsl(var(--border))]">
        <h3 className="font-bold text-lg mb-4">{fa?'ایجاد شرکت جدید':'New Company'}</h3>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'نام شرکت':'Name'} *</label>
              <input value={form.name} onChange={set('name')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none"/></div>
            <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'تلفن':'Phone'}</label>
              <input value={form.phone} onChange={set('phone')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none"/></div>
            <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'کشور':'Country'}</label>
              <select value={form.country} onChange={set('country')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none">
                {['Iran','UAE','Turkey','China','India','Germany'].map(c=><option key={c}>{c}</option>)}</select></div>
          </div>
          <div className="border-t border-[hsl(var(--border))] pt-3">
            <p className="text-xs font-semibold mb-2">{fa?'ادمین شرکت':'Company Admin'}</p>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'نام ادمین':'Admin Name'} *</label>
                <input value={form.adminName} onChange={set('adminName')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none"/></div>
              <div><label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'موبایل ادمین':'Admin Phone'} *</label>
                <input value={form.adminPhone} onChange={set('adminPhone')} className="w-full bg-[hsl(var(--secondary))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none"/></div>
            </div>
          </div>
        </div>
        <div className="flex gap-2 mt-4 justify-end">
          <button onClick={onClose} className="px-4 py-2 rounded-lg border border-[hsl(var(--border))] text-sm">{fa?'انصراف':'Cancel'}</button>
          <button disabled={saving} onClick={()=>{
            if(!form.name||!form.adminName||!form.adminPhone){toast('error', fa?'فیلدهای الزامی':'Required');return;}
            onSave(form);
          }} className="px-4 py-2 rounded-lg bg-[hsl(var(--primary))] text-white text-sm font-bold disabled:opacity-50">{saving?(fa?'در حال ایجاد…':'Creating…'):(fa?'ایجاد شرکت':'Create')}</button>
        </div>
      </div>
    </div>
  );
}

function CompanyInfoTab({ fa }: { fa: boolean }) {
  const { toast } = useUIStore();
  const logoRef = useRef<HTMLInputElement>(null);
  const stampRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '', legalName: '', nationalId: '', economicCode: '',
    regNo: '', phone: '', email: '', address: '', city: '',
    province: '', postalCode: '', website: '', country: 'IR',
    logo: '', stamp: '',
  });

  useEffect(() => {
    authService.getCompany().then(c => {
      setForm(f => ({
        ...f,
        name:         c.name         ?? '',
        legalName:    c.legalName    ?? c.legal_name   ?? '',
        nationalId:   c.nationalId   ?? c.national_id  ?? '',
        economicCode: c.economicCode ?? c.economic_code ?? '',
        regNo:        c.regNo        ?? c.reg_no       ?? '',
        phone:        c.phone        ?? '',
        email:        c.email        ?? '',
        address:      c.address      ?? '',
        city:         c.city         ?? '',
        province:     c.province     ?? '',
        postalCode:   c.postalCode   ?? c.postal_code  ?? '',
        website:      c.website      ?? '',
        country:      c.country      ?? 'IR',
        logo:         c.logo         ?? '',
      }));
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const handleImg = (key: 'logo' | 'stamp') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setForm(f => ({ ...f, [key]: reader.result as string }));
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Strip empty strings so optional-validated fields (email, etc.) are omitted
      const payload = Object.fromEntries(
        Object.entries(form).filter(([, v]) => v !== '')
      );
      await authService.updateCompany(payload);
      toast('success', fa ? 'اطلاعات شرکت ذخیره شد' : 'Company info saved');
    } catch {
      toast('error', fa ? 'خطا در ذخیره‌سازی' : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-[hsl(var(--muted-foreground))]">Loading…</div>;

  return (
    <div className="space-y-4">
      <h2 className="font-semibold text-lg">{fa?'اطلاعات شرکت':'Company Info'}</h2>

      {/* Logo & Stamp row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'لوگوی شرکت':'Company Logo'}</label>
          <div onClick={() => logoRef.current?.click()}
            className="border-2 border-dashed border-[hsl(var(--border))] rounded-xl p-4 text-center cursor-pointer hover:border-[hsl(var(--primary)/0.5)] transition-colors">
            {form.logo ? (
              <img src={form.logo} alt="logo" className="h-14 object-contain mx-auto rounded-lg"/>
            ) : (
              <div className="py-3 flex flex-col items-center gap-2">
                <ImagePlus className="w-8 h-8 text-[hsl(var(--muted-foreground))]"/>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">{fa?'آپلود لوگو':'Upload logo'}</span>
              </div>
            )}
            <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={handleImg('logo')}/>
          </div>
        </div>
        <div>
          <label className="text-xs text-[hsl(var(--muted-foreground))] block mb-1">{fa?'مهر / تمبر':'Company Stamp'}</label>
          <div onClick={() => stampRef.current?.click()}
            className="border-2 border-dashed border-[hsl(var(--border))] rounded-xl p-4 text-center cursor-pointer hover:border-[hsl(var(--primary)/0.5)] transition-colors">
            {form.stamp ? (
              <img src={form.stamp} alt="stamp" className="h-14 object-contain mx-auto rounded-lg"/>
            ) : (
              <div className="py-3 flex flex-col items-center gap-2">
                <ImagePlus className="w-8 h-8 text-[hsl(var(--muted-foreground))]"/>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">{fa?'آپلود مهر (PNG شفاف)':'Upload stamp (PNG transparent)'}</span>
              </div>
            )}
            <input ref={stampRef} type="file" accept="image/*" className="hidden" onChange={handleImg('stamp')}/>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Input id="ci-name"         label={fa?'نام شرکت':'Company Name'}   value={form.name}         onChange={set('name')}/>
        <Input id="ci-nationalId"   label={fa?'شناسه ملی':'National ID'}   value={form.nationalId}   onChange={set('nationalId')}/>
        <Input id="ci-economicCode" label={fa?'کد اقتصادی':'Economic Code'} value={form.economicCode} onChange={set('economicCode')}/>
        <Input id="ci-regNo"        label={fa?'شماره ثبت':'Reg No'}        value={form.regNo}        onChange={set('regNo')}/>
        <Input id="ci-phone"        label={fa?'تلفن':'Phone'}              value={form.phone}        onChange={set('phone')}/>
        <Input id="ci-email"        label={fa?'ایمیل':'Email'} type="email" value={form.email}        onChange={set('email')}/>
      </div>

      <CountrySelector label={fa?'کشور':'Country'} value={form.country} onChange={v => setForm(f => ({ ...f, country: v }))}/>

      <Input id="ci-address" label={fa?'آدرس':'Address'} value={form.address} onChange={set('address')}/>

      <div className="flex items-center gap-3">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (fa?'در حال ذخیره…':'Saving…') : (fa?'ذخیره':'Save')}
        </Button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { lang, setLocale } = useLocaleStore();
  const { user, setAuth } = useAuthStore();
  const { theme, setTheme, toast } = useUIStore();
  const router = useRouter();
  const fa = lang === 'fa';
  const [tab, setTab] = useState<SettingsTab>('profile');
  const isSysAdmin = (typeof user?.role === 'string' ? user.role : (user?.role as any)?.name) === 'sys_admin';

  const [users, setUsers] = useState<any[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [addingUser, setAddingUser] = useState(false);
  const [companies, setCompanies] = useState<any[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [addingCompany, setAddingCompany] = useState(false);
  const [showAddUser, setShowAddUser] = useState(false);
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [userFilter, setUserFilter] = useState('');

  const loadUsers = () => {
    setUsersLoading(true);
    authService.getCompanyUsers().then(setUsers).catch(() => {}).finally(() => setUsersLoading(false));
  };
  useEffect(() => { loadUsers(); }, []);

  useEffect(() => {
    if (!isSysAdmin) { setCompaniesLoading(false); return; }
    setCompaniesLoading(true);
    authService.listPlatformCompanies().then(setCompanies).catch(() => {}).finally(() => setCompaniesLoading(false));
  }, [isSysAdmin]);

  const handleAddUser = async (form: {name:string;phone:string;title:string;department:string;role:string}) => {
    setAddingUser(true);
    try {
      const created = await authService.createCompanyUser({ name: form.name, phone: form.phone, title: form.title, department: form.department, role: form.role });
      setShowAddUser(false);
      loadUsers();
      window.alert((fa ? `کاربر ساخته شد.\nنام کاربری: ${created.phone}\nرمز عبور موقت: ${created.tempPassword}\nلطفاً این رمز را همین الان ذخیره کنید.` : `User created.\nUsername: ${created.phone}\nTemporary password: ${created.tempPassword}\nSave this now — it won't be shown again.`));
    } catch (err: any) {
      toast('error', err.message || (fa ? 'خطا در ایجاد کاربر' : 'Failed to create user'));
    } finally {
      setAddingUser(false);
    }
  };

  const handleToggleUser = async (id: number) => {
    try {
      await authService.toggleCompanyUser(id);
      loadUsers();
    } catch (err: any) {
      toast('error', err.message || (fa ? 'خطا' : 'Failed'));
    }
  };

  const handleDeleteUser = async (id: number) => {
    if (!confirm(fa ? 'حذف شود؟' : 'Delete?')) return;
    try {
      const res = await authService.deleteCompanyUser(id);
      loadUsers();
      if (res?.deactivated) toast('info', fa ? 'این کاربر در جاهای دیگر استفاده شده، به‌جای حذف غیرفعال شد' : 'User is referenced elsewhere — deactivated instead of deleted');
      else toast('success', fa ? 'کاربر حذف شد' : 'User deleted');
    } catch (err: any) {
      toast('error', err.message || (fa ? 'خطا' : 'Failed'));
    }
  };

  const handleAddCompany = async (form: {name:string;phone:string;country:string;adminName:string;adminPhone:string}) => {
    setAddingCompany(true);
    try {
      const created = await authService.createPlatformCompany(form);
      setShowAddCompany(false);
      authService.listPlatformCompanies().then(setCompanies).catch(() => {});
      window.alert((fa ? `شرکت ساخته شد.\nادمین: ${created.admin.phone}\nرمز عبور موقت: ${created.admin.tempPassword}\nلطفاً این رمز را همین الان ذخیره کنید.` : `Company created.\nAdmin username: ${created.admin.phone}\nTemporary password: ${created.admin.tempPassword}\nSave this now — it won't be shown again.`));
    } catch (err: any) {
      toast('error', err.message || (fa ? 'خطا در ایجاد شرکت' : 'Failed to create company'));
    } finally {
      setAddingCompany(false);
    }
  };

  const handleToggleCompany = async (id: number) => {
    try {
      await authService.togglePlatformCompany(id);
      authService.listPlatformCompanies().then(setCompanies).catch(() => {});
    } catch (err: any) {
      toast('error', err.message || (fa ? 'خطا' : 'Failed'));
    }
  };

  // Profile form state
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileEmail, setProfileEmail] = useState(user?.email || '');
  const [profileSaving, setProfileSaving] = useState(false);

  const handleProfileSave = async () => {
    setProfileSaving(true);
    try {
      const updated = await authService.updateProfile({ name: profileName, email: profileEmail });
      const currentUser = useAuthStore.getState().user;
      setAuth({ ...currentUser, ...updated } as any, useAuthStore.getState().accessToken!);
      toast('success', fa ? 'پروفایل ذخیره شد' : 'Profile saved');
    } catch (err: any) {
      toast('error', err.message || (fa ? 'خطا در ذخیره' : 'Save failed'));
    } finally {
      setProfileSaving(false);
    }
  };

  // Security form state
  const [secCurrent, setSecCurrent] = useState('');
  const [secNew, setSecNew]         = useState('');
  const [secConfirm, setSecConfirm] = useState('');
  const [secSaving, setSecSaving]   = useState(false);

  const handleChangePassword = async () => {
    if (secNew !== secConfirm) {
      toast('error', fa ? 'رمزهای جدید مطابقت ندارند' : 'New passwords do not match');
      return;
    }
    if (secNew.length < 6) {
      toast('error', fa ? 'رمز باید حداقل ۶ کاراکتر باشد' : 'Password must be at least 6 characters');
      return;
    }
    setSecSaving(true);
    try {
      await authService.changePassword({ currentPassword: secCurrent, newPassword: secNew });
      toast('success', fa ? 'رمز عبور تغییر کرد' : 'Password changed successfully');
      setSecCurrent(''); setSecNew(''); setSecConfirm('');
    } catch (err: any) {
      toast('error', err.message || (fa ? 'خطا در تغییر رمز' : 'Failed to change password'));
    } finally {
      setSecSaving(false);
    }
  };

  const tabs = [
    {id:'profile',      icon:<User className="h-4 w-4"/>,      fa:'پروفایل',           ar:'الملف الشخصي',      hi:'प्रोफाइल',         en:'Profile'},
    {id:'appearance',   icon:<Palette className="h-4 w-4"/>,   fa:'ظاهر',              ar:'المظهر',            hi:'रूप-रंग',          en:'Appearance'},
    {id:'language',     icon:<Globe className="h-4 w-4"/>,     fa:'زبان',              ar:'اللغة',             hi:'भाषा',             en:'Language'},
    {id:'security',     icon:<Shield className="h-4 w-4"/>,    fa:'امنیت',             ar:'الأمان',            hi:'सुरक्षा',          en:'Security'},
    {id:'notifications',icon:<Bell className="h-4 w-4"/>,      fa:'اعلان‌ها',          ar:'الإشعارات',         hi:'सूचनाएं',          en:'Notifications'},
    {id:'users',        icon:<Users className="h-4 w-4"/>,     fa:'کاربران شرکت',      ar:'مستخدمو الشركة',    hi:'कंपनी उपयोगकर्ता', en:'Company Users'},
    {id:'roles',        icon:<Key className="h-4 w-4"/>,       fa:'نقش‌ها',            ar:'الأدوار',           hi:'भूमिकाएं',         en:'Roles'},
    {id:'company',      icon:<Building2 className="h-4 w-4"/>, fa:'اطلاعات شرکت',     ar:'معلومات الشركة',    hi:'कंपनी जानकारी',    en:'Company Info'},
    {id:'admin',        icon:<UserCog className="h-4 w-4"/>,   fa:'مدیریت سیستم',     ar:'مشرف النظام',       hi:'सिस्टम एडमिन',     en:'System Admin'},
    {id:'audit-log',   icon:<BookOpen className="h-4 w-4"/>,  fa:'تاریخچه رویدادها',  ar:'سجل التدقيق',       hi:'ऑडिट लॉग',        en:'Audit Log'},
    {id:'api-keys',    icon:<Cpu className="h-4 w-4"/>,       fa:'API Keys',          ar:'مفاتيح API',        hi:'API कुंजियां',      en:'API Keys'},
    {id:'super-admin', icon:<Shield className="h-4 w-4"/>,    fa:'سوپر ادمین',        ar:'المشرف العام',      hi:'सुपर एडमिन',       en:'Super Admin'},
    {id:'letterhead',  icon:<FileText className="h-4 w-4"/>,  fa:'سربرگ دیجیتال',    ar:'الرأسية',           hi:'लेटरहेड',          en:'Letterhead'},
    {id:'pricing',     icon:<CreditCard className="h-4 w-4"/>,fa:'پلن اشتراک',        ar:'الاشتراك',          hi:'सदस्यता',          en:'Subscription'},
  ].filter(t => t.id !== 'admin' || isSysAdmin);

  const filteredUsers = users.filter(u => !userFilter || u.name.includes(userFilter) || u.phone.includes(userFilter));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <Settings className="h-6 w-6 text-[hsl(var(--primary))]"/>
        {lang === 'fa' ? 'تنظیمات' : lang === 'ar' ? 'الإعدادات' : lang === 'hi' ? 'सेटिंग्स' : 'Settings'}
      </h1>
      <div className="flex gap-6 flex-col lg:flex-row">
        <div className="w-full lg:w-52 shrink-0">
          <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0">
            {tabs.map(t => (
              <button key={t.id} onClick={() => setTab(t.id as SettingsTab)}
                className={cn('flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap',
                  tab===t.id ? 'bg-[hsl(var(--primary)/0.12)] text-[hsl(var(--primary))]' : 'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted)/0.5)]')}>
                {t.icon}{lang === 'fa' ? t.fa : lang === 'ar' ? t.ar : lang === 'hi' ? t.hi : t.en}
              </button>
            ))}
          </div>
        </div>
        <div className="flex-1 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--secondary))] p-6">

          {tab==='profile' && (
            <div className="space-y-4">
              <h2 className="font-semibold text-lg">{fa?'اطلاعات پروفایل':'Profile Info'}</h2>
              <div className="flex items-center gap-4 p-4 bg-[hsl(var(--background))] rounded-xl border border-[hsl(var(--border))]">
                <div className="w-16 h-16 rounded-full bg-[hsl(var(--primary)/0.15)] flex items-center justify-center text-2xl font-bold text-[hsl(var(--primary))]">
                  {user?.name?.[0] || 'S'}
                </div>
                <div>
                  <div className="font-bold text-lg">{user?.name || 'Super Admin'}</div>
                  <div className="text-sm text-[hsl(var(--muted-foreground))]">{user?.phone}</div>
                  <span className="text-xs mt-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-500 inline-block">{fa?'ادمین کل':'System Admin'}</span>
                </div>
              </div>
              <Input label={fa?'نام':'Name'} value={profileName} onChange={e=>setProfileName(e.target.value)}/>
              <Input label={fa?'موبایل':'Phone'} value={user?.phone||''} disabled/>
              <Input label={fa?'ایمیل':'Email'} type="email" placeholder="example@company.com" value={profileEmail} onChange={e=>setProfileEmail(e.target.value)}/>
              <Button onClick={handleProfileSave} loading={profileSaving}>{fa?'ذخیره':'Save'}</Button>
            </div>
          )}

          {tab==='appearance' && (
            <div className="space-y-4">
              <h2 className="font-semibold text-lg">{fa?'تنظیمات ظاهری':'Appearance'}</h2>
              <div className="grid grid-cols-2 gap-3">
                {(['light','dark'] as const).map(t => (
                  <button key={t} onClick={()=>setTheme(t)}
                    className={cn('p-6 rounded-xl border transition-all text-center',theme===t?'border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.08)]':'border-[hsl(var(--border))]')}>
                    <p className="text-3xl mb-2">{t==='dark'?'🌙':'☀️'}</p>
                    <p className="font-medium">{t==='dark'?(fa?'تیره':'Dark'):(fa?'روشن':'Light')}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab==='language' && (
            <div className="space-y-4">
              <h2 className="font-semibold text-lg">{fa?'تنظیمات زبان':'Language'}</h2>
              <div className="grid grid-cols-2 gap-3">
                {[{code:'fa',label:'فارسی',flag:'🇮🇷'},{code:'en',label:'English',flag:'🇬🇧'},{code:'ar',label:'العربية',flag:'🇸🇦'},{code:'hi',label:'हिन्दी',flag:'🇮🇳'}].map(l=>(
                  <button key={l.code} onClick={()=>setLocale(l.code as any)}
                    className={cn('flex items-center gap-3 p-4 rounded-xl border transition-all',lang===l.code?'border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.08)]':'border-[hsl(var(--border))]')}>
                    <span className="text-2xl">{l.flag}</span><span className="font-medium">{l.label}</span>
                    {lang===l.code && <Check className="w-4 h-4 text-[hsl(var(--primary))] ml-auto"/>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab==='security' && (
            <div className="space-y-4">
              <h2 className="font-semibold text-lg">{fa?'تنظیمات امنیتی':'Security'}</h2>
              <Input label={fa?'رمز فعلی':'Current Password'} type="password" value={secCurrent} onChange={e=>setSecCurrent(e.target.value)}/>
              <Input label={fa?'رمز جدید':'New Password'} type="password" value={secNew} onChange={e=>setSecNew(e.target.value)}/>
              <Input label={fa?'تکرار رمز':'Confirm'} type="password" value={secConfirm} onChange={e=>setSecConfirm(e.target.value)}/>
              <Button onClick={handleChangePassword} loading={secSaving}>{fa?'تغییر رمز':'Change Password'}</Button>
            </div>
          )}

          {tab==='notifications' && (
            <div className="space-y-6">
              <div className="space-y-2">
                <h2 className="font-semibold text-lg">{fa?'اعلان‌ها':'Notifications'}</h2>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">{fa?'انتخاب کنید کدام رویدادها اعلان ارسال کنند':'Choose which events trigger notifications'}</p>
              </div>
              {[{k:'req',l:fa?'درخواست جدید':'New Request'},{k:'quote',l:fa?'قیمت جدید':'New Quote'},{k:'pay',l:fa?'پرداخت':'Payment'},{k:'tender',l:fa?'مزایده':'Tender'}].map(n=>(
                <div key={n.k} className="flex items-center justify-between py-2 border-b border-[hsl(var(--border))] last:border-0">
                  <span className="text-sm">{n.l}</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" defaultChecked className="sr-only peer"/>
                    <div className="w-9 h-5 bg-[hsl(var(--muted))] rounded-full peer peer-checked:bg-[hsl(var(--primary))] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4"></div>
                  </label>
                </div>
              ))}

              <div className="pt-2 space-y-3">
                <h3 className="text-sm font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wide">{fa?'کانال ارسال':'Delivery Channels'}</h3>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">{fa?'شماره‌های ایرانی (+۹۸) از SMS کاوه‌نگار استفاده می‌کنند. شماره‌های بین‌المللی از WhatsApp.':'Iranian numbers (+98) use Kavenegar SMS. International numbers use WhatsApp.'}</p>
                {[
                  {k:'ch-sms',    icon:'📱', l:fa?'پیامک (کاوه‌نگار)':'SMS (Kavenegar)',     sub:fa?'شماره‌های ایرانی +۹۸':'Iranian numbers +98',      def:true},
                  {k:'ch-wa',     icon:'💬', l:fa?'واتساپ (بین‌الملل)':'WhatsApp (International)', sub:fa?'سایر کشورها: UAE، ترکیه، ...':'Other countries: UAE, Turkey, …', def:true},
                  {k:'ch-email',  icon:'✉️', l:fa?'ایمیل':'Email',                            sub:fa?'اعلان‌های مفصل':'Detailed notifications',          def:true},
                  {k:'ch-inapp',  icon:'🔔', l:fa?'داخل برنامه':'In-app',                    sub:fa?'نوتیفیکیشن داشبورد':'Dashboard bell',              def:true},
                ].map(ch=>(
                  <div key={ch.k} className="flex items-center justify-between p-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]">
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{ch.icon}</span>
                      <div>
                        <div className="text-sm font-medium">{ch.l}</div>
                        <div className="text-xs text-[hsl(var(--muted-foreground))]">{ch.sub}</div>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" defaultChecked={ch.def} className="sr-only peer"/>
                      <div className="w-9 h-5 bg-[hsl(var(--muted))] rounded-full peer peer-checked:bg-[hsl(var(--primary))] after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4"></div>
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab==='users' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="font-semibold text-lg">{fa?'کاربران شرکت':'Company Users'}</h2>
                <button onClick={()=>setShowAddUser(true)} className="flex items-center gap-1.5 px-3 py-2 bg-[hsl(var(--primary))] text-white rounded-lg text-sm font-bold">
                  <Plus className="w-4 h-4"/> {fa?'کاربر جدید':'New User'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-3">
                {[{l:fa?'کل':'Total',v:users.length,c:'#3b82f6'},{l:fa?'فعال':'Active',v:users.filter(u=>u.isActive).length,c:'#10b981'},{l:fa?'ادمین':'Admins',v:users.filter(u=>u.isCompanyAdmin).length,c:'#f59e0b'},{l:fa?'دپارتمان':'Depts',v:new Set(users.map(u=>u.department).filter(Boolean)).size,c:'#8b5cf6'}].map((s,i)=>(
                  <div key={i} className="bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl p-3 text-center">
                    <div className="text-xl font-bold" style={{color:s.c}}>{s.v}</div>
                    <div className="text-xs text-[hsl(var(--muted-foreground))]">{s.l}</div>
                  </div>
                ))}
              </div>
              <input value={userFilter} onChange={e=>setUserFilter(e.target.value)} placeholder={fa?'جستجو...':'Search...'}
                className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-lg px-3 py-2 text-sm outline-none"/>
              {usersLoading ? (
                <div className="p-8 text-center text-[hsl(var(--muted-foreground))]">{fa?'در حال بارگذاری…':'Loading…'}</div>
              ) : (
                <div className="space-y-2">
                  {filteredUsers.map(u=>(
                    <UserRow key={u.id} u={u} fa={fa} isSelf={u.id===user?.id}
                      onToggle={()=>handleToggleUser(u.id)}
                      onDelete={()=>handleDeleteUser(u.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab==='roles' && (
            <div className="space-y-4">
              <h2 className="font-semibold text-lg">{fa?'نقش‌ها و دسترسی‌ها':'Roles'}</h2>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">{fa?'نقش‌ها سیستمی هستند و دسترسی هر نقش توسط سرور تعیین می‌شود.':'Roles are system-defined; each role\'s permissions are enforced by the server.'}</p>
              <div className="space-y-3">
                {Object.entries(REAL_ROLES).map(([key,role])=>(
                  <div key={key} className="bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold px-2 py-0.5 rounded-full" style={{background:role.color+'22',color:role.color}}>{fa?role.labelFa:role.labelEn}</span>
                      <span className="text-xs text-[hsl(var(--muted-foreground))]">{users.filter(u=>u.role?.name===key).length} {fa?'کاربر':'users'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab==='company' && <CompanyInfoTab fa={fa}/>}

          {tab==='admin' && isSysAdmin && (
            <div className="space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="font-semibold text-lg">{fa?'مدیریت سیستم':'System Admin'}</h2>
                <button onClick={()=>setShowAddCompany(true)} className="flex items-center gap-1.5 px-3 py-2 bg-[hsl(var(--primary))] text-white rounded-lg text-sm font-bold">
                  <Plus className="w-4 h-4"/> {fa?'شرکت جدید':'New Company'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[{l:fa?'شرکت‌ها':'Companies',v:companies.length,c:'#3b82f6'},{l:fa?'فعال':'Active',v:companies.filter(c=>c.isActive).length,c:'#10b981'},{l:fa?'کاربران':'Users',v:companies.reduce((s,c)=>s+(c._count?.users||0),0),c:'#8b5cf6'},{l:fa?'کشورها':'Countries',v:new Set(companies.map(c=>c.country)).size,c:'#f59e0b'}].map((s,i)=>(
                  <div key={i} className="bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl p-4 text-center">
                    <div className="text-2xl font-bold" style={{color:s.c}}>{s.v}</div>
                    <div className="text-xs text-[hsl(var(--muted-foreground))]">{s.l}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-[hsl(var(--border))] overflow-hidden">
                <div className="p-4 border-b border-[hsl(var(--border))] bg-[hsl(var(--background))] flex items-center justify-between">
                  <h3 className="font-semibold text-sm">{fa?'لیست شرکت‌ها':'Companies'}</h3>
                </div>
                {companiesLoading ? (
                  <div className="p-8 text-center text-[hsl(var(--muted-foreground))]">{fa?'در حال بارگذاری…':'Loading…'}</div>
                ) : (
                <div className="divide-y divide-[hsl(var(--border))]">
                  {companies.map(c=>(
                    <div key={c.id} className="flex items-center gap-3 p-4">
                      <Avatar name={c.name} color="#3b82f6"/>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm">{c.name}</span>
                        </div>
                        <div className="text-xs text-[hsl(var(--muted-foreground))]">{c.country} | {c._count?.users||0} {fa?'کاربر':'users'}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={'text-[10px] px-1.5 py-0.5 rounded-full '+(c.isActive?'bg-green-500/10 text-green-500':'bg-red-500/10 text-red-400')}>
                          {c.isActive?(fa?'فعال':'Active'):(fa?'غیرفعال':'Inactive')}
                        </span>
                        <button onClick={()=>handleToggleCompany(c.id)} className="text-xs px-2 py-1 border border-[hsl(var(--border))] rounded-lg">{c.isActive?(fa?'تعلیق':'Suspend'):(fa?'فعال':'Activate')}</button>
                      </div>
                    </div>
                  ))}
                </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[{icon:'📊',l:fa?'گزارش سیستم':'Report',c:'#3b82f6'},{icon:'💾',l:fa?'بکاپ':'Backup',c:'#10b981'},{icon:'📋',l:fa?'لاگ سیستم':'Logs',c:'#06b6d4'},{icon:'⚙️',l:fa?'تنظیمات':'Config',c:'#8b5cf6'},{icon:'📧',l:fa?'ارسال انبوه':'Mass Email',c:'#f59e0b'},{icon:'🔄',l:fa?'ریست کش':'Clear Cache',c:'#ef4444'}].map((a,i)=>(
                  <button key={i} className="flex items-center gap-3 p-4 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] hover:bg-[hsl(var(--secondary))] transition-colors">
                    <span className="text-2xl">{a.icon}</span>
                    <span className="text-sm font-medium" style={{color:a.c}}>{a.l}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'audit-log'  && <AuditLogPage />}
          {tab === 'api-keys'   && <ApiKeysPage />}
          {tab === 'super-admin'&& <SuperDashboard />}
          {tab === 'letterhead' && <LetterheadPage />}
          {tab === 'pricing'    && <PricingPlansPage />}

        </div>
      </div>
      {showAddUser && <AddUserModal fa={fa} saving={addingUser} onClose={()=>setShowAddUser(false)} onSave={handleAddUser}/>}
      {showAddCompany && <AddCompanyModal fa={fa} saving={addingCompany} onClose={()=>setShowAddCompany(false)} onSave={handleAddCompany}/>}
    </div>
  );
}
