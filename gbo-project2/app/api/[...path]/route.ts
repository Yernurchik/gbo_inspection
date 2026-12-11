import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const API_URL = process.env.GBO_API_URL ?? 'http://127.0.0.1:8000';

async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const query = request.nextUrl.search;

  const headers = new Headers();

  const forwardedHeaders = ['accept', 'content-type', 'cookie', 'x-csrf-token', 'origin'];

  for (const name of forwardedHeaders) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  let body: ArrayBuffer | undefined;

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = await request.arrayBuffer();
  }

  try {
    const response = await fetch(`${API_URL}${path}${query}`, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'manual',
    });

    const responseHeaders = new Headers();

    const contentType = response.headers.get('content-type');
    if (contentType) {
      responseHeaders.set('content-type', contentType);
    }

    responseHeaders.set('cache-control', 'no-store');

    // Передаём браузеру cookie, установленные FastAPI.
    const cookies = response.headers.getSetCookie?.() ?? [];
    for (const cookie of cookies) {
      responseHeaders.append('set-cookie', cookie);
    }

    return new Response(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json({ error: 'Backend API недоступен' }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
