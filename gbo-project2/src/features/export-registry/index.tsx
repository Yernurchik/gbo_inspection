'use client';
import type { Branch } from '@/entities/branch';
import { fields, recordLabels, type RegistryRecord, type RecordType } from '@/entities/registry';
import { Button } from '@/shared/ui';
export function ExportButton({
  type,
  records,
  allRecords,
  branches,
}: {
  type: RecordType;
  records: RegistryRecord[];
  allRecords: RegistryRecord[];
  branches: Branch[];
}) {
  return (
    <Button
      icon="download"
      onClick={() => {
        const rows = [
          ['Реестр', 'Наименование', 'Точка', ...fields[type].map((f) => f[1])],
          ...records.map((r) => [
            recordLabels[type],
            r.name,
            branches.find((b) => b.id === r.branch_id)?.name || '',
            ...fields[type].map(([key, , kind, options]) =>
              kind === 'select'
                ? options?.[r.data[key]] || r.data[key]
                : kind === 'rooms'
                  ? allRecords.find((x) => x.id === r.data[key])?.name || ''
                  : r.data[key],
            ),
          ]),
        ];
        const quote = (v: unknown) => {
          let s = String(v ?? '');
          if (/^[=+@\-\t\r\n]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        };
        const url = URL.createObjectURL(
          new Blob(['\uFEFF' + rows.map((r) => r.map(quote).join(';')).join('\r\n')], {
            type: 'text/csv;charset=utf-8',
          }),
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = `gbo-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}
    >
      Экспорт CSV
    </Button>
  );
}
