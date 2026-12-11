'use client';
import Link from 'next/link';
import { ReportDialog } from '@/widgets/monitoring-report';
import { useRegistry } from '@/features/load-registry';
import { RecordEditor } from '@/features/manage-record';
import { DeleteRecordButton } from '@/features/delete-record';
import { UploadDialog } from '@/features/upload-documents';
import { MonitoringDialog } from '@/features/submit-monitoring';
import { FileCards } from '@/entities/document';
import { fields, recordLabels } from '@/entities/registry';
import { conditions } from '@/entities/monitoring';
import { PageHeading, Panel, Badge, Empty } from '@/shared/ui';
import { dateFormat, monthFormat } from '@/shared/lib/format';
export function RecordDetailsPage({ id }: { id: string }) {
  const { state, csrf, refresh } = useRegistry(),
    r = state.records.find((r) => r.id === id);
  if (!r) return <Empty title="Запись не найдена" description="Откройте соответствующий реестр." />;
  const files = state.files.filter((f) => f.owner_type === 'record' && f.owner_id === r.id),
    reports = state.monitoring.filter((m) => m.equipment_id === r.id);
  return (
    <>
      <Link className="back" href={`/${r.type === 'room' ? 'rooms' : r.type}`}>
        ← К реестру «{recordLabels[r.type]}»
      </Link>
      <PageHeading
        title={r.name}
        description={`${state.branches.find((b) => b.id === r.branch_id)?.name || ''}${r.archived ? ' · Архив' : ''}`}
      >
        <RecordEditor
          record={r}
          contracts={files.filter((f) => f.category === 'contract')}
          type={r.type}
          branches={state.branches}
          records={state.records}
          branch={r.branch_id}
          csrf={csrf}
          onSaved={refresh}
        />
        <UploadDialog records={state.records} ownerId={r.id} csrf={csrf} onSaved={refresh} />
        <DeleteRecordButton
          recordId={r.id}
          recordName={r.name}
          targetHref={`/${r.type === 'room' ? 'rooms' : r.type}`}
          csrf={csrf}
        />
      </PageHeading>
      <Panel
        title="Данные карточки"
        action={
          <Badge color={r.archived ? '' : 'green'}>
            {r.archived ? 'В архиве' : 'Действующая запись'}
          </Badge>
        }
      >
        <div className="detail-summary">
          {fields[r.type].map(([key, label, type, options]) => (
            <div className="detail-field" key={key}>
              <span>{label}</span>
              <strong>
                {type === 'select'
                  ? options?.[r.data[key]] || r.data[key] || '—'
                  : type === 'rooms'
                    ? state.records.find((x) => x.id === r.data[key])?.name || '—'
                    : type === 'date'
                      ? dateFormat(r.data[key])
                      : r.data[key] || '—'}
              </strong>
              {r.type === 'room' && key === 'contract_due' && (
                <div className="section-gap">
                  <UploadDialog
                    records={state.records}
                    ownerId={r.id}
                    csrf={csrf}
                    onSaved={refresh}
                    compact
                    contract
                    expires={r.data.contract_due || ''}
                  />
                  {files
                    .filter((f) => f.category === 'contract')
                    .map((f) => (
                      <div key={f.id} className="section-gap">
                        <a className="small" href={`/files/${f.id}?download`} download>
                          {f.name}
                        </a>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Panel>
      <Panel
        className="detail-section"
        title="Документы и фотографии"
        description="Паспорта, подтверждающие документы и изображения"
        action={<Badge>{files.length} файлов</Badge>}
      >
        <div className="panel-body">
          {files.length ? (
            <FileCards files={files} />
          ) : (
            <Empty
              title="Документы пока не прикреплены"
              description="Нажмите «Загрузить файлы», чтобы добавить фотографии, PDF или Word."
              icon="file"
            />
          )}
        </div>
      </Panel>
      {r.type === 'equipment' && (
        <Panel
          className="detail-section"
          title="История мониторинга"
          description="Фотофиксация фактического места установки"
          action={
            !r.archived && r.data.status !== 'retired' ? (
              <MonitoringDialog
                records={state.records.filter((x) => x.branch_id === r.branch_id)}
                equipmentId={r.id}
                csrf={csrf}
                onSaved={refresh}
              />
            ) : undefined
          }
        >
          {reports.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Месяц</th>
                    <th>Размещение</th>
                    <th>Состояние</th>
                    <th>Фотографии</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {reports.map((m) => (
                    <tr key={m.id}>
                      <td>{monthFormat(m.period)}</td>
                      <td>
                        {state.records.find((x) => x.id === m.room_id)?.name}
                        <span className="cell-sub">{m.location}</span>
                      </td>
                      <td>
                        <Badge
                          color={
                            m.condition === 'good'
                              ? 'green'
                              : m.condition === 'faulty'
                                ? 'red'
                                : 'amber'
                          }
                        >
                          {conditions[m.condition]}
                        </Badge>
                      </td>
                      <td>
                        {
                          state.files.filter(
                            (f) => f.owner_type === 'monitoring' && f.owner_id === m.id,
                          ).length
                        }
                      </td>
                      <td>
                        <ReportDialog
                          report={m}
                          records={state.records}
                          branches={state.branches}
                          files={state.files}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="Мониторинг ещё не проводился"
              description="Создайте первый отчёт с фотографиями места установки."
              icon="calendar"
            />
          )}
        </Panel>
      )}
    </>
  );
}
