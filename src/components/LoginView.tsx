import { useState, type FormEvent } from 'react';
import { Building2, Lock, UserCheck, ArrowRight, Shield } from 'lucide-react';
import { apiRequest, setCsrfToken, setSessionToken } from '../lib/api';
import type { AuthUser } from '../types';

interface LoginViewProps {
  onSuccess: (user: AuthUser) => void;
  sessionNotice?: string | null;
}

export function LoginView({ onSuccess, sessionNotice }: LoginViewProps) {
  const [role, setRole] = useState<'admin' | 'student'>('admin');
  const [identifier, setIdentifier] = useState('admin@baust.edu.bd');
  const [password, setPassword] = useState('Admin@BAUST2026');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchRole = (nextRole: 'admin' | 'student') => {
    setRole(nextRole);
    setError(null);
    if (nextRole === 'admin') {
      setIdentifier('admin@baust.edu.bd');
      setPassword('Admin@BAUST2026');
    } else {
      setIdentifier('220101001');
      setPassword('Student@2026');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ user: AuthUser; csrfToken: string; sessionToken?: string }>('/api/auth/login', {
        method: 'POST',
        body: { role, identifier, password },
      });
      setCsrfToken(res.csrfToken);
      setSessionToken(res.sessionToken ?? null);
      onSuccess(res.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-sm">
        {/* Institutional Left Panel */}
        <div className="lg:col-span-5 bg-[#142B4A] text-white p-8 md:p-10 flex flex-col justify-between">
          <div>
            <div className="w-12 h-12 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center mb-6">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <p className="text-xs font-medium text-blue-200 tracking-wide">
              Bangladesh Army University of Science and Technology
            </p>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight mt-2 text-balance">
              BAUST Student Payment Management System
            </h1>
            <p className="text-sm text-slate-300 mt-4 leading-relaxed">
              Centralized academic fee billing, partial installment tracking, verified receipt generation, and relational financial reporting.
            </p>
          </div>

          <div className="pt-8 mt-8 border-t border-white/15 space-y-3 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
              <span>
                Role-isolated sessions with scrypt password hashing, CSRF validation, and immutable payment audit trails.
              </span>
            </div>
            <div className="text-slate-400">
              Saidpur Cantonment, Nilphamari · Academic DBMS Portal
            </div>
          </div>
        </div>

        {/* Sign-In Form Panel */}
        <div className="lg:col-span-7 p-8 md:p-10 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto">
            <h2 className="text-xl font-bold text-slate-900">Sign in to your account</h2>
            <p className="text-sm text-slate-500 mt-1">
              Select your portal role and enter your credentials.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => switchRole('admin')}
                className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  role === 'admin'
                    ? 'bg-white text-[#142B4A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Administrator
              </button>
              <button
                type="button"
                onClick={() => switchRole('student')}
                className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  role === 'student'
                    ? 'bg-white text-[#142B4A] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Student Portal
              </button>
            </div>

            {(error || sessionNotice) && (
              <div className="mt-4 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-[#DC2626] font-medium">
                {error || sessionNotice}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {role === 'admin' ? 'Administrator Email or Username' : 'Student Roll Number or Email'}
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB]"
                    placeholder={role === 'admin' ? 'admin@baust.edu.bd' : '220101001'}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-[#2563EB]"
                    placeholder="Enter your password"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-md transition-colors"
              >
                <span>{loading ? 'Authenticating...' : `Sign in as ${role === 'admin' ? 'Administrator' : 'Student'}`}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Fictional Demo Credentials Helper */}
            <div className="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-600 space-y-2">
              <div className="font-semibold text-slate-700">Demo Environment Credentials</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => switchRole('admin')}
                  className="text-left p-2.5 rounded-md border border-slate-200 hover:border-slate-300 bg-slate-50/70 transition-colors"
                >
                  <div className="font-semibold text-[#142B4A]">Admin Account</div>
                  <div className="font-mono text-[11px] text-slate-600 mt-0.5">admin@baust.edu.bd</div>
                  <div className="font-mono text-[11px] text-slate-500">Admin@BAUST2026</div>
                </button>
                <button
                  type="button"
                  onClick={() => switchRole('student')}
                  className="text-left p-2.5 rounded-md border border-slate-200 hover:border-slate-300 bg-slate-50/70 transition-colors"
                >
                  <div className="font-semibold text-[#142B4A]">Student (CSE)</div>
                  <div className="font-mono text-[11px] text-slate-600 mt-0.5">Roll: 220101001</div>
                  <div className="font-mono text-[11px] text-slate-500">Student@2026</div>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
