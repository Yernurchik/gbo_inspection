'use client';

import { useState, type ReactNode, type FormEvent } from 'react';
import { Button } from './primitives';

export function ActionForm({
  children,
  onSubmit,
  onCancel,
  label = 'Сохранить',
  busyLabel = 'Сохранение…',
  actions,
  locked = false,
}: {
  children: ReactNode;
  onSubmit: (data: FormData) => Promise<void>;
  onCancel?: () => void;
  label?: string;
  busyLabel?: string;
  actions?: ReactNode;
  locked?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (locked || busy) return;

    const data = new FormData(event.currentTarget);

    setBusy(true);
    setError('');

    try {
      await onSubmit(data);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось сохранить');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className="form-grid">{children}</div>

        <div className="form-error" role="alert">
          {error}
        </div>

        <div className="form-actions">
          {actions}

          {onCancel && <Button onClick={onCancel}>Отмена</Button>}

          <Button type="submit" variant="primary" disabled={busy || locked}>
            {busy ? busyLabel : label}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
