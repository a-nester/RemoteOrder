import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from '../constants/api';
import type { UserPermissions } from '../services/users.service';

export type Role = 'admin' | 'manager' | 'client';

export type User = {
  id: number;
  email: string;
  role: Role;
  warehouseId?: string;
  visibleWarehouses?: string[];
  visibleTerritories?: string[];
  visiblePriceTypes?: string[];
  counterpartyId?: string | null;
  preferences?: any;
  permissions?: UserPermissions;
};

export function hasUserAccess(
  user: User | null | undefined,
  group: keyof UserPermissions | string,
  item?: string
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (!user.permissions) return false;
  const groupPerms = (user.permissions as any)[group];
  if (!groupPerms) return false;
  if (typeof groupPerms === 'boolean') return groupPerms;
  if (item) return !!groupPerms[item];
  return Object.values(groupPerms).some((val) => val === true);
}

type AuthState = {
  user: User | null;
  token: string | null;
  isHydrated: boolean;

  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  setHydrated: () => void;
  setPreferences: (prefs: any) => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isHydrated: false,

      login: async (email, password) => {
        try {
          const response = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          });

          if (!response.ok) return false;

          const data = await response.json();
          set({
            user: data.user,
            token: data.token,
          });
          return true;
        } catch (error) {
          console.error('Login failed', error);
          return false;
        }
      },

      logout: () => {
        set({ user: null, token: null });
      },

      setHydrated: () => {
        set({ isHydrated: true });
      },

      setPreferences: (prefs) => {
        set((state) => ({
          user: state.user ? { ...state.user, preferences: prefs } : null,
        }));
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => AsyncStorage),

      partialize: (state) => ({
        user: state.user,
        token: state.token,
      }),

      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
      },
    }
  )
);
