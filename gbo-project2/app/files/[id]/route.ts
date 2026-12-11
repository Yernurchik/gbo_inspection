import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const API_URL = process.env.GBO_API_URL ?? 'http://127.0.0.1:8000';

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  const headers = new Headers();
  const cookie = request.headers.get('cookie');

  if (cookie) {
    headers.set('cookie', cookie);
  }

  const url = new URL(`/api/files/${encodeURIComponent(id)}`, API_URL);

  url.search = request.nextUrl.search;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      cache: 'no-store',
      redirect: 'manual',
    });

    const responseHeaders = new Headers();

    for (const name of [
      'content-type',
      'content-length',
      'content-disposition',
      'cache-control',
      'x-content-type-options',
      'content-security-policy',
    ]) {
      const value = response.headers.get(name);

      if (value) {
        responseHeaders.set(name, value);
      }
    }

    responseHeaders.set('cache-control', 'no-store');

    return new Response(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json({ error: 'Backend API недоступен' }, { status: 502 });
  }
}
