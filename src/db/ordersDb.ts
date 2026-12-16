import * as SQLite from "expo-sqlite";
import { Order, OrderItem } from "../models/Order";
import { CREATE_ORDERS_TABLE, CREATE_ORDER_ITEMS_TABLE } from "./schema";

const db = SQLite.openDatabaseSync("app.db");

/**
 * CREATE TABLE
 */
export function initOrdersTable() {
  try {
    // Check for new schema columns by checking if 'date' column exists
    // If not, we might need migration or re-create.
    // For development simplicity, if schema mismatch, we can recreate or alter.
    // Let's check for 'date' column.
    const columns = db.getAllSync("PRAGMA table_info(orders)") as any[];
    const hasDate = columns.some(c => c.name === 'date');
    const hasCounterpartyId = columns.some(c => c.name === 'counterpartyId');
    const hasIsDeleted = columns.some(c => c.name === 'isDeleted');

    if ((!hasDate || !hasCounterpartyId || !hasIsDeleted) && columns.length > 0) {
      console.log("Migrating orders table: Dropping old table");
      db.execSync(`DROP TABLE IF EXISTS orders`);
    }

    db.execSync(CREATE_ORDERS_TABLE);

    // Safe additive migrations for existing installations
    const updatedCols = db.getAllSync("PRAGMA table_info(orders)") as any[];
    if (!updatedCols.some((c) => c.name === "docNumber")) {
      db.execSync("ALTER TABLE orders ADD COLUMN docNumber TEXT");
    }
    if (!updatedCols.some((c) => c.name === "syncStatus")) {
      db.execSync("ALTER TABLE orders ADD COLUMN syncStatus TEXT DEFAULT 'SYNCED'");
    }
    if (!updatedCols.some((c) => c.name === "syncOperation")) {
      db.execSync("ALTER TABLE orders ADD COLUMN syncOperation TEXT");
    }
    if (!updatedCols.some((c) => c.name === "syncError")) {
      db.execSync("ALTER TABLE orders ADD COLUMN syncError TEXT");
    }
    if (!updatedCols.some((c) => c.name === "priceIncludesVat")) {
      db.execSync("ALTER TABLE orders ADD COLUMN priceIncludesVat INTEGER DEFAULT 1");
    }
  } catch (e) {
    console.error("Failed to init orders table", e);
  }
}

export function initOrderItemsTable() {
  db.execSync(CREATE_ORDER_ITEMS_TABLE);
}


/**
 * GET ALL ORDERS (Non-Drafts, Non-Deleted)
 */
export function getAllOrders(): Order[] {
  const orders = db.getAllSync<any>(
    "SELECT * FROM orders WHERE isDraft = 0 AND isDeleted = 0 ORDER BY createdAt DESC"
  );
  return orders.map(mapOrderFromDb);
}

/**
 * GET ARCHIVED ORDERS (Deleted, excluding orders queued for permanent hard delete)
 */
export function getArchivedOrders(): Order[] {
  const orders = db.getAllSync<any>(
    "SELECT * FROM orders WHERE isDeleted = 1 AND COALESCE(syncOperation, '') != 'DELETE' ORDER BY updatedAt DESC"
  );
  return orders.map(mapOrderFromDb);
}

/**
 * GET PENDING ORDERS FOR OUTBOX SYNC
 */
export function getPendingOrders(): Order[] {
  const orders = db.getAllSync<any>(
    "SELECT * FROM orders WHERE isDraft = 0 AND syncStatus = 'PENDING' ORDER BY updatedAt ASC"
  );
  return orders.map(mapOrderFromDb);
}

export function getPendingOrderIds(): Set<string> {
  const rows = db.getAllSync<{ id: string }>(
    "SELECT id FROM orders WHERE isDraft = 0 AND syncStatus = 'PENDING'"
  );
  return new Set(rows.map((r) => r.id));
}

export function getPendingOrdersCount(): number {
  const row = db.getFirstSync<{ cnt: number }>(
    "SELECT COUNT(*) as cnt FROM orders WHERE isDraft = 0 AND syncStatus = 'PENDING'"
  );
  return Number(row?.cnt || 0);
}

export function markOrderSynced(id: string, docNumber?: string | null) {
  if (docNumber) {
    db.runSync(
      "UPDATE orders SET syncStatus = 'SYNCED', syncOperation = NULL, syncError = NULL, docNumber = COALESCE(?, docNumber), updatedAt = ? WHERE id = ?",
      [docNumber, Date.now(), id]
    );
  } else {
    db.runSync(
      "UPDATE orders SET syncStatus = 'SYNCED', syncOperation = NULL, syncError = NULL, updatedAt = ? WHERE id = ?",
      [Date.now(), id]
    );
  }
}

export function markOrderSyncError(id: string, errorMessage: string) {
  db.runSync(
    "UPDATE orders SET syncStatus = 'PENDING', syncError = ?, updatedAt = ? WHERE id = ?",
    [errorMessage.slice(0, 500), Date.now(), id]
  );
}

export function markOrderPendingArchive(id: string) {
  db.runSync(
    "UPDATE orders SET isDeleted = 1, syncStatus = 'PENDING', syncOperation = COALESCE(syncOperation, 'INSERT'), syncError = NULL, updatedAt = ? WHERE id = ?",
    [Date.now(), id]
  );
}

export function markOrderPendingHardDelete(id: string) {
  db.runSync(
    "UPDATE orders SET isDeleted = 1, syncStatus = 'PENDING', syncOperation = 'DELETE', syncError = NULL, updatedAt = ? WHERE id = ?",
    [Date.now(), id]
  );
}

export function getOrderById(id: string): Order | null {
  const row = db.getFirstSync<any>("SELECT * FROM orders WHERE id = ?", [id]);
  return row ? mapOrderFromDb(row) : null;
}

/**
 * GET DRAFTS
 */
export function getDraftOrders(): Order[] {
  const orders = db.getAllSync<any>(
    "SELECT * FROM orders WHERE isDraft = 1 ORDER BY updatedAt DESC"
  );
  return orders.map(mapOrderFromDb);
}

/**
 * GET ORDER ITEMS
 */
export function getOrderItems(orderId: string): OrderItem[] {
  return db.getAllSync<OrderItem>(
    "SELECT * FROM order_items WHERE orderId = ?",
    [orderId]
  );
}

/**
 * SAVE OR UPDATE ORDER (Draft or Final)
 */
export function saveOrder(order: Order) {
  db.withTransactionSync(() => {
    // 1. Upsert Order
    db.runSync(
      `INSERT OR REPLACE INTO orders
         (id, date, counterpartyId, counterpartyName, amount, currency, status, docNumber, createdAt, updatedAt, clientId, clientEmail, comment, priceIncludesVat, isDraft, isDeleted, syncStatus, syncOperation, syncError)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        order.id,
        order.date,
        order.counterpartyId,
        order.counterpartyName,
        order.amount,
        order.currency,
        order.status,
        order.docNumber || null,
        order.createdAt,
        Date.now(), // Always update updatedAt
        order.clientId || null,
        order.clientEmail || null,
        order.comment || null,
        order.priceIncludesVat === false ? 0 : 1,
        order.isDraft,
        order.isDeleted ? 1 : 0,
        order.syncStatus || "SYNCED",
        order.syncOperation || null,
        order.syncError || null,
      ]
    );

    // 2. Replace Items (Delete all and insert new)
    db.runSync("DELETE FROM order_items WHERE orderId = ?", [order.id]);

    for (const item of (order.items || [])) {
      db.runSync(
        `INSERT OR REPLACE INTO order_items (id, orderId, productId, productName, quantity, price, unit, total)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.orderId,
          item.productId,
          item.productName,
          item.quantity,
          item.price,
          item.unit,
          item.total
        ]
      );
    }
  });
}

/**
 * DELETE ORDER (Soft Delete)
 */
export function deleteOrder(id: string) {
  db.runSync("UPDATE orders SET isDeleted = 1, updatedAt = ? WHERE id = ?", [Date.now(), id]);
}

/**
 * HARD DELETE ORDER (Admin Only)
 */
export function hardDeleteOrder(id: string) {
  db.runSync("DELETE FROM orders WHERE id = ?", [id]);
  db.runSync("DELETE FROM order_items WHERE orderId = ?", [id]);
}

// Helper to map DB row to Order object
function mapOrderFromDb(row: any): Order {
  const items = getOrderItems(row.id);
  return {
    ...row,
    priceIncludesVat: row.priceIncludesVat !== 0,
    items: items || []
  };
}
