export interface CounterpartyGroup {
  id: string;
  name: string;
  parentId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Counterparty {
  id: string;
  name: string;
  officialName?: string;
  subdivision?: string;
  address?: string;
  phone?: string;
  contactPerson?: string;
  edrpou?: string;
  isBuyer: boolean;
  isSeller: boolean;
  priceTypeId?: string | null;
  groupId?: string | null;
  warehouseId?: string | null;
  defaultSalesType?: string;
  organizationId?: string | null;
  territoryId?: string | null;
  groupName?: string;
  priceTypeName?: string;
  organizationName?: string;
  territoryName?: string;
  createdAt?: string;
  updatedAt?: string;
}
