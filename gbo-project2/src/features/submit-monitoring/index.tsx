'use client';
import { useState } from 'react';
import type { RegistryRecord } from '@/entities/registry';
import { conditions } from '@/entities/monitoring';
import { api } from '@/shared/api/client';
import { currentPeriod } from '@/shared/lib/format';
import { ActionDialog, ActionForm, Field, SelectField } from '@/shared/ui';
type Props = {
  records: RegistryRecord[];
  equipmentId?: string;
  period?: string;
  csrf: string;
  onSaved: () => Promise<void>;
  compact?: boolean;
};
function MonitorForm({
  records,
  equipmentId,
  period,
  csrf,
  onSaved,
  onClose,
}: Props & { onClose: () => void }) {
  const equipment = records.filter(
    (r) => r.type === 'equipment' && !r.archived && r.data.status !== 'retired',
  );
  const [id, setId] = useState(equipmentId || equipment[0]?.id || '');
  const selected = equipment.find((r) => r.id === id),
    rooms = records.filter(
      (r) => r.type === 'room' && !r.archived && r.branch_id === selected?.branch_id,
    );
  return (
    <ActionForm
      label="Сохранить отчёт"
      onCancel={onClose}
      onSubmit={async (form) => {
        const body = new FormData();
        const data = Object.fromEntries(
          ['equipment_id', 'period', 'room_id', 'condition', 'location', 'notes'].map((k) => [
            k,
            form.get(k),
          ]),
        );
        body.set('data', JSON.stringify(data));
        for (const file of form.getAll('photos')) body.append('photos', file);
        await api('/api/monitoring', 'POST', body, csrf);
        await onSaved();
        onClose();
      }}
    >
      <SelectField
        label="Оборудование"
        name="equipment_id"
        required
        value={id}
        onChange={(e) => setId(e.target.value)}
        placeholder="Выберите оборудование"
        options={Object.fromEntries(
          equipment.map((r) => [r.id, `${r.name} · ${r.data.inventory}`]),
        )}
      />
      <Field
        name="period"
        label="Месяц отчёта"
        type="month"
        required
        min="2000-01"
        max={currentPeriod()}
        defaultValue={period || currentPeriod()}
      />
      <SelectField
        key={`room-${id}`}
        name="room_id"
        label="Фактическое помещение"
        required
        placeholder="Выберите помещение"
        defaultValue={selected?.data.room_id || ''}
        options={Object.fromEntries(rooms.map((r) => [r.id, r.name]))}
      />
      <SelectField
        name="condition"
        label="Состояние"
        required
        options={conditions}
        defaultValue="good"
      />
      <Field
        key={`location-${id}`}
        name="location"
        label="Точное место установки"
        required
        defaultValue={selected?.data.location}
        placeholder="Пост № 2, стенд у окна"
      />
      <label>
        <span>Замечания</span>
        <textarea name="notes" />
      </label>
      <div className="full">
        <Field
          name="photos"
          type="file"
          label="Фотографии на месте установки"
          accept=".jpg,.jpeg,.png,.webp"
          required
          multiple
          hint="От 1 до 10 свежих фотографий; до 10 МБ каждая, до 30 МБ суммарно."
        />
      </div>
      <div className="notice full">
        Сохранённый отчёт останется в истории. Место установки обновится в карточке, если это
        последний отчёт по месяцу. Сначала добавьте помещение в реестр.
      </div>
    </ActionForm>
  );
}
export function MonitoringDialog(props: Props) {
  return (
    <ActionDialog
      label={props.compact ? 'Заполнить' : 'Новый отчёт'}
      icon="camera"
      variant={props.compact ? 'compact' : 'primary'}
      title="Новый отчёт мониторинга"
      description="Зафиксируйте состояние оборудования и фактическое размещение."
    >
      {(close) => <MonitorForm {...props} onClose={close} />}
    </ActionDialog>
  );
}
