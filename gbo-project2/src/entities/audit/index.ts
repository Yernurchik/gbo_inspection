export interface AuditEntry {
  id: number;
  actor: string;
  branch_id: string | null;
  action: string;
  description: string;
  created_at: string;
}
