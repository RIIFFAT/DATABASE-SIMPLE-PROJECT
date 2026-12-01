import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  LayoutDashboard,
  Users,
  Building2,
  CalendarDays,
  Tags,
  Layers,
  FileText,
  CreditCard,
  AlertTriangle,
  BarChart3,
  UserCog,
  Database,
  LogOut,
  Menu,
  X,
  Plus,
  Search,
  Eye,
  Edit3,
} from 'lucide-react';
import { apiRequest, exportToCSV, formatBDT } from '../lib/api';
import type {
  AuthUser,
  Department,
  FeeCategory,
  FeeStructure,
  InvoiceItem,
  InvoiceSummary,
  PaymentRecord,
  Semester,
  StudentRecord,
} from '../types';
import { ChartCanvas } from './Charts';
import { StatusText } from './StatusText';
import { AdminPaymentsSection } from './admin/AdminPaymentsSection';
import { AdminReportsSection } from './admin/AdminReportsSection';
import { DbmsDocsView } from './DbmsDocsView';

type AdminSection =
  | 'dashboard'
  | 'students'
  | 'departments'
  | 'semesters'
  | 'fee_categories'
  | 'fee_structures'
  | 'invoices'
  | 'payments'
  | 'dues'
  | 'reports'
  | 'profile'
  | 'dbms';

interface AdminPortalProps {
  user: AuthUser;
  onLogout: () => void;
  onUserUpdated: (user: AuthUser) => void;
}

interface AdminDashboardPayload {
  kpis: {
    total_students: number;
    all_students: number;
    total_collection: number;
    total_dues: number;
    paid_invoices: number;
    partial_invoices: number;
    unpaid_invoices: number;
    pending_verifications: number;
  };
  monthlyCollection: Array<{ month_key: string; total_amount: number; tx_count: number }>;
  semesterCollection: Array<{ semester_name: string; total_billed: number; total_collected: number; total_due: number }>;
  departmentDistribution: Array<{ dept_code: string; dept_name: string; student_count: number }>;
  recentTransactions: Array<PaymentRecord>;
  recentRegistrations: Array<StudentRecord>;
  topOutstanding: Array<InvoiceSummary>;
}

export function AdminPortal({ user, onLogout, onUserUpdated }: AdminPortalProps) {
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [preselectedRoll, setPreselectedRoll] = useState<string | undefined>(undefined);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Shared Reference Data
  const [departments, setDepartments] = useState<Department[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [feeCategories, setFeeCategories] = useState<FeeCategory[]>([]);

  // Section Data
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [studentQ, setStudentQ] = useState('');
  const [studentDept, setStudentDept] = useState('');
  const [studentBatch, setStudentBatch] = useState('');
  const [studentModal, setStudentModal] = useState<{ mode: 'add' | 'edit'; data?: StudentRecord } | null>(null);
  const [studentProfile, setStudentProfile] = useState<{
    student: StudentRecord;
    invoices: InvoiceSummary[];
    payments: PaymentRecord[];
  } | null>(null);

  const [deptModal, setDeptModal] = useState<{ mode: 'add' | 'edit'; data?: Department } | null>(null);
  const [semModal, setSemModal] = useState<{ mode: 'add' | 'edit'; data?: Semester } | null>(null);
  const [catModal, setCatModal] = useState<{ mode: 'add' | 'edit'; data?: FeeCategory } | null>(null);

  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [fsDept, setFsDept] = useState('');
  const [fsSem, setFsSem] = useState('');
  const [fsModal, setFsModal] = useState<{ mode: 'add' | 'edit'; data?: FeeStructure } | null>(null);

  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [invQ, setInvQ] = useState('');
  const [invStatus, setInvStatus] = useState('');
  const [invDept, setInvDept] = useState('');
  const [invSem, setInvSem] = useState('');
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invDetail, setInvDetail] = useState<{
    invoice: InvoiceSummary;
    items: InvoiceItem[];
    payments: PaymentRecord[];
  } | null>(null);

  const [dues, setDues] = useState<InvoiceSummary[]>([]);
  const [duesQ, setDuesQ] = useState('');
  const [duesStatus, setDuesStatus] = useState('');
  const [duesOverdueOnly, setDuesOverdueOnly] = useState(false);
  const [duesSort, setDuesSort] = useState('due_desc');

  // Admin Profile Forms
  const [profileName, setProfileName] = useState(user.full_name);
  const [profilePhone, setProfilePhone] = useState(user.phone || '');
  const [profileTitle, setProfileTitle] = useState(user.role_title || '');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');

  const loadRefs = async () => {
    const [dRes, sRes, cRes] = await Promise.all([
      apiRequest<{ departments: Department[] }>('/api/admin/departments'),
      apiRequest<{ semesters: Semester[] }>('/api/admin/semesters'),
      apiRequest<{ categories: FeeCategory[] }>('/api/admin/fee-categories'),
    ]);
    setDepartments(dRes.departments);
    setSemesters(sRes.semesters);
    setFeeCategories(cRes.categories);
  };

  const loadDashboard = async () => {
    const res = await apiRequest<AdminDashboardPayload>('/api/admin/dashboard');
    setDashboard(res);
  };

  const loadStudents = async () => {
    const p = new URLSearchParams();
    if (studentQ) p.set('q', studentQ);
    if (studentDept) p.set('department_id', studentDept);
    if (studentBatch) p.set('batch', studentBatch);
    const res = await apiRequest<{ students: StudentRecord[] }>(`/api/admin/students?${p.toString()}`);
    setStudents(res.students);
  };

  const loadFeeStructures = async () => {
    const p = new URLSearchParams();
    if (fsDept) p.set('department_id', fsDept);
    if (fsSem) p.set('semester_id', fsSem);
    const res = await apiRequest<{ structures: FeeStructure[] }>(`/api/admin/fee-structures?${p.toString()}`);
    setFeeStructures(res.structures);
  };

  const loadInvoices = async () => {
    const p = new URLSearchParams();
    if (invQ) p.set('q', invQ);
    if (invStatus) p.set('status', invStatus);
    if (invDept) p.set('department_id', invDept);
    if (invSem) p.set('semester_id', invSem);
    const res = await apiRequest<{ invoices: InvoiceSummary[] }>(`/api/admin/invoices?${p.toString()}`);
    setInvoices(res.invoices);
  };

  const loadDues = async () => {
    const p = new URLSearchParams();
    if (duesQ) p.set('q', duesQ);
    if (duesStatus) p.set('status', duesStatus);
    if (duesOverdueOnly) p.set('overdue', '1');
    p.set('sort', duesSort);
    const res = await apiRequest<{ dues: InvoiceSummary[] }>(`/api/admin/dues?${p.toString()}`);
    setDues(res.dues);
  };

  useEffect(() => {
    loadRefs().catch(() => {});
  }, []);

  useEffect(() => {
    setBanner(null);
    if (section === 'dashboard') loadDashboard().catch(() => {});
    if (section === 'students' || section === 'invoices') loadStudents().catch(() => {});
    if (section === 'fee_structures') loadFeeStructures().catch(() => {});
    if (section === 'invoices') loadInvoices().catch(() => {});
    if (section === 'dues') loadDues().catch(() => {});
  }, [section]);

  useEffect(() => {
    if (section === 'students') loadStudents().catch(() => {});
  }, [studentQ, studentDept, studentBatch]);

  useEffect(() => {
    if (section === 'fee_structures') loadFeeStructures().catch(() => {});
  }, [fsDept, fsSem]);

  useEffect(() => {
    if (section === 'invoices') loadInvoices().catch(() => {});
  }, [invQ, invStatus, invDept, invSem]);

  useEffect(() => {
    if (section === 'dues') loadDues().catch(() => {});
  }, [duesQ, duesStatus, duesOverdueOnly, duesSort]);

  // Dashboard Charts
  const monthlyChartConfig = useMemo(
    () => ({
      type: 'bar' as const,
      data: {
        labels: (dashboard?.monthlyCollection || []).map((m) => m.month_key),
        datasets: [
          {
            label: 'Verified Collection (BDT)',
            data: (dashboard?.monthlyCollection || []).map((m) => Number(m.total_amount)),
            backgroundColor: '#2563EB',
            borderRadius: 4,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    }),
    [dashboard]
  );

  const semesterChartConfig = useMemo(
    () => ({
      type: 'bar' as const,
      data: {
        labels: (dashboard?.semesterCollection || []).map((s) => s.semester_name),
        datasets: [
          {
            label: 'Collected',
            data: (dashboard?.semesterCollection || []).map((s) => Number(s.total_collected)),
            backgroundColor: '#16A34A',
          },
          {
            label: 'Outstanding Due',
            data: (dashboard?.semesterCollection || []).map((s) => Number(s.total_due)),
            backgroundColor: '#DC2626',
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    }),
    [dashboard]
  );

  const deptDistChartConfig = useMemo(
    () => ({
      type: 'doughnut' as const,
      data: {
        labels: (dashboard?.departmentDistribution || []).map((d) => d.dept_code),
        datasets: [
          {
            data: (dashboard?.departmentDistribution || []).map((d) => d.student_count),
            backgroundColor: ['#142B4A', '#2563EB', '#16A34A', '#F59E0B', '#64748B'],
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    }),
    [dashboard]
  );

  const navItems: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'students', label: 'Students', icon: Users },
    { id: 'departments', label: 'Departments', icon: Building2 },
    { id: 'semesters', label: 'Semesters', icon: CalendarDays },
    { id: 'fee_categories', label: 'Fee Categories', icon: Tags },
    { id: 'fee_structures', label: 'Fee Structures', icon: Layers },
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'dues', label: 'Outstanding Dues', icon: AlertTriangle },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'profile', label: 'Admin Profile', icon: UserCog },
    { id: 'dbms', label: 'DBMS & XAMPP', icon: Database },
  ];

  const currentLabel = navItems.find((n) => n.id === section)?.label ?? 'Dashboard';

  // Form Handlers
  const handleSaveStudent = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = Object.fromEntries(fd.entries());
    try {
      if (studentModal?.mode === 'edit' && studentModal.data) {
        await apiRequest(`/api/admin/students/${studentModal.data.id}`, { method: 'PUT', body: payload });
        setBanner({ type: 'ok', text: 'Student record updated.' });
      } else {
        await apiRequest('/api/admin/students', { method: 'POST', body: payload });
        setBanner({ type: 'ok', text: 'New student registered successfully.' });
      }
      setStudentModal(null);
      await loadStudents();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save student.' });
    }
  };

  const handleToggleStudentStatus = async (st: StudentRecord) => {
    const next = st.account_status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    await apiRequest(`/api/admin/students/${st.id}/status`, { method: 'PATCH', body: { account_status: next } });
    await loadStudents();
  };

  const handleSaveDept = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = Object.fromEntries(fd.entries());
    try {
      if (deptModal?.mode === 'edit' && deptModal.data) {
        await apiRequest(`/api/admin/departments/${deptModal.data.id}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/api/admin/departments', { method: 'POST', body: payload });
      }
      setDeptModal(null);
      await loadRefs();
      setBanner({ type: 'ok', text: 'Department saved.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save department.' });
    }
  };

  const handleSaveSem = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      semester_code: fd.get('semester_code'),
      semester_name: fd.get('semester_name'),
      academic_year: Number(fd.get('academic_year')),
      start_date: fd.get('start_date'),
      end_date: fd.get('end_date'),
      is_active: fd.get('is_active') === 'on',
    };
    try {
      if (semModal?.mode === 'edit' && semModal.data) {
        await apiRequest(`/api/admin/semesters/${semModal.data.id}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/api/admin/semesters', { method: 'POST', body: payload });
      }
      setSemModal(null);
      await loadRefs();
      setBanner({ type: 'ok', text: 'Academic semester saved.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save semester.' });
    }
  };

  const handleSaveCategory = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      category_code: fd.get('category_code'),
      category_name: fd.get('category_name'),
      description: fd.get('description'),
      is_mandatory: fd.get('is_mandatory') === 'on',
      status: fd.get('status') || 'ACTIVE',
    };
    try {
      if (catModal?.mode === 'edit' && catModal.data) {
        await apiRequest(`/api/admin/fee-categories/${catModal.data.id}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest('/api/admin/fee-categories', { method: 'POST', body: payload });
      }
      setCatModal(null);
      await loadRefs();
      setBanner({ type: 'ok', text: 'Fee category saved.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save fee category.' });
    }
  };

  const handleSaveFeeStructure = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      if (fsModal?.mode === 'edit' && fsModal.data) {
        await apiRequest(`/api/admin/fee-structures/${fsModal.data.id}`, {
          method: 'PUT',
          body: {
            amount: Number(fd.get('amount')),
            effective_from: fd.get('effective_from'),
            status: fd.get('status'),
          },
        });
        setBanner({ type: 'ok', text: 'Future fee structure updated (historical invoices preserved).' });
      } else {
        await apiRequest('/api/admin/fee-structures', {
          method: 'POST',
          body: {
            department_id: Number(fd.get('department_id')),
            semester_id: Number(fd.get('semester_id')),
            fee_category_id: Number(fd.get('fee_category_id')),
            program: fd.get('program'),
            batch: fd.get('batch') || 'ALL',
            amount: Number(fd.get('amount')),
            effective_from: fd.get('effective_from'),
          },
        });
        setBanner({ type: 'ok', text: 'Fee structure created.' });
      }
      setFsModal(null);
      await loadFeeStructures();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save fee structure.' });
    }
  };

  const handleGenerateInvoice = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const res = await apiRequest<{ id: number; invoice_number: string }>('/api/admin/invoices', {
        method: 'POST',
        body: {
          student_id: Number(fd.get('student_id')),
          semester_id: Number(fd.get('semester_id')),
          invoice_date: fd.get('invoice_date'),
          due_date: fd.get('due_date'),
          notes: fd.get('notes'),
        },
      });
      setInvModalOpen(false);
      setBanner({ type: 'ok', text: `Generated invoice ${res.invoice_number} from active fee structures.` });
      await loadInvoices();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to generate invoice.' });
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-[#142B4A] text-white shrink-0 no-print">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-white/10 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">BAUST Finance ERP</div>
            <div className="text-xs text-slate-300 truncate">Accounts Administration</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  active ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2 text-sm font-medium text-red-200 hover:bg-white/10 rounded-md transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-50 w-64 bg-[#142B4A] text-white flex flex-col h-full">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <span className="font-bold text-sm">BAUST Finance ERP</span>
              <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1 text-slate-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2 text-sm font-medium rounded-md ${
                      section === item.id ? 'bg-[#2563EB] text-white' : 'text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2 text-sm font-medium text-red-200"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 md:px-6 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-md border border-slate-200 text-slate-600"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base md:text-lg font-bold text-[#142B4A] truncate">{currentLabel}</h1>
              <p className="text-xs text-slate-500 truncate">
                Bangladesh Army University of Science and Technology (BAUST)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block text-right">
              <div className="text-sm font-semibold text-slate-900">{user.full_name}</div>
              <div className="text-xs text-slate-500">{user.role_title || 'Administrator'}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreselectedRoll(undefined);
                setSection('payments');
              }}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md whitespace-nowrap"
            >
              Record Payment
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 space-y-6">
          {banner && (
            <div
              className={`p-3 rounded-md text-xs font-medium border flex items-center justify-between ${
                banner.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-[#16A34A]'
                  : 'bg-red-50 border-red-200 text-[#DC2626]'
              }`}
            >
              <span>{banner.text}</span>
              <button type="button" onClick={() => setBanner(null)} className="ml-4 font-bold">×</button>
            </div>
          )}

          {/* 1. DASHBOARD */}
          {section === 'dashboard' && dashboard && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Registered Students</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#142B4A] mt-1">
                    {dashboard.kpis.total_students}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">{dashboard.kpis.all_students} total records</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Total Fee Collection</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#16A34A] mt-1">
                    {formatBDT(dashboard.kpis.total_collection)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">Verified ledger</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Outstanding Dues</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#DC2626] mt-1">
                    {formatBDT(dashboard.kpis.total_dues)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {dashboard.kpis.pending_verifications} pending verify
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Paid Invoices</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#16A34A] mt-1">
                    {dashboard.kpis.paid_invoices}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">Settled in full</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Partially Paid</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#D97706] mt-1">
                    {dashboard.kpis.partial_invoices}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">Installments active</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-4">
                  <div className="text-xs text-slate-500">Unpaid Invoices</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#DC2626] mt-1">
                    {dashboard.kpis.unpaid_invoices}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">Awaiting payment</div>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-semibold text-slate-600">Quick Financial Actions</div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setSection('payments')} className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md">
                    Process Payment
                  </button>
                  <button type="button" onClick={() => setSection('invoices')} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md">
                    Generate Invoice
                  </button>
                  <button type="button" onClick={() => setSection('students')} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md">
                    Register Student
                  </button>
                  <button type="button" onClick={() => setSection('dues')} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md">
                    View Overdue List
                  </button>
                  <button type="button" onClick={() => setSection('reports')} className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md">
                    Financial Reports
                  </button>
                </div>
              </div>

              {/* Charts Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">Monthly Collection Trend</h3>
                  <ChartCanvas config={monthlyChartConfig} height={230} />
                </div>
                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">Semester-wise Collection vs Dues</h3>
                  <ChartCanvas config={semesterChartConfig} height={230} />
                </div>
                <div className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-3">Department Students</h3>
                  <ChartCanvas config={deptDistChartConfig} height={230} />
                </div>
              </div>

              {/* Tables Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Recent Payment Transactions</h3>
                    <button type="button" onClick={() => setSection('payments')} className="text-xs font-semibold text-[#2563EB] hover:underline">
                      View All
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="text-left px-4 py-2.5">Receipt</th>
                          <th className="text-left px-4 py-2.5">Student</th>
                          <th className="text-left px-4 py-2.5">Method</th>
                          <th className="text-right px-4 py-2.5">Amount</th>
                          <th className="text-left px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.recentTransactions.map((tx) => (
                          <tr key={tx.id} className="border-b border-slate-100">
                            <td className="px-4 py-2.5 font-mono">{tx.receipt_number}</td>
                            <td className="px-4 py-2.5">{tx.student_name} ({tx.roll_number})</td>
                            <td className="px-4 py-2.5">{tx.payment_method}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatBDT(tx.payment_amount)}</td>
                            <td className="px-4 py-2.5"><StatusText status={tx.verification_status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Priority Outstanding Dues</h3>
                    <button type="button" onClick={() => setSection('dues')} className="text-xs font-semibold text-[#2563EB] hover:underline">
                      Manage Dues
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="text-left px-4 py-2.5">Student</th>
                          <th className="text-left px-4 py-2.5">Due Date</th>
                          <th className="text-right px-4 py-2.5">Remaining</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.topOutstanding.map((o) => (
                          <tr key={o.invoice_id} className="border-b border-slate-100">
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-slate-900">{o.student_name}</div>
                              <div className="font-mono text-[11px] text-slate-500">{o.roll_number} · {o.semester_code}</div>
                            </td>
                            <td className="px-4 py-2.5 font-mono">
                              <span className={o.is_overdue ? 'text-[#DC2626] font-semibold' : 'text-slate-600'}>{o.due_date}</span>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[#DC2626]">
                              {formatBDT(o.computed_due_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Recent Registrations */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Recent Student Registrations</h3>
                  <button type="button" onClick={() => setSection('students')} className="text-xs font-semibold text-[#2563EB] hover:underline">
                    All Students
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-4 py-2.5">Student ID</th>
                        <th className="text-left px-4 py-2.5">Roll</th>
                        <th className="text-left px-4 py-2.5">Name</th>
                        <th className="text-left px-4 py-2.5">Department</th>
                        <th className="text-left px-4 py-2.5">Batch</th>
                        <th className="text-left px-4 py-2.5">Admission Date</th>
                        <th className="text-left px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.recentRegistrations.map((s) => (
                        <tr key={s.id} className="border-b border-slate-100">
                          <td className="px-4 py-2.5 font-mono">{s.student_uid}</td>
                          <td className="px-4 py-2.5 font-mono">{s.roll_number}</td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{s.full_name}</td>
                          <td className="px-4 py-2.5">{s.dept_code}</td>
                          <td className="px-4 py-2.5">{s.batch}</td>
                          <td className="px-4 py-2.5 font-mono">{s.admission_date}</td>
                          <td className="px-4 py-2.5"><StatusText status={s.account_status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 2. STUDENTS MANAGEMENT */}
          {section === 'students' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={studentQ}
                      onChange={(e) => setStudentQ(e.target.value)}
                      placeholder="Search Roll, ID, Name..."
                      className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md w-56"
                    />
                  </div>
                  <select value={studentDept} onChange={(e) => setStudentDept(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.dept_code}</option>
                    ))}
                  </select>
                  <select value={studentBatch} onChange={(e) => setStudentBatch(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                    <option value="">All Batches</option>
                    <option value="16th Batch">16th Batch</option>
                    <option value="17th Batch">17th Batch</option>
                    <option value="18th Batch">18th Batch</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setStudentModal({ mode: 'add' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Student
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-4 py-3">Roll / ID</th>
                        <th className="text-left px-4 py-3">Student</th>
                        <th className="text-left px-4 py-3">Dept · Batch</th>
                        <th className="text-left px-4 py-3">Contact</th>
                        <th className="text-right px-4 py-3">Total Due</th>
                        <th className="text-left px-4 py-3">Status</th>
                        <th className="text-right px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((st) => (
                        <tr key={st.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="font-mono text-xs font-semibold text-[#142B4A]">{st.roll_number}</div>
                            <div className="font-mono text-[11px] text-slate-500">{st.student_uid}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900">{st.full_name}</div>
                            <div className="text-xs text-slate-500">{st.program}</div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            {st.dept_code} · {st.batch}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div>{st.email}</div>
                            <div className="font-mono text-slate-500">{st.phone}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#DC2626]">
                            {formatBDT(st.total_due)}
                          </td>
                          <td className="px-4 py-3"><StatusText status={st.account_status} /></td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await apiRequest<{ student: StudentRecord; invoices: InvoiceSummary[]; payments: PaymentRecord[] }>(
                                    `/api/admin/students/${st.id}`
                                  );
                                  setStudentProfile(res);
                                }}
                                className="text-[#2563EB] hover:underline font-semibold inline-flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Profile
                              </button>
                              <button
                                type="button"
                                onClick={() => setStudentModal({ mode: 'edit', data: st })}
                                className="text-slate-700 hover:underline font-semibold inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStudentStatus(st)}
                                className="text-slate-600 hover:text-slate-900 border border-slate-200 px-2 py-0.5 rounded"
                              >
                                {st.account_status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. DEPARTMENTS */}
          {section === 'departments' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setDeptModal({ mode: 'add' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md"
                >
                  <Plus className="w-4 h-4" />
                  Add Department
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-3">Code</th>
                      <th className="text-left px-4 py-3">Department Name</th>
                      <th className="text-left px-4 py-3">Faculty &amp; Head</th>
                      <th className="text-right px-4 py-3">Students</th>
                      <th className="text-right px-4 py-3">Collected</th>
                      <th className="text-left px-4 py-3">Status</th>
                      <th className="text-right px-4 py-3">Edit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {departments.map((d) => (
                      <tr key={d.id} className="border-b border-slate-100">
                        <td className="px-4 py-3 font-mono font-bold text-[#142B4A]">{d.dept_code}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{d.dept_name}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <div>{d.faculty_name}</div>
                          <div>Head: {d.head_name || '—'}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{d.student_count ?? 0}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">{formatBDT(d.total_collected)}</td>
                        <td className="px-4 py-3"><StatusText status={d.status} /></td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" onClick={() => setDeptModal({ mode: 'edit', data: d })} className="text-xs font-semibold text-[#2563EB] hover:underline">
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. SEMESTERS */}
          {section === 'semesters' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSemModal({ mode: 'add' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md"
                >
                  <Plus className="w-4 h-4" />
                  Add Semester
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-3">Code</th>
                      <th className="text-left px-4 py-3">Semester</th>
                      <th className="text-left px-4 py-3">Year</th>
                      <th className="text-left px-4 py-3">Duration</th>
                      <th className="text-right px-4 py-3">Invoices</th>
                      <th className="text-right px-4 py-3">Collected</th>
                      <th className="text-left px-4 py-3">Status</th>
                      <th className="text-right px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {semesters.map((sem) => (
                      <tr key={sem.id} className="border-b border-slate-100">
                        <td className="px-4 py-3 font-mono font-bold text-[#142B4A]">{sem.semester_code}</td>
                        <td className="px-4 py-3 font-medium">{sem.semester_name}</td>
                        <td className="px-4 py-3 font-mono">{sem.academic_year}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{sem.start_date} to {sem.end_date}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{sem.invoice_count ?? 0}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">{formatBDT(sem.collected_amount)}</td>
                        <td className="px-4 py-3"><StatusText status={sem.is_active ? 'ACTIVE' : 'INACTIVE'} /></td>
                        <td className="px-4 py-3 text-right space-x-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/semesters/${sem.id}/active`, {
                                method: 'PATCH',
                                body: { is_active: !sem.is_active },
                              });
                              await loadRefs();
                            }}
                            className="text-xs font-semibold text-slate-700 border border-slate-200 px-2 py-0.5 rounded"
                          >
                            {sem.is_active ? 'Deactivate' : 'Set Active'}
                          </button>
                          <button type="button" onClick={() => setSemModal({ mode: 'edit', data: sem })} className="text-xs font-semibold text-[#2563EB] hover:underline">
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. FEE CATEGORIES */}
          {section === 'fee_categories' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setCatModal({ mode: 'add' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md"
                >
                  <Plus className="w-4 h-4" />
                  Add Fee Category
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-3">Code</th>
                      <th className="text-left px-4 py-3">Category Name</th>
                      <th className="text-left px-4 py-3">Description</th>
                      <th className="text-left px-4 py-3">Mandatory</th>
                      <th className="text-left px-4 py-3">Status</th>
                      <th className="text-right px-4 py-3">Edit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feeCategories.map((c) => (
                      <tr key={c.id} className="border-b border-slate-100">
                        <td className="px-4 py-3 font-mono font-bold text-[#142B4A]">{c.category_code}</td>
                        <td className="px-4 py-3 font-medium">{c.category_name}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{c.description}</td>
                        <td className="px-4 py-3 text-xs">{c.is_mandatory ? 'Yes' : 'Optional'}</td>
                        <td className="px-4 py-3"><StatusText status={c.status} /></td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" onClick={() => setCatModal({ mode: 'edit', data: c })} className="text-xs font-semibold text-[#2563EB] hover:underline">
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. FEE STRUCTURES */}
          {section === 'fee_structures' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <select value={fsDept} onChange={(e) => setFsDept(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                    <option value="">All Departments</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.dept_code}</option>)}
                  </select>
                  <select value={fsSem} onChange={(e) => setFsSem(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                    <option value="">All Semesters</option>
                    {semesters.map((s) => <option key={s.id} value={s.id}>{s.semester_name}</option>)}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setFsModal({ mode: 'add' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md"
                >
                  <Plus className="w-4 h-4" />
                  Add Fee Structure
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-3">Department</th>
                      <th className="text-left px-4 py-3">Semester</th>
                      <th className="text-left px-4 py-3">Fee Category</th>
                      <th className="text-left px-4 py-3">Program · Batch</th>
                      <th className="text-right px-4 py-3">Amount</th>
                      <th className="text-left px-4 py-3">Effective</th>
                      <th className="text-left px-4 py-3">Status</th>
                      <th className="text-right px-4 py-3">Update</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feeStructures.map((fs) => (
                      <tr key={fs.id} className="border-b border-slate-100">
                        <td className="px-4 py-3 font-semibold">{fs.dept_code}</td>
                        <td className="px-4 py-3">{fs.semester_name}</td>
                        <td className="px-4 py-3">{fs.category_name}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{fs.program} · {fs.batch}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{formatBDT(fs.amount)}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{fs.effective_from}</td>
                        <td className="px-4 py-3"><StatusText status={fs.status} /></td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" onClick={() => setFsModal({ mode: 'edit', data: fs })} className="text-xs font-semibold text-[#2563EB] hover:underline">
                            Edit Rate
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 7. INVOICES */}
          {section === 'invoices' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <input type="text" value={invQ} onChange={(e) => setInvQ(e.target.value)} placeholder="Search invoice # or roll..." className="px-3 py-1.5 text-xs border border-slate-300 rounded-md w-48" />
                  <select value={invStatus} onChange={(e) => setInvStatus(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                    <option value="">All Statuses</option>
                    <option value="PAID">PAID</option>
                    <option value="PARTIAL">PARTIAL</option>
                    <option value="UNPAID">UNPAID</option>
                  </select>
                  <select value={invDept} onChange={(e) => setInvDept(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                    <option value="">All Departments</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.dept_code}</option>)}
                  </select>
                  <select value={invSem} onChange={(e) => setInvSem(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                    <option value="">All Semesters</option>
                    {semesters.map((s) => <option key={s.id} value={s.id}>{s.semester_name}</option>)}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setInvModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Generate Student Invoice
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-4 py-3">Invoice #</th>
                        <th className="text-left px-4 py-3">Student</th>
                        <th className="text-left px-4 py-3">Semester</th>
                        <th className="text-left px-4 py-3">Due Date</th>
                        <th className="text-right px-4 py-3">Total</th>
                        <th className="text-right px-4 py-3">Paid</th>
                        <th className="text-right px-4 py-3">Balance</th>
                        <th className="text-left px-4 py-3">Status</th>
                        <th className="text-right px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr key={inv.invoice_id} className="border-b border-slate-100 hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#142B4A]">{inv.invoice_number}</td>
                          <td className="px-4 py-3">
                            <div className="font-medium">{inv.student_name}</div>
                            <div className="font-mono text-xs text-slate-500">{inv.roll_number} · {inv.dept_code}</div>
                          </td>
                          <td className="px-4 py-3">{inv.semester_name}</td>
                          <td className="px-4 py-3 font-mono text-xs">{inv.due_date}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(inv.total_amount)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">{formatBDT(inv.computed_paid_amount)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC2626] font-semibold">{formatBDT(inv.computed_due_amount)}</td>
                          <td className="px-4 py-3"><StatusText status={inv.is_overdue && inv.payment_status !== 'PAID' ? 'OVERDUE' : inv.payment_status} /></td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiRequest<{ invoice: InvoiceSummary; items: InvoiceItem[]; payments: PaymentRecord[] }>(
                                  `/api/admin/invoices/${inv.invoice_id}`
                                );
                                setInvDetail(res);
                              }}
                              className="text-xs font-semibold text-[#2563EB] hover:underline"
                            >
                              Breakdown
                            </button>
                            {inv.computed_due_amount > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPreselectedRoll(inv.roll_number);
                                  setSection('payments');
                                }}
                                className="text-xs font-semibold text-[#16A34A] hover:underline"
                              >
                                Collect
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 8. PAYMENTS */}
          {section === 'payments' && <AdminPaymentsSection preselectedRoll={preselectedRoll} />}

          {/* 9. OUTSTANDING DUES */}
          {section === 'dues' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input type="text" value={duesQ} onChange={(e) => setDuesQ(e.target.value)} placeholder="Search roll or name..." className="px-3 py-1.5 text-xs border border-slate-300 rounded-md w-48" />
                  <select value={duesStatus} onChange={(e) => setDuesStatus(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                    <option value="">Unpaid &amp; Partial</option>
                    <option value="UNPAID">Unpaid Only</option>
                    <option value="PARTIAL">Partially Paid Only</option>
                  </select>
                  <select value={duesSort} onChange={(e) => setDuesSort(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
                    <option value="due_desc">Highest Due First</option>
                    <option value="due_asc">Lowest Due First</option>
                    <option value="date_asc">Earliest Due Date</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 ml-1 cursor-pointer">
                    <input type="checkbox" checked={duesOverdueOnly} onChange={(e) => setDuesOverdueOnly(e.target.checked)} />
                    <span>Overdue Only</span>
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    exportToCSV(
                      'baust_outstanding_dues.csv',
                      ['Invoice #', 'Roll', 'Student', 'Dept', 'Semester', 'Total', 'Paid', 'Remaining Due', 'Due Date', 'Status'],
                      dues.map((d) => [
                        d.invoice_number,
                        d.roll_number,
                        d.student_name,
                        d.dept_code,
                        d.semester_name,
                        d.total_amount,
                        d.computed_paid_amount,
                        d.computed_due_amount,
                        d.due_date,
                        d.is_overdue ? 'OVERDUE' : d.payment_status,
                      ])
                    )
                  }
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#142B4A] hover:bg-slate-800 rounded-md whitespace-nowrap"
                >
                  Export Due Report (CSV)
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-4 py-3">Student</th>
                        <th className="text-left px-4 py-3">Dept · Semester</th>
                        <th className="text-left px-4 py-3">Invoice #</th>
                        <th className="text-left px-4 py-3">Due Date</th>
                        <th className="text-right px-4 py-3">Total Fee</th>
                        <th className="text-right px-4 py-3">Paid</th>
                        <th className="text-right px-4 py-3">Remaining Due</th>
                        <th className="text-left px-4 py-3">Status</th>
                        <th className="text-right px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dues.map((d) => (
                        <tr key={d.invoice_id} className="border-b border-slate-100">
                          <td className="px-4 py-3">
                            <div className="font-medium">{d.student_name}</div>
                            <div className="font-mono text-xs text-slate-500">{d.roll_number}</div>
                          </td>
                          <td className="px-4 py-3 text-xs">{d.dept_code} · {d.semester_name}</td>
                          <td className="px-4 py-3 font-mono text-xs">{d.invoice_number}</td>
                          <td className="px-4 py-3 font-mono text-xs">{d.due_date}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(d.total_amount)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">{formatBDT(d.computed_paid_amount)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#DC2626]">{formatBDT(d.computed_due_amount)}</td>
                          <td className="px-4 py-3"><StatusText status={d.is_overdue ? 'OVERDUE' : d.payment_status} /></td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setPreselectedRoll(d.roll_number);
                                setSection('payments');
                              }}
                              className="text-xs font-semibold text-[#2563EB] hover:underline"
                            >
                              Collect Payment
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 10. REPORTS */}
          {section === 'reports' && <AdminReportsSection departments={departments} semesters={semesters} />}

          {/* 11. ADMIN PROFILE */}
          {section === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiRequest('/api/admin/profile', {
                    method: 'PUT',
                    body: { full_name: profileName, phone: profilePhone, role_title: profileTitle },
                  });
                  onUserUpdated({ ...user, full_name: profileName, phone: profilePhone, role_title: profileTitle });
                  setBanner({ type: 'ok', text: 'Administrator profile updated.' });
                }}
                className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
              >
                <h2 className="text-base font-bold text-[#142B4A]">Administrator Details</h2>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input type="text" value={profileName} onChange={(e) => setProfileName(e.target.value)} required className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Role Title</label>
                  <input type="text" value={profileTitle} onChange={(e) => setProfileTitle(e.target.value)} required className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input type="text" value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md">
                  Save Profile
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/admin/profile/password', {
                      method: 'PUT',
                      body: { current_password: curPass, new_password: newPass },
                    });
                    setCurPass('');
                    setNewPass('');
                    setBanner({ type: 'ok', text: 'Password updated successfully.' });
                  } catch (err) {
                    setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Password update failed.' });
                  }
                }}
                className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
              >
                <h2 className="text-base font-bold text-[#142B4A]">Change Password</h2>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
                  <input type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} required className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min 8 chars)</label>
                  <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} minLength={8} required className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#142B4A] hover:bg-slate-800 rounded-md">
                  Update Password
                </button>
              </form>
            </div>
          )}

          {/* 12. DBMS & XAMPP */}
          {section === 'dbms' && <DbmsDocsView />}
        </main>
      </div>

      {/* MODALS */}
      {studentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveStudent} className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-[#142B4A]">{studentModal.mode === 'add' ? 'Register New Student' : 'Edit Student'}</h3>
              <button type="button" onClick={() => setStudentModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input name="full_name" defaultValue={studentModal.data?.full_name} required className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Roll Number</label>
                <input name="roll_number" defaultValue={studentModal.data?.roll_number} required className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Registration Number</label>
                <input name="registration_no" defaultValue={studentModal.data?.registration_no} required className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Department</label>
                <select name="department_id" defaultValue={studentModal.data?.department_id || departments[0]?.id} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.dept_code} — {d.dept_name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Program</label>
                <input name="program" defaultValue={studentModal.data?.program || 'B.Sc. in CSE'} required className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Batch</label>
                <input name="batch" defaultValue={studentModal.data?.batch || '18th Batch'} required className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Session</label>
                <input name="session_year" defaultValue={studentModal.data?.session_year || '2024-25'} required className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input type="email" name="email" defaultValue={studentModal.data?.email} required className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone</label>
                <input name="phone" defaultValue={studentModal.data?.phone} required className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Gender</label>
                <select name="gender" defaultValue={studentModal.data?.gender || 'Male'} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">
                  <option>Male</option><option>Female</option><option>Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Admission Date</label>
                <input type="date" name="admission_date" defaultValue={studentModal.data?.admission_date || '2026-07-01'} required className="w-full px-3 py-2 border border-slate-300 rounded-md" />
              </div>
              {studentModal.mode === 'add' ? (
                <div>
                  <label className="block text-xs font-semibold mb-1">Initial Portal Password</label>
                  <input type="text" name="password" defaultValue="Student@2026" required className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono" />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold mb-1">Account Status</label>
                  <select name="account_status" defaultValue={studentModal.data?.account_status || 'ACTIVE'} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setStudentModal(null)} className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-md">Save Student</button>
            </div>
          </form>
        </div>
      )}

      {studentProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-3xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-bold text-[#142B4A]">{studentProfile.student.full_name}</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {studentProfile.student.student_uid} · Roll {studentProfile.student.roll_number} · {studentProfile.student.dept_code}
                </p>
              </div>
              <button type="button" onClick={() => setStudentProfile(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-md border border-slate-200">
              <div><span className="text-slate-500 block">Reg No</span><strong>{studentProfile.student.registration_no}</strong></div>
              <div><span className="text-slate-500 block">Program</span><strong>{studentProfile.student.program}</strong></div>
              <div><span className="text-slate-500 block">Batch / Session</span><strong>{studentProfile.student.batch} · {studentProfile.student.session_year}</strong></div>
              <div><span className="text-slate-500 block">Email</span><strong>{studentProfile.student.email}</strong></div>
              <div><span className="text-slate-500 block">Phone</span><strong>{studentProfile.student.phone}</strong></div>
              <div><span className="text-slate-500 block">Status</span><StatusText status={studentProfile.student.account_status} /></div>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-700 mb-2">Invoices</h4>
              <table className="w-full text-xs border border-slate-200">
                <thead className="bg-slate-50"><tr><th className="text-left p-2">Invoice #</th><th className="text-left p-2">Semester</th><th className="text-right p-2">Total</th><th className="text-right p-2">Paid</th><th className="text-right p-2">Due</th><th className="text-left p-2">Status</th></tr></thead>
                <tbody>
                  {studentProfile.invoices.map((inv) => (
                    <tr key={inv.invoice_id} className="border-t border-slate-100">
                      <td className="p-2 font-mono">{inv.invoice_number}</td>
                      <td className="p-2">{inv.semester_name}</td>
                      <td className="p-2 text-right font-mono">{formatBDT(inv.total_amount)}</td>
                      <td className="p-2 text-right font-mono text-[#16A34A]">{formatBDT(inv.computed_paid_amount)}</td>
                      <td className="p-2 text-right font-mono text-[#DC2626]">{formatBDT(inv.computed_due_amount)}</td>
                      <td className="p-2"><StatusText status={inv.payment_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {deptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveDept} className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-[#142B4A]">{deptModal.mode === 'add' ? 'Add Department' : 'Edit Department'}</h3>
              <button type="button" onClick={() => setDeptModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-sm">
              <div><label className="block text-xs font-semibold mb-1">Dept Code</label><input name="dept_code" defaultValue={deptModal.data?.dept_code} required className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono" /></div>
              <div><label className="block text-xs font-semibold mb-1">Department Name</label><input name="dept_name" defaultValue={deptModal.data?.dept_name} required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
              <div><label className="block text-xs font-semibold mb-1">Faculty Name</label><input name="faculty_name" defaultValue={deptModal.data?.faculty_name} required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
              <div><label className="block text-xs font-semibold mb-1">Department Head</label><input name="head_name" defaultValue={deptModal.data?.head_name} className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
              {deptModal.mode === 'edit' && (
                <div><label className="block text-xs font-semibold mb-1">Status</label><select name="status" defaultValue={deptModal.data?.status} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"><option value="ACTIVE">ACTIVE</option><option value="INACTIVE">INACTIVE</option></select></div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setDeptModal(null)} className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-md">Save</button>
            </div>
          </form>
        </div>
      )}

      {semModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveSem} className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-[#142B4A]">{semModal.mode === 'add' ? 'Add Semester' : 'Edit Semester'}</h3>
              <button type="button" onClick={() => setSemModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-sm">
              <div><label className="block text-xs font-semibold mb-1">Semester Code</label><input name="semester_code" defaultValue={semModal.data?.semester_code} placeholder="SPR-2027" required className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono" /></div>
              <div><label className="block text-xs font-semibold mb-1">Semester Name</label><input name="semester_name" defaultValue={semModal.data?.semester_name} placeholder="Spring 2027" required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
              <div><label className="block text-xs font-semibold mb-1">Academic Year</label><input type="number" name="academic_year" defaultValue={semModal.data?.academic_year || 2027} required className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold mb-1">Start Date</label><input type="date" name="start_date" defaultValue={semModal.data?.start_date} required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
                <div><label className="block text-xs font-semibold mb-1">End Date</label><input type="date" name="end_date" defaultValue={semModal.data?.end_date} required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs"><input type="checkbox" name="is_active" defaultChecked={Boolean(semModal.data?.is_active)} /><span>Set as Active Semester</span></label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setSemModal(null)} className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-md">Save</button>
            </div>
          </form>
        </div>
      )}

      {catModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveCategory} className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-[#142B4A]">{catModal.mode === 'add' ? 'Add Fee Category' : 'Edit Fee Category'}</h3>
              <button type="button" onClick={() => setCatModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-sm">
              <div><label className="block text-xs font-semibold mb-1">Code</label><input name="category_code" defaultValue={catModal.data?.category_code} required className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono" /></div>
              <div><label className="block text-xs font-semibold mb-1">Category Name</label><input name="category_name" defaultValue={catModal.data?.category_name} required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
              <div><label className="block text-xs font-semibold mb-1">Description</label><input name="description" defaultValue={catModal.data?.description} className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
              <label className="inline-flex items-center gap-2 text-xs"><input type="checkbox" name="is_mandatory" defaultChecked={catModal.data ? Boolean(catModal.data.is_mandatory) : true} /><span>Mandatory Fee</span></label>
              {catModal.mode === 'edit' && (
                <div><label className="block text-xs font-semibold mb-1">Status</label><select name="status" defaultValue={catModal.data?.status} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"><option value="ACTIVE">ACTIVE</option><option value="INACTIVE">INACTIVE</option></select></div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setCatModal(null)} className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-md">Save</button>
            </div>
          </form>
        </div>
      )}

      {fsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveFeeStructure} className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-[#142B4A]">{fsModal.mode === 'add' ? 'Add Fee Structure' : 'Update Future Fee Structure'}</h3>
              <button type="button" onClick={() => setFsModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-sm">
              {fsModal.mode === 'add' ? (
                <>
                  <div><label className="block text-xs font-semibold mb-1">Department</label><select name="department_id" className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">{departments.map((d) => <option key={d.id} value={d.id}>{d.dept_code} — {d.dept_name}</option>)}</select></div>
                  <div><label className="block text-xs font-semibold mb-1">Semester</label><select name="semester_id" className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">{semesters.map((s) => <option key={s.id} value={s.id}>{s.semester_name}</option>)}</select></div>
                  <div><label className="block text-xs font-semibold mb-1">Fee Category</label><select name="fee_category_id" className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">{feeCategories.map((c) => <option key={c.id} value={c.id}>{c.category_name}</option>)}</select></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><label className="block text-xs font-semibold mb-1">Program</label><input name="program" defaultValue="B.Sc. in CSE" required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
                    <div><label className="block text-xs font-semibold mb-1">Batch</label><input name="batch" defaultValue="ALL" required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
                  </div>
                </>
              ) : (
                <div className="text-xs bg-slate-50 p-3 rounded border border-slate-200">
                  <div><strong>{fsModal.data?.dept_code}</strong> · {fsModal.data?.semester_name}</div>
                  <div className="text-slate-600 mt-0.5">{fsModal.data?.category_name}</div>
                </div>
              )}
              <div><label className="block text-xs font-semibold mb-1">Amount (BDT)</label><input type="number" step="0.01" name="amount" defaultValue={fsModal.data?.amount} required className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono" /></div>
              <div><label className="block text-xs font-semibold mb-1">Effective From</label><input type="date" name="effective_from" defaultValue={fsModal.data?.effective_from || '2026-07-01'} required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
              {fsModal.mode === 'edit' && (
                <div><label className="block text-xs font-semibold mb-1">Status</label><select name="status" defaultValue={fsModal.data?.status} className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"><option value="ACTIVE">ACTIVE</option><option value="INACTIVE">INACTIVE</option></select></div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setFsModal(null)} className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-md">Save</button>
            </div>
          </form>
        </div>
      )}

      {invModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleGenerateInvoice} className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="font-bold text-[#142B4A]">Generate Semester Invoice</h3>
              <button type="button" onClick={() => setInvModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Student</label>
                <select name="student_id" className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.roll_number} — {s.full_name} ({s.dept_code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Academic Semester</label>
                <select name="semester_id" className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white">
                  {semesters.map((sem) => (
                    <option key={sem.id} value={sem.id}>{sem.semester_name} ({sem.semester_code})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold mb-1">Invoice Date</label><input type="date" name="invoice_date" defaultValue="2026-11-23" required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
                <div><label className="block text-xs font-semibold mb-1">Due Date</label><input type="date" name="due_date" defaultValue="2026-12-30" required className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
              </div>
              <div><label className="block text-xs font-semibold mb-1">Notes</label><input name="notes" defaultValue="Semester tuition & academic fees" className="w-full px-3 py-2 border border-slate-300 rounded-md" /></div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setInvModalOpen(false)} className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-md">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-md">Generate Invoice</button>
            </div>
          </form>
        </div>
      )}

      {invDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-bold text-[#142B4A]">Invoice {invDetail.invoice.invoice_number}</h3>
                <p className="text-xs text-slate-500">{invDetail.invoice.student_name} ({invDetail.invoice.roll_number}) · {invDetail.invoice.semester_name}</p>
              </div>
              <button type="button" onClick={() => setInvDetail(null)}><X className="w-4 h-4" /></button>
            </div>
            <table className="w-full text-sm border border-slate-200">
              <thead className="bg-slate-50 text-xs"><tr><th className="text-left p-2.5">Code</th><th className="text-left p-2.5">Fee Item (Snapshot)</th><th className="text-right p-2.5">Amount</th></tr></thead>
              <tbody>
                {invDetail.items.map((it) => (
                  <tr key={it.id} className="border-t border-slate-100">
                    <td className="p-2.5 font-mono text-xs">{it.category_code}</td>
                    <td className="p-2.5">{it.description}</td>
                    <td className="p-2.5 text-right font-mono tabular-nums">{formatBDT(it.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between text-sm bg-slate-50 p-3 rounded border border-slate-200">
              <span>Total: <strong className="font-mono">{formatBDT(invDetail.invoice.total_amount)}</strong></span>
              <span>Paid: <strong className="font-mono text-[#16A34A]">{formatBDT(invDetail.invoice.computed_paid_amount)}</strong></span>
              <span>Due: <strong className="font-mono text-[#DC2626]">{formatBDT(invDetail.invoice.computed_due_amount)}</strong></span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
