'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRegistry } from '@/features/load-registry';
import { MonitoringDialog } from '@/features/submit-monitoring';
import { PageHeading, Stat, Panel, Progress, Badge, Icon, Empty, Button, Tabs } from '@/shared/ui';
import { currentPeriod, monthFormat, due, timeFormat } from '@/shared/lib/format';
function actorInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase();
}

export function DashboardPage() {
  const [alertFilter, setAlertFilter] = useState('all'),
    [showAll, setShowAll] = useState(false);
  const { state, branch, csrf, refresh } = useRegistry();
  const records = state.records.filter((r) => !r.archived && (!branch || r.branch_id === branch)),
    equipment = records.filter((r) => r.type === 'equipment' && r.data.status !== 'retired'),
    branches = state.branches.filter((b) => !branch || b.id === branch),
    period = currentPeriod();
  const reports = state.monitoring.filter(
    (m) => m.period === period && equipment.some((r) => r.id === m.equipment_id),
  );
  const alerts: { name: string; message: string; href: string; color: string }[] = [];
  for (const r of records) {
    const keys =
      r.type === 'equipment'
        ? [['verification_due', 'Поверка / аттестация']]
        : r.type === 'personnel'
          ? [
              ['training_due', 'Обучение'],
              ['certificate_due', 'Сертификат'],
            ]
          : [['contract_due', 'Договор']];
    for (const [key, label] of keys) {
      const d = due(r.data[key]);
      if (d.days !== null && d.days <= 30)
        alerts.push({
          name: r.name,
          message: `${label}: ${d.label.toLowerCase()}`,
          href: `/records/${r.id}`,
          color: d.color,
        });
    }
    if (
      r.type === 'equipment' &&
      !state.files.some(
        (f) => f.owner_type === 'record' && f.owner_id === r.id && f.category === 'passport',
      )
    )
      alerts.push({
        name: r.name,
        message: 'Не прикреплён паспорт PDF',
        href: `/records/${r.id}`,
        color: 'amber',
      });
  }
  for (const f of state.files.filter((f) => !branch || f.branch_id === branch)) {
    const d = due(f.expires);
    if (d.days !== null && d.days <= 30)
      alerts.push({
        name: f.name,
        message: `Документ: ${d.label.toLowerCase()}`,
        href: '/documents',
        color: d.color,
      });
  }
  alerts.sort((a, b) => Number(b.color === 'red') - Number(a.color === 'red'));
  const visibleAlerts = alerts.filter((a) => alertFilter === 'all' || a.color === 'red');
  const recentActions = state.audit.filter((a) => !branch || a.branch_id === branch).slice(0, 8);
  return (
    <>
      <PageHeading
        title="Обзор реестра"
        description="Состояние точек, сроки документов и ежемесячный контроль"
      >
        <MonitoringDialog records={records} csrf={csrf} onSaved={refresh} />
      </PageHeading>
      <div className="overview-caption">
        <span className="status-dot" />
        Рабочая сводка<span className="overview-period">{monthFormat(period)}</span>
      </div>
      <div className="stats">
        <Stat
          label="Точки инспекции"
          value={branches.length}
          foot="Места деятельности"
          icon="pin"
        />
        <Stat
          label="Оборудование"
          value={equipment.length}
          foot="Подлежит мониторингу"
          icon="equipment"
        />
        <Stat
          label="Сотрудники"
          value={records.filter((r) => r.type === 'personnel').length}
          foot="Действующие карточки"
          icon="people"
        />
        <Stat
          label="Требует внимания"
          value={alerts.length}
          foot="Сроки и комплектность"
          icon="warning"
        />
      </div>
      <section className="monitor-banner">
        <div>
          <span className="eyebrow">Ежемесячный мониторинг</span>
          <h2>{monthFormat(period)}</h2>
          <p>
            Подтвердите наличие и состояние оборудования. Приложите свежие фотографии фактического
            места установки.
          </p>
        </div>
        <div className="banner-right">
          <div className="banner-number">
            {reports.length} <small>/ {equipment.length} проверено</small>
          </div>
          <Progress done={reports.length} total={equipment.length} />
          <Link className="btn lime" href="/monitoring">
            Перейти к мониторингу
          </Link>
        </div>
      </section>
      <div className="quick-links" aria-label="Быстрые переходы">
        {[
          ['equipment', 'equipment', 'Реестр оборудования', 'Карточки и паспорта'],
          ['personnel', 'people', 'Команда', 'Обучение и сертификаты'],
          ['documents', 'file', 'Документы', 'Файлы и сроки действия'],
        ].map(([url, icon, title, text]) => (
          <Link href={'/' + url} key={url}>
            <span className="quick-icon">
              <Icon name={icon} />
            </span>
            <span>
              <strong>{title}</strong>
              <small>{text}</small>
            </span>
            <span className="quick-arrow" aria-hidden="true">
              ↗
            </span>
          </Link>
        ))}
      </div>
      <div className="split">
        <Panel
          title="Мониторинг по точкам"
          description="Выполнение плана на текущий месяц"
          action={
            <Link className="text-link" href="/branches">
              К точкам →
            </Link>
          }
        >
          <div className="panel-body">
            {branches.map((b) => {
              const eq = equipment.filter((r) => r.branch_id === b.id),
                done = reports.filter((m) => m.branch_id === b.id).length;
              return (
                <div key={b.id} className="branch-progress">
                  <div className="row-between">
                    <strong>{b.name}</strong>
                    <Badge color={done === eq.length && eq.length ? 'green' : 'amber'}>
                      {eq.length ? `${done} из ${eq.length}` : 'Нет оборудования'}
                    </Badge>
                  </div>
                  <p>
                    {b.city} · {b.address}
                  </p>
                  <Progress done={done} total={eq.length} />
                </div>
              );
            })}
            {!branches.length && (
              <Empty
                title="Добавьте первую точку"
                description="Точки, оборудование и документы появятся здесь."
                icon="pin"
              />
            )}
          </div>
        </Panel>
        <Panel title="Требует внимания" description="Сроки и комплектность документов">
          <div className="panel-body">
            <div className="attention-tabs">
              <Tabs
                value={alertFilter}
                onChange={(value) => {
                  setAlertFilter(value);
                  setShowAll(false);
                }}
                options={{
                  all: `Все · ${alerts.length}`,
                  expired: `Просрочено · ${alerts.filter((a) => a.color === 'red').length}`,
                }}
              />
            </div>
            {visibleAlerts.slice(0, showAll ? undefined : 5).map((a, i) => (
              <div key={i} className="alert-item">
                <div className={`alert-icon ${a.color}`}>
                  <Icon name="warning" />
                </div>
                <div className="alert-text">
                  <Link href={a.href}>
                    <strong>{a.name}</strong>
                  </Link>
                  <p>{a.message}</p>
                </div>
              </div>
            ))}
            {!visibleAlerts.length && (
              <Empty
                title={alertFilter === 'expired' ? 'Просроченных сроков нет' : 'Всё в порядке'}
                description={
                  alertFilter === 'expired'
                    ? 'По текущему реестру просрочек не обнаружено.'
                    : 'Срочных замечаний по срокам и паспортам нет.'
                }
                icon="check"
              />
            )}
            {visibleAlerts.length > 5 && (
              <Button variant="ghost" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Свернуть список' : `Показать все · ${visibleAlerts.length}`}
              </Button>
            )}
          </div>
        </Panel>
      </div>
      <Panel title="Последние действия" description="История изменений в реестре">
        {!recentActions.length && (
          <Empty
            title="История пока пуста"
            description="Здесь появятся добавления, изменения карточек и отчёты мониторинга."
            icon="clock"
          />
        )}
        {recentActions.map((a) => (
          <div className="activity-row" key={a.id}>
            <div className={`activity-icon${a.action === 'record.delete' ? ' deleted' : ''}`}>
              <Icon
                name={
                  a.action === 'record.delete'
                    ? 'trash'
                    : a.action === 'monitoring'
                      ? 'camera'
                      : 'clock'
                }
              />
            </div>
            <div className="activity-avatar" title={a.actor || 'Неизвестный пользователь'}>
              {actorInitials(a.actor || '?')}
            </div>
            <p>
              {a.description}
              <span className="cell-sub">{a.actor}</span>
            </p>
            <time>{timeFormat(a.created_at)}</time>
          </div>
        ))}
      </Panel>
    </>
  );
}
