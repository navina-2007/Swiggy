import type { ApiErrorShape } from '@shared/types';

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let errData: ApiErrorShape | null = null;
    try {
      errData = (await res.json()) as ApiErrorShape;
    } catch {
      // ignore
    }
    throw new ApiClientError(
      res.status,
      errData?.error?.code || 'HTTP_ERROR',
      errData?.error?.message || `Request failed (${res.status})`,
      errData?.error?.fields,
    );
  }

  return (await res.json()) as T;
}
