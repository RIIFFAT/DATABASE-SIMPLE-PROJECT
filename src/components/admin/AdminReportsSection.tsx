import { useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiRequest, exportToCSV, formatBDT } from '../../lib/api';
import type { Department, Semester } from '../../types';
import { ChartCanvas } from '../Charts';
import { StatusText } from '../StatusText';

interface ReportsPayload {
  dailyReport: Array<{ period: string; tx_count: number; total_amount: number }>;
  monthlyReport: Array<{ period: string; tx_count: number; total_amount: number }>;
  yearlyReport: Array<{ period: string; tx_count: number; total_amount: number }>;
  semesterReport: Array<{
    semester_code: string;
    semester_name: string;
    academic_year: number;
    invoice_count: number;
    total_billed: number;
    total_collected: number;
    total_outstanding: number;
  }>;
  departmentReport: Array<{
    dept_code: string;
    dept_name: string;
    total_students: number;
    total_invoices: number;
    total_billed: number;
    total_collected: number;
    total_outstanding: number;
  }>;
  methodReport: Array<{ payment_method: string; tx_count: number; total_amount: number }>;
  studentReport: Array<{
    id: number;
    roll_number: string;
    full_name: string;
    dept_code: string;
    batch: string;
    invoice_count: number;
    total_billed: number;
    total_paid: number;
    total_due: number;
  }>;
  outstandingReport: Array<{
    invoice_number: string;
    student_name: string;
    roll_number: string;
    dept_code: string;
    semester_name: string;
    due_date: string;
    computed_due_amount: number;
    payment_status: string;
  }>;
  transactions: Array<{
    payment_uid: string;
    receipt_number: string;
    payment_date: string;
    payment_method: string;
    transaction_reference: string | null;
    payment_amount: number;
    verification_status: string;
    roll_number: string;
    student_name: string;
    dept_code: string;
    semester_name: string;
    invoice_number: string;
  }>;
}

interface AdminReportsSectionProps {
  departments: Department[];
  semesters: Semester[];
}

export function AdminReportsSection({ departments, semesters }: AdminReportsSectionProps) {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [deptId, setDeptId] = useState('');
  const [semId, setSemId] = useState('');
  const [method, setMethod] = useState('');
  const [activeReport, setActiveReport] = useState<
    'monthly' | 'daily' | 'yearly' | 'semester' | 'department' | 'student' | 'outstanding' | 'method' | 'transactions'
  >('monthly');
  const [data, setData] = useState<ReportsPayload | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    if (deptId) params.set('department_id', deptId);
    if (semId) params.set('semester_id', semId);
    if (method) params.set('method', method);

    apiRequest<ReportsPayload>(`/api/admin/reports?${params.toString()}`)
      .then(setData)
      .catch(() => {});
  }, [fromDate, toDate, deptId, semId, method]);

  const methodChartConfig = useMemo(
    () => ({
      type: 'doughnut' as const,
      data: {
        labels: (data?.methodReport || []).map((m) => m.payment_method),
        datasets: [
          {
            data: (data?.methodReport || []).map((m) => Number(m.total_amount)),
            backgroundColor: ['#142B4A', '#2563EB', '#16A34A', '#F59E0B', '#64748B'],
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    }),
    [data]
  );

  const deptChartConfig = useMemo(
    () => ({
      type: 'bar' as const,
      data: {
        labels: (data?.departmentReport || []).map((d) => d.dept_code),
        datasets: [
          {
            label: 'Collected (BDT)',
            data: (data?.departmentReport || []).map((d) => Number(d.total_collected)),
            backgroundColor: '#2563EB',
          },
          {
            label: 'Outstanding (BDT)',
            data: (data?.departmentReport || []).map((d) => Number(d.total_outstanding)),
            backgroundColor: '#DC2626',
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    }),
    [data]
  );

  const handleExportCsv = () => {
    if (!data) return;
    if (activeReport === 'transactions') {
      exportToCSV(
        'baust_transactions_report.csv',
        ['Payment ID', 'Receipt', 'Date', 'Roll', 'Student', 'Dept', 'Semester', 'Method', 'Reference', 'Amount'],
        data.transactions.map((t) => [
          t.payment_uid,
          t.receipt_number,
          t.payment_date,
          t.roll_number,
          t.student_name,
          t.dept_code,
          t.semester_name,
          t.payment_method,
          t.transaction_reference || 'Cash',
          t.payment_amount,
        ])
      );
    } else if (activeReport === 'department') {
      exportToCSV(
        'baust_department_report.csv',
        ['Dept Code', 'Department', 'Students', 'Invoices', 'Billed', 'Collected', 'Outstanding'],
        data.departmentReport.map((d) => [
          d.dept_code,
          d.dept_name,
          d.total_students,
          d.total_invoices,
          d.total_billed,
          d.total_collected,
          d.total_outstanding,
        ])
      );
    } else if (activeReport === 'outstanding') {
      exportToCSV(
        'baust_outstanding_dues_report.csv',
        ['Invoice #', 'Roll', 'Student', 'Dept', 'Semester', 'Due Date', 'Due Amount', 'Status'],
        data.outstandingReport.map((o) => [
          o.invoice_number,
          o.roll_number,
          o.student_name,
          o.dept_code,
          o.semester_name,
          o.due_date,
          o.computed_due_amount,
          o.payment_status,
        ])
      );
    } else if (activeReport === 'student') {
      exportToCSV(
        'baust_student_payment_report.csv',
        ['Roll', 'Student', 'Dept', 'Batch', 'Invoices', 'Billed', 'Paid', 'Due'],
        data.studentReport.map((s) => [
          s.roll_number,
          s.full_name,
          s.dept_code,
          s.batch,
          s.invoice_count,
          s.total_billed,
          s.total_paid,
          s.total_due,
        ])
      );
    } else {
      const rows =
        activeReport === 'daily'
          ? data.dailyReport
          : activeReport === 'yearly'
          ? data.yearlyReport
          : data.monthlyReport;
      exportToCSV(
        `baust_${activeReport}_collection.csv`,
        ['Period', 'Transactions', 'Total Collected'],
        rows.map((r) => [r.period, r.tx_count, r.total_amount])
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#142B4A]">Financial Reports &amp; Analytics</h2>
            <p className="text-xs text-slate-500">All figures dynamically aggregated from verified ledger queries.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Report
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-md whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">From Date</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">To Date</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Department</label>
            <select value={deptId} onChange={(e) => setDeptId(e.target.value)} className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.dept_code} — {d.dept_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Semester</label>
            <select value={semId} onChange={(e) => setSemId(e.target.value)} className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
              <option value="">All Semesters</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>{s.semester_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Payment Method</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white">
              <option value="">All Methods</option>
              <option value="Cash">Cash</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="bKash">bKash</option>
              <option value="Nagad">Nagad</option>
              <option value="Other MFS">Other MFS</option>
            </select>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-4">Department-wise Collection vs Outstanding</h3>
            <ChartCanvas config={deptChartConfig} height={220} />
          </div>
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-4">Payment Method Share</h3>
            <ChartCanvas config={methodChartConfig} height={220} />
          </div>
        </div>
      )}

      {/* Report Switcher */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap gap-1.5 no-print">
          {[
            { id: 'monthly', label: 'Monthly Collection' },
            { id: 'daily', label: 'Daily Collection' },
            { id: 'yearly', label: 'Yearly Collection' },
            { id: 'semester', label: 'Semester-wise' },
            { id: 'department', label: 'Department-wise' },
            { id: 'student', label: 'Student-wise' },
            { id: 'outstanding', label: 'Outstanding Dues' },
            { id: 'method', label: 'Payment Methods' },
            { id: 'transactions', label: 'Complete Transaction History' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveReport(tab.id as typeof activeReport)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeReport === tab.id ? 'bg-[#142B4A] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {data && (activeReport === 'daily' || activeReport === 'monthly' || activeReport === 'yearly') && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Period</th>
                  <th className="text-right px-4 py-3">Verified Transactions</th>
                  <th className="text-right px-4 py-3">Total Collected</th>
                </tr>
              </thead>
              <tbody>
                {(activeReport === 'daily'
                  ? data.dailyReport
                  : activeReport === 'yearly'
                  ? data.yearlyReport
                  : data.monthlyReport
                ).map((row) => (
                  <tr key={row.period} className="border-b border-slate-100">
                    <td className="px-4 py-3 font-mono">{row.period}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.tx_count}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#16A34A]">
                      {formatBDT(row.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {data && activeReport === 'semester' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Semester</th>
                  <th className="text-right px-4 py-3">Invoices</th>
                  <th className="text-right px-4 py-3">Billed</th>
                  <th className="text-right px-4 py-3">Collected</th>
                  <th className="text-right px-4 py-3">Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {data.semesterReport.map((r) => (
                  <tr key={r.semester_code} className="border-b border-slate-100">
                    <td className="px-4 py-3 font-medium">{r.semester_name} ({r.semester_code})</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.invoice_count}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(r.total_billed)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">{formatBDT(r.total_collected)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC2626]">{formatBDT(r.total_outstanding)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {data && activeReport === 'department' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Department</th>
                  <th className="text-right px-4 py-3">Students</th>
                  <th className="text-right px-4 py-3">Billed</th>
                  <th className="text-right px-4 py-3">Collected</th>
                  <th className="text-right px-4 py-3">Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {data.departmentReport.map((r) => (
                  <tr key={r.dept_code} className="border-b border-slate-100">
                    <td className="px-4 py-3 font-medium">{r.dept_code} — {r.dept_name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.total_students}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(r.total_billed)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">{formatBDT(r.total_collected)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC2626]">{formatBDT(r.total_outstanding)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {data && activeReport === 'student' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Roll</th>
                  <th className="text-left px-4 py-3">Student</th>
                  <th className="text-left px-4 py-3">Dept · Batch</th>
                  <th className="text-right px-4 py-3">Billed</th>
                  <th className="text-right px-4 py-3">Paid</th>
                  <th className="text-right px-4 py-3">Due</th>
                </tr>
              </thead>
              <tbody>
                {data.studentReport.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100">
                    <td className="px-4 py-3 font-mono text-xs">{s.roll_number}</td>
                    <td className="px-4 py-3 font-medium">{s.full_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{s.dept_code} · {s.batch}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatBDT(s.total_billed)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A]">{formatBDT(s.total_paid)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC2626] font-semibold">{formatBDT(s.total_due)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {data && activeReport === 'outstanding' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Invoice #</th>
                  <th className="text-left px-4 py-3">Student</th>
                  <th className="text-left px-4 py-3">Semester</th>
                  <th className="text-left px-4 py-3">Due Date</th>
                  <th className="text-right px-4 py-3">Remaining Due</th>
                  <th className="text-left px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.outstandingReport.map((o) => (
                  <tr key={o.invoice_number} className="border-b border-slate-100">
                    <td className="px-4 py-3 font-mono text-xs">{o.invoice_number}</td>
                    <td className="px-4 py-3">{o.student_name} ({o.roll_number})</td>
                    <td className="px-4 py-3">{o.semester_name}</td>
                    <td className="px-4 py-3 font-mono text-xs">{o.due_date}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#DC2626] font-semibold">{formatBDT(o.computed_due_amount)}</td>
                    <td className="px-4 py-3"><StatusText status={o.payment_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {data && activeReport === 'method' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Payment Method</th>
                  <th className="text-right px-4 py-3">Verified Transactions</th>
                  <th className="text-right px-4 py-3">Total Collected</th>
                </tr>
              </thead>
              <tbody>
                {data.methodReport.map((m) => (
                  <tr key={m.payment_method} className="border-b border-slate-100">
                    <td className="px-4 py-3 font-semibold">{m.payment_method}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{m.tx_count}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#16A34A] font-semibold">{formatBDT(m.total_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {data && activeReport === 'transactions' && (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Payment / Receipt</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-left px-4 py-3">Student</th>
                  <th className="text-left px-4 py-3">Semester</th>
                  <th className="text-left px-4 py-3">Method &amp; Ref</th>
                  <th className="text-right px-4 py-3">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.transactions.map((t) => (
                  <tr key={t.payment_uid} className="border-b border-slate-100">
                    <td className="px-4 py-3 font-mono text-xs">{t.receipt_number}</td>
                    <td className="px-4 py-3 font-mono text-xs">{t.payment_date}</td>
                    <td className="px-4 py-3">{t.student_name} ({t.roll_number})</td>
                    <td className="px-4 py-3">{t.semester_name}</td>
                    <td className="px-4 py-3 text-xs">{t.payment_method} · <span className="font-mono text-slate-500">{t.transaction_reference || 'Cash'}</span></td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{formatBDT(t.payment_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
