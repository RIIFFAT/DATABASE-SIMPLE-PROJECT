import { useEffect, useState } from 'react';
import { apiRequest, setCsrfToken, setSessionToken, setUnauthorizedHandler } from './lib/api';
import type { AuthUser } from './types';
import { LoginView } from './components/LoginView';
import { AdminPortal } from './components/AdminPortal';
import { StudentPortal } from './components/StudentPortal';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setSessionNotice('Your session expired. Please sign in again.');
    });

    apiRequest<{ user: AuthUser | null; csrfToken: string | null; sessionToken?: string | null }>('/api/auth/me')
      .then((res) => {
        setCsrfToken(res.csrfToken);
        setSessionToken(res.sessionToken ?? null);
        setUser(res.user);
      })
      .catch(() => {
        setSessionToken(null);
        setUser(null);
      })
      .finally(() => setBooting(false));

    return () => setUnauthorizedHandler(null);
  }, []);

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setCsrfToken(null);
    setSessionToken(null);
    setSessionNotice(null);
    setUser(null);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">Loading BAUST Payment Management System...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        sessionNotice={sessionNotice}
        onSuccess={(u) => {
          setSessionNotice(null);
          setUser(u);
        }}
      />
    );
  }

  if (user.role === 'admin') {
    return <AdminPortal user={user} onLogout={handleLogout} onUserUpdated={setUser} />;
  }

  return <StudentPortal user={user} onLogout={handleLogout} />;
}
