import React, { createContext, useContext } from 'react';
import { Counterparty } from '../types/counterparty';

export type CrmTab = 'dashboard' | 'documents' | 'products' | 'finance' | 'menu';

export type CrmRoute =
  | { name: 'Orders' }
  | { name: 'OrderDetails'; orderId: string }
  | { name: 'Realizations' }
  | { name: 'RealizationDetails'; id: string }
  | { name: 'RealizationForm'; id?: string; copyFromId?: string }
  | { name: 'RouteSheets' }
  | { name: 'GoodsReceipts' }
  | { name: 'GoodsReceiptEdit'; id?: string }
  | { name: 'BuyerReturns' }
  | { name: 'BuyerReturnDetails'; id: string }
  | { name: 'BuyerReturnForm'; id?: string; copyFromId?: string; fromRealizationId?: string }
  | { name: 'SupplierReturns' }
  | { name: 'SupplierReturnDetails'; id: string }
  | { name: 'SupplierReturnForm'; id?: string; copyFromId?: string }
  | { name: 'InventoryCounts' }
  | { name: 'StockTransfers' }
  | {
      name: 'CashTransactions';
      prefillCounterpartyId?: string;
      prefillAmount?: number;
      prefillType?: 'INCOME' | 'OUTCOME';
    }
  | { name: 'Cashboxes' }
  | { name: 'ReportStockBalances' }
  | { name: 'ReportInventory' }
  | { name: 'ReportSales' }
  | { name: 'ReportReconciliation' }
  | { name: 'ReportCashFlow' }
  | { name: 'PriceTypes' }
  | { name: 'PriceDocuments' }
  | { name: 'PriceDocumentEditor'; id?: string }
  | { name: 'ClientPriceDocuments' }
  | { name: 'ClientPriceDocumentEditor'; id?: string }
  | { name: 'Counterparties' }
  | { name: 'CounterpartyEdit'; counterparty?: Counterparty }
  | { name: 'OrdersArchive' }
  | { name: 'RealizationsArchive' }
  | { name: 'OrganizationSettings' }
  | { name: 'Warehouses' }
  | { name: 'Territories' }
  | { name: 'UsersList' }
  | { name: 'RepostDocuments' }
  | { name: 'DatabaseBackup' }
  | { name: 'UserSessions' }
  | { name: 'Settings' };

export interface CrmNavContextValue {
  activeTab: CrmTab;
  stack: CrmRoute[];
  setTab: (tab: CrmTab) => void;
  push: (route: CrmRoute) => void;
  replace: (route: CrmRoute) => void;
  pop: () => void;
  popToRoot: () => void;
}

export const CrmNavContext = createContext<CrmNavContextValue>({
  activeTab: 'dashboard',
  stack: [],
  setTab: () => {},
  push: () => {},
  replace: () => {},
  pop: () => {},
  popToRoot: () => {},
});

export const useCrmNav = () => useContext(CrmNavContext);
