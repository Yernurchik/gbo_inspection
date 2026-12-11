import 'server-only';
import { randomUUID } from 'node:crypto';
import { execute, first, transaction } from '@/shared/db';
import { readForm, json } from '@/shared/lib/server-http';
import { fail, text, choice, object } from '@/shared/lib/validation';
import { getRecord } from '@/entities/registry/index.server';
import { validateFile, storeFile, removeStoredFile } from '@/entities/document/index.server';
import type { User } from '@/entities/session';
import { audit } from '@/entities/audit/index.server';
export async function submitMonitoring(request: Request, user: User) {
  const form = await readForm(request);
  let raw: unknown;
  try {
    raw = JSON.parse(text(form.get('data'), 'Данные отчёта', 10000, true));
  } catch {
    fail(400, 'Неверные данные отчёта');
  }
  const d = object(raw);
  const equipment = getRecord(user, d.equipment_id, 'equipment'),
    room = getRecord(user, d.room_id, 'room');
  if (equipment.archived || equipment.data.status === 'retired')
    fail(400, 'Оборудование выведено из эксплуатации');
  if (room.archived || room.branch_id !== equipment.branch_id)
    fail(400, 'Выберите действующее помещение этой точки');
  const period = text(d.period, 'Месяц', 7, true),
    today = new Date(),
    current = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || period < '2000-01' || period > current)
    fail(400, 'Выберите текущий или прошедший месяц');
  const location = text(d.location, 'Место установки', 1000, true),
    notes = text(d.notes, 'Примечание', 5000),
    condition = choice(d.condition, ['good', 'attention', 'faulty'], 'состояние');
  const photos = form.getAll('photos');
  if (!photos.length || photos.length > 10)
    fail(400, 'Приложите от 1 до 10 фотографий места установки');
  const valid = await Promise.all(photos.map((f) => validateFile(f, true)));
  const id = randomUUID(),
    saved: string[] = [];
  try {
    transaction(() => {
      if (
        first('SELECT id FROM monitoring WHERE equipment_id=? AND period=?', equipment.id, period)
      )
        fail(409, 'Отчёт за этот месяц уже сохранён');
      execute(
        'INSERT INTO monitoring VALUES(?,?,?,?,?,?,?,?,?,?)',
        id,
        equipment.branch_id,
        equipment.id,
        room.id,
        period,
        location,
        condition,
        notes,
        user.id,
        new Date().toISOString(),
      );
      for (const file of valid)
        saved.push(storeFile(file, equipment.branch_id, 'monitoring', id, 'monitoring'));
      if (
        !first(
          'SELECT id FROM monitoring WHERE equipment_id=? AND period>? LIMIT 1',
          equipment.id,
          period,
        )
      )
        execute(
          'UPDATE records SET data=?,updated_at=? WHERE id=?',
          JSON.stringify({ ...equipment.data, room_id: room.id, location }),
          new Date().toISOString(),
          equipment.id,
        );
      audit(
        user.name,
        'monitoring',
        `Мониторинг: ${equipment.name}, ${period}`,
        equipment.branch_id,
      );
    });
  } catch (error) {
    for (const name of saved) removeStoredFile(name);
    throw error;
  }
  return json({ id }, 201);
}
