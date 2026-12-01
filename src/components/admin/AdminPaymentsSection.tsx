import { useEffect, useState, type FormEvent } from 'react';
import { Search, CreditCard, CheckCircle, XCircle, Receipt, ShieldAlert } from 'lucide-react';
import { apiRequest, formatBDT } from '../../lib/api';
import type { AuditLog, InvoiceSummary, PaymentRecord, ReceiptDetail } from '../../types';
import { StatusText } from '../StatusText';
import { ReceiptModal } from '../ReceiptModal';

interface LookupStudent {
  id: number;
  student_uid: string;
  full_name: string;
  roll_number: string;
  dept_code: string;
  dept_name: string;
  program: string;
  batch: string;
}

interface AdminPaymentsSectionProps {
  preselectedRoll?: string;
}

export function AdminPaymentsSection({ preselectedRoll }: AdminPaymentsSectionProps) {
  const [rollSearch, setRollSearch] = useState(preselectedRoll || '');
  const [lookupStudent, setLookupStudent] = useState<LookupStudent | null>(null);
  const [openInvoices, setOpenInvoices] = useState<InvoiceSummary[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number>(0);

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'Cash' | 'Bank Transfer' | 'bKash' | 'Nagad' | 'Other MFS'>('Cash');
  const [txRef, setTxRef] = useState('');
  const [paymentDate, setPaymentDate] = useState('2026-11-23');
  const [confirmVerified, setConfirmVerified] = useState(false);
  const [remarks, setRemarks] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [filterQ, setFilterQ] = useState('');
  const [filterMethod, setFilterMethod] = useState('');
  const [filterVerification, setFilterVerification] = useState('');
  const [viewTab, setViewTab] = useState<'history' | 'audit'>('history');

  const [activeReceipt, setActiveReceipt] = useState<{
    receipt: ReceiptDetail;
    items: Array<{ description: string; amount: number; category_code: string }>;
  } | null>(null);

  const loadPayments = async () => {
    const params = new URLSearchParams();
    if (filterQ) params.set('q', filterQ);
    if (filterMethod) params.set('method', filterMethod);
    if (filterVerification) params.set('verification', filterVerification);
    const res = await apiRequest<{ payments: PaymentRecord[]; auditLogs: AuditLog[] }>(
      `/api/admin/payments?${params.toString()}`
    );
    setPayments(res.payments);
    setAuditLogs(res.auditLogs);
  };

  useEffect(() => {
    loadPayments().catch(() => {});
  }, [filterQ, filterMethod, filterVerification]);

  const handleLookup = async (rollToFind?: string) => {
    const target = (rollToFind ?? rollSearch).trim();
    if (!target) return;
    try {
      const res = await apiRequest<{ student: LookupStudent | null; invoices: InvoiceSummary[] }>(
        `/api/admin/payments/lookup?roll=${encodeURIComponent(target)}`
      );
      setLookupStudent(res.student);
      setOpenInvoices(res.invoices);
      if (res.invoices.length > 0) {
        setSelectedInvoiceId(res.invoices[0].invoice_id);
        setAmount(String(res.invoices[0].computed_due_amount));
      } else {
        setSelectedInvoiceId(0);
        setAmount('');
      }
      if (!res.student) {
        setFeedback({ type: 'err', text: `No student found matching "${target}".` });
      } else {
        setFeedback(null);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Lookup failed.' });
    }
  };

  useEffect(() => {
    if (preselectedRoll) {
      setRollSearch(preselectedRoll);
      handleLookup(preselectedRoll);
    }
  }, [preselectedRoll]);

  const selectedInvoice = openInvoices.find((inv) => inv.invoice_id === selectedInvoiceId) || null;

  const openReceiptModal = async (paymentId: number) => {
    const res = await apiRequest<{
      receipt: ReceiptDetail;
      items: Array<{ description: string; amount: number; category_code: string }>;
    }>(`/api/admin/receipts/${paymentId}`);
    setActiveReceipt(res);
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      setFeedback({ type: 'err', text: 'Enter a valid positive payment amount.' });
      return;
    }
    if (numericAmount > selectedInvoice.computed_due_amount) {
      setFeedback({
        type: 'err',
        text: `Amount exceeds remaining balance (${formatBDT(selectedInvoice.computed_due_amount)}).`,
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        paymentId: number;
        paymentUid: string;
        receiptNumber: string;
        verificationStatus: string;
      }>('/api/admin/payments', {
        method: 'POST',
        body: {
          invoice_id: selectedInvoice.invoice_id,
          payment_amount: numericAmount,
          payment_method: method,
          transaction_reference: txRef,
          payment_date: paymentDate,
          confirm_verified: method === 'Cash' ? true : confirmVerified,
          remarks,
        },
      });
      setFeedback({
        type: 'ok',
        text: `Payment ${res.paymentUid} recorded (${res.verificationStatus}). Receipt: ${res.receiptNumber}`,
      });
      setTxRef('');
      setRemarks('');
      setConfirmVerified(false);
      await Promise.all([loadPayments(), handleLookup(lookupStudent?.roll_number)]);
      await openReceiptModal(res.paymentId);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Payment failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerification = async (paymentId: number, status: 'VERIFIED' | 'REJECTED') => {
    try {
      await apiRequest(`/api/admin/payments/${paymentId}/verify`, {
        method: 'PATCH',
        body: { verification_status: status },
      });
      setFeedback({ type: 'ok', text: `Transaction verification updated to ${status}.` });
      await loadPayments();
      if (lookupStudent) {
        await handleLookup(lookupStudent.roll_number);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Verification failed.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Payment Processing Card */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-bold text-[#142B4A]">Process Student Payment</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Search by student roll number, select an open invoice, and record full or partial payments atomically.
            </p>
          </div>
          <div className="flex gap-2 w-full md:w-96">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={rollSearch}
                onChange={(e) => setRollSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleLookup();
                  }
                }}
                placeholder="Enter Roll (e.g. 230101014) or Name..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <button
              type="button"
              onClick={() => handleLookup()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#142B4A] hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              Find Student
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-md text-xs font-medium border ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-[#16A34A]'
                : 'bg-red-50 border-red-200 text-[#DC2626]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {lookupStudent ? (
          <div className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-4 text-sm">
              <div>
                <div className="font-bold text-[#142B4A]">{lookupStudent.full_name}</div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Roll <span className="font-mono">{lookupStudent.roll_number}</span> · {lookupStudent.dept_code} · {lookupStudent.batch}
                </div>
              </div>
              <div className="text-xs text-slate-600">
                Open Invoices: <strong className="font-mono text-slate-900">{openInvoices.length}</strong>
              </div>
            </div>

            {openInvoices.length === 0 ? (
              <div className="p-4 border border-slate-200 rounded-md text-sm text-slate-600">
                This student has no unpaid or partially paid invoices remaining.
              </div>
            ) : (
              <form onSubmit={handleRecordPayment} className="grid grid-cols-1 md:grid-cols-6 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Open Invoice</label>
                  <select
                    value={selectedInvoiceId}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      setSelectedInvoiceId(nextId);
                      const inv = openInvoices.find((i) => i.invoice_id === nextId);
                      if (inv) setAmount(String(inv.computed_due_amount));
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    {openInvoices.map((inv) => (
                      <option key={inv.invoice_id} value={inv.invoice_id}>
                        {inv.invoice_number} · {inv.semester_name} (Due: {formatBDT(inv.computed_due_amount)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount (Max {selectedInvoice ? formatBDT(selectedInvoice.computed_due_amount) : '—'})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max={selectedInvoice?.computed_due_amount}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as typeof method)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                    <option value="Other MFS">Other MFS</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Transaction Ref {method !== 'Cash' && '*'}
                  </label>
                  <input
                    type="text"
                    value={txRef}
                    onChange={(e) => setTxRef(e.target.value)}
                    required={method !== 'Cash'}
                    placeholder={method === 'Cash' ? 'Optional slip #' : 'e.g. BK-991024'}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date</label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Installment note or counter reference"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>

                <div className="md:col-span-2 flex items-end pb-2">
                  {method !== 'Cash' ? (
                    <label className="inline-flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmVerified}
                        onChange={(e) => setConfirmVerified(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <span>
                        Confirm authorized bank/MFS settlement (otherwise saved as <strong>PENDING</strong> verification)
                      </span>
                    </label>
                  ) : (
                    <span className="text-xs text-[#16A34A] font-medium">
                      Counter cash is verified immediately upon recording.
                    </span>
                  )}
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-md whitespace-nowrap"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>{submitting ? 'Processing...' : 'Record Payment'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-slate-400" />
            <span>Tip: Try searching Roll <strong className="font-mono text-slate-700">230201022</strong> (partial invoice) or <strong className="font-mono text-slate-700">230401012</strong> (unpaid invoice).</span>
          </div>
        )}
      </div>

      {/* History & Audit Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => setViewTab('history')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                viewTab === 'history' ? 'bg-white text-[#142B4A] shadow-sm' : 'text-slate-600'
              }`}
            >
              Payment Transactions ({payments.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('audit')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                viewTab === 'audit' ? 'bg-white text-[#142B4A] shadow-sm' : 'text-slate-600'
              }`}
            >
              Audit Trail ({auditLogs.length})
            </button>
          </div>

          {viewTab === 'history' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={filterQ}
                onChange={(e) => setFilterQ(e.target.value)}
                placeholder="Search receipt, ref, roll..."
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md w-48"
              />
              <select
                value={filterMethod}
                onChange={(e) => setFilterMethod(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="">All Methods</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
                <option value="Other MFS">Other MFS</option>
              </select>
              <select
                value={filterVerification}
                onChange={(e) => setFilterVerification(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="">All Verification States</option>
                <option value="VERIFIED">Verified</option>
                <option value="PENDING">Pending Verification</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          )}
        </div>

        {viewTab === 'history' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Payment / Receipt</th>
                  <th className="text-left px-4 py-3">Student</th>
                  <th className="text-left px-4 py-3">Invoice</th>
                  <th className="text-left px-4 py-3">Method &amp; Ref</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-right px-4 py-3">Amount</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-[#142B4A]">{p.receipt_number}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.payment_uid}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{p.student_name}</div>
                      <div className="text-xs text-slate-500 font-mono">{p.roll_number} · {p.dept_code}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{p.invoice_number}</td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-slate-800">{p.payment_method}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.transaction_reference || 'Counter Cash'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.payment_date}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatBDT(p.payment_amount)}
                    </td>
                    <td className="px-4 py-3"><StatusText status={p.verification_status} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {p.verification_status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleVerification(p.id, 'VERIFIED')}
                              title="Verify Transaction"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-white bg-[#16A34A] hover:bg-green-700 rounded"
                            >
                              <CheckCircle className="w-3 h-3" />
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVerification(p.id, 'REJECTED')}
                              title="Reject Transaction"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#DC2626] border border-red-200 hover:bg-red-50 rounded"
                            >
                              <XCircle className="w-3 h-3" />
                              Reject
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openReceiptModal(p.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3">Timestamp</th>
                  <th className="text-left px-4 py-3">Payment / Invoice</th>
                  <th className="text-left px-4 py-3">Action</th>
                  <th className="text-left px-4 py-3">Transition</th>
                  <th className="text-left px-4 py-3">Actor</th>
                  <th className="text-left px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-slate-100">
                    <td className="px-4 py-2.5 font-mono text-slate-500">{log.created_at}</td>
                    <td className="px-4 py-2.5 font-mono">{log.payment_uid} · {log.invoice_number}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#142B4A]">{log.action_type}</td>
                    <td className="px-4 py-2.5 font-mono">{log.old_status || 'NEW'} → {log.new_status}</td>
                    <td className="px-4 py-2.5">{log.actor_name || 'System'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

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
