import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from "zustand";
import { Order, OrderItem, OrderStatus } from "../models/Order";
import { OrdersService } from "../services/orders.service";
import { CrmOrderService } from "../services/crmOrder.service";
import * as OrdersDb from "../db/ordersDb";
import * as CounterpartiesDb from "../db/counterpartiesDb";
import * as ProductsDb from "../db/productsDb";
import { getUUID } from "../utils/uuid";
import { useAuthStore } from "./auth.store";
import { calculateVatDocumentTotals, round2 } from "../utils/vat.utils";

const computeOrderAmount = (items: OrderItem[], priceIncludesVat?: boolean): number => {
  if (priceIncludesVat === false) {
    return calculateVatDocumentTotals(items).totalWithVat;
  }
  return round2(items.reduce((sum, i) => sum + Number(i.total || 0), 0));
};

interface OrdersState {
  orders: Order[];
  archivedOrders: Order[];
  draft: Order | null;
  loading: boolean;
  pendingCount: number;
  isSyncingPending: boolean;

  loadAllOrders: () => Promise<void>;
  refreshPendingCount: () => void;
  syncPendingOrders: () => Promise<{ synced: number; failed: number }>;

  // Draft Actions
  initDraft: (counterparty: { id: string, name: string }, clientEmail?: string) => void;
  loadDraft: (draftId: string) => void; // Load existing draft
  setDraft: (order: Order) => void;

  addItemToDraft: (item: Omit<OrderItem, "id" | "orderId" | "total">) => void;
  updateDraftItem: (itemId: string, updates: Partial<OrderItem>) => void;
  removeDraftItem: (itemId: string) => void;
  updateDraftComment: (comment: string) => void;
  updateDraftDate: (date: string) => void;
  updateDraftStatus: (status: OrderStatus) => void;
  updateDraftCounterparty: (counterparty: { id: string, name: string }, priceIncludesVat?: boolean) => void;
  updateDraftPriceMode: (priceIncludesVat: boolean) => void;

  saveDraft: () => Promise<void>;
  submitOrder: () => Promise<{ synced: boolean }>;
  discardDraft: () => void;
  clearDraft: () => void;
  loadOrderForEditing: (order: Order) => void;

  // Archive
  archiveOrder: (id: string) => Promise<void>;
  deleteOrderPermanently: (id: string) => Promise<void>;
  loadArchivedOrders: () => Promise<void>;
}

export const useOrdersStore = create<OrdersState>((set, get) => ({
  orders: [],
  archivedOrders: [],
  draft: null,
  loading: false,
  pendingCount: 0,
  isSyncingPending: false,

  refreshPendingCount: () => {
    try {
      const cnt = OrdersDb.getPendingOrdersCount();
      set({ pendingCount: cnt });
    } catch {}
  },

  syncPendingOrders: async () => {
    if (get().isSyncingPending) {
      return { synced: 0, failed: 0 };
    }
    const pending = OrdersDb.getPendingOrders();
    if (pending.length === 0) {
      set({ pendingCount: 0 });
      return { synced: 0, failed: 0 };
    }

    set({ isSyncingPending: true, pendingCount: pending.length });
    let synced = 0;
    let failed = 0;

    try {
      for (const order of pending) {
        try {
          if (order.syncOperation === 'DELETE') {
            await OrdersService.deleteOrder(order.id);
            OrdersDb.hardDeleteOrder(order.id);
          } else if (order.syncOperation === 'UPDATE') {
            try {
              const updated = await CrmOrderService.updateOrder(order.id, {
                counterpartyId: order.counterpartyId,
                status: order.status,
                amount: order.amount,
                total: order.amount,
                date: order.date,
                comment: order.comment || '',
                priceIncludesVat: order.priceIncludesVat !== false,
                isDeleted: !!order.isDeleted,
                items: order.items || [],
              });
              OrdersDb.markOrderSynced(order.id, updated?.docNumber || null);
            } catch (putErr: any) {
              if (putErr?.response?.status === 404) {
                const remote = await OrdersService.syncOrder(order, 'INSERT');
                OrdersDb.markOrderSynced(order.id, remote?.docNumber || null);
              } else {
                throw putErr;
              }
            }
          } else {
            const remote = await OrdersService.syncOrder(order, 'INSERT');
            OrdersDb.markOrderSynced(order.id, remote?.docNumber || null);
          }
          synced++;
        } catch (err: any) {
          failed++;
          const msg = err?.message || 'Network error';
          OrdersDb.markOrderSyncError(order.id, msg);
          console.log(`[Outbox] Deferred order ${order.id}: ${msg}`);
        }
      }
    } finally {
      const orders = OrdersDb.getAllOrders();
      const archivedOrders = OrdersDb.getArchivedOrders();
      const pendingCount = OrdersDb.getPendingOrdersCount();
      set({
        orders,
        archivedOrders,
        pendingCount,
        isSyncingPending: false,
      });
    }

    return { synced, failed };
  },

  loadAllOrders: async () => {
    set({ loading: true });
    try {
      let orders = OrdersDb.getAllOrders();
      let pendingCount = OrdersDb.getPendingOrdersCount();
      set({ orders, pendingCount, loading: false });

      // 1. Flush any locally queued offline orders BEFORE pulling remote changes
      if (pendingCount > 0) {
        await get().syncPendingOrders();
      }

      // 2. SYNC PULL
      let lastSync = 0;
      if (orders.length === 0) {
        lastSync = 0;
      } else {
        const str = await AsyncStorage.getItem('lastOrderSyncDate');
        lastSync = str ? parseInt(str, 10) : 0;
      }

      console.log(`[OrderStore] Syncing orders since ${lastSync} (${new Date(lastSync).toISOString()})...`);
      const remoteOrders = await OrdersService.syncPull(lastSync);

      if (remoteOrders.length > 0) {
        console.log(`[OrderStore] Saving ${remoteOrders.length} pulled orders...`);

        try {
          const pendingIds = OrdersDb.getPendingOrderIds();
          // Load Maps for joins
          const counterparties = CounterpartiesDb.getAllCounterparties();
          const counterpartiesMap = new Map(counterparties.map(c => [c.id, c.name]));

          const products = ProductsDb.getAllProducts();
          const productsMap = new Map(products.map(p => [p.id, p]));

          remoteOrders.forEach((o: any) => {
            // Never overwrite a locally modified order that hasn't finished syncing yet
            if (pendingIds.has(o.id)) {
              return;
            }

            // Resolve Name
            let cName = o.counterpartyName;
            if (!cName && o.counterpartyId) {
              cName = counterpartiesMap.get(o.counterpartyId) || 'Unknown Client';
            }

            const parsedOrder: Order = {
              ...o,
              date: o.date ? new Date(o.date).toISOString() : (o.createdAt ? new Date(o.createdAt).toISOString() : new Date().toISOString()),
              counterpartyId: o.counterpartyId || 'unknown_id',
              counterpartyName: cName || 'Unknown',
              docNumber: o.docNumber || undefined,
              items: (typeof o.items === 'string' ? JSON.parse(o.items) : (o.items || [])).map((i: any) => {
                const pId = i.productId || i.id || 'unknown_product';
                const product = productsMap.get(pId);

                return {
                  ...i,
                  id: i.id || getUUID(),
                  orderId: o.id,
                  productId: pId,
                  quantity: Number(i.quantity || i.count || 1),
                  price: Number(i.price || 0),
                  total: Number(i.total || ((i.quantity || i.count || 1) * (i.price || 0))),
                  productName: i.productName || i.name || product?.name || 'Unknown Product',
                  unit: i.unit || product?.unit || 'pcs'
                };
              }),
              amount: Number(o.total || o.amount || 0),
              priceIncludesVat: o.priceIncludesVat !== false,
              isDraft: 0,
              isDeleted: o.isDeleted ? 1 : 0,
              syncStatus: 'SYNCED',
              syncOperation: null,
              syncError: null,
            };
            OrdersDb.saveOrder(parsedOrder);
          });

          await AsyncStorage.setItem('lastOrderSyncDate', Date.now().toString());

          // Reload from DB - BOTH active and archived
          orders = OrdersDb.getAllOrders();
          const archived = OrdersDb.getArchivedOrders();
          pendingCount = OrdersDb.getPendingOrdersCount();
          set({ orders, archivedOrders: archived, pendingCount });

        } catch (e) {
          console.error("Error processing orders:", e);
        }
      }

    } catch (e) {
      console.error(e);
      set({ loading: false });
    }
  },

  initDraft: (counterparty, clientEmail) => {
    const newDraft: Order = {
      id: getUUID(),
      date: new Date().toISOString(),
      counterpartyId: counterparty.id,
      counterpartyName: counterparty.name,
      amount: 0,
      currency: 'UAH', // Default
      status: 'NEW',
      createdAt: Date.now(),
      clientEmail: clientEmail,
      isDraft: 1,
      items: []
    };
    set({ draft: newDraft });
    OrdersDb.saveOrder(newDraft); // Initial save
  },

  loadDraft: (draftId) => {
    // Implement loading draft from DB if needed, usually passed via navigation or found in list
    // For now, assuming draft is passed or loaded via other means. 
    // This might need `getDraftById` in DB.
  },

  setDraft: (order) => {
    set({ draft: order });
  },

  addItemToDraft: (itemData) => {
    const { draft } = get();
    if (!draft) return;

    const currentItems = draft.items || [];
    const existingIdx = currentItems.findIndex(
      (i) => String(i.productId) === String(itemData.productId)
    );

    let updatedItems: OrderItem[];
    if (existingIdx >= 0) {
      updatedItems = currentItems.map((it, idx) => {
        if (idx !== existingIdx) return it;
        const newQty = Math.round((Number(it.quantity) + Number(itemData.quantity)) * 1000) / 1000;
        const newPrice = Number(itemData.price);
        return {
          ...it,
          quantity: newQty,
          price: newPrice,
          total: Math.round(newQty * newPrice * 100) / 100,
        };
      });
    } else {
      const newItem: OrderItem = {
        id: getUUID(),
        orderId: draft.id,
        ...itemData,
        total: Math.round(itemData.quantity * itemData.price * 100) / 100,
      };
      updatedItems = [...currentItems, newItem];
    }

    const updatedAmount = computeOrderAmount(updatedItems, draft.priceIncludesVat);
    const updatedDraft = { ...draft, items: updatedItems, amount: updatedAmount };
    set({ draft: updatedDraft });
    if (updatedDraft.isDraft === 1) {
      OrdersDb.saveOrder(updatedDraft);
    }
  },

  updateDraftItem: (itemId, updates) => {
    const { draft } = get();
    if (!draft) return;

    const currentItems = draft.items || [];
    const updatedItems = currentItems.map(item => {
      if (item.id === itemId) {
        const updatedItem = { ...item, ...updates };
        if (updates.quantity !== undefined || updates.price !== undefined) {
          updatedItem.total = round2(updatedItem.quantity * updatedItem.price);
        }
        return updatedItem;
      }
      return item;
    });

    const updatedAmount = computeOrderAmount(updatedItems, draft.priceIncludesVat);
    const updatedDraft = { ...draft, items: updatedItems, amount: updatedAmount };

    set({ draft: updatedDraft });
    if (updatedDraft.isDraft === 1) {
      OrdersDb.saveOrder(updatedDraft);
    }
  },

  removeDraftItem: (itemId) => {
    const { draft } = get();
    if (!draft) return;

    const currentItems = draft.items || [];
    const updatedItems = currentItems.filter(item => item.id !== itemId);
    const updatedAmount = computeOrderAmount(updatedItems, draft.priceIncludesVat);

    const updatedDraft = { ...draft, items: updatedItems, amount: updatedAmount };
    set({ draft: updatedDraft });
    if (updatedDraft.isDraft === 1) {
      OrdersDb.saveOrder(updatedDraft);
    }
  },

  updateDraftComment: (comment) => {
    const { draft } = get();
    if (!draft) return;
    const updatedDraft = { ...draft, comment };
    set({ draft: updatedDraft });
    if (updatedDraft.isDraft === 1) {
      OrdersDb.saveOrder(updatedDraft);
    }
  },

  updateDraftDate: (date) => {
    const { draft } = get();
    if (!draft) return;
    const updatedDraft = { ...draft, date };
    set({ draft: updatedDraft });
    if (updatedDraft.isDraft === 1) {
      OrdersDb.saveOrder(updatedDraft);
    }
  },

  updateDraftStatus: (status) => {
    const { draft } = get();
    if (!draft) return;
    const updatedDraft = { ...draft, status };
    set({ draft: updatedDraft });
    if (updatedDraft.isDraft === 1) {
      OrdersDb.saveOrder(updatedDraft);
    }
  },

  updateDraftCounterparty: (counterparty, priceIncludesVat) => {
    const { draft } = get();
    if (!draft) {
      return;
    }
    const nextPriceIncludesVat =
      priceIncludesVat !== undefined ? priceIncludesVat : draft.priceIncludesVat;
    const updatedAmount = computeOrderAmount(draft.items || [], nextPriceIncludesVat);
    const updatedDraft = {
      ...draft,
      counterpartyId: counterparty.id,
      counterpartyName: counterparty.name,
      priceIncludesVat: nextPriceIncludesVat,
      amount: updatedAmount,
    };
    set({ draft: updatedDraft });
    if (updatedDraft.isDraft === 1) {
      OrdersDb.saveOrder(updatedDraft);
    }
  },

  updateDraftPriceMode: (priceIncludesVat) => {
    const { draft } = get();
    if (!draft) return;
    const updatedAmount = computeOrderAmount(draft.items || [], priceIncludesVat);
    const updatedDraft = {
      ...draft,
      priceIncludesVat,
      amount: updatedAmount,
    };
    set({ draft: updatedDraft });
    if (updatedDraft.isDraft === 1) {
      OrdersDb.saveOrder(updatedDraft);
    }
  },

  saveDraft: async () => {
    const { draft } = get();
    if (draft) {
      OrdersDb.saveOrder(draft);
    }
  },

  submitOrder: async () => {
    const { draft } = get();
    if (!draft) return { synced: false };

    set({ loading: true });
    let synced = false;
    try {
      const isExistingSyncedEdit =
        draft.isDraft === 0 && draft.syncOperation !== 'INSERT';
      const syncOp: 'INSERT' | 'UPDATE' = isExistingSyncedEdit ? 'UPDATE' : 'INSERT';

      // 1. Mark as final & queued for sync (Outbox)
      const finalOrder: Order = {
        ...draft,
        isDraft: 0,
        status: draft.status || 'NEW',
        syncStatus: 'PENDING',
        syncOperation: syncOp,
        syncError: null,
      };

      // 2. Save locally first (guaranteed persistence even if offline)
      OrdersDb.saveOrder(finalOrder);

      // 3. Try immediate push to server
      try {
        console.log(`[SubmitOrder] Attempting immediate ${syncOp} sync for ${finalOrder.id}`);
        if (syncOp === 'UPDATE') {
          try {
            const updated = await CrmOrderService.updateOrder(finalOrder.id, {
              counterpartyId: finalOrder.counterpartyId,
              status: finalOrder.status,
              amount: finalOrder.amount,
              total: finalOrder.amount,
              date: finalOrder.date,
              comment: finalOrder.comment || '',
              priceIncludesVat: finalOrder.priceIncludesVat !== false,
              isDeleted: !!finalOrder.isDeleted,
              items: finalOrder.items || [],
            });
            OrdersDb.markOrderSynced(finalOrder.id, updated?.docNumber || null);
            synced = true;
          } catch (putErr: any) {
            if (putErr?.response?.status === 404) {
              const remote = await OrdersService.syncOrder(finalOrder, 'INSERT');
              OrdersDb.markOrderSynced(finalOrder.id, remote?.docNumber || null);
              synced = true;
            } else {
              throw putErr;
            }
          }
        } else {
          const remote = await OrdersService.syncOrder(finalOrder, 'INSERT');
          OrdersDb.markOrderSynced(finalOrder.id, remote?.docNumber || null);
          synced = true;
        }
        console.log(`[SubmitOrder] Immediate sync success`);
      } catch (apiError: any) {
        const msg = apiError?.message || 'Offline';
        OrdersDb.markOrderSyncError(finalOrder.id, msg);
        console.log(`[SubmitOrder] Queued offline for ${finalOrder.id}: ${msg}`);
      }

      const orders = OrdersDb.getAllOrders();
      const pendingCount = OrdersDb.getPendingOrdersCount();
      set({ draft: null, orders, pendingCount, loading: false });
      return { synced };
    } catch (e) {
      console.error("[SubmitOrder] Critical error:", e);
      set({ loading: false });
      return { synced: false };
    }
  },

  discardDraft: () => {
    const { draft } = get();
    if (draft) {
      if (draft.isDraft === 1) {
        OrdersDb.deleteOrder(draft.id);
      }
      set({ draft: null });
    }
  },

  clearDraft: () => {
    set({ draft: null });
  },

  loadOrderForEditing: (order: Order) => {
    // Prefer already-loaded items (e.g. from OrderDetailsScreen), fallback to SQLite items
    const dbItems = OrdersDb.getOrderItems(order.id);
    const items =
      order.items && order.items.length > 0
        ? order.items.map((it) => ({ ...it }))
        : dbItems;

    const existingLocal = OrdersDb.getOrderById(order.id);
    set({
      draft: {
        ...order,
        isDraft: 0,
        syncStatus: existingLocal?.syncStatus || order.syncStatus || 'SYNCED',
        syncOperation: existingLocal?.syncOperation || order.syncOperation || null,
        items,
      },
    });
  },

  // ARCHIVE & DELETE (with offline outbox queueing)
  archiveOrder: async (id: string) => {
    const { orders } = get();
    const order = orders.find(o => o.id === id) || OrdersDb.getOrderById(id);
    if (order) {
      // 1. Soft Delete Local & Queue for sync
      OrdersDb.markOrderPendingArchive(id);

      // 2. Update UI State immediately
      set({
        orders: OrdersDb.getAllOrders(),
        archivedOrders: OrdersDb.getArchivedOrders(),
        pendingCount: OrdersDb.getPendingOrdersCount(),
      });

      // 3. Try immediate push
      try {
        await OrdersService.syncOrder({ ...order, isDeleted: 1 }, 'INSERT');
        OrdersDb.markOrderSynced(id);
        set({
          orders: OrdersDb.getAllOrders(),
          archivedOrders: OrdersDb.getArchivedOrders(),
          pendingCount: OrdersDb.getPendingOrdersCount(),
        });
      } catch (e: any) {
        OrdersDb.markOrderSyncError(id, e?.message || 'Offline');
        set({ pendingCount: OrdersDb.getPendingOrdersCount() });
        console.log("Archive queued offline:", id);
      }
    }
  },

  deleteOrderPermanently: async (id: string) => {
    // 1. Queue for permanent delete locally (immediately hidden from archive UI)
    OrdersDb.markOrderPendingHardDelete(id);
    set({
      archivedOrders: OrdersDb.getArchivedOrders(),
      pendingCount: OrdersDb.getPendingOrdersCount(),
    });

    // 2. Try immediate push
    try {
      await OrdersService.deleteOrder(id);
      OrdersDb.hardDeleteOrder(id);
      set({
        archivedOrders: OrdersDb.getArchivedOrders(),
        pendingCount: OrdersDb.getPendingOrdersCount(),
      });
    } catch (e: any) {
      OrdersDb.markOrderSyncError(id, e?.message || 'Offline');
      set({ pendingCount: OrdersDb.getPendingOrdersCount() });
      console.log("Hard delete queued offline:", id);
    }
  },

  loadArchivedOrders: async () => {
    set({ loading: true });
    try {
      const orders = OrdersDb.getArchivedOrders();
      set({ archivedOrders: orders, loading: false });
    } catch (e) {
      console.error(e);
      set({ loading: false });
    }
  }
}));
