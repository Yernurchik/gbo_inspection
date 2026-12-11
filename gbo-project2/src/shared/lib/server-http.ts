import 'server-only';
import { HttpError, fail, object } from './validation';
export function json(data: unknown, status = 200, headers?: HeadersInit) {
  const h = new Headers(headers);
  h.set('Cache-Control', 'no-store');
  return Response.json(data, { status, headers: h });
}
export function errorResponse(error: unknown) {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  console.error(error);
  return json({ error: 'Ошибка сервера. Попробуйте ещё раз' }, 500);
}
export function checkOrigin(request: Request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  const url = new URL(request.url);
  const expected =
    process.env.APP_ORIGIN || `${url.protocol}//${request.headers.get('host') || url.host}`;
  const origin = request.headers.get('origin');
  if (origin && origin !== expected) fail(403, 'Запрос с другого сайта запрещён');
  if (request.headers.get('sec-fetch-site') === 'cross-site')
    fail(403, 'Запрос с другого сайта запрещён');
}
async function body(request: Request, max: number) {
  if (Number(request.headers.get('content-length')) > max)
    fail(413, 'Превышен допустимый размер запроса');
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const result = await reader.read();
    if (result.done) break;
    length += result.value.length;
    if (length > max) {
      await reader.cancel();
      fail(413, 'Превышен допустимый размер запроса');
    }
    chunks.push(result.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}
export async function readJson(request: Request) {
  try {
    return object(JSON.parse(new TextDecoder().decode(await body(request, 1024 * 1024))));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    fail(400, 'Некорректный JSON');
  }
}
export async function readForm(request: Request) {
  const type = request.headers.get('content-type');
  if (!type?.startsWith('multipart/form-data;')) fail(400, 'Ожидаются файлы формы');
  try {
    return await new Request('http://localhost', {
      method: 'POST',
      headers: { 'content-type': type },
      body: await body(request, 30 * 1024 * 1024),
    }).formData();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    fail(400, 'Не удалось прочитать форму');
  }
}
