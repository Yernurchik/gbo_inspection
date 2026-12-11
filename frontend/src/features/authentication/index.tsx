'use client';
import { useState } from 'react';
import { api } from '@/shared/api/client';
import { ActionDialog, ActionForm, Field, Button } from '@/shared/ui';
export type AuthMode = 'login' | 'setup';
export function AuthForm({ mode, onSuccess }: { mode: AuthMode; onSuccess: () => Promise<void> }) {
  const [showPassword, setShowPassword] = useState(false);
  return (
    <ActionForm
      busyLabel={mode === 'login' ? 'Входим…' : 'Создание…'}
      label={mode === 'setup' ? 'Создать администратора' : 'Войти'}
      onSubmit={async (form) => {
        await api(`/api/${mode}`, 'POST', Object.fromEntries(form));
        await onSuccess();
      }}
    >
      {mode === 'setup' && <Field name="name" label="ФИО" required autoComplete="name" />}
      {mode === 'setup' ? (
        <>
          <Field
            name="email"
            type="email"
            label="Электронная почта"
            required
            autoComplete="email"
          />
          <Field
            name="username"
            label="Логин"
            minLength={3}
            maxLength={32}
            autoComplete="username"
            hint="Необязательно. 3–32 символа: латинские буквы, цифры, точка, дефис, подчёркивание"
          />
        </>
      ) : (
        <Field
          name="identifier"
          label="Логин или почта"
          required
          maxLength={254}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
      )}
      <div className="password-field">
        <Field
          name="password"
          type={showPassword ? 'text' : 'password'}
          label="Пароль"
          required
          minLength={mode === 'setup' ? 10 : undefined}
          autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
          hint={mode === 'setup' ? 'Минимум 10 символов' : undefined}
        />
        <button
          type="button"
          className="password-toggle"
          aria-pressed={showPassword}
          onClick={() => setShowPassword(!showPassword)}
        >
          {showPassword ? 'Скрыть' : 'Показать'}
          <span className="sr-only"> пароль</span>
        </button>
      </div>
    </ActionForm>
  );
}
export function PasswordDialog({ csrf }: { csrf: string }) {
  return (
    <ActionDialog label="Мой пароль" icon="shield" variant="" title="Изменить пароль">
      {(close) => (
        <ActionForm
          onCancel={close}
          onSubmit={async (form) => {
            await api('/api/password', 'POST', Object.fromEntries(form), csrf);
            close();
          }}
        >
          <Field
            name="current"
            label="Текущий пароль"
            type="password"
            required
            autoComplete="current-password"
          />
          <Field
            name="password"
            label="Новый пароль"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
          />
        </ActionForm>
      )}
    </ActionDialog>
  );
}
export function LogoutButton({
  csrf,
  onSuccess,
}: {
  csrf: string;
  onSuccess: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  return (
    <>
      <Button
        aria-label="Выйти"
        title="Выйти"
        icon="logout"
        variant="ghost"
        onClick={async () => {
          try {
            await api('/api/logout', 'POST', {}, csrf);
            await onSuccess();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Ошибка выхода');
          }
        }}
      />
      {error && <span role="alert">{error}</span>}
    </>
  );
}
