'use client';
import { useEffect, useState } from 'react';
import { RegistryTable } from '@/widgets/registry-table';
import { useRegistry } from '@/features/load-registry';
import { RecordEditor } from '@/features/manage-record';
import { ExportButton } from '@/features/export-registry';
import { recordLabels, type RecordType, type RegistryRecord } from '@/entities/registry';
import { matches, due } from '@/shared/lib/format';
import { PageHeading, Panel, Search, Tabs, Button, Icon } from '@/shared/ui';
export function RegistryPage({ type }: { type: RecordType }) {
  const { state, branch, csrf, refresh } = useRegistry();
  const [search, setSearch] = useState(''),
    [kind, setKind] = useState('all'),
    [archived, setArchived] = useState(false),
    [attention, setAttention] = useState('all'),
    [sort, setSort] = useState('name'),
    [page, setPage] = useState(1);
  useEffect(() => setPage(1), [search, kind, archived, attention, sort, branch, type]);
  const base = state.records.filter(
    (r) => r.type === type && (!branch || r.branch_id === branch) && !!r.archived === archived,
  );
  const deadlines = (r: RegistryRecord) =>
    (type === 'equipment'
      ? [r.data.verification_due]
      : type === 'personnel'
        ? [r.data.training_due, r.data.certificate_due]
        : [r.data.contract_due]
    )
      .filter(Boolean)
      .sort();
  const deadline = (r: RegistryRecord) => deadlines(r)[0] || '';
  const expired = (r: RegistryRecord) =>
    deadlines(r).some((date) => (due(date).days ?? Infinity) < 0);
  const upcoming = (r: RegistryRecord) =>
    deadlines(r).some((date) => {
      const days = due(date).days;
      return days !== null && days >= 0 && days <= 30;
    });
  const noPassport = (r: RegistryRecord) =>
    !state.files.some(
      (f) => f.owner_type === 'record' && f.owner_id === r.id && f.category === 'passport',
    );
  const filtered = !!search || kind !== 'all' || attention !== 'all';
  const records = base
    .filter(
      (r) =>
        (type !== 'equipment' || kind === 'all' || r.data.kind === kind) &&
        (attention === 'all' ||
          (attention === 'expired' && expired(r)) ||
          (attention === 'soon' && upcoming(r)) ||
          (attention === 'passport' && noPassport(r))) &&
        matches(
          { ...r, branch: state.branches.find((b) => b.id === r.branch_id)?.name },
          search.trim(),
        ),
    )
    .sort((a, b) =>
      sort === 'newest'
        ? b.created_at.localeCompare(a.created_at)
        : sort === 'due'
          ? (deadline(a) || '9999').localeCompare(deadline(b) || '9999')
          : a.name.localeCompare(b.name, 'ru', { numeric: true }),
    );
  const pages = Math.max(1, Math.ceil(records.length / 20)),
    currentPage = Math.min(page, pages);
  const reset = () => {
    setSearch('');
    setKind('all');
    setAttention('all');
  };
  return (
    <>
      <PageHeading
        title={recordLabels[type]}
        description={
          {
            equipment: 'Средства измерений и испытательное оборудование',
            personnel: 'Данные сотрудников, обучение и сертификаты',
            room: 'Помещения, условия работы и документы',
          }[type]
        }
      >
        <ExportButton
          type={type}
          records={records}
          allRecords={state.records}
          branches={state.branches}
        />
        <RecordEditor
          type={type}
          branches={state.branches}
          records={state.records}
          branch={branch}
          csrf={csrf}
          onSaved={refresh}
        />
      </PageHeading>
      <div className="filter-cards" role="group" aria-label="Контроль сроков">
        {[
          ['all', archived ? 'В архиве' : 'Всего в реестре', base.length, 'equipment'],
          ['expired', 'Просроченные сроки', base.filter(expired).length, 'warning'],
          ['soon', 'Истекают за 30 дней', base.filter(upcoming).length, 'clock'],
          ...(type === 'equipment'
            ? [['passport', 'Без паспорта PDF', base.filter(noPassport).length, 'file']]
            : []),
        ].map(([key, label, count, icon]) => (
          <button
            key={key}
            type="button"
            className={`filter-card ${attention === key ? 'selected' : ''}`}
            aria-pressed={attention === key}
            onClick={() => setAttention(String(key))}
          >
            <Icon name={String(icon)} />
            <span>{label}</span>
            <strong>{count}</strong>
          </button>
        ))}
      </div>
      <Panel>
        <div className="toolbar registry-toolbar">
          {type === 'equipment' ? (
            <Tabs
              value={kind}
              onChange={setKind}
              options={{
                all: 'Всё оборудование',
                measurement: 'Средства измерений',
                testing: 'Испытательное',
              }}
            />
          ) : (
            <strong>{recordLabels[type]}</strong>
          )}
          <Button
            icon="archive"
            aria-pressed={archived}
            variant={archived ? 'primary compact' : 'compact'}
            onClick={() => {
              setArchived(!archived);
              reset();
            }}
          >
            {archived ? 'Вернуться к действующим' : 'Архив'}
          </Button>
        </div>
        <div className="registry-filters">
          <Search
            value={search}
            onChange={setSearch}
            placeholder={
              type === 'equipment'
                ? 'Название, номер или точка'
                : type === 'personnel'
                  ? 'ФИО, должность или точка'
                  : 'Помещение, адрес или точка'
            }
          />
          <label className="sort-control">
            <span>Порядок</span>
            <select aria-label="Сортировка" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="name">По названию</option>
              <option value="newest">Сначала новые</option>
              <option value="due">По ближайшему сроку</option>
            </select>
          </label>
          {filtered && (
            <Button variant="ghost compact" icon="close" onClick={reset}>
              Сбросить фильтры
            </Button>
          )}
          <span className="result-count" role="status">
            Найдено: <strong>{records.length}</strong>
          </span>
        </div>
        <RegistryTable
          type={type}
          records={records.slice((currentPage - 1) * 20, currentPage * 20)}
          allRecords={state.records}
          branches={state.branches}
          files={state.files}
          filtered={filtered}
        />
        {!!records.length && (
          <div className="table-footer">
            <span>
              {(currentPage - 1) * 20 + 1}–{Math.min(currentPage * 20, records.length)} из{' '}
              {records.length}
            </span>
            {pages > 1 && (
              <div className="pagination">
                <Button
                  variant="compact"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Назад
                </Button>
                <span>
                  Страница {currentPage} из {pages}
                </span>
                <Button
                  variant="compact"
                  disabled={currentPage === pages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Далее
                </Button>
              </div>
            )}
          </div>
        )}
      </Panel>
    </>
  );
}
