import { useCallback, useEffect, useState } from 'react';
import { Cloud, Download, Database, FileCode2, GitBranch, Layers, RefreshCw } from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile, formatBDT } from '../lib/api';

interface DbmsOverview {
  counts: Array<{ table: string; rows: number }>;
  joinDemo: Array<Record<string, unknown>>;
  groupHavingDemo: Array<Record<string, unknown>>;
  subqueryDemo: Array<Record<string, unknown>>;
}

interface SupabaseStatus {
  configured: boolean;
  schemaReady: boolean;
  hasServiceRole: boolean;
  url: string | null;
  message: string;
}

export function DbmsDocsView() {
  const [overview, setOverview] = useState<DbmsOverview | null>(null);
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'erd' | 'dfd' | 'normalization' | 'sql'>('erd');

  const fetchSupabaseStatus = useCallback(() => {
    apiRequest<SupabaseStatus>('/api/dbms/supabase-status')
      .then(setSupabaseStatus)
      .catch(() => {});
  }, []);

  useEffect(() => {
    apiRequest<DbmsOverview>('/api/dbms/overview').then(setOverview).catch(() => {});
    fetchSupabaseStatus();
  }, [fetchSupabaseStatus]);

  async function handleDownload(url: string, fallbackName: string) {
    try {
      await downloadAuthenticatedFile(url, fallbackName);
    } catch (err: unknown) {
      setSyncMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Download failed.',
      });
    }
  }

  async function handleSyncSupabase() {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await apiRequest<{ ok: boolean; synced: Record<string, number> }>('/api/dbms/sync-supabase', {
        method: 'POST',
      });
      const totalRows = Object.values(res.synced).reduce((acc, n) => acc + n, 0);
      setSyncMessage({
        type: 'success',
        text: `Synced ${totalRows} rows across ${Object.keys(res.synced).length} Supabase PostgreSQL tables.`,
      });
      fetchSupabaseStatus();
    } catch (err: unknown) {
      setSyncMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to sync with Supabase.',
      });
      fetchSupabaseStatus();
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#142B4A]">
            Relational DBMS Architecture &amp; PHP/MySQL XAMPP Export
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Normalized 10-table schema (<code className="font-mono">baust_student_payment</code>), ER &amp; DFD diagrams, SQL operations, Supabase sync, and XAMPP PHP 8+ source bundle.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleDownload('/api/export/sql', 'baust_student_payment.sql')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5" />
            Download MySQL Script (.sql)
          </button>
          <button
            type="button"
            onClick={() => handleDownload('/api/export/php-zip', 'baust_payment_system_xampp.zip')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download XAMPP PHP Project (.zip)
          </button>
        </div>
      </div>

      {/* Supabase PostgreSQL Connection & Sync */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[#142B4A]" />
              <h3 className="text-sm font-bold text-[#142B4A]">Supabase PostgreSQL Cloud Sync</h3>
              {supabaseStatus && (
                <span
                  className={`text-xs font-semibold ${
                    supabaseStatus.schemaReady
                      ? 'text-emerald-700'
                      : supabaseStatus.configured
                        ? 'text-amber-700'
                        : 'text-slate-500'
                  }`}
                >
                  · {supabaseStatus.schemaReady
                    ? 'Connected & Schema Ready'
                    : supabaseStatus.configured
                      ? 'Credentials Connected (Run schema.sql)'
                      : 'Not Configured'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              {supabaseStatus?.url
                ? `Target project: ${supabaseStatus.url}. `
                : 'Configure VITE_SUPABASE_URL and key in environment variables. '}
              {supabaseStatus?.schemaReady
                ? 'Live writes mirror automatically to Supabase PostgreSQL.'
                : 'Download the PostgreSQL schema below and execute it in your Supabase SQL Editor, then click Sync & Verify.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleDownload('/api/export/supabase-sql', 'baust_supabase_schema.sql')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download Supabase SQL (.sql)
            </button>
            <button
              type="button"
              onClick={handleSyncSupabase}
              disabled={syncing || !supabaseStatus?.configured}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#142B4A] rounded-md hover:bg-[#0f223b] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync & Verify Supabase'}
            </button>
          </div>
        </div>
        {syncMessage && (
          <div
            className={`text-xs px-3 py-2 rounded-md border ${
              syncMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {syncMessage.text}
          </div>
        )}
      </div>

      {/* Live Table Row Counts */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {overview.counts.map((c) => (
            <div key={c.table} className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="font-mono text-xs text-slate-500 truncate">{c.table}</div>
              <div className="font-mono text-xl font-bold text-[#142B4A] mt-1 tabular-nums">{c.rows} rows</div>
            </div>
          ))}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {[
          { id: 'erd', label: 'ER Diagram & Schema', icon: GitBranch },
          { id: 'dfd', label: 'DFD Level 0 & Level 1', icon: Layers },
          { id: 'normalization', label: '1NF / 2NF / 3NF Proofs', icon: FileCode2 },
          { id: 'sql', label: 'Live SQL Query Examples', icon: Database },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === tab.id ? 'bg-white text-[#142B4A] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'erd' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div>
            <h3 className="text-base font-bold text-slate-900">Entity-Relationship Diagram (10 Normalized Tables)</h3>
            <p className="text-xs text-slate-500 mt-1">Foreign keys use ON UPDATE CASCADE and ON DELETE RESTRICT to protect financial history.</p>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md p-4 bg-slate-50">
            <svg viewBox="0 0 920 390" className="w-full min-w-[760px] h-auto">
              <defs>
                <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M0,0 L8,4 L0,8 Z" fill="#2563EB" />
                </marker>
              </defs>
              {/* Relationships */}
              <line x1="170" y1="60" x2="260" y2="60" stroke="#2563EB" strokeWidth="1.5" markerEnd="url(#arrow)" />
              <line x1="170" y1="80" x2="260" y2="160" stroke="#2563EB" strokeWidth="1.5" markerEnd="url(#arrow)" />
              <line x1="170" y1="260" x2="260" y2="175" stroke="#2563EB" strokeWidth="1.5" markerEnd="url(#arrow)" />
              <line x1="170" y1="340" x2="260" y2="190" stroke="#2563EB" strokeWidth="1.5" markerEnd="url(#arrow)" />
              <line x1="430" y1="65" x2="520" y2="120" stroke="#2563EB" strokeWidth="1.5" markerEnd="url(#arrow)" />
              <line x1="170" y1="250" x2="520" y2="140" stroke="#2563EB" strokeWidth="1.5" markerEnd="url(#arrow)" />
              <line x1="690" y1="120" x2="750" y2="65" stroke="#2563EB" strokeWidth="1.5" markerEnd="url(#arrow)" />
              <line x1="690" y1="150" x2="750" y2="210" stroke="#2563EB" strokeWidth="1.5" markerEnd="url(#arrow)" />
              <line x1="825" y1="265" x2="825" y2="310" stroke="#2563EB" strokeWidth="1.5" markerEnd="url(#arrow)" />

              {[
                { x: 20, y: 25, w: 150, h: 65, title: 'departments', sub: 'PK id · dept_code' },
                { x: 20, y: 220, w: 150, h: 65, title: 'semesters', sub: 'PK id · semester_code' },
                { x: 20, y: 305, w: 150, h: 65, title: 'fee_categories', sub: 'PK id · category_code' },
                { x: 260, y: 25, w: 170, h: 75, title: 'students', sub: 'PK id · FK department_id · roll_number' },
                { x: 260, y: 135, w: 170, h: 80, title: 'fee_structures', sub: 'PK id · FK dept, sem, cat' },
                { x: 260, y: 255, w: 170, h: 65, title: 'admins', sub: 'PK id · username · email' },
                { x: 520, y: 95, w: 170, h: 85, title: 'student_invoices', sub: 'PK id · FK student_id, semester_id' },
                { x: 750, y: 25, w: 155, h: 75, title: 'invoice_items', sub: 'PK id · FK invoice_id' },
                { x: 750, y: 175, w: 155, h: 90, title: 'payments', sub: 'PK id · FK invoice_id · receipt_number' },
                { x: 750, y: 310, w: 155, h: 65, title: 'payment_audit_logs', sub: 'PK id · FK payment_id' },
              ].map((box) => (
                <g key={box.title}>
                  <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="6" fill="#FFFFFF" stroke="#142B4A" strokeWidth="1.5" />
                  <rect x={box.x} y={box.y} width={box.w} height="24" rx="5" fill="#142B4A" />
                  <text x={box.x + 10} y={box.y + 16} fill="#FFFFFF" fontSize="11" fontWeight="700" fontFamily="monospace">
                    {box.title}
                  </text>
                  <text x={box.x + 10} y={box.y + 44} fill="#475569" fontSize="9.5" fontFamily="sans-serif">
                    {box.sub}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      )}

      {activeTab === 'dfd' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <h3 className="text-base font-bold text-slate-900">Data Flow Diagrams (Level 0 Context &amp; Level 1 Processes)</h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-slate-200 rounded-md p-4 bg-slate-50">
              <div className="text-xs font-bold text-[#142B4A] mb-3">DFD Level 0 — Context Diagram</div>
              <pre className="font-mono text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
{`[Administrator] ---> (Credentials, Students, Fees, Invoices, Payments)
                         |
                         v
      +----------------------------------------+
      |  0.0 BAUST STUDENT PAYMENT SYSTEM      |
      +----------------------------------------+
         |                                  ^
         v                                  |
(Receipts, Statements, Dues)       (Login, Receipt Requests)
         |                                  |
         +------------> [Student] ----------+`}
              </pre>
            </div>
            <div className="border border-slate-200 rounded-md p-4 bg-slate-50">
              <div className="text-xs font-bold text-[#142B4A] mb-3">DFD Level 1 — Core Sub-Processes</div>
              <pre className="font-mono text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
{`1.0 Authenticate & Enforce RBAC -> [D1: admins / students]
2.0 Manage Dept, Semester & Fee Structure -> [D2: departments, semesters, fee_structures]
3.0 Generate Immutable Semester Invoice -> [D3: student_invoices, invoice_items]
4.0 Process & Verify Payment (ACID Tx) -> [D4: payments, payment_audit_logs]
5.0 Compute Dues, Receipts & Analytics -> [Views: v_invoice_summary, v_student_outstanding_dues]`}
              </pre>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'normalization' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 text-sm text-slate-700">
          <h3 className="text-base font-bold text-slate-900">Database Normalization Proof (1NF → 2NF → 3NF)</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="border border-slate-200 rounded-md p-4">
              <div className="font-bold text-[#142B4A]">First Normal Form (1NF)</div>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Every column holds atomic scalar values with no repeating groups. Fee line items on an invoice are stored as distinct rows in <code className="font-mono">invoice_items</code> rather than delimited text arrays.
              </p>
            </div>
            <div className="border border-slate-200 rounded-md p-4">
              <div className="font-bold text-[#142B4A]">Second Normal Form (2NF)</div>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Every non-key attribute depends on the full primary key. Junction/pricing entities like <code className="font-mono">fee_structures</code> enforce a unique key on <code className="font-mono">(department_id, semester_id, fee_category_id, batch)</code> without partial dependencies.
              </p>
            </div>
            <div className="border border-slate-200 rounded-md p-4">
              <div className="font-bold text-[#142B4A]">Third Normal Form (3NF)</div>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Transitive dependencies are eliminated: <code className="font-mono">students</code> references <code className="font-mono">department_id</code> instead of storing <code className="font-mono">dept_name</code> or <code className="font-mono">faculty_name</code>; <code className="font-mono">student_invoices</code> references <code className="font-mono">semester_id</code> rather than duplicating semester dates.
              </p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'sql' && overview && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <h3 className="text-base font-bold text-slate-900">Live DBMS SQL Concept Demonstrations</h3>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#142B4A]">1. Multi-Table INNER JOIN (Invoices + Students + Departments + Semesters)</div>
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="text-left px-3 py-2">Roll</th>
                    <th className="text-left px-3 py-2">Student</th>
                    <th className="text-left px-3 py-2">Dept</th>
                    <th className="text-left px-3 py-2">Semester</th>
                    <th className="text-left px-3 py-2">Invoice #</th>
                    <th className="text-right px-3 py-2">Remaining</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.joinDemo.map((row, idx) => (
                    <tr key={idx} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-mono">{String(row.roll_number)}</td>
                      <td className="px-3 py-2">{String(row.full_name)}</td>
                      <td className="px-3 py-2">{String(row.dept_code)}</td>
                      <td className="px-3 py-2">{String(row.semester_name)}</td>
                      <td className="px-3 py-2 font-mono">{String(row.invoice_number)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{formatBDT(Number(row.remaining_balance))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#142B4A]">2. LEFT JOIN + GROUP BY + HAVING (Departments with Dues)</div>
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2">Dept</th>
                      <th className="text-right px-3 py-2">Open Invoices</th>
                      <th className="text-right px-3 py-2">Total Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.groupHavingDemo.map((row, idx) => (
                      <tr key={idx} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-medium">{String(row.dept_code)} — {String(row.dept_name)}</td>
                        <td className="px-3 py-2 text-right font-mono">{String(row.unpaid_or_partial_count)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatBDT(Number(row.dept_due))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#142B4A]">3. Subquery + Aggregate (Invoices Above Average Billing)</div>
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left px-3 py-2">Roll</th>
                      <th className="text-left px-3 py-2">Student</th>
                      <th className="text-left px-3 py-2">Invoice #</th>
                      <th className="text-right px-3 py-2">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.subqueryDemo.map((row, idx) => (
                      <tr key={idx} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-mono">{String(row.roll_number)}</td>
                        <td className="px-3 py-2">{String(row.full_name)}</td>
                        <td className="px-3 py-2 font-mono">{String(row.invoice_number)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{formatBDT(Number(row.total_amount))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
