export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function api<T>(
  path: string,
  method = 'GET',
  data?: unknown,
  csrf?: string,
): Promise<T> {
  const headers: Record<string, string> = {};

  if (csrf) {
    headers['X-CSRF-Token'] = csrf;
  }

  const multipart = data instanceof FormData;

  if (data !== undefined && !multipart) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(path, {
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
    body: data === undefined ? undefined : multipart ? data : JSON.stringify(data),
  });

  let result: unknown;

  try {
    result = await response.json();
  } catch {
    throw new ApiError(response.status, 'Сервер вернул неожиданный ответ');
  }

  if (!response.ok) {
    let message = 'Не удалось выполнить запрос';

    if (result && typeof result === 'object') {
      if ('error' in result) {
        message = String(result.error);
      } else if ('detail' in result) {
        const detail = result.detail;

        message = typeof detail === 'string' ? detail : JSON.stringify(detail);
      }
    }

    throw new ApiError(response.status, message);
  }

  return result as T;
}
