'use client';

import { useState } from 'react';

import type { Branch } from '@/entities/branch';
import type { User } from '@/entities/session';

import { api } from '@/shared/api/client';
import { ActionDialog, ActionForm, Field, SelectField } from '@/shared/ui';

interface UserEditorProps {
  branches: Branch[];
  branch: string;
  csrf: string;
  onSaved: () => Promise<void>;
}

function CreateUserForm({
  branches,
  branch,
  csrf,
  onSaved,
  onClose,
}: UserEditorProps & { onClose: () => void }) {
  const [role, setRole] = useState<User['role']>('member');

  return (
    <ActionForm
      onCancel={onClose}
      onSubmit={async (form) => {
        await api('/api/users', 'POST', Object.fromEntries(form), csrf);
        await onSaved();
        onClose();
      }}
    >
      <Field name="name" label="ФИО" required autoComplete="name" />

      <Field name="email" label="Электронная почта" type="email" required autoComplete="email" />

      <Field
        name="username"
        label="Логин"
        minLength={3}
        maxLength={32}
        autoComplete="username"
        hint="Необязательно. 3–32 символа: латинские буквы, цифры, точка, дефис, подчёркивание"
      />

      <SelectField
        name="role"
        label="Роль"
        required
        value={role}
        onChange={(event) => setRole(event.target.value === 'admin' ? 'admin' : 'member')}
        options={{
          member: 'Ответственный точки',
          admin: 'Администратор',
        }}
      />

      {role === 'member' && (
        <SelectField
          name="branch_id"
          label="Точка"
          defaultValue={branch}
          required
          placeholder="Выберите точку"
          options={Object.fromEntries(
            branches.filter((item) => item.status === 'active').map((item) => [item.id, item.name]),
          )}
        />
      )}

      <Field
        name="password"
        label="Начальный пароль"
        type="password"
        required
        minLength={10}
        autoComplete="new-password"
      />

      <div className="notice full">
        {role === 'admin'
          ? 'Администратор получает доступ ко всем точкам, документам и управлению пользователями. Он также сможет создавать других администраторов.'
          : 'Ответственный получает доступ только к выбранной точке. Если нужной точки нет, сначала добавьте её в разделе «Точки инспекции».'}
      </div>
    </ActionForm>
  );
}

export function UserEditor(props: UserEditorProps) {
  return (
    <ActionDialog label="Добавить пользователя" title="Новый пользователь">
      {(close) => <CreateUserForm {...props} onClose={close} />}
    </ActionDialog>
  );
}

export function UserActions({
  user,
  csrf,
  onSaved,
}: {
  user: User;
  csrf: string;
  onSaved: () => Promise<void>;
}) {
  // Существующих администраторов через этот интерфейс не изменяем.
  if (user.role === 'admin') {
    return null;
  }

  return (
    <div className="field-actions">
      <ActionDialog
        label={user.active ? 'Отключить' : 'Включить'}
        icon="shield"
        variant="compact"
        title="Доступ пользователя"
      >
        {(close) => (
          <ActionForm
            onCancel={close}
            label={user.active ? 'Отключить доступ' : 'Включить доступ'}
            onSubmit={async () => {
              await api(`/api/users/${user.id}`, 'PATCH', { active: !user.active }, csrf);

              await onSaved();
              close();
            }}
          >
            <p className="full">
              {user.name} · {user.email}.{' '}
              {user.active
                ? 'Текущие сеансы будут завершены.'
                : 'Пользователь сможет войти, если точка активна.'}
            </p>
          </ActionForm>
        )}
      </ActionDialog>

      <ActionDialog
        label="Новый пароль"
        icon="edit"
        variant="compact"
        title="Установить новый пароль"
      >
        {(close) => (
          <ActionForm
            onCancel={close}
            onSubmit={async (form) => {
              await api(`/api/users/${user.id}`, 'PATCH', Object.fromEntries(form), csrf);

              await onSaved();
              close();
            }}
          >
            <Field
              label="Новый пароль"
              name="password"
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
            />
          </ActionForm>
        )}
      </ActionDialog>
    </div>
  );
}

export function UsernameDialog({
  user,
  csrf,
  onSaved,
}: {
  user: User;
  csrf: string;
  onSaved: () => Promise<void>;
}) {
  // Логины администраторов этим интерфейсом не редактируем.
  if (user.role === 'admin') {
    return null;
  }

  return (
    <ActionDialog
      label={user.username ? 'Изменить логин' : 'Задать логин'}
      icon="edit"
      variant="compact"
      title="Логин пользователя"
    >
      {(close) => (
        <ActionForm
          onCancel={close}
          onSubmit={async (form) => {
            await api(`/api/users/${user.id}`, 'PATCH', Object.fromEntries(form), csrf);

            await onSaved();
            close();
          }}
        >
          <p className="full">
            {user.name} · {user.email}
          </p>

          <Field
            name="username"
            label="Логин"
            defaultValue={user.username || ''}
            minLength={3}
            maxLength={32}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            hint="3–32 символа: латинские буквы, цифры, точка, дефис, подчёркивание. Оставьте пустым, чтобы входить только по почте."
          />

          <p className="full">
            Вход по электронной почте также останется доступен. Пароль не изменится.
          </p>
        </ActionForm>
      )}
    </ActionDialog>
  );
}
