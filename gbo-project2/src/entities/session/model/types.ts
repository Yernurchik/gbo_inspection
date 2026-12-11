export interface User {
  id: string;
  name: string;
  email: string;
  username: string | null;
  role: 'admin' | 'member';
  branch_id: string | null;
  active: boolean;
  created_at: string;
}

export interface Session extends User {
  password: string;
  csrf: string;
  expires: number;
}

export interface Bootstrap {
  needsSetup: boolean;
  user: User | null;
  csrf: string | null;
}

export interface AuthResult {
  user: User;
  csrf: string;
}
