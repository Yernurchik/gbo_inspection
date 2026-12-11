import { checkOrigin, errorResponse, json } from '@/shared/lib/server-http';
import { fail } from '@/shared/lib/validation';
import { requireSession } from '@/entities/session/index.server';
import { authentication, accountAction } from '@/features/authentication/index.server';
import { loadRegistry } from '@/features/load-registry/index.server';
import { saveBranch } from '@/features/manage-branch/index.server';
import { saveRecord } from '@/features/manage-record/index.server';
import { uploadDocuments } from '@/features/upload-documents/index.server';
import { submitMonitoring } from '@/features/submit-monitoring/index.server';
import { manageAccess } from '@/features/manage-access/index.server';
export async function handleApi(request: Request): Promise<Response> {
  try {
    checkOrigin(request);
    const [action, id, ...rest] = new URL(request.url).pathname.slice(5).split('/'),
      method = request.method;
    if (rest.length) fail(404, 'Маршрут не найден');
    if (action === 'register')
      fail(403, 'Самостоятельная регистрация отключена. Обратитесь к администратору.');
    if (
      !id &&
      ((action === 'bootstrap' && method === 'GET') ||
        (['setup', 'login'].includes(action) && method === 'POST'))
    )
      return await authentication(request, action);
    const user = requireSession(request);
    if (action === 'state' && !id && method === 'GET') return json(loadRegistry(user));
    if (['logout', 'password'].includes(action) && !id && method === 'POST')
      return await accountAction(request, action, user);
    if (action === 'branches' && ((!id && method === 'POST') || (id && method === 'PATCH')))
      return await saveBranch(request, user, id);
    if (action === 'records' && ((!id && method === 'POST') || (id && method === 'PATCH')))
      return await saveRecord(request, user, id);
    if (action === 'users' && ((!id && method === 'POST') || (id && method === 'PATCH')))
      return await manageAccess(request, user, id);
    if (action === 'files' && !id && method === 'POST') return await uploadDocuments(request, user);
    if (action === 'monitoring' && !id && method === 'POST')
      return await submitMonitoring(request, user);
    fail(404, 'Маршрут не найден');
  } catch (error) {
    return errorResponse(error);
  }
}
