export type RecordType = 'equipment' | 'personnel' | 'room';
export interface RegistryRecord {
  id: string;
  branch_id: string;
  type: RecordType;
  name: string;
  data: Record<string, string>;
  archived: number;
  created_at: string;
  updated_at: string;
}
export interface StoredRecord extends Omit<RegistryRecord, 'data'> {
  data: string;
}
