import { beforeEach, describe, expect, it } from 'vitest';
import { applyCsrfHeader, getCsrfToken } from './csrf';

function clearCsrfCookie() {
  document.cookie = 'csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
}

describe('csrf helpers', () => {
  beforeEach(() => {
    clearCsrfCookie();
  });

  it('returns null when the cookie is missing', () => {
    expect(getCsrfToken()).toBeNull();
  });

  it('reads the token from document.cookie', () => {
    document.cookie = 'csrf_token=abc123; path=/';
    expect(getCsrfToken()).toBe('abc123');
  });

  it('does not add the header for safe methods', () => {
    document.cookie = 'csrf_token=abc123; path=/';
    const headers = new Headers();
    applyCsrfHeader(headers, 'GET');
    expect(headers.get('X-CSRF-Token')).toBeNull();
  });

  it('adds the header for state-changing methods', () => {
    document.cookie = 'csrf_token=abc123; path=/';
    const headers = new Headers();
    applyCsrfHeader(headers, 'POST');
    expect(headers.get('X-CSRF-Token')).toBe('abc123');
  });

  it('leaves the header empty when no token exists', () => {
    const headers = new Headers();
    applyCsrfHeader(headers, 'DELETE');
    expect(headers.get('X-CSRF-Token')).toBeNull();
  });
});
