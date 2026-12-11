'use client';

import { useState } from 'react';
import type { Branch } from '@/entities/branch';
import { api } from '@/shared/api/client';
import { ActionDialog, ActionForm, Button, Field, SelectField } from '@/shared/ui';

export function BranchEditor({
  branch,
  csrf,
  onSaved,
}: {
  branch?: Branch;
  csrf: string;
  onSaved: () => Promise<void>;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  async function handleDelete(close: () => void) {
    if (!branch || deleting) return;

    setDeleting(true);
    setDeleteError('');

    try {
      await api(`/api/branches/${branch.id}`, 'DELETE', undefined, csrf);
      await onSaved();
      close();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Не удалось удалить точку инспекции');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <ActionDialog
      label={branch ? 'Настройки' : 'Добавить точку'}
      icon={branch ? 'edit' : 'plus'}
      variant={branch ? 'compact' : 'primary'}
      title={branch ? 'Настройки точки' : 'Новая точка инспекции'}
    >
      {(close) => (
        <ActionForm
          onCancel={close}
          locked={confirmDelete || deleting}
          actions={
            branch ? (
              <>
                {deleteError && (
                  <div className="form-error" role="alert">
                    {deleteError}
                  </div>
                )}

                {confirmDelete ? (
                  <>
                    <span>Удалить точку «{branch.name}»?</span>

                    <Button disabled={deleting} onClick={() => setConfirmDelete(false)}>
                      Не удалять
                    </Button>

                    <Button
                      variant="danger"
                      icon="trash"
                      disabled={deleting}
                      onClick={() => handleDelete(close)}
                    >
                      {deleting ? 'Удаление…' : 'Да, удалить'}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="danger"
                    icon="trash"
                    onClick={() => {
                      setDeleteError('');
                      setConfirmDelete(true);
                    }}
                  >
                    Удалить
                  </Button>
                )}
              </>
            ) : undefined
          }
          onSubmit={async (form) => {
            await api(
              `/api/branches${branch ? '/' + branch.id : ''}`,
              branch ? 'PATCH' : 'POST',
              Object.fromEntries(form),
              csrf,
            );

            await onSaved();
            close();
          }}
        >
          <Field name="name" label="Название точки" required defaultValue={branch?.name} />

          <Field name="city" label="Город" required defaultValue={branch?.city} />

          <Field name="address" label="Адрес" required defaultValue={branch?.address} />

          <Field name="manager" label="Ответственный" defaultValue={branch?.manager} />

          <Field name="phone" label="Телефон" type="tel" defaultValue={branch?.phone} />

          {branch && (
            <SelectField
              name="status"
              label="Доступ точки"
              defaultValue={branch.status}
              options={{
                active: 'Действующая',
                pending: 'Ожидает одобрения',
                rejected: 'Доступ закрыт',
              }}
            />
          )}
        </ActionForm>
      )}
    </ActionDialog>
  );
}
