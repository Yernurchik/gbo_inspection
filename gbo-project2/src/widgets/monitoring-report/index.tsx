'use client';
import { conditions, type MonitoringReport } from '@/entities/monitoring';
import { FileCards, type RegistryFile } from '@/entities/document';
import type { RegistryRecord } from '@/entities/registry';
import type { Branch } from '@/entities/branch';
import { ActionDialog } from '@/shared/ui';
import { monthFormat, timeFormat } from '@/shared/lib/format';
export function ReportDialog({
  report,
  records,
  branches,
  files,
}: {
  report: MonitoringReport;
  records: RegistryRecord[];
  branches: Branch[];
  files: RegistryFile[];
}) {
  return (
    <ActionDialog
      label="Посмотреть"
      icon="eye"
      variant="compact"
      title={`Мониторинг · ${monthFormat(report.period)}`}
      description={records.find((r) => r.id === report.equipment_id)?.name}
    >
      {() => (
        <>
          <div className="detail-summary">
            {[
              ['Точка', branches.find((b) => b.id === report.branch_id)?.name],
              ['Помещение', records.find((r) => r.id === report.room_id)?.name],
              ['Место установки', report.location],
              ['Состояние', conditions[report.condition]],
              ['Автор', report.author_name],
              ['Дата сохранения', timeFormat(report.created_at)],
              ['Замечания', report.notes || 'Нет'],
            ].map(([label, value]) => (
              <div key={label} className="detail-field">
                <span>{label}</span>
                <strong>{value || '—'}</strong>
              </div>
            ))}
          </div>
          <FileCards
            files={files.filter((f) => f.owner_type === 'monitoring' && f.owner_id === report.id)}
          />
        </>
      )}
    </ActionDialog>
  );
}
