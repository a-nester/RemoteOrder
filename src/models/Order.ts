export type OrderStatus =
  | "NEW"
  | "ACCEPTED"
  | "COMPLETED"
  | "draft"
  | "submitted";

export type OrderItem = {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  priceNoVat?: number;
  priceWithVat?: number;
  unit: string;
  total: number;
};

export type OrderSyncStatus = "SYNCED" | "PENDING";
export type OrderSyncOperation = "INSERT" | "UPDATE" | "DELETE" | null;

export type Order = {
  id: string;
  date: string; // ISO Date string
  counterpartyId: string;
  counterpartyName: string;
  amount: number;
  total?: number;
  warehouseId?: string;
  currency: string;
  status: OrderStatus;
  docNumber?: string;
  createdAt: number;
  updatedAt?: number;
  clientId?: string;
  clientEmail?: string;
  comment?: string;
  priceIncludesVat?: boolean;
  isDraft: number; // 0 or 1 for SQLite boolean
  isDeleted?: number | boolean;
  syncStatus?: OrderSyncStatus;
  syncOperation?: OrderSyncOperation;
  syncError?: string | null;
  items?: OrderItem[];
};
