'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AuthForm } from '@/features/authentication';
import { useRegistry } from '@/features/load-registry';
import { Icon } from '@/shared/ui';
export function AuthPage() {
  const { user, needsSetup, loading, error, refresh } = useRegistry(),
    router = useRouter();
  const mode = needsSetup ? 'setup' : 'login';
  useEffect(() => {
    if (user) router.replace('/dashboard');
  }, [user, router]);
  if (loading) return <div className="loading">Загрузка…</div>;
  return (
    <div className="auth">
      <section className="auth-story">
        <div className="brand">
          <div className="brand-mark">
            <Icon name="shield" />
          </div>
          <div>
            <div className="brand-title">ГБО РЕЕСТР</div>
            <div className="brand-sub">Инспекционный орган</div>
          </div>
        </div>
        <div>
          <h1>
            Всё для инспекции.
            <br />
            <em>В одном месте.</em>
          </h1>
          <p>Оборудование, люди и документы каждой точки — в едином рабочем пространстве.</p>
          <div className="auth-features">
            {[
              ['equipment', 'Реестр средств измерений и оборудования'],
              ['people', 'Персонал, обучение и сертификаты'],
              ['camera', 'Ежемесячный мониторинг с фотографиями'],
            ].map(([icon, text]) => (
              <div key={icon} className="auth-feature">
                <Icon name={icon} />
                {text}
              </div>
            ))}
          </div>
        </div>
        <div className="auth-footer">Единый реестр · Контроль ресурсов · История изменений</div>
      </section>
      <main className="auth-main">
        <div className="auth-form">
          <span className="eyebrow">Инспекционный орган</span>
          <h2>{needsSetup ? 'Первый запуск' : 'Добро пожаловать'}</h2>
          <p className="intro">
            {needsSetup
              ? 'Создайте учётную запись администратора.'
              : 'Откройте рабочее пространство вашей организации.'}
          </p>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <AuthForm key={mode} mode={mode} onSuccess={refresh} />
          {!needsSetup && (
            <div className="auth-switch">
              Доступ выдаёт администратор. Для получения учётной записи обратитесь к нему.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
