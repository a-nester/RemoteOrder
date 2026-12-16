import axios from 'axios';
import { API_URL } from '../constants/api';
import { useAuthStore } from '../store/auth.store';
import { useNetworkStore } from '../store/network.store';

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 30000,
});

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    useNetworkStore.getState().setOnline(true);
    return response;
  },
  (error) => {
    if (error?.response) {
      useNetworkStore.getState().setOnline(true);
    } else {
      useNetworkStore.getState().setOnline(false);
    }

    const status = error?.response?.status;
    const msg = String(error?.response?.data?.error || '');
    if (
      status === 401 ||
      (status === 403 &&
        (msg.includes('Valid token') ||
          msg.includes('Invalid token') ||
          msg.includes('Token missing')))
    ) {
      if (useAuthStore.getState().token || useAuthStore.getState().user) {
        useAuthStore.getState().logout();
      }
    }
    return Promise.reject(error);
  }
);

export const getAuthHeader = (): Record<string, string> => {
  const token = useAuthStore.getState().token;
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const getErrorMessage = (err: any, fallback = 'Помилка виконання запиту'): string => {
  if (!err) return fallback;
  const respData = err?.response?.data;
  if (typeof respData === 'string' && respData.trim()) return respData;
  if (respData?.error) return String(respData.error);
  if (respData?.message) return String(respData.message);
  if (err?.message) return String(err.message);
  return fallback;
};
