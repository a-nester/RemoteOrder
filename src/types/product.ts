export interface Product {
  id: string;
  name: string;
  officialName?: string | null;
  prices: Record<string, number>;
  unit: string;
  category: string;
  inBox?: number | null;
  barcode?: string | null;
  packing?: string | null;
  tara?: string | null;
  weight?: number | null;
  createdAt: number;
  updatedAt: number;
  photos?: string[];
  localImagePath?: string | null;
  imageLastUpdated?: number | null;
  isDeleted?: boolean;
}
