import { create } from "zustand";
import { Product } from "../types/product";
import { getAllProducts } from "../db/productsDb";
import { ProductsService } from "../services/products.service";
import { PriceTypesService } from "../services/priceTypes.service";
import { CounterpartyService } from "../services/counterparty.service";
import { ClientPriceDocumentsService } from "../services/clientPriceDocuments.service";

interface ProductsState {
    products: Product[];
    loading: boolean;
    refreshing: boolean;
    loadProducts: () => void;
    sync: () => Promise<void>;
}

export const useProductsStore = create<ProductsState>((set, get) => ({
    products: [],
    loading: false,
    refreshing: false,

    loadProducts: () => {
        const products = getAllProducts();
        set({ products });
    },

    sync: async () => {
        try {
            set({ refreshing: true });

            // 1. Fetch from API and update local DB (products, price types, counterparties & client discounts)
            await Promise.all([
                ProductsService.syncProducts(),
                PriceTypesService.syncPriceTypes(),
                CounterpartyService.syncCounterparties(),
                ClientPriceDocumentsService.syncAllActiveDiscounts(),
            ]);

            // 2. Reload from local DB to update UI
            get().loadProducts();

            set({ refreshing: false });
        } catch (error: any) {
            console.error("Sync error:", error);
            set({ refreshing: false });
        }
    },
}));
