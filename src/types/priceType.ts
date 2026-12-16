export interface PriceType {
    id: string;
    name: string;
    slug: string;
    currency: string;
    isVat?: boolean;
    vatConvertedAt?: string | null;
    createdAt?: number;
    updatedAt?: number;
    isDeleted?: boolean;
}
