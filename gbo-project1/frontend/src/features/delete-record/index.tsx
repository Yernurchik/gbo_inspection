'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/shared/api/client';
import { Button, Dialog } from '@/shared/ui';

interface Props {
  recordId: string;
  recordName: string;
  targetHref: string;
  csrf: string;
}

export function DeleteRecordButton({ recordId, recordName, targetHref, csrf }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleDelete() {
    setLoading(true);
    setError('');

    try {
      await api<{ deleted: boolean }>(`/api/records/${recordId}`, 'DELETE', undefined, csrf);

      setOpen(false);
      router.replace(targetHref);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось удалить запись');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        icon="trash"
        variant="danger"
        onClick={() => {
          setError('');
          setOpen(true);
        }}
      >
        Удалить
      </Button>

      <Dialog
        open={open}
        onClose={() => !loading && setOpen(false)}
        title="Удалить запись?"
        description="Это действие нельзя отменить."
      >
        <p>Вы действительно хотите удалить карточку «{recordName}»?</p>

        {error && <div className="form-error">{error}</div>}

        <div className="form-actions">
          <Button variant="ghost" disabled={loading} onClick={() => setOpen(false)}>
            Отмена
          </Button>
          <Button variant="danger" icon="trash" disabled={loading} onClick={handleDelete}>
            {loading ? 'Удаление…' : 'Да, удалить'}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
