import { apiClient } from './api.client';

export interface StockBalance {
  productId: string;
  productName: string;
  productCategory: string | null;
  warehouseName: string | null;
  balance: string;
  totalValue: string;
}

export interface SalesByClient {
  clientId: string;
  clientName: string;
  documentsCount: string | number;
  totalAmount: string | number;
  totalCleanCost?: string | number;
  totalCostWithVat?: string | number;
  totalProfit: string | number;
  salesType?: string;
}

export interface SalesByClientDetail {
  productName: string;
  unit: string;
  quantity: string | number;
  amount: string | number;
  cleanCost?: string | number;
  costWithVat?: string | number;
  profit: string | number;
  averagePrice?: string | number;
}

export interface SalesByProduct {
  productId: string;
  productName: string;
  productCategory: string;
  totalQuantity: string | number;
  totalAmount: string | number;
  totalCleanCost?: string | number;
  totalCostWithVat?: string | number;
  totalPurchaseCost: string | number;
  totalProfit: string | number;
  salesType?: string;
}

export interface InventoryMovementDetail {
  id: string;
  type: 'GOODS_RECEIPT' | 'REALIZATION' | 'BUYER_RETURN' | 'SUPPLIER_RETURN';
  docNumber: string;
  date: string;
  quantity: string | number;
}

export interface InventoryMovement {
  productId: string;
  productName: string;
  productCategory: string | null;
  warehouseName: string | null;
  startBalance: string | number;
  incoming: string | number;
  outgoing: string | number;
  endBalance: string | number;
  details: InventoryMovementDetail[];
}

export interface ReconciliationLedgerRow {
  documentId: string;
  date: string;
  type: string;
  docNumber: string;
  debit: string;
  credit: string;
  balanceChange: string;
  runningBalance: number;
  comment: string | null;
}

export interface GroupedReconciliation {
  counterpartyId: string;
  startBalance: number;
  endBalance: number;
  ledger: ReconciliationLedgerRow[];
}

export interface CashFlowRow {
  id: string;
  date: string;
  number: string;
  type: 'INCOME' | 'OUTCOME';
  amount: string;
  cashboxName: string;
  categoryName: string;
  counterpartyName: string | null;
  comment: string;
  runningBalance: number;
}

export interface CashFlowReportResponse {
  ledger: CashFlowRow[];
  startBalance: number;
  endBalance: number;
  totalIncome: number;
  totalOutcome: number;
  incomesByCategory: { name: string; amount: number }[];
  outcomesByCategory: { name: string; amount: number }[];
}

export interface SalesReportParams {
  dateFrom?: string;
  dateTo?: string;
  counterparty?: string;
  salesType?: string;
  groupBySalesType?: boolean;
  includeReturns?: boolean;
  groupIds?: string;
  counterpartyIds?: string;
  product?: string;
  productCategories?: string;
  productIds?: string;
}

export const ReportsService = {
  getStockBalances: async (
    date: string,
    warehouseId?: string,
    sortBy: 'category' | 'name' = 'category'
  ): Promise<StockBalance[]> => {
    const params: Record<string, string> = { date, sortBy };
    if (warehouseId) params.warehouseId = warehouseId;
    const response = await apiClient.get<StockBalance[]>('/reports/stock-balances', { params });
    return response.data;
  },

  getSalesGeneral: async (params: SalesReportParams): Promise<any[]> => {
    const q: Record<string, any> = { ...params };
    if (q.includeReturns !== undefined) q.includeReturns = String(q.includeReturns);
    const response = await apiClient.get<any[]>('/reports/sales/general', { params: q });
    return response.data;
  },

  getSalesByClient: async (params: SalesReportParams): Promise<SalesByClient[]> => {
    const q: Record<string, any> = { ...params };
    if (q.groupBySalesType !== undefined) q.groupBySalesType = String(q.groupBySalesType);
    if (q.includeReturns !== undefined) q.includeReturns = String(q.includeReturns);
    const response = await apiClient.get<SalesByClient[]>('/reports/sales/by-client', { params: q });
    return response.data;
  },

  getSalesByClientDetails: async (
    clientId: string,
    params: Pick<
      SalesReportParams,
      'dateFrom' | 'dateTo' | 'salesType' | 'product' | 'productCategories' | 'productIds'
    >
  ): Promise<SalesByClientDetail[]> => {
    const response = await apiClient.get<SalesByClientDetail[]>('/reports/sales/by-client/details', {
      params: { clientId, ...params },
    });
    return response.data;
  },

  getSalesByProduct: async (params: SalesReportParams): Promise<SalesByProduct[]> => {
    const q: Record<string, any> = { ...params };
    if (q.groupBySalesType !== undefined) q.groupBySalesType = String(q.groupBySalesType);
    if (q.includeReturns !== undefined) q.includeReturns = String(q.includeReturns);
    const response = await apiClient.get<SalesByProduct[]>('/reports/sales/by-product', {
      params: q,
    });
    return response.data;
  },

  getInventoryMovement: async (
    dateFrom: string,
    dateTo: string,
    warehouseId: string,
    sortBy: 'category' | 'name' = 'category'
  ): Promise<InventoryMovement[]> => {
    const response = await apiClient.get<InventoryMovement[]>('/reports/inventory-movement', {
      params: { dateFrom, dateTo, warehouseId, sortBy },
    });
    return response.data;
  },

  getReconciliation: async (params: {
    counterpartyId?: string;
    groupId?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<GroupedReconciliation[]> => {
    const q: Record<string, string> = {};
    if (params.counterpartyId) q.counterpartyId = params.counterpartyId;
    if (params.groupId) q.groupId = params.groupId;
    if (params.dateFrom) q.dateFrom = params.dateFrom;
    if (params.dateTo) q.dateTo = params.dateTo;
    const response = await apiClient.get<{ grouped: GroupedReconciliation[] }>(
      '/reports/reconciliation',
      { params: q }
    );
    return response.data.grouped || [];
  },

  getCashFlow: async (params: {
    cashboxId?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<CashFlowReportResponse> => {
    const q: Record<string, string> = {};
    if (params.cashboxId) q.cashboxId = params.cashboxId;
    if (params.dateFrom) q.dateFrom = params.dateFrom;
    if (params.dateTo) q.dateTo = params.dateTo;
    const response = await apiClient.get<CashFlowReportResponse>('/reports/cashflow', {
      params: q,
    });
    return response.data;
  },
};
