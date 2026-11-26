export interface Permission {
  id?: number;
  name?: string;
  action: string;
  subject: string;
  description?: string | null;
  inverted?: boolean;
  conditions?: unknown;
}

export interface Role {
  id: number;
  name: string;
  description?: string | null;
  isActive?: boolean;
  permissions?: Permission[];
}

export interface AuthUser {
  id: number;
  username: string;
  name: string;
  mustChangePassword: boolean;
  roles: Role[];
  permissions?: Permission[];
}

export interface AuditLog {
  id: number;
  actorId?: number | null;
  actorUsername?: string | null;
  action: string;
  subject: string;
  targetId?: string | null;
  success: boolean;
  details?: unknown;
  ip?: string | null;
  createdAt: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ChangePasswordResult {
  message: string;
  user: AuthUser;
}
