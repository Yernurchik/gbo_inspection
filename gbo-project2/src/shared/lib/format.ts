export function currentPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export function dateFormat(value?: string) {
  return value
    ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('ru-RU')
    : 'Не указана';
}
export function monthFormat(value: string) {
  return new Date(`${value}-01T12:00:00`)
    .toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
    .replace(' г.', '');
}
export function timeFormat(value: string) {
  return new Date(value).toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
export function byteFormat(n: number) {
  return n > 1048576 ? `${(n / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.ceil(n / 1024))} КБ`;
}
export function due(value?: string): { label: string; color: string; days: number | null } {
  if (!value) return { label: 'Не указана', color: '', days: null };
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const days = Math.round((new Date(`${value}T12:00:00`).getTime() - now.getTime()) / 86400000);
  return {
    label: days < 0 ? 'Просрочено' : days <= 30 ? 'Скоро истекает' : 'Действует',
    color: days < 0 ? 'red' : days <= 30 ? 'amber' : 'green',
    days,
  };
}
export function matches(value: unknown, search: string) {
  return (
    !search ||
    JSON.stringify(value).toLocaleLowerCase('ru').includes(search.toLocaleLowerCase('ru'))
  );
}
