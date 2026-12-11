'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ReportDialog } from '@/widgets/monitoring-report';
import { useRegistry } from '@/features/load-registry';
import { UploadDialog } from '@/features/upload-documents';
import { categories } from '@/entities/document';
import { PageHeading, Panel, Search, Tabs, DueDate, Empty, Icon } from '@/shared/ui';
import { matches, due, dateFormat, byteFormat } from '@/shared/lib/format';
export function DocumentsPage() {
  const { state, branch, csrf, refresh } = useRegistry(),
    [search, setSearch] = useState(''),
    [tab, setTab] = useState('all');
  const records = state.records.filter((r) => !branch || r.branch_id === branch),
    list = state.files.filter(
      (f) =>
        (!branch || f.branch_id === branch) &&
        (tab === 'all' ||
          tab === f.category ||
          (tab === 'expired' && (due(f.expires).days ?? 1) < 0)) &&
        matches(
          {
            ...f,
            owner: state.records.find((r) => r.id === f.owner_id)?.name,
            branch: state.branches.find((b) => b.id === f.branch_id)?.name,
          },
          search,
        ),
    );
  return (
    <>
      <PageHeading
        title="Документы и фотографии"
        description="Паспорта PDF, сертификаты, обучение и история фотофиксации"
      >
        <UploadDialog records={records} csrf={csrf} onSaved={refresh} />
      </PageHeading>
      <Panel>
        <div className="toolbar">
          <Tabs
            value={tab}
            onChange={setTab}
            options={{
              all: 'Все файлы',
              passport: 'Паспорта',
              contract: 'Договоры',
              certificate: 'Сертификаты',
              monitoring: 'Фото мониторинга',
              expired: 'Просроченные',
            }}
          />
          <Search value={search} onChange={setSearch} placeholder="Файл, сотрудник, оборудование" />
        </div>
        {list.length ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Файл</th>
                    <th>Категория</th>
                    <th>Связь с реестром</th>
                    <th>Действует до</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((f) => {
                    const report = state.monitoring.find((m) => m.id === f.owner_id);
                    return (
                      <tr key={f.id}>
                        <td>
                          <a
                            className="cell-title"
                            href={`/files/${f.id}`}
                            target="_blank"
                            rel="noopener"
                          >
                            {f.name}
                          </a>
                          <span className="cell-sub">
                            {byteFormat(f.size)} · {dateFormat(f.created_at)}
                          </span>
                        </td>
                        <td>{categories[f.category] || f.category}</td>
                        <td>
                          {f.owner_type === 'record' ? (
                            <Link href={`/records/${f.owner_id}`}>
                              {state.records.find((r) => r.id === f.owner_id)?.name || 'Карточка'}
                            </Link>
                          ) : report ? (
                            <ReportDialog
                              report={report}
                              records={state.records}
                              branches={state.branches}
                              files={state.files}
                            />
                          ) : (
                            <Link href="/branches">Документ точки</Link>
                          )}
                          <span className="cell-sub">
                            {state.branches.find((b) => b.id === f.branch_id)?.name}
                          </span>
                        </td>
                        <td>
                          {f.expires ? (
                            <DueDate value={f.expires} />
                          ) : (
                            <span className="muted">Без срока</span>
                          )}
                        </td>
                        <td>
                          <a className="btn compact" href={`/files/${f.id}?download`} download>
                            <Icon name="download" />
                            Скачать
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span>Файлов: {list.length}</span>
              <span>Объём: {byteFormat(list.reduce((n, f) => n + f.size, 0))}</span>
            </div>
          </>
        ) : (
          <Empty
            title="Файлы не найдены"
            description="Загрузите документы или измените фильтр."
            icon="file"
          />
        )}
      </Panel>
    </>
  );
}
