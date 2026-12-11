import 'server-only';
import { transaction } from '@/shared/db';
import { fail, text, date } from '@/shared/lib/validation';
import { readForm, json, errorResponse } from '@/shared/lib/server-http';
import { authorizeBranch } from '@/entities/branch/index.server';
import { getRecord } from '@/entities/registry/index.server';
import {
  validateFile,
  validateContract,
  storeFile,
  removeStoredFile,
  readStoredFile,
} from '@/entities/document/index.server';
import { requireSession } from '@/entities/session/index.server';
import type { User } from '@/entities/session';
import { audit } from '@/entities/audit/index.server';
export async function uploadDocuments(request: Request, user: User) {
  const form = await readForm(request),
    ownerType = form.get('owner_type'),
    ownerId = text(form.get('owner_id'), 'Запись', 100, true);
  let branch: string;
  if (ownerType === 'record') branch = getRecord(user, ownerId).branch_id;
  else if (ownerType === 'branch') branch = authorizeBranch(user, ownerId).id;
  else fail(400, 'Неверный владелец документа');
  const category = text(form.get('category'), 'Категория', 80, true),
    expires = date(form.get('expires')),
    uploads = form.getAll('files');
  if (!uploads.length || uploads.length > 10) fail(400, 'Выберите от 1 до 10 файлов');
  const valid = await Promise.all(
    uploads.map((f) => (category === 'contract' ? validateContract(f) : validateFile(f))),
  );
  if (category === 'passport' && valid.some((f) => f.mime !== 'application/pdf'))
    fail(400, 'Паспорт оборудования загрузите в формате PDF');
  const saved: string[] = [];
  try {
    transaction(() => {
      for (const file of valid)
        saved.push(storeFile(file, branch, ownerType, ownerId, category, expires));
      audit(user.name, 'upload', `Загружено файлов: ${valid.length}`, branch);
    });
  } catch (error) {
    for (const name of saved) removeStoredFile(name);
    throw error;
  }
  return json({ count: valid.length }, 201);
}
export async function downloadDocument(request: Request, id: string) {
  try {
    const user = requireSession(request),
      { file, read } = readStoredFile(id);
    authorizeBranch(user, file.branch_id);
    const bytes = read();
    return new Response(bytes, {
      headers: {
        'Content-Type': file.mime,
        'Content-Length': String(bytes.length),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
        'Content-Disposition': `${new URL(request.url).searchParams.has('download') || file.mime === 'application/msword' || file.mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
