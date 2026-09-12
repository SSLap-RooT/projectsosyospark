/**
 * Returns a same-origin relative path suitable for post-login redirects.
 * Rejects protocol-relative, absolute, and javascript URLs (open redirect).
 */
export function sanitizeReturnUrl(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) {
    return fallback;
  }

  const value = raw.trim();
  if (!value.startsWith('/') || value.startsWith('//')) {
    return fallback;
  }
  if (value.includes('\\') || value.includes('\0')) {
    return fallback;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
    return fallback;
  }

  try {
    const parsed = new URL(value, 'http://sosyospark.local');
    if (parsed.origin !== 'http://sosyospark.local') {
      return fallback;
    }
    const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (!path.startsWith('/') || path.startsWith('//')) {
      return fallback;
    }
    return path;
  } catch {
    return fallback;
  }
}
