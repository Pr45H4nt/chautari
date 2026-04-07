import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

const ACCESS_KEY = 'chautari.access';
const REFRESH_KEY = 'chautari.refresh';

export const tokenStorage = {
  getAccess: () => localStorage.getItem(ACCESS_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_KEY),
  setTokens: (access: string, refresh?: string) => {
    localStorage.setItem(ACCESS_KEY, access);
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
  },
};

export const api = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStorage.getAccess();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshing: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const refresh = tokenStorage.getRefresh();
  if (!refresh) throw new Error('No refresh token');
  const res = await axios.post('/api/v1/auth/refresh/', { refresh });
  const { access, refresh: newRefresh } = res.data;
  tokenStorage.setTokens(access, newRefresh);
  return access;
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retried?: boolean };
    const status = error.response?.status;
    const isAuthCall = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/refresh');
    if (status === 401 && !original?._retried && !isAuthCall && tokenStorage.getRefresh()) {
      original._retried = true;
      try {
        refreshing ??= refreshAccessToken();
        const access = await refreshing;
        refreshing = null;
        if (original.headers) original.headers.Authorization = `Bearer ${access}`;
        return api.request(original);
      } catch (e) {
        refreshing = null;
        tokenStorage.clear();
        window.dispatchEvent(new CustomEvent('chautari:logout'));
        return Promise.reject(e);
      }
    }
    return Promise.reject(error);
  },
);
