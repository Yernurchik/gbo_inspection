import 'server-only';
import { randomUUID } from 'node:crypto';
import { execute, query, transaction } from '@/shared/db';
import { fail, text, date, object, choice } from '@/shared/lib/validation';
import { readJson, readForm, json } from '@/shared/lib/server-http';
import { authorizeBranch } from '@/entities/branch/index.server';
import { getRecord } from '@/entities/registry/index.server';
import { fields, type StoredRecord } from '@/entities/registry';
import type { User } from '@/entities/session';
import { validateContract, storeFile, removeStoredFile } from '@/entities/document/index.server';
import { audit } from '@/entities/audit/index.server';
export async function saveRecord(request: Request, user: User, key?: string) {
  const form = request.headers.get('content-type')?.startsWith('multipart/form-data;')
    ? await readForm(request)
    : null;
  let input: Record<string, unknown>;
  if (form) {
    try {
      input = object(JSON.parse(String(form.get('data') || '')));
    } catch {
      fail(400, 'Некорректные данные карточки');
    }
  } else input = await readJson(request);
  const contracts = form?.getAll('contracts') || [];
  const old = key ? getRecord(user, key) : null;
  const branch = authorizeBranch(user, old?.branch_id || input.branch_id).id;
  const type = choice(old?.type || input.type, ['equipment', 'personnel', 'room'], 'тип реестра');
  const name = text(input.name, 'Название / ФИО', 200, true),
    d = object(input.data),
    clean: Record<string, string> = {};
  for (const [field, label] of fields[type])
    clean[field] = text(d[field], label, field === 'notes' ? 5000 : 1000);
  for (const field of Object.keys(clean).filter(
    (k) => k.endsWith('_date') || k.endsWith('_due') || ['commissioned', 'hired'].includes(k),
  ))
    clean[field] = date(clean[field]);
  if (type === 'equipment') {
    choice(clean.kind, ['measurement', 'testing'], 'вид оборудования');
    choice(clean.status, ['active', 'repair', 'reserve', 'retired'], 'состояние');
    if (!clean.inventory) fail(400, 'Укажите инвентарный номер');
    if (clean.room_id) {
      const room = getRecord(user, clean.room_id, 'room');
      if (room.branch_id !== branch || room.archived)
        fail(400, 'Выберите действующее помещение этой точки');
    }
  }
  if (type === 'personnel' && !clean.position) fail(400, 'Укажите должность');
  if (
    type === 'room' &&
    clean.area &&
    (!Number.isFinite(Number(clean.area)) || Number(clean.area) <= 0)
  )
    fail(400, 'Площадь должна быть положительным числом');
  if (contracts.length && type !== 'room')
    fail(400, 'Договор в этой форме прикрепляется только к помещению');
  if (contracts.length > 10) fail(400, 'Выберите не более 10 договоров');
  const valid = await Promise.all(contracts.map((file) => validateContract(file)));
  const saved: string[] = [];
  const id = old?.id || randomUUID(),
    archived = input.archived === true ? 1 : 0,
    now = new Date().toISOString();
  try {
    transaction(() => {
      const equipment = query<StoredRecord>(
        'SELECT * FROM records WHERE branch_id=? AND type=?',
        branch,
        'equipment',
      ).map((r) => ({ ...r, data: JSON.parse(r.data) as Record<string, string> }));
      if (
        type === 'equipment' &&
        equipment.some((r) => r.id !== id && r.data.inventory === clean.inventory)
      )
        fail(409, 'В этой точке уже есть оборудование с таким инвентарным номером');
      if (
        type === 'room' &&
        archived &&
        equipment.some((r) => !r.archived && r.data.room_id === id)
      )
        fail(409, 'Сначала переместите оборудование из этого помещения');
      if (old)
        execute(
          'UPDATE records SET name=?,data=?,archived=?,updated_at=? WHERE id=?',
          name,
          JSON.stringify(clean),
          archived,
          now,
          id,
        );
      else
        execute(
          'INSERT INTO records VALUES(?,?,?,?,?,?,?,?)',
          id,
          branch,
          type,
          name,
          JSON.stringify(clean),
          archived,
          now,
          now,
        );
      for (const file of valid)
        saved.push(storeFile(file, branch, 'record', id, 'contract', clean.contract_due));
      if (valid.length)
        audit(user.name, 'upload', `Договоры помещения «${name}»: ${valid.length}`, branch);
      audit(
        user.name,
        old ? 'update' : 'create',
        `${old ? 'Обновлена' : 'Создана'} запись: ${name}`,
        branch,
      );
    });
  } catch (error) {
    for (const storage of saved) removeStoredFile(storage);
    throw error;
  }
  return json({ id }, old ? 200 : 201);
}
