import { create } from 'zustand';
import { auth, tokenStorage } from '@/api';
import type { User } from '@/api/types';

interface AuthState {
  user: User | null;
  loading: boolean;
  bootstrap: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  register: (data: Parameters<typeof auth.register>[0]) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  loading: true,
  bootstrap: async () => {
    if (!tokenStorage.getAccess()) {
      set({ loading: false });
      return;
    }
    try {
      const me = await auth.me();
      set({ user: me, loading: false });
    } catch {
      tokenStorage.clear();
      set({ user: null, loading: false });
    }
  },
  login: async (username, password) => {
    const { access, refresh } = await auth.login(username, password);
    tokenStorage.setTokens(access, refresh);
    const me = await auth.me();
    set({ user: me });
  },
  register: async (data) => {
    await auth.register(data);
    const { access, refresh } = await auth.login(data.username, data.password);
    tokenStorage.setTokens(access, refresh);
    const me = await auth.me();
    set({ user: me });
  },
  logout: () => {
    tokenStorage.clear();
    set({ user: null });
  },
  refreshMe: async () => {
    const me = await auth.me();
    set({ user: me });
  },
}));

// Wire global logout from interceptor
if (typeof window !== 'undefined') {
  window.addEventListener('chautari:logout', () => {
    useAuth.getState().logout();
  });
}
