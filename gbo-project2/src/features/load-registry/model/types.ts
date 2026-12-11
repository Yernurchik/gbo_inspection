import type { Branch } from '@/entities/branch';
import type { RegistryRecord } from '@/entities/registry';
import type { RegistryFile } from '@/entities/document';
import type { MonitoringReport } from '@/entities/monitoring';
import type { AuditEntry } from '@/entities/audit';
import type { User } from '@/entities/session';
export interface RegistryState {
  branches: Branch[];
  records: RegistryRecord[];
  files: RegistryFile[];
  monitoring: MonitoringReport[];
  users: User[];
  audit: AuditEntry[];
}
