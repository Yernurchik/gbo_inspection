'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRegistry } from '@/features/load-registry';
import { BranchEditor } from '@/features/manage-branch';
import { UploadDialog } from '@/features/upload-documents';
import { FileCards } from '@/entities/document';
import { PageHeading, Panel, Search, Badge, Icon, Empty } from '@/shared/ui';
import { matches } from '@/shared/lib/format';
export function BranchesPage() {
  const { state, user, branch, setBranch, csrf, refresh } = useRegistry(),
    [search, setSearch] = useState('');
  const list = state.branches.filter((b) => (!branch || b.id === branch) && matches(b, search));
  return (
    <>
      <PageHeading
        title="Точки инспекции"
        description="Места деятельности, ответственные и доступ к реестрам"
      >
        {user?.role === 'admin' && <BranchEditor csrf={csrf} onSaved={refresh} />}
      </PageHeading>
      <div className="toolbar">
        <Search value={search} onChange={setSearch} placeholder="Название, город, адрес" />
      </div>
      <div className="card-grid">
        {list.map((b) => (
          <article key={b.id} className="branch-card">
            <div className="row-between">
              <Icon name="pin" />
              <Badge
                color={b.status === 'active' ? 'green' : b.status === 'pending' ? 'amber' : 'red'}
              >
                {
                  {
                    active: 'Действующая',
                    pending: 'Ожидает одобрения',
                    rejected: 'Доступ закрыт',
                  }[b.status]
                }
              </Badge>
            </div>
            <h2>{b.name}</h2>
            <p>
              {b.city} · {b.address}
              <br />
              {b.manager || 'Ответственный не указан'}
              <br />
              {b.phone}
            </p>
            <div className="card-meta">
              <span>
                {
                  state.records.filter(
                    (r) => r.branch_id === b.id && !r.archived && r.type === 'equipment',
                  ).length
                }{' '}
                ед. оборудования
              </span>
              <span>
                {
                  state.records.filter(
                    (r) => r.branch_id === b.id && !r.archived && r.type === 'personnel',
                  ).length
                }{' '}
                сотрудников
              </span>
            </div>
            <div className="card-actions">
              <Link className="btn compact" href="/dashboard" onClick={() => setBranch(b.id)}>
                Открыть реестр
              </Link>
              {user?.role === 'admin' && <BranchEditor branch={b} csrf={csrf} onSaved={refresh} />}
              <UploadDialog
                records={state.records}
                ownerType="branch"
                ownerId={b.id}
                csrf={csrf}
                onSaved={refresh}
                compact
              />
            </div>
            {state.files.some((f) => f.owner_type === 'branch' && f.owner_id === b.id) && (
              <details className="section-gap">
                <summary>Документы точки</summary>
                <FileCards
                  files={state.files.filter(
                    (f) => f.owner_type === 'branch' && f.owner_id === b.id,
                  )}
                />
              </details>
            )}
          </article>
        ))}
      </div>
      {!list.length && (
        <Panel>
          <Empty
            title="Точек пока нет"
            description="Добавьте точку инспекции или измените фильтр."
            icon="pin"
          />
        </Panel>
      )}
    </>
  );
}
