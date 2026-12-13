import { apiClient } from './api.client';

export interface BackupFile {
  filename: string;
  size: number;
  createdAt: string;
  telegramSent?: boolean;
  telegramError?: string;
}

export interface TelegramBackupSettings {
  telegramBotToken: string;
  telegramChatId: string;
  configured: boolean;
  updatedAt: string | null;
}

export const BackupService = {
  getBackups: async (): Promise<BackupFile[]> => {
    const response = await apiClient.get('/admin/backups');
    return response.data?.data ?? response.data ?? [];
  },

  createBackup: async (): Promise<BackupFile> => {
    const response = await apiClient.post('/admin/backups', {});
    return response.data?.data ?? response.data;
  },

  deleteBackup: async (filename: string): Promise<void> => {
    await apiClient.delete(`/admin/backups/${encodeURIComponent(filename)}`);
  },

  getTelegramSettings: async (): Promise<TelegramBackupSettings> => {
    const response = await apiClient.get('/admin/backups/telegram-settings');
    return response.data?.data ?? response.data;
  },

  saveTelegramSettings: async (
    telegramBotToken: string,
    telegramChatId: string
  ): Promise<TelegramBackupSettings> => {
    const response = await apiClient.put('/admin/backups/telegram-settings', {
      telegramBotToken,
      telegramChatId,
    });
    return response.data?.data ?? response.data;
  },
};
