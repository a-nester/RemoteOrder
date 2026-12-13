import { API_URL, ADMIN_SECRET } from '../constants/api';
import { useAuthStore } from '../store/auth.store';
import { Counterparty, CounterpartyGroup } from '../types/counterparty';
import * as CounterpartiesDb from '../db/counterpartiesDb';

const getHeaders = async () => {
  const token = useAuthStore.getState().token;
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    'x-admin-secret': ADMIN_SECRET,
  };
};

export const CounterpartyService = {
  getGroups: async (): Promise<CounterpartyGroup[]> => {
    const response = await fetch(`${API_URL}/counterparty-groups`, {
      headers: await getHeaders(),
    });
    if (!response.ok) throw new Error('Failed to fetch groups');
    return await response.json();
  },

  createGroup: async (name: string, parentId?: string): Promise<CounterpartyGroup> => {
    const response = await fetch(`${API_URL}/counterparty-groups`, {
      method: 'POST',
      headers: await getHeaders(),
      body: JSON.stringify({ name, parentId }),
    });
    if (!response.ok) throw new Error('Failed to create group');
    return await response.json();
  },

  getAll: async (): Promise<Counterparty[]> => {
    const response = await fetch(`${API_URL}/counterparties`, {
      headers: await getHeaders(),
    });
    if (!response.ok) throw new Error('Failed to fetch counterparties');
    return await response.json();
  },

  create: async (data: Partial<Counterparty>): Promise<Counterparty> => {
    const response = await fetch(`${API_URL}/counterparties`, {
      method: 'POST',
      headers: await getHeaders(),
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to create counterparty');
    const created = await response.json();
    try {
      CounterpartiesDb.upsertCounterparty(created);
    } catch {}
    return created;
  },

  update: async (id: string, data: Partial<Counterparty>): Promise<Counterparty> => {
    const response = await fetch(`${API_URL}/counterparties/${id}`, {
      method: 'PUT',
      headers: await getHeaders(),
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update counterparty');
    const updated = await response.json();
    try {
      CounterpartiesDb.upsertCounterparty(updated);
    } catch {}
    return updated;
  },

  delete: async (id: string): Promise<void> => {
    const response = await fetch(`${API_URL}/counterparties/${id}`, {
      method: 'DELETE',
      headers: await getHeaders(),
    });
    if (!response.ok) throw new Error('Failed to delete counterparty');
  },

  syncCounterparties: async () => {
    try {
      const token = useAuthStore.getState().token;
      const response = await fetch(`${API_URL}/counterparties`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'x-admin-secret': ADMIN_SECRET,
        },
      });

      if (!response.ok) {
        const text = await response.text();
        console.error(`Counterparty sync failed: ${response.status} ${text}`);
        throw new Error(`Failed to fetch counterparties for sync: ${response.status} ${text}`);
      }

      const data: Counterparty[] = await response.json();

      if (data.length > 0) {
        CounterpartiesDb.bulkUpsertCounterparties(data);
      }
    } catch (error) {
      console.error('Counterparty sync error details:', error);
    }
  },
};
