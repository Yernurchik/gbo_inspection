'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useRegistry } from '@/features/load-registry';
import { LogoutButton } from '@/features/authentication';
import { Icon, Button } from '@/shared/ui';
const nav = [
  ['dashboard', 'Обзор', 'grid'],
  ['branches', 'Точки инспекции', 'pin'],
  ['equipment', 'Оборудование', 'equipment'],
  ['personnel', 'Персонал', 'people'],
  ['rooms', 'Помещения', 'room'],
  ['documents', 'Документы', 'file'],
  ['monitoring', 'Мониторинг', 'calendar'],
  ['access', 'Управление доступом', 'settings'],
];
export function AppShell({ children }: { children: ReactNode }) {
  const { state, user, csrf, branch, setBranch, loading, error, refresh } = useRegistry(),
    path = usePathname(),
    router = useRouter();
  const [open, setOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const sidebar = sidebarRef.current;
    sidebar?.querySelector<HTMLButtonElement>('.sidebar-close')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
      if (event.key !== 'Tab' || !sidebar) return;
      const items = Array.from(
        sidebar.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
      ).filter((el) => el.getClientRects().length);
      const first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    const desktop = window.matchMedia('(min-width: 851px)');
    const onResize = () => {
      if (desktop.matches) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onResize);
      toggleRef.current?.focus();
    };
  }, [open]);
  useEffect(() => {
    if (!loading && !user && !error) router.replace('/login');
  }, [loading, user, error, router]);
  useEffect(() => setOpen(false), [path]);
  if (loading) return <div className="loading">Загрузка реестра…</div>;
  if (!user)
    return (
      <div className="loading">
        {error || 'Переход ко входу…'}
        {error && <Button onClick={() => void refresh().catch(() => {})}>Повторить</Button>}
      </div>
    );
  const title = nav.find(([url]) => path.startsWith('/' + url))?.[1] || 'Карточка реестра';
  const selectedBranch = state.branches.find((b) => b.id === branch);
  const counts: Record<string, number> = {
    branches: state.branches.length,
    equipment: state.records.filter(
      (r) => r.type === 'equipment' && !r.archived && (!branch || r.branch_id === branch),
    ).length,
    personnel: state.records.filter(
      (r) => r.type === 'personnel' && !r.archived && (!branch || r.branch_id === branch),
    ).length,
    rooms: state.records.filter(
      (r) => r.type === 'room' && !r.archived && (!branch || r.branch_id === branch),
    ).length,
  };
  return (
    <div className="layout">
      <a href="#main-content" className="skip-link">
        К содержимому
      </a>
      {open && (
        <button
          className="nav-overlay"
          aria-label="Закрыть навигацию"
          tabIndex={-1}
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        ref={sidebarRef}
        id="main-navigation"
        aria-label="Основная навигация"
        className={`sidebar ${open ? 'open' : ''}`}
      >
        <button
          className="icon-btn sidebar-close"
          aria-label="Закрыть меню"
          onClick={() => setOpen(false)}
        >
          <Icon name="close" />
        </button>
        <Link href="/dashboard" className="brand">
          <div className="brand-mark">
            <Icon name="shield" />
          </div>
          <div>
            <div className="brand-title">ГБО РЕЕСТР</div>
            <div className="brand-sub">Инспекционный орган</div>
          </div>
        </Link>
        <div className="nav-label">Рабочее пространство</div>
        <nav aria-label="Разделы реестра">
          {nav.map(([url, label, icon]) => (
            <Link
              key={url}
              href={'/' + url}
              onClick={() => {
                if (url === 'branches' && user.role === 'admin') setBranch('');
              }}
              className={`nav-item ${path === '/' + url ? 'active' : ''}`}
              aria-current={path === '/' + url ? 'page' : undefined}
            >
              <Icon name={icon} />
              {label}
              {counts[url] !== undefined && <span className="nav-count">{counts[url]}</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile">
            <div className="avatar">{user.name.slice(0, 2).toUpperCase()}</div>
            <div className="profile-info">
              <div className="profile-name">{user.name}</div>
              <div className="profile-role">
                {user.role === 'admin' ? 'Администратор' : 'Ответственный точки'}
              </div>
            </div>
            <LogoutButton csrf={csrf} onSuccess={refresh} />
          </div>
        </div>
      </aside>
      <div className="workspace" inert={open}>
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-btn mobile-toggle"
              aria-label="Открыть меню"
              ref={toggleRef}
              aria-expanded={open}
              aria-controls="main-navigation"
              onClick={() => setOpen(!open)}
            >
              <Icon name="menu" />
            </button>
            <span>Реестр /</span>
            <strong>{title}</strong>
          </div>
        </header>
        <main className="content" id="main-content" tabIndex={-1}>
          {selectedBranch && (
            <div className="branch-context">
              <div className="context-icon">
                <Icon name="pin" />
              </div>
              <div>
                <span>Реестр точки</span>
                <strong>{selectedBranch.name}</strong>
              </div>
              {user.role === 'admin' && (
                <Button variant="compact" icon="close" onClick={() => setBranch('')}>
                  Сбросить выбор
                </Button>
              )}
            </div>
          )}
          {error && (
            <div className="form-error" role="alert">
              {error}
              <Button onClick={() => void refresh().catch(() => {})}>Обновить</Button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
