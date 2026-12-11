'use client';

import { useState } from 'react';

import type { RegistryFile } from '@/entities/document';
import type { Branch } from '@/entities/branch';
import { fields, type RegistryRecord, type RecordType } from '@/entities/registry';

import { api } from '@/shared/api/client';
import { ActionDialog, ActionForm, Field, SelectField } from '@/shared/ui';

type Props = {
  type: RecordType;
  record?: RegistryRecord;
  contracts?: RegistryFile[];
  branches: Branch[];
  records: RegistryRecord[];
  branch: string;
  csrf: string;
  onSaved: () => Promise<void>;
};

function EditorForm({
  type,
  record,
  contracts = [],
  branches,
  records,
  branch,
  csrf,
  onSaved,
  onClose,
}: Props & { onClose: () => void }) {
  const [branchId, setBranchId] = useState(
    record?.branch_id || branch || branches.find((item) => item.status === 'active')?.id || '',
  );

  const data = record?.data || {
    kind: 'measurement',
    status: 'active',
    ownership: 'owned',
  };

  const rooms = records.filter(
    (item) => item.type === 'room' && !item.archived && item.branch_id === branchId,
  );

  return (
    <ActionForm
      onCancel={onClose}
      onSubmit={async (form) => {
        const recordData = Object.fromEntries(
          fields[type].map(([key]) => [key, String(form.get(key) || '')]),
        );

        const payload = {
          type,
          branch_id: branchId,
          name: String(form.get('name') || ''),
          data: recordData,
          archived: form.get('archived') === 'on',
        };

        const contractsToUpload = form
          .getAll('contracts')
          .filter((file): file is File => typeof file !== 'string' && file.size > 0);

        // Сначала сохраняем запись в PostgreSQL через FastAPI.
        const savedRecord = await api<RegistryRecord>(
          `/api/records${record ? `/${record.id}` : ''}`,
          record ? 'PATCH' : 'POST',
          payload,
          csrf,
        );

        // Договоры отправляем отдельным multipart-запросом.
        if (contractsToUpload.length > 0) {
          const uploadData = new FormData();

          uploadData.set('owner_type', 'record');
          uploadData.set('owner_id', savedRecord.id);
          uploadData.set('category', 'contract');
          uploadData.set('expires', String(recordData.contract_due || ''));

          for (const file of contractsToUpload) {
            uploadData.append('files', file);
          }

          await api('/api/files', 'POST', uploadData, csrf);
        }

        await onSaved();
        onClose();
      }}
    >
      <SelectField
        label="Точка инспекции"
        value={branchId}
        onChange={(event) => setBranchId(event.target.value)}
        disabled={!!record}
        required
        placeholder="Выберите точку"
        options={Object.fromEntries(
          branches
            .filter((item) => item.status === 'active' || item.id === record?.branch_id)
            .map((item) => [item.id, item.name]),
        )}
      />

      <Field
        name="name"
        label={type === 'personnel' ? 'ФИО сотрудника' : 'Наименование'}
        required
        defaultValue={record?.name}
      />

      <div className="form-section">Основные сведения</div>

      {fields[type].map(([key, label, kind = 'text', options, required]) =>
        key === 'contract_due' ? (
          <div className="full" key={key}>
            <div className="form-grid">
              <Field name={key} label={label} type="date" defaultValue={data[key]} />

              <Field
                name="contracts"
                label="Прикрепить договор"
                type="file"
                accept=".pdf,.doc,.docx"
                multiple
                hint="PDF или Word (.doc, .docx). До 10 файлов, до 10 МБ каждый, до 30 МБ суммарно."
              />
            </div>

            {!!contracts.length && (
              <div className="section-gap">
                <span className="muted small">
                  Уже прикреплены (новые файлы добавятся к списку):
                </span>

                {contracts.map((file) => (
                  <div key={file.id}>
                    <a className="small" href={`/api/files/${file.id}?download`} download>
                      {file.name}
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : kind === 'select' ? (
          <SelectField
            key={key}
            name={key}
            label={label}
            options={options || {}}
            defaultValue={data[key] || Object.keys(options || {})[0]}
            required
          />
        ) : kind === 'rooms' ? (
          <SelectField
            key={`${key}-${branchId}`}
            name={key}
            label={label}
            options={Object.fromEntries(rooms.map((item) => [item.id, item.name]))}
            defaultValue={rooms.some((item) => item.id === data[key]) ? data[key] : ''}
            placeholder="Не выбрано"
          />
        ) : kind === 'textarea' ? (
          <label className="full" key={key}>
            <span>{label}</span>
            <textarea name={key} defaultValue={data[key]} />
          </label>
        ) : (
          <Field
            key={key}
            name={key}
            label={label}
            type={kind}
            required={required}
            defaultValue={data[key]}
            min={kind === 'number' ? 0.01 : undefined}
            step={kind === 'number' ? 0.01 : undefined}
          />
        ),
      )}

      {record && (
        <label className="checkbox-label full">
          <input name="archived" type="checkbox" defaultChecked={!!record.archived} />
          <span>Перенести в архив</span>
        </label>
      )}
    </ActionForm>
  );
}

export function RecordEditor(props: Props) {
  const title = props.record
    ? 'Изменить карточку'
    : {
        equipment: 'Новое оборудование',
        personnel: 'Новый сотрудник',
        room: 'Новое помещение',
      }[props.type];

  return (
    <ActionDialog
      label={props.record ? 'Изменить' : title}
      icon={props.record ? 'edit' : 'plus'}
      variant={props.record ? '' : 'primary'}
      title={title}
      description="После сохранения можно прикрепить фотографии и документы."
    >
      {(close) => <EditorForm {...props} onClose={close} />}
    </ActionDialog>
  );
}
