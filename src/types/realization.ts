import { OrganizationRequisites } from './organization';

export type RealizationStatus = 'DRAFT' | 'POSTED' | 'CANCELED';

export const RealizationStatus = {
  DRAFT: 'DRAFT' as const,
  POSTED: 'POSTED' as const,
  CANCELED: 'CANCELED' as const,
};

export interface RealizationItem {
  id: string;
  realizationId?: string;
  productId: string;
  productName?: string;
  officialName?: string | null;
  unit?: string;
  category?: string;
  weight?: number;
  quantity: number;
  price: number;
  priceNoVat?: number | null;
  totalNoVat?: number | null;
  total: number;
  createdAt?: string;
}

export interface OfficialDocsMetadata {
  accountingNumber?: string | null;
  driverName?: string | null;
  driverPosition?: string | null;
  vehicleInfo?: string | null;
  vehicleLength?: string | null;
  vehicleWidth?: string | null;
  vehicleHeight?: string | null;
  transportType?: string | null;
}

export interface TtnDriverPreset {
  value: string;
  position: string;
  lastUsedAt?: string;
}

export interface TtnVehiclePreset {
  value: string;
  length: string;
  width: string;
  height: string;
  transportType: string;
  lastUsedAt?: string;
}

export interface TtnPresetsResponse {
  drivers: TtnDriverPreset[];
  vehicles: TtnVehiclePreset[];
  lastAccountingNumber: string | null;
}

export interface Realization {
  id: string;
  date: string;
  number: string;
  counterpartyId: string;
  warehouseId: string;
  status: RealizationStatus;
  amount: number;
  currency: string;
  comment?: string;
  salesType?: string;
  priceIncludesVat?: boolean;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
  profit?: number;
  accountingNumber?: string | null;
  driverName?: string | null;
  driverPosition?: string | null;
  vehicleInfo?: string | null;
  vehicleLength?: string | null;
  vehicleWidth?: string | null;
  vehicleHeight?: string | null;
  transportType?: string | null;
  counterpartyName?: string;
  counterpartyOfficialName?: string | null;
  counterpartySubdivision?: string | null;
  counterpartyAddress?: string;
  counterpartyPhone?: string;
  counterpartyEdrpou?: string;
  counterpartyDefaultSalesType?: string;
  counterpartyPriceTypeIsVat?: boolean;
  counterpartyGroupName?: string;
  warehouseName?: string;
  organizationName?: string;
  organizationFullDetails?: string;
  organizationRequisites?: OrganizationRequisites;
  items?: RealizationItem[];
  isDeleted?: boolean;
}
