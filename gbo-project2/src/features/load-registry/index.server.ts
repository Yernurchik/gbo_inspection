import 'server-only';
import { query } from '@/shared/db';
import type { User } from '@/entities/session';
import type { StoredRecord } from '@/entities/registry';
import type { RegistryState } from './model/types';
export function loadRegistry(user: User): RegistryState {
  const scope = user.role === 'admin' ? '' : ' WHERE branch_id=?',
    args = user.role === 'admin' ? [] : [user.branch_id];
  return {
    branches:
      user.role === 'admin'
        ? query('SELECT * FROM branches ORDER BY created_at DESC')
        : query('SELECT * FROM branches WHERE id=?', user.branch_id),
    records: query<StoredRecord>(
      `SELECT * FROM records${scope} ORDER BY created_at DESC`,
      ...args,
    ).map((r) => ({ ...r, data: JSON.parse(r.data) as Record<string, string> })),
    monitoring: query(
      `SELECT * FROM monitoring${scope} ORDER BY period DESC,created_at DESC`,
      ...args,
    ),
    files: query(
      `SELECT id,branch_id,owner_type,owner_id,name,category,expires,mime,size,created_at FROM files${scope} ORDER BY created_at DESC`,
      ...args,
    ),
    users:
      user.role === 'admin'
        ? query(
            'SELECT id,email,username,name,role,branch_id,active,created_at FROM users ORDER BY created_at DESC',
          )
        : [],
    audit: query(`SELECT * FROM audit${scope} ORDER BY id DESC LIMIT 100`, ...args),
  };
}
