import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  IdCard,
  FileText,
  History,
  AlertCircle,
  Receipt,
  LogOut,
  Menu,
  X,
  Building2,
  Eye,
} from 'lucide-react';
import { apiRequest, formatBDT } from '../lib/api';
import type { AuthUser, InvoiceItem, InvoiceSummary, PaymentRecord, ReceiptDetail } from '../types';
import { StatusText } from './StatusText';
import { ReceiptModal } from './ReceiptModal';

type StudentSection = 'dashboard' | 'profile' | 'invoices' | 'payments' | 'dues' | 'receipts';

interface StudentPortalProps {
  user: AuthUser;
  onLogout: () => void;
}

interface StudentDashboardData {
  summary: {
    total_payable: number;
    total_paid: number;
    total_outstanding: number;
    invoice_count: number;
  };
  invoices: InvoiceSummary[];
  payments: PaymentRecord[];
}

export function StudentPortal({ user, onLogout }: StudentPortalProps) {
  const [section, setSection] = useState<StudentSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedInvoice, setSelectedInvoice] = useState<{
    invoice: InvoiceSummary;
    items: InvoiceItem[];
    payments: PaymentRecord[];
  } | null>(null);

  const [activeReceipt, setActiveReceipt] = useState<{
    receipt: ReceiptDetail;
    items: Array<{ description: string; amount: number; category_code: string }>;
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest<StudentDashboardData>('/api/student/dashboard')
      .then((res) => {
        setData(res);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load student data.'))
      .finally(() => setLoading(false));
  }, []);

  const openInvoiceDetail = async (invoiceId: number) => {
    try {
      const res = await apiRequest<{ invoice: InvoiceSummary; items: InvoiceItem[]; payments: PaymentRecord[] }>(
        `/api/student/invoices/${invoiceId}`
      );
      setSelectedInvoice(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load invoice breakdown.');
    }
  };

  const openReceipt = async (paymentId: number) => {
    try {
      const res = await apiRequest<{
        receipt: ReceiptDetail;
        items: Array<{ description: string; amount: number; category_code: string }>;
      }>(`/api/student/receipts/${paymentId}`);
      setActiveReceipt(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open receipt.');
    }
  };

  const navItems: Array<{ id: StudentSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'profile', label: 'My Profile', icon: IdCard },
    { id: 'invoices', label: 'My Invoices', icon: FileText },
    { id: 'payments', label: 'Payment History', icon: History },
    { id: 'dues', label: 'Outstanding Dues', icon: AlertCircle },
    { id: 'receipts', label: 'Download Receipts', icon: Receipt },
  ];

  const sectionTitle = navItems.find((n) => n.id === section)?.label ?? 'Dashboard';
  const outstandingInvoices = (data?.invoices || []).filter((i) => i.computed_due_amount > 0);

  return (
    <div className="min-h-screen flex bg-[#F4F6FA]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-[#142B4A] text-white shrink-0 no-print">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-white/10 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">BAUST Student</div>
            <div className="text-xs text-slate-300 font-mono truncate">{user.roll_number}</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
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
            className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-red-200 hover:bg-white/10 rounded-md transition-colors"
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
              <span className="font-bold text-sm">BAUST Student Portal</span>
              <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1 text-slate-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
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
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-md ${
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
                className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-red-200"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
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
              <h1 className="text-base md:text-lg font-bold text-[#142B4A] truncate">{sectionTitle}</h1>
              <p className="text-xs text-slate-500 truncate">
                {user.dept_code} · {user.batch} · Student Roll {user.roll_number}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block text-right">
              <div className="text-sm font-semibold text-slate-900">{user.full_name}</div>
              <div className="text-xs text-slate-500">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 space-y-6">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-[#DC2626] rounded-md font-medium">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {section === 'dashboard' && data && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-lg p-5">
                      <div className="text-xs font-medium text-slate-500">Total Payable Fees</div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#142B4A] mt-2">
                        {formatBDT(data.summary.total_payable)}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-5">
                      <div className="text-xs font-medium text-slate-500">Total Paid Amount</div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#16A34A] mt-2">
                        {formatBDT(data.summary.total_paid)}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-5">
                      <div className="text-xs font-medium text-slate-500">Outstanding Balance</div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#DC2626] mt-2">
                        {formatBDT(data.summary.total_outstanding)}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-5">
                      <div className="text-xs font-medium text-slate-500">Semester Invoices</div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
                        {data.summary.invoice_count}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">Semester-wise Fee Summary</h2>
                      <button
                        type="button"
                        onClick={() => setSection('invoices')}
                        className="text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        View All Invoices
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="text-left px-4 py-3">Invoice #</th>
                            <th className="text-left px-4 py-3">Semester</th>
                            <th className="text-left px-4 py-3">Due Date</th>
                            <th className="text-right px-4 py-3">Total Fee</th>
                            <th className="text-right px-4 py-3">Paid</th>
                            <th className="text-right px-4 py-3">Balance</th>
                            <th className="text-left px-4 py-3">Status</th>
                            <th className="text-right px-4 py-3">Details</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.invoices.map((inv) => (
                            <tr key={inv.invoice_id} className="border-b border-slate-100 hover:bg-slate-50/70">
                              <td className="px-4 py-3 font-mono text-xs text-slate-800">{inv.invoice_number}</td>
                              <td className="px-4 py-3 text-slate-800">{inv.semester_name}</td>
                              <td className="px-4 py-3 font-mono text-xs text-slate-600">{inv.due_date}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(inv.total_amount)}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">
                                {formatBDT(inv.computed_paid_amount)}
                              </td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC2626] font-semibold">
                                {formatBDT(inv.computed_due_amount)}
                              </td>
                              <td className="px-4 py-3">
                                <StatusText status={inv.is_overdue && inv.payment_status !== 'PAID' ? 'OVERDUE' : inv.payment_status} />
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => openInvoiceDetail(inv.invoice_id)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Breakdown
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

              {section === 'profile' && (
                <div className="bg-white border border-slate-200 rounded-lg p-6">
                  <h2 className="text-base font-bold text-[#142B4A] pb-4 border-b border-slate-200">
                    Personal &amp; Academic Profile
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-5 text-sm">
                    {[
                      ['Student ID', user.student_uid],
                      ['Full Name', user.full_name],
                      ['Roll Number', user.roll_number],
                      ['Registration Number', user.registration_no],
                      ['Department', `${user.dept_code} — ${user.dept_name}`],
                      ['Program', user.program],
                      ['Batch & Session', `${user.batch} · ${user.session_year}`],
                      ['Email Address', user.email],
                      ['Phone Number', user.phone],
                      ['Gender', user.gender],
                      ['Admission Date', user.admission_date],
                      ['Account Status', user.account_status],
                    ].map(([label, val]) => (
                      <div key={String(label)}>
                        <div className="text-xs text-slate-500">{label}</div>
                        <div className="font-semibold text-slate-900 mt-1 font-mono">{val || '—'}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {section === 'invoices' && data && (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="text-sm font-bold text-slate-900">All Semester Invoices</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="text-left px-4 py-3">Invoice #</th>
                          <th className="text-left px-4 py-3">Semester</th>
                          <th className="text-left px-4 py-3">Issued</th>
                          <th className="text-left px-4 py-3">Due Date</th>
                          <th className="text-right px-4 py-3">Total</th>
                          <th className="text-right px-4 py-3">Paid</th>
                          <th className="text-right px-4 py-3">Balance</th>
                          <th className="text-left px-4 py-3">Status</th>
                          <th className="text-right px-4 py-3">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.invoices.map((inv) => (
                          <tr key={inv.invoice_id} className="border-b border-slate-100 hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono text-xs">{inv.invoice_number}</td>
                            <td className="px-4 py-3">{inv.semester_name}</td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600">{inv.invoice_date}</td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600">{inv.due_date}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(inv.total_amount)}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">{formatBDT(inv.computed_paid_amount)}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC2626]">{formatBDT(inv.computed_due_amount)}</td>
                            <td className="px-4 py-3"><StatusText status={inv.payment_status} /></td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => openInvoiceDetail(inv.invoice_id)}
                                className="text-xs font-semibold text-[#2563EB] hover:underline"
                              >
                                View Breakdown
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {section === 'payments' && data && (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="text-sm font-bold text-slate-900">My Payment History</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="text-left px-4 py-3">Payment ID</th>
                          <th className="text-left px-4 py-3">Receipt #</th>
                          <th className="text-left px-4 py-3">Semester</th>
                          <th className="text-left px-4 py-3">Date</th>
                          <th className="text-left px-4 py-3">Method &amp; Ref</th>
                          <th className="text-right px-4 py-3">Amount</th>
                          <th className="text-left px-4 py-3">Verification</th>
                          <th className="text-right px-4 py-3">Receipt</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.payments.map((p) => (
                          <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono text-xs">{p.payment_uid}</td>
                            <td className="px-4 py-3 font-mono text-xs">{p.receipt_number}</td>
                            <td className="px-4 py-3">{p.semester_name}</td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.payment_date}</td>
                            <td className="px-4 py-3 text-xs">
                              {p.payment_method} · <span className="font-mono text-slate-500">{p.transaction_reference || 'Cash'}</span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{formatBDT(p.payment_amount)}</td>
                            <td className="px-4 py-3"><StatusText status={p.verification_status} /></td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => openReceipt(p.id)}
                                className="text-xs font-semibold text-[#2563EB] hover:underline"
                              >
                                Receipt
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {section === 'dues' && data && (
                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">Outstanding Dues</h2>
                    <span className="text-xs font-mono font-bold text-[#DC2626]">
                      Total Due: {formatBDT(data.summary.total_outstanding)}
                    </span>
                  </div>
                  {outstandingInvoices.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      All semester invoices are fully settled. No outstanding dues found.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="text-left px-4 py-3">Invoice #</th>
                            <th className="text-left px-4 py-3">Semester</th>
                            <th className="text-left px-4 py-3">Due Date</th>
                            <th className="text-right px-4 py-3">Total Fee</th>
                            <th className="text-right px-4 py-3">Paid</th>
                            <th className="text-right px-4 py-3">Remaining Due</th>
                            <th className="text-left px-4 py-3">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {outstandingInvoices.map((inv) => (
                            <tr key={inv.invoice_id} className="border-b border-slate-100">
                              <td className="px-4 py-3 font-mono text-xs">{inv.invoice_number}</td>
                              <td className="px-4 py-3">{inv.semester_name}</td>
                              <td className="px-4 py-3 font-mono text-xs">{inv.due_date}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(inv.total_amount)}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(inv.computed_paid_amount)}</td>
                              <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#DC2626]">
                                {formatBDT(inv.computed_due_amount)}
                              </td>
                              <td className="px-4 py-3">
                                <StatusText status={inv.is_overdue ? 'OVERDUE' : inv.payment_status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {section === 'receipts' && data && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.payments.map((p) => (
                    <div key={p.id} className="bg-white border border-slate-200 rounded-lg p-5 flex items-center justify-between gap-4">
                      <div>
                        <div className="font-mono text-sm font-bold text-[#142B4A]">{p.receipt_number}</div>
                        <div className="text-xs text-slate-600 mt-1">
                          {p.semester_name} · {p.payment_date} · {p.payment_method}
                        </div>
                        <div className="mt-2 flex items-center gap-3">
                          <span className="font-mono font-bold text-slate-900">{formatBDT(p.payment_amount)}</span>
                          <StatusText status={p.verification_status} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openReceipt(p.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md whitespace-nowrap"
                      >
                        Print / PDF
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Invoice Breakdown Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#142B4A]">
                  Invoice {selectedInvoice.invoice.invoice_number}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedInvoice.invoice.semester_name} · Due {selectedInvoice.invoice.due_date}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedInvoice(null)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-4 h-4" />
              </button>
            </div>

            <table className="w-full text-sm border border-slate-200">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="text-left px-3 py-2">Code</th>
                  <th className="text-left px-3 py-2">Fee Item</th>
                  <th className="text-right px-3 py-2">Amount</th>
                </tr>
              </thead>
              <tbody>
                {selectedInvoice.items.map((it) => (
                  <tr key={it.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-mono text-xs">{it.category_code}</td>
                    <td className="px-3 py-2">{it.description}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{formatBDT(it.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-between items-center text-sm bg-slate-50 p-3 rounded-md border border-slate-200">
              <span>Total: <strong className="font-mono">{formatBDT(selectedInvoice.invoice.total_amount)}</strong></span>
              <span>Paid: <strong className="font-mono text-[#16A34A]">{formatBDT(selectedInvoice.invoice.computed_paid_amount)}</strong></span>
              <span>Balance: <strong className="font-mono text-[#DC2626]">{formatBDT(selectedInvoice.invoice.computed_due_amount)}</strong></span>
            </div>
          </div>
        </div>
      )}

      {activeReceipt && (
        <ReceiptModal
          receipt={activeReceipt.receipt}
          items={activeReceipt.items}
          onClose={() => setActiveReceipt(null)}
        />
      )}
    </div>
  );
}
