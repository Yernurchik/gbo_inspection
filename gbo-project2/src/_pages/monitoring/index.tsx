'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ReportDialog } from '@/widgets/monitoring-report';
import { useRegistry } from '@/features/load-registry';
import { MonitoringDialog } from '@/features/submit-monitoring';
import { conditions } from '@/entities/monitoring';
import { PageHeading, Panel, Stat, Search, Tabs, Field, Badge, Empty } from '@/shared/ui';
import { currentPeriod, matches, dateFormat } from '@/shared/lib/format';
export function MonitoringPage() {
  const { state, branch, csrf, refresh } = useRegistry(),
    [period, setPeriod] = useState(currentPeriod()),
    [tab, setTab] = useState('all'),
    [search, setSearch] = useState('');
  const records = state.records.filter((r) => !branch || r.branch_id === branch),
    equipment = records.filter(
      (r) => r.type === 'equipment' && !r.archived && r.data.status !== 'retired',
    ),
    reports = state.monitoring.filter(
      (m) => m.period === period && (!branch || m.branch_id === branch),
    );
  const activeReports = reports.filter((m) => equipment.some((r) => r.id === m.equipment_id)),
    history = reports.filter((m) => !equipment.some((r) => r.id === m.equipment_id));
  const list = equipment.filter((r) => {
    const report = reports.find((m) => m.equipment_id === r.id);
    return (
      (tab === 'all' || (tab === 'done' && report) || (tab === 'todo' && !report)) &&
      matches(r, search)
    );
  });
  return (
    <>
      <PageHeading
        title="Ежемесячный мониторинг"
        description="Наличие, состояние и фотофиксация места установки"
      >
        <Field
          label="Месяц отчёта"
          type="month"
          min="2000-01"
          max={currentPeriod()}
          value={period}
          onChange={(e) => e.target.value && setPeriod(e.target.value)}
        />
        <MonitoringDialog records={records} period={period} csrf={csrf} onSaved={refresh} />
      </PageHeading>
      <div className="stats">
        <Stat
          label="Всего оборудования"
          value={equipment.length}
          foot="Действующие карточки"
          icon="equipment"
        />
        <Stat
          label="Проверено"
          value={activeReports.length}
          foot="Отчёты за выбранный месяц"
          icon="check"
        />
        <Stat
          label="Ожидает отчёта"
          value={equipment.length - activeReports.length}
          foot="Требуется фотофиксация"
          icon="camera"
        />
        <Stat
          label="С замечаниями"
          value={activeReports.filter((m) => m.condition !== 'good').length}
          foot="Проверьте состояние"
          icon="warning"
        />
      </div>
      <Panel>
        <div className="toolbar">
          <Tabs
            value={tab}
            onChange={setTab}
            options={{ all: 'Всё оборудование', todo: 'Ожидает отчёта', done: 'Проверено' }}
          />
          <Search value={search} onChange={setSearch} />
        </div>
        {list.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Оборудование</th>
                  <th>Точка / помещение</th>
                  <th>Отчёт за месяц</th>
                  <th>Состояние</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((r) => {
                  const report = reports.find((m) => m.equipment_id === r.id);
                  return (
                    <tr key={r.id}>
                      <td>
                        <Link className="cell-title" href={`/records/${r.id}`}>
                          {r.name}
                        </Link>
                        <span className="cell-sub">Инв. № {r.data.inventory}</span>
                      </td>
                      <td>
                        {state.branches.find((b) => b.id === r.branch_id)?.name}
                        <span className="cell-sub">
                          {state.records.find((x) => x.id === (report?.room_id || r.data.room_id))
                            ?.name || 'Не указано'}
                        </span>
                      </td>
                      <td>
                        <Badge color={report ? 'green' : 'amber'}>
                          {report ? 'Сохранён' : 'Ожидает отчёта'}
                        </Badge>
                        {report && (
                          <span className="cell-sub">
                            {
                              state.files.filter(
                                (f) => f.owner_type === 'monitoring' && f.owner_id === report.id,
                              ).length
                            }{' '}
                            фото · {dateFormat(report.created_at)}
                          </span>
                        )}
                      </td>
                      <td>
                        {report ? (
                          <Badge
                            color={
                              report.condition === 'good'
                                ? 'green'
                                : report.condition === 'faulty'
                                  ? 'red'
                                  : 'amber'
                            }
                          >
                            {conditions[report.condition]}
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        {report ? (
                          <ReportDialog
                            report={report}
                            records={state.records}
                            branches={state.branches}
                            files={state.files}
                          />
                        ) : (
                          <MonitoringDialog
                            records={records}
                            equipmentId={r.id}
                            period={period}
                            csrf={csrf}
                            onSaved={refresh}
                            compact
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="Нет оборудования для выбранного фильтра"
            description="Измените фильтр или добавьте оборудование и помещение в реестр."
            icon="calendar"
          />
        )}
      </Panel>
      {!!history.length && (
        <Panel className="section-gap" title="Отчёты по архивному и списанному оборудованию">
          <div className="panel-body">
            {history.map((m) => (
              <div className="row-between section-gap" key={m.id}>
                <span>{state.records.find((r) => r.id === m.equipment_id)?.name}</span>
                <ReportDialog
                  report={m}
                  records={state.records}
                  branches={state.branches}
                  files={state.files}
                />
              </div>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}
