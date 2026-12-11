'use client';
import { useRegistry } from '@/features/load-registry';
import { UserEditor, UserActions, UsernameDialog } from '@/features/manage-access';
import { PasswordDialog } from '@/features/authentication';
import { PageHeading, Panel, Badge } from '@/shared/ui';
export function AccessPage() {
  const { state, user, branch, csrf, refresh } = useRegistry();
  if (user?.role !== 'admin')
    return (
      <PageHeading
        title="Управление доступом"
        description="Измените свой пароль. Пользователями управляет администратор."
      >
        <PasswordDialog csrf={csrf} />
      </PageHeading>
    );
  return (
    <>
      <PageHeading
        title="Управление доступом"
        description="Администратор видит все точки; ответственный работает со своей"
      >
        <PasswordDialog csrf={csrf} />
        <UserEditor branches={state.branches} branch={branch} csrf={csrf} onSaved={refresh} />
      </PageHeading>
      <Panel>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Пользователь</th>
                <th>Логин</th>
                <th>Роль</th>
                <th>Точка</th>
                <th>Доступ</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {state.users.map((u) => (
                <tr key={u.id}>
                  <td>
                    {u.name}
                    <span className="cell-sub">{u.email}</span>
                  </td>
                  <td>{u.username || 'Не задан'}</td>
                  <td>{u.role === 'admin' ? 'Администратор' : 'Ответственный'}</td>
                  <td>{state.branches.find((b) => b.id === u.branch_id)?.name || 'Все точки'}</td>
                  <td>
                    <Badge color={u.active ? 'green' : 'red'}>
                      {u.active ? 'Включён' : 'Отключён'}
                    </Badge>
                  </td>
                  <td>
                    <UsernameDialog user={u} csrf={csrf} onSaved={refresh} />
                    {u.role === 'member' && <UserActions user={u} csrf={csrf} onSaved={refresh} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <div className="notice section-gap">
        Пользователей создают только администраторы. При добавлении выберите роль: ответственный
        работает с одной точкой, администратор — со всеми точками и пользователями. Для
        администратора привязка к точке не требуется. Логин можно задать при создании или позже;
        вход по почте сохраняется.
      </div>
    </>
  );
}
