'use client';
import type { RegistryRecord } from '@/entities/registry';
import { categories } from '@/entities/document';
import { api } from '@/shared/api/client';
import { ActionDialog, ActionForm, Field, SelectField } from '@/shared/ui';
export function UploadDialog({
  records,
  ownerType = 'record',
  ownerId,
  csrf,
  onSaved,
  compact = false,
  contract = false,
  expires = '',
}: {
  records: RegistryRecord[];
  ownerType?: 'record' | 'branch';
  ownerId?: string;
  csrf: string;
  onSaved: () => Promise<void>;
  compact?: boolean;
  contract?: boolean;
  expires?: string;
}) {
  return (
    <ActionDialog
      label={contract ? 'Прикрепить договор' : 'Загрузить файлы'}
      icon="upload"
      variant={compact ? 'compact' : 'primary'}
      title={contract ? 'Договор помещения' : 'Документы и фотографии'}
      description="Файлы сохраняются на сервере и связываются с карточкой."
    >
      {(close) => (
        <ActionForm
          label="Загрузить"
          onCancel={close}
          onSubmit={async (form) => {
            await api('/api/files', 'POST', form, csrf);
            await onSaved();
            close();
          }}
        >
          <input type="hidden" name="owner_type" value={ownerType} />
          {ownerId ? (
            <input type="hidden" name="owner_id" value={ownerId} />
          ) : (
            <SelectField
              name="owner_id"
              label="Запись реестра"
              required
              placeholder="Выберите запись"
              options={Object.fromEntries(
                records.filter((r) => !r.archived).map((r) => [r.id, r.name]),
              )}
            />
          )}
          {contract ? (
            <>
              <input type="hidden" name="category" value="contract" />
              <input type="hidden" name="expires" value={expires} />
              <p className="full muted small">
                PDF или Word. Новые файлы добавятся к уже сохранённым договорам помещения.
              </p>
            </>
          ) : (
            <>
              <SelectField
                name="category"
                label="Категория"
                options={Object.fromEntries(
                  Object.entries(categories).filter(([k]) => k !== 'monitoring'),
                )}
                defaultValue={
                  records.find((r) => r.id === ownerId)?.type === 'equipment' ? 'passport' : 'other'
                }
              />
              <Field name="expires" label="Документ действителен до" type="date" />
            </>
          )}
          <div className="full">
            <Field
              name="files"
              type="file"
              label="Файлы"
              required
              multiple
              accept={contract ? '.pdf,.doc,.docx' : '.pdf,.doc,.docx,.jpg,.jpeg,.png,.webp'}
              hint="До 10 файлов, до 10 МБ каждый, до 30 МБ суммарно. Договор — PDF или Word; паспорт — только PDF."
            />
          </div>
        </ActionForm>
      )}
    </ActionDialog>
  );
}
