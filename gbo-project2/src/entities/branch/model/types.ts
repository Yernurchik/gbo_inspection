export interface Branch {
  id: string;
  name: string;
  city: string;
  address: string;
  manager: string;
  phone: string;
  status: 'pending' | 'active' | 'rejected';
  created_at: string;
}
