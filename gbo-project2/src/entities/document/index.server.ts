import 'server-only';
import { wordMime } from './word-format.server';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, unlinkSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { uploadsDirectory } from '@/shared/config/server';
import { execute, first } from '@/shared/db';
import { fail, text } from '@/shared/lib/validation';
import type { StoredFile, RegistryFile } from './model/types';
export interface ValidFile {
  buffer: Buffer;
  mime: string;
  name: string;
  size: number;
}
export async function validateFile(
  entry: FormDataEntryValue | null,
  photoOnly = false,
): Promise<ValidFile> {
  if (!entry || typeof entry === 'string' || !entry.size) fail(400, 'Выберите файл');
  if (entry.size > 10 * 1024 * 1024) fail(413, 'Размер одного файла не должен превышать 10 МБ');
  const buffer = Buffer.from(await entry.arrayBuffer());
  let mime = '';
  if (buffer.subarray(0, 5).toString() === '%PDF-') mime = 'application/pdf';
  else if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    mime = 'image/png';
  else if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) mime = 'image/jpeg';
  else if (
    buffer.subarray(0, 4).toString() === 'RIFF' &&
    buffer.subarray(8, 12).toString() === 'WEBP'
  )
    mime = 'image/webp';
  else if (!photoOnly) mime = wordMime(buffer, entry.name);
  if (!mime || (photoOnly && !mime.startsWith('image/')))
    fail(
      400,
      photoOnly
        ? 'Для мониторинга нужны фотографии JPG, PNG или WebP'
        : 'Разрешены PDF, Word (.doc, .docx), JPG, PNG и WebP. Проверьте формат файла.',
    );
  return {
    buffer,
    mime,
    name: text(entry.name, 'Имя файла', 200, true).replace(/[\r\n/\\]/g, '_'),
    size: buffer.length,
  };
}
export async function validateContract(entry: FormDataEntryValue | null) {
  const file = await validateFile(entry);
  if (
    ![
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ].includes(file.mime)
  )
    fail(400, 'Договор загрузите в формате PDF или Word (.doc, .docx)');
  return file;
}
export function storeFile(
  file: ValidFile,
  branch: string,
  ownerType: RegistryFile['owner_type'],
  owner: string,
  category: string,
  expires = '',
): string {
  mkdirSync(uploadsDirectory, { recursive: true, mode: 0o700 });
  const storage = randomUUID();
  writeFileSync(join(uploadsDirectory, storage), file.buffer, { mode: 0o600, flag: 'wx' });
  try {
    execute(
      'INSERT INTO files VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      randomUUID(),
      branch,
      ownerType,
      owner,
      file.name,
      category,
      expires,
      file.mime,
      file.size,
      storage,
      new Date().toISOString(),
    );
  } catch (error) {
    removeStoredFile(storage);
    throw error;
  }
  return storage;
}
export function removeStoredFile(name: string) {
  unlinkSync(join(uploadsDirectory, name));
}
export function readStoredFile(id: string) {
  const file = first<StoredFile>('SELECT * FROM files WHERE id=?', id);
  if (!file) fail(404, 'Файл не найден');
  const path = join(uploadsDirectory, file.storage_name);
  if (!existsSync(path)) fail(404, 'Файл отсутствует в хранилище');
  return { file, read: () => new Uint8Array(readFileSync(path)) };
}
