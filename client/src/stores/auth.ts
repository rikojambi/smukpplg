import { create } from 'zustand';
import { get, post } from '../lib/api';

export type AuthUser = { id: string; role: 'admin' | 'examiner' | 'student'; username: string; full_name: string; examiner_id?: string | null; student_id?: string | null };

type AuthState = {
  user: AuthUser | null;
  loading: boolean;
  needsSetup: boolean | null;
  fetchMe: () => Promise<void>;
  fetchSetup: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setup: (payload: { username: string; password: string; fullName: string; email?: string }) => Promise<void>;
};

export const useAuth = create<AuthState>((set, getState) => ({
  user: null,
  loading: true,
  needsSetup: null,
  async fetchSetup() {
    try {
      const r = await get<{ needsSetup: boolean }>('/api/auth/setup-status');
      set({ needsSetup: r.needsSetup });
    } catch { set({ needsSetup: false }); }
  },
  async fetchMe() {
    set({ loading: true });
    try {
      const r = await get<{ user: AuthUser }>('/api/auth/me');
      set({ user: r.user, loading: false });
    } catch {
      set({ user: null, loading: false });
    }
  },
  async login(username, password) {
    const r = await post<{ user: AuthUser }>('/api/auth/login', { username, password });
    set({ user: r.user });
  },
  async logout() {
    try { await post('/api/auth/logout'); } finally { set({ user: null }); }
  },
  async setup(payload) {
    await post('/api/auth/setup', payload);
    set({ needsSetup: false });
  },
}));
