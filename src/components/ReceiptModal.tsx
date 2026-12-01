import { Printer, Download, X, ShieldCheck } from 'lucide-react';
import { jsPDF } from 'jspdf';
import type { ReceiptDetail } from '../types';
import { formatBDT } from '../lib/api';

interface ReceiptModalProps {
  receipt: ReceiptDetail;
  items: Array<{ description: string; amount: number; category_code: string }>;
  onClose: () => void;
}

export function ReceiptModal({ receipt, items, onClose }: ReceiptModalProps) {
  const handleDownloadPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const left = 48;
    let y = 52;

    doc.setFillColor(20, 43, 74);
    doc.rect(0, 0, 595, 86, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('BANGLADESH ARMY UNIVERSITY OF SCIENCE AND TECHNOLOGY (BAUST)', left, 38);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('Saidpur Cantonment, Nilphamari-5310, Bangladesh · Office of Finance & Accounts', left, 56);
    doc.text(`Official Payment Receipt · Verification Code: ${receipt.verification_code}`, left, 72);

    y = 114;
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Receipt No: ${receipt.receipt_number}`, left, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Payment ID: ${receipt.payment_uid}`, 360, y);

    y += 22;
    doc.setDrawColor(203, 213, 225);
    doc.line(left, y, 547, y);
    y += 18;

    const infoRows: Array<[string, string, string, string]> = [
      ['Student Name', receipt.student_name || '', 'Roll Number', receipt.roll_number || ''],
      ['Department', `${receipt.dept_code} — ${receipt.dept_name}`, 'Batch / Program', `${receipt.batch} · ${receipt.program}`],
      ['Semester', receipt.semester_name || '', 'Invoice No', receipt.invoice_number],
      ['Payment Date', receipt.payment_date, 'Payment Method', receipt.payment_method],
      ['Transaction Ref', receipt.transaction_reference || 'Counter Cash', 'Verification', receipt.verification_status],
    ];

    for (const row of infoRows) {
      doc.setFont('helvetica', 'bold');
      doc.text(`${row[0]}:`, left, y);
      doc.setFont('helvetica', 'normal');
      doc.text(row[1], left + 92, y);

      doc.setFont('helvetica', 'bold');
      doc.text(`${row[2]}:`, 320, y);
      doc.setFont('helvetica', 'normal');
      doc.text(row[3], 408, y);
      y += 18;
    }

    y += 8;
    doc.line(left, y, 547, y);
    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.text('Invoice Fee Breakdown', left, y);
    doc.text('Amount (BDT)', 470, y);
    y += 14;
    doc.setFont('helvetica', 'normal');

    for (const it of items) {
      doc.text(`${it.category_code} — ${it.description}`, left, y);
      doc.text(Number(it.amount).toLocaleString('en-US', { minimumFractionDigits: 2 }), 470, y);
      y += 16;
    }

    y += 8;
    doc.line(left, y, 547, y);
    y += 20;

    const totals: Array<[string, number, boolean]> = [
      ['Total Invoice Amount', receipt.invoice_total, false],
      ['Previous Paid Amount', receipt.previous_paid_amount, false],
      ['Current Payment Amount', receipt.payment_amount, true],
      ['Remaining Balance After Payment', receipt.remaining_after_payment, false],
    ];

    for (const [label, amt, bold] of totals) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 11 : 10);
      doc.text(label, 270, y);
      doc.text(`BDT ${Number(amt).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 455, y);
      y += 18;
    }

    y += 38;
    doc.line(left, y, 210, y);
    doc.line(370, y, 547, y);
    y += 14;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text('Student / Depositor Signature', left, y);
    doc.text('Authorized Accounts Officer', 370, y);

    y += 24;
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text('Computer-generated academic DBMS payment receipt. Verify authenticity using the Verification Code above.', left, y);

    doc.save(`${receipt.receipt_number}.pdf`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-lg max-w-3xl w-full shadow-xl overflow-hidden print-container">
        <div className="no-print flex items-center justify-between px-5 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
            <span>Payment Receipt · {receipt.receipt_number}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2563EB] rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="p-1.5 text-slate-500 hover:text-slate-800 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 md:p-8 space-y-6">
          <div className="bg-[#142B4A] text-white p-5 rounded-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base md:text-lg font-bold tracking-tight">
                Bangladesh Army University of Science and Technology (BAUST)
              </h2>
              <p className="text-xs text-slate-200 mt-1">
                Saidpur Cantonment, Nilphamari-5310, Bangladesh · Finance &amp; Accounts Division
              </p>
            </div>
            <div className="text-left sm:text-right font-mono text-xs shrink-0">
              <div className="text-slate-300">Receipt Number</div>
              <div className="text-sm font-semibold">{receipt.receipt_number}</div>
              <div className="text-slate-300 mt-1">Verify: {receipt.verification_code}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-slate-200 pb-5">
            <div className="space-y-1.5">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Payment ID</span>
                <span className="font-mono font-medium text-slate-900">{receipt.payment_uid}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Student Name</span>
                <span className="font-medium text-slate-900">{receipt.student_name}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Roll / Reg. No</span>
                <span className="font-mono text-slate-900">{receipt.roll_number} · {receipt.registration_no}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Department</span>
                <span className="text-slate-900">{receipt.dept_code} — {receipt.dept_name}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Academic Semester</span>
                <span className="font-medium text-slate-900">{receipt.semester_name}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Invoice Reference</span>
                <span className="font-mono text-slate-900">{receipt.invoice_number}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Payment Date</span>
                <span className="font-mono text-slate-900">{receipt.payment_date}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Method &amp; Ref</span>
                <span className="font-mono text-slate-900">
                  {receipt.payment_method} · {receipt.transaction_reference || 'Counter Cash'}
                </span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-2">Invoice Fee Breakdown</h3>
            <table className="w-full text-sm border border-slate-200">
              <thead className="bg-slate-50 text-slate-600 text-xs">
                <tr>
                  <th className="text-left px-3 py-2 border-b border-slate-200">Code</th>
                  <th className="text-left px-3 py-2 border-b border-slate-200">Fee Category</th>
                  <th className="text-right px-3 py-2 border-b border-slate-200">Amount</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={idx} className="border-b border-slate-100">
                    <td className="px-3 py-2 font-mono text-xs text-slate-600">{item.category_code}</td>
                    <td className="px-3 py-2 text-slate-800">{item.description}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">{formatBDT(item.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <div className="w-full sm:w-80 space-y-2 text-sm border border-slate-200 bg-slate-50/60 p-4 rounded-md">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Invoice Amount</span>
                <span className="font-mono tabular-nums">{formatBDT(receipt.invoice_total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Previous Paid Amount</span>
                <span className="font-mono tabular-nums">{formatBDT(receipt.previous_paid_amount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-[#142B4A]">
                <span>Current Payment Amount</span>
                <span className="font-mono tabular-nums">{formatBDT(receipt.payment_amount)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>Remaining Balance</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatBDT(receipt.remaining_after_payment)}
                </span>
              </div>
              <div className="flex justify-between text-xs pt-1">
                <span className="text-slate-500">Verification Status</span>
                <span className={receipt.verification_status === 'VERIFIED' ? 'font-semibold text-[#16A34A]' : 'font-semibold text-[#D97706]'}>
                  {receipt.verification_status}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 pt-8 text-xs text-slate-600">
            <div>
              <div className="border-t border-slate-300 pt-2">Student / Depositor Signature</div>
            </div>
            <div className="text-right">
              <div className="border-t border-slate-300 pt-2">
                Authorized Signature ({receipt.verified_by_name || receipt.recorded_by_name || 'Accounts Office'})
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
