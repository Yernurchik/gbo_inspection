export interface RegistryFile {
  id: string;
  branch_id: string;
  owner_type: 'record' | 'branch' | 'monitoring';
  owner_id: string;
  name: string;
  category: string;
  expires: string;
  mime: string;
  size: number;
  created_at: string;
}
export interface StoredFile extends RegistryFile {
  storage_name: string;
}
