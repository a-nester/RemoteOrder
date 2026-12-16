import { PriceType } from "../types/priceType";
import { bulkUpsertPriceTypes, getAllPriceTypes, deletePriceType as deleteLocalPriceType } from "../db/productsDb";

import { API_URL, ADMIN_SECRET } from "../constants/api";
import { useAuthStore } from "../store/auth.store";

const ADMIN_API_URL = `${API_URL}/admin`;

const getAuthHeaders = (extra: Record<string, string> = {}): Record<string, string> => {
    const token = useAuthStore.getState().token;
    return {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        "x-admin-secret": ADMIN_SECRET,
        ...extra,
    };
};

export const PriceTypesService = {
    /**
     * FETCH ALL
     */
    async fetchPriceTypes(): Promise<PriceType[]> {
        try {
            const url = `${ADMIN_API_URL}/price-types`;
            console.log(`Fetching price types from: ${url}`);
            const response = await fetch(url, {
                headers: getAuthHeaders(),
            });

            if (!response.ok) {
                const text = await response.text();
                console.error(`Failed to fetch price types: ${response.status} ${text}`);
                throw new Error(`Failed to fetch price types: ${response.status} ${text}`);
            }

            const data = await response.json();
            // Assuming data is array of PriceType
            const items = Array.isArray(data) ? data : [];
            return items.map((item: any) => ({
                ...item,
                id: String(item.id),
                isVat: Boolean(item.isVat),
                vatConvertedAt: item.vatConvertedAt || null,
                // API returns 'deleted', local uses 'isDeleted'
                isDeleted: item.deleted !== undefined ? !!item.deleted : !!item.isDeleted,
            }));
        } catch (error) {
            console.error("Error fetching price types:", error);
            throw error;
        }
    },

    /**
     * SYNC
     * Simple strategy: fetch all replace (upsert) all.
     */
    async syncPriceTypes() {
        try {
            console.log("Syncing price types...");
            const remoteTypes = await this.fetchPriceTypes();
            if (remoteTypes.length > 0) {
                bulkUpsertPriceTypes(remoteTypes.map(pt => ({
                    ...pt,
                    createdAt: new Date(pt.createdAt || Date.now()).getTime(),
                    updatedAt: new Date(pt.updatedAt || Date.now()).getTime(),
                })));
                console.log(`Synced ${remoteTypes.length} price types.`);
            }
        } catch (error) {
            console.error("Sync price types failed:", error);
        }
    },

    /**
     * CREATE
     */
    async createPriceType(name: string, slug: string, isVat = false): Promise<void> {
        const response = await fetch(`${ADMIN_API_URL}/price-types`, {
            method: "POST",
            headers: getAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ name, slug, isVat })
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(`Failed to create price type: ${text}`);
        }
    },

    /**
     * UPDATE
     */
    async updatePriceType(id: string, name: string, slug: string, isVat?: boolean): Promise<void> {
        const response = await fetch(`${ADMIN_API_URL}/price-types/${id}`, {
            method: "PUT",
            headers: getAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ name, slug, ...(isVat !== undefined ? { isVat } : {}) })
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(`Failed to update price type: ${text}`);
        }
    },

    /**
     * ONE-TIME CONVERT PRICES TO NET OF VAT (÷ 1.2)
     */
    async convertToNetVat(id: string, force = false): Promise<{ success: boolean; updatedCount: number }> {
        const response = await fetch(`${ADMIN_API_URL}/price-types/${id}/convert-to-net-vat`, {
            method: "POST",
            headers: getAuthHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ force }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new Error(data?.error || `Failed to convert prices: ${response.status}`);
        }
        return data;
    },

    /**
     * DELETE
     */
    async deletePriceType(id: string): Promise<void> {
        const response = await fetch(`${ADMIN_API_URL}/price-types/${id}`, {
            method: "DELETE",
            headers: getAuthHeaders(),
        });

        if (!response.ok) {
            throw new Error(`Failed to delete price type`);
        }

        // Soft delete locally
        deleteLocalPriceType(id);
    }
};
