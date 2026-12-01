import { CheckCircle2, Clock, AlertTriangle, XCircle } from 'lucide-react';

interface StatusTextProps {
  status: string;
}

export function StatusText({ status }: StatusTextProps) {
  const s = status.toUpperCase();
  if (s === 'PAID' || s === 'VERIFIED' || s === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }
  if (s === 'PARTIAL' || s === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97706] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }
  if (s === 'OVERDUE' || s === 'REJECTED' || s === 'SUSPENDED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626] whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 whitespace-nowrap">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#DC2626]" />
      <span className={s === 'UNPAID' ? 'text-[#DC2626]' : 'text-slate-600'}>{s}</span>
    </span>
  );
}
