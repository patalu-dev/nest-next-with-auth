const CSRF_COOKIE_NAME = 'csrf_token';
const CSRF_HEADER_NAME = 'X-CSRF-Token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${CSRF_COOKIE_NAME}=`;
  const row = document.cookie
    .split('; ')
    .find((item) => item.startsWith(prefix));
  return row ? decodeURIComponent(row.slice(prefix.length)) : null;
}

/** Attach the double-submit CSRF header to state-changing requests. */
export function applyCsrfHeader(headers: Headers, method = 'GET'): void {
  if (SAFE_METHODS.has(method.toUpperCase())) return;
  const token = getCsrfToken();
  if (token) headers.set(CSRF_HEADER_NAME, token);
}
