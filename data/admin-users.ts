export type AdminUser = {
  id: string;
  email: string | null;
  username: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  is_admin: boolean;
};

export type AdminUsersPage = { users: AdminUser[]; page: number; hasNext: boolean };
