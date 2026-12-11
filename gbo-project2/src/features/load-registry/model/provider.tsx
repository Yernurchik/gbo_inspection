'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User, Bootstrap } from '@/entities/session';
import { api, ApiError } from '@/shared/api/client';
import type { RegistryState } from './types';
const empty: RegistryState = {
  branches: [],
  records: [],
  files: [],
  monitoring: [],
  users: [],
  audit: [],
};
interface RegistryContextValue {
  state: RegistryState;
  user: User | null;
  csrf: string;
  needsSetup: boolean;
  loading: boolean;
  error: string;
  branch: string;
  setBranch: (id: string) => void;
  refresh: () => Promise<void>;
}
const Context = createContext<RegistryContextValue | null>(null);
export function RegistryProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(empty),
    [user, setUser] = useState<User | null>(null),
    [csrf, setCsrf] = useState(''),
    [needsSetup, setNeedsSetup] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [branch, setBranch] = useState('');
  const refresh = useCallback(async () => {
    try {
      setError('');
      const session = await api<Bootstrap>('/api/bootstrap');
      setUser(session.user);
      setCsrf(session.csrf || '');
      setNeedsSetup(session.needsSetup);
      if (session.user) {
        const data = await api<RegistryState>('/api/state');
        setState(data);
        setBranch((old) =>
          session.user?.role === 'member'
            ? session.user.branch_id || ''
            : data.branches.some((b) => b.id === old)
              ? old
              : '',
        );
      } else {
        setState(empty);
        setBranch('');
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        setState(empty);
        setCsrf('');
      }
      setError(error instanceof Error ? error.message : 'Ошибка подключения');
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh().catch(() => {});
  }, [refresh]);
  return (
    <Context.Provider
      value={{ state, user, csrf, needsSetup, loading, error, branch, setBranch, refresh }}
    >
      {children}
    </Context.Provider>
  );
}
export function useRegistry() {
  const context = useContext(Context);
  if (!context) throw new Error('RegistryProvider is missing');
  return context;
}
