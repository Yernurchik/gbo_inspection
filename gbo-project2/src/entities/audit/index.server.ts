import 'server-only';
import { execute } from '@/shared/db';
export function audit(
  actor: string,
  action: string,
  description: string,
  branch: string | null = null,
) {
  execute(
    'INSERT INTO audit(actor,branch_id,action,description,created_at) VALUES(?,?,?,?,?)',
    actor,
    branch,
    action,
    description,
    new Date().toISOString(),
  );
}
