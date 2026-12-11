import Link from 'next/link';
import type { Branch } from '@/entities/branch';
import { kinds, statuses, type RegistryRecord, type RecordType } from '@/entities/registry';
import type { RegistryFile } from '@/entities/document';
import { Badge, DueDate, Icon, Empty } from '@/shared/ui';
export function RegistryTable({
  type,
  records,
  allRecords,
  branches,
  files,
  filtered = false,
}: {
  type: RecordType;
  records: RegistryRecord[];
  allRecords: RegistryRecord[];
  branches: Branch[];
  files: RegistryFile[];
  filtered?: boolean;
}) {
  if (!records.length)
    return (
      <Empty
        title={filtered ? 'Ничего не найдено' : 'Записей пока нет'}
        description={
          filtered
            ? 'Попробуйте другой запрос или сбросьте фильтры.'
            : 'Добавьте первую карточку с помощью кнопки вверху страницы.'
        }
        icon={type === 'personnel' ? 'people' : type}
      />
    );
  return (
    <>
      <div className="table-wrap">
        <table className="registry-table">
          <thead>
            <tr>
              <th>{type === 'personnel' ? 'Сотрудник' : 'Наименование'}</th>
              <th>Точка инспекции</th>
              <th>
                {type === 'equipment'
                  ? 'Размещение'
                  : type === 'personnel'
                    ? 'Квалификация'
                    : 'Назначение'}
              </th>
              <th>
                {type === 'equipment'
                  ? 'Поверка / аттестация'
                  : type === 'personnel'
                    ? 'Обучение / сертификат'
                    : 'Договор'}
              </th>
              <th>Документы</th>
              <th>Состояние</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => {
              const docs = files.filter((f) => f.owner_type === 'record' && f.owner_id === r.id),
                photo = docs.find((f) => f.mime.startsWith('image/'));
              return (
                <tr key={r.id}>
                  <td className="record-primary">
                    <div className="item-cell">
                      {photo ? (
                        <img
                          className="item-thumb"
                          src={`/files/${photo.id}`}
                          alt=""
                          loading="lazy"
                        />
                      ) : (
                        <div className="item-thumb">
                          <Icon name={type === 'personnel' ? 'people' : type} />
                        </div>
                      )}
                      <div>
                        <Link href={`/records/${r.id}`} className="cell-title">
                          {r.name}
                        </Link>
                        <span className="cell-sub">
                          {type === 'equipment'
                            ? `${kinds[r.data.kind] || ''} · ${r.data.inventory}`
                            : type === 'personnel'
                              ? r.data.position
                              : `№ ${r.data.number || '—'} · ${r.data.area || '—'} м²`}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td data-label="Точка инспекции">
                    {branches.find((b) => b.id === r.branch_id)?.name}
                  </td>
                  <td
                    data-label={
                      type === 'equipment'
                        ? 'Размещение'
                        : type === 'personnel'
                          ? 'Квалификация'
                          : 'Назначение'
                    }
                  >
                    <div>
                      {type === 'equipment' ? (
                        <>
                          {allRecords.find((x) => x.id === r.data.room_id)?.name || 'Не указано'}
                          <span className="cell-sub">{r.data.location || 'Место не указано'}</span>
                        </>
                      ) : type === 'personnel' ? (
                        r.data.specialization || r.data.education || '—'
                      ) : (
                        r.data.purpose || '—'
                      )}
                    </div>
                  </td>
                  <td
                    data-label={
                      type === 'equipment'
                        ? 'Поверка'
                        : type === 'personnel'
                          ? 'Обучение / сертификат'
                          : 'Договор'
                    }
                  >
                    <div>
                      {type === 'equipment' ? (
                        <DueDate value={r.data.verification_due} />
                      ) : type === 'personnel' ? (
                        <>
                          <span className="cell-sub">Обучение</span>
                          <DueDate value={r.data.training_due} />
                          <span className="cell-sub">Сертификат</span>
                          <DueDate value={r.data.certificate_due} />
                        </>
                      ) : (
                        <DueDate value={r.data.contract_due} />
                      )}
                    </div>
                  </td>
                  <td data-label="Документы">
                    <div>
                      Файлов: {docs.length}
                      {type === 'equipment' && !docs.some((f) => f.category === 'passport') && (
                        <span className="cell-sub">
                          <Badge color="amber">Нет паспорта</Badge>
                        </span>
                      )}
                    </div>
                  </td>
                  <td data-label="Состояние">
                    <Badge color={r.archived ? '' : r.data.status === 'repair' ? 'amber' : 'green'}>
                      {r.archived
                        ? 'В архиве'
                        : type === 'equipment'
                          ? statuses[r.data.status] || '—'
                          : 'Действующая запись'}
                    </Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
