'use client';

export class SupportApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
  ) {
    super('Support request failed');
  }
}

export async function supportRequest(
  path: string,
  body?: unknown,
  method = 'POST',
): Promise<unknown> {
  const response = await fetch(`/api/v1/${path}`, {
    method: body === undefined ? 'GET' : method,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { code?: string } | null;
    throw new SupportApiError(response.status, error?.code);
  }
  return response.json();
}
