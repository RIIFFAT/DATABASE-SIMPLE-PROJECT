const SESSION_STORAGE_KEY = 'baust_session_token';
let csrfTokenCache: string | null = null;
let sessionTokenCache: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

function readStoredSessionToken(): string | null {
  if (sessionTokenCache) return sessionTokenCache;
  try {
    const val = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (val) sessionTokenCache = val;
    return val;
  } catch {
    return null;
  }
}

export function setCsrfToken(token: string | null): void {
  csrfTokenCache = token;
}

export function setSessionToken(token: string | null): void {
  sessionTokenCache = token;
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const token = readStoredSessionToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (method !== 'GET' && csrfTokenCache) {
    headers['X-CSRF-Token'] = csrfTokenCache;
  }

  const res = await fetch(url, {
    method,
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401 && url !== '/api/auth/login' && url !== '/api/auth/logout') {
      setSessionToken(null);
      setCsrfToken(null);
      unauthorizedHandler?.();
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function downloadAuthenticatedFile(url: string, fallbackFilename: string): Promise<void> {
  const headers: Record<string, string> = {};
  const token = readStoredSessionToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(url, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.status === 401) {
      setSessionToken(null);
      setCsrfToken(null);
      unauthorizedHandler?.();
    }
    throw new Error(errBody.error || `Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export function formatBDT(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  return `৳ ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function exportToCSV(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
