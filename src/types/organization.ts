export interface OrganizationRequisites {
  edrpou?: string;
  phone?: string;
  tin?: string;
  accountNumber?: string;
  bankName?: string;
  certificateNumber?: string;
  address?: string;
  placeOfIssue?: string;
  printedFields?: {
    edrpou?: boolean;
    phone?: boolean;
    tin?: boolean;
    accountNumber?: boolean;
    bankName?: boolean;
    certificateNumber?: boolean;
    address?: boolean;
    placeOfIssue?: boolean;
  };
}

export interface Organization {
  id: string;
  name: string;
  fullDetails?: any;
  salesTypes?: string[];
  categories?: string[];
  vatCostCoefficient?: number;
  requisites?: OrganizationRequisites;
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
}
