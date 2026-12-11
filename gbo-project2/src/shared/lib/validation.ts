export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function fail(status: number, message: string): never {
  throw new HttpError(status, message);
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    fail(400, 'Ожидается объект с данными');
  return value as Record<string, unknown>;
}
export function text(value: unknown, label: string, max = 500, required = false): string {
  if (value == null && !required) return '';
  if (typeof value !== 'string') fail(400, `${label}: неверное значение`);
  const v = value.trim();
  if ((required && !v) || v.length > max)
    fail(400, `${label}: укажите от ${required ? 1 : 0} до ${max} символов`);
  return v;
}
export function date(value: unknown): string {
  const v = text(value, 'Дата', 10);
  if (
    v &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(v) ||
      !Number.isFinite(Date.parse(v)) ||
      new Date(v).toISOString().slice(0, 10) !== v)
  )
    fail(400, 'Неверная дата');
  return v;
}
export function choice<T extends string>(value: unknown, values: readonly T[], label: string): T {
  if (typeof value !== 'string' || !values.includes(value as T)) fail(400, `Выберите ${label}`);
  return value as T;
}
