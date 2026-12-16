import { create } from 'zustand';
import { API_URL } from '../constants/api';

interface NetworkState {
  isOnline: boolean;
  isChecking: boolean;
  lastOnlineAt: number | null;
  setOnline: (online: boolean) => void;
  checkConnection: () => Promise<boolean>;
}

const PING_TIMEOUT_MS = 5000;

export const useNetworkStore = create<NetworkState>((set, get) => ({
  isOnline: true,
  isChecking: false,
  lastOnlineAt: null,

  setOnline: (online: boolean) => {
    const prev = get().isOnline;
    if (online) {
      set({ isOnline: true, lastOnlineAt: Date.now() });
    } else if (prev !== false) {
      set({ isOnline: false });
    }
  },

  checkConnection: async () => {
    if (get().isChecking) return get().isOnline;
    set({ isChecking: true });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
    try {
      // Lightweight reachability probe against our own API server (no auth needed for 401/200 response)
      const baseOrigin = API_URL.replace(/\/api\/?$/, '');
      const response = await fetch(`${baseOrigin}/api/organization`, {
        method: 'GET',
        signal: controller.signal,
      });
      // Any HTTP response (200, 401, 403, 404) proves the server is reachable over the network
      const reachable = response.status > 0;
      set({
        isOnline: reachable,
        isChecking: false,
        lastOnlineAt: reachable ? Date.now() : get().lastOnlineAt,
      });
      return reachable;
    } catch {
      set({ isOnline: false, isChecking: false });
      return false;
    } finally {
      clearTimeout(timer);
    }
  },
}));
