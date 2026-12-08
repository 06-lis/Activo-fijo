export function getCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export async function ensureCsrfCookie(): Promise<string> {
  const existing = getCsrfToken();
  if (existing) return existing;
  try {
    await fetch('/api/csrf/', { method: 'GET', credentials: 'include' });
  } catch {
    // noop
  }
  return getCsrfToken();
}
