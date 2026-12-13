import { apiClient } from './api.client';

export interface Cashbox {
  id: string;
  name: string;
  type: 'CASH' | 'BANK_ACCOUNT' | 'MANAGER';
  currency: string;
  organizationId: string | null;
}

export interface TransactionCategory {
  id: string;
  name: string;
  type: 'INCOME' | 'OUTCOME' | 'BOTH';
}

export interface CashTransaction {
  id: string;
  date: string;
  number: string;
  type: 'INCOME' | 'OUTCOME';
  cashboxId: string;
  cashboxName?: string;
  amount: number;
  categoryId: string | null;
  categoryName?: string;
  counterpartyId: string | null;
  counterpartyName?: string;
  comment: string;
  createdBy: number | null;
  isDeleted: boolean;
}

export const FinanceService = {
  getCashboxes: async (): Promise<Cashbox[]> => {
    const response = await apiClient.get<Cashbox[]>('/finance/cashboxes');
    return response.data;
  },

  createCashbox: async (data: Partial<Cashbox>): Promise<Cashbox> => {
    const response = await apiClient.post<Cashbox>('/finance/cashboxes', data);
    return response.data;
  },

  updateCashbox: async (id: string, data: Partial<Cashbox>): Promise<Cashbox> => {
    const response = await apiClient.put<Cashbox>(`/finance/cashboxes/${id}`, data);
    return response.data;
  },

  getCategories: async (): Promise<TransactionCategory[]> => {
    const response = await apiClient.get<TransactionCategory[]>('/finance/categories');
    return response.data;
  },

  createCategory: async (data: Partial<TransactionCategory>): Promise<TransactionCategory> => {
    const response = await apiClient.post<TransactionCategory>('/finance/categories', data);
    return response.data;
  },

  updateCategory: async (
    id: string,
    data: Partial<TransactionCategory>
  ): Promise<TransactionCategory> => {
    const response = await apiClient.put<TransactionCategory>(`/finance/categories/${id}`, data);
    return response.data;
  },

  getTransactions: async (): Promise<CashTransaction[]> => {
    const response = await apiClient.get<CashTransaction[]>('/finance/transactions');
    return response.data;
  },

  createTransaction: async (data: Partial<CashTransaction>): Promise<CashTransaction> => {
    const response = await apiClient.post<CashTransaction>('/finance/transactions', data);
    return response.data;
  },

  updateTransaction: async (
    id: string,
    data: Partial<CashTransaction>
  ): Promise<CashTransaction> => {
    const response = await apiClient.put<CashTransaction>(`/finance/transactions/${id}`, data);
    return response.data;
  },

  deleteTransaction: async (id: string): Promise<void> => {
    await apiClient.delete(`/finance/transactions/${id}`);
  },
};
