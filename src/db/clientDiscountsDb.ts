import * as SQLite from "expo-sqlite";
import { ActiveClientDiscount } from "../types/clientPriceDocument";
import { CREATE_CLIENT_DISCOUNTS_TABLE } from "./schema";

const db = SQLite.openDatabaseSync("app.db");

export function initClientDiscountsTable() {
  try {
    db.execSync(CREATE_CLIENT_DISCOUNTS_TABLE);
    db.execSync(
      `CREATE INDEX IF NOT EXISTS idx_client_discounts_cp ON client_discounts (counterpartyId)`
    );
  } catch (e) {
    console.error("Failed to init client_discounts table:", e);
  }
}

export function getDiscountsForCounterparty(counterpartyId: string): ActiveClientDiscount[] {
  if (!counterpartyId) return [];
  try {
    const rows = db.getAllSync<any>(
      `SELECT productId, discountPercent, roundingMethod, roundingValue
       FROM client_discounts
       WHERE counterpartyId = ?`,
      [String(counterpartyId)]
    );
    return rows.map((row) => ({
      id: `${counterpartyId}:${row.productId}`,
      counterpartyId: String(counterpartyId),
      productId: String(row.productId),
      productCode: "",
      productName: "",
      discountPercent: Number(row.discountPercent || 0),
      roundingMethod: row.roundingMethod === "DOWN" ? "DOWN" : "UP",
      roundingValue:
        row.roundingValue !== null && row.roundingValue !== undefined
          ? Number(row.roundingValue)
          : undefined,
    }));
  } catch (e) {
    console.error("Failed to read client discounts from SQLite:", e);
    return [];
  }
}

export function getDiscountsMapForCounterparty(
  counterpartyId: string
): Record<string, ActiveClientDiscount> {
  const list = getDiscountsForCounterparty(counterpartyId);
  const map: Record<string, ActiveClientDiscount> = {};
  for (const d of list) {
    const key = String(d.productId);
    map[key] = d;
    map[key.toLowerCase()] = d;
  }
  return map;
}

export function replaceDiscountsForCounterparty(
  counterpartyId: string,
  discounts: ActiveClientDiscount[]
) {
  if (!counterpartyId) return;
  const now = Date.now();
  const cpId = String(counterpartyId);
  db.withTransactionSync(() => {
    db.runSync(`DELETE FROM client_discounts WHERE counterpartyId = ?`, [cpId]);
    for (const d of discounts || []) {
      if (!d.productId) continue;
      db.runSync(
        `INSERT OR REPLACE INTO client_discounts
           (counterpartyId, productId, discountPercent, roundingMethod, roundingValue, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          cpId,
          String(d.productId),
          Number(d.discountPercent || 0),
          d.roundingMethod || "UP",
          d.roundingValue !== undefined && d.roundingValue !== null
            ? Number(d.roundingValue)
            : null,
          now,
        ]
      );
    }
  });
}

/**
 * Removes cached discounts for counterparties that no longer have any APPLIED discount document.
 */
export function pruneCounterpartiesNotIn(activeCounterpartyIds: string[]) {
  try {
    if (!activeCounterpartyIds || activeCounterpartyIds.length === 0) {
      db.runSync(`DELETE FROM client_discounts`);
      return;
    }
    const placeholders = activeCounterpartyIds.map(() => "?").join(", ");
    db.runSync(
      `DELETE FROM client_discounts WHERE counterpartyId NOT IN (${placeholders})`,
      activeCounterpartyIds.map(String)
    );
  } catch (e) {
    console.error("Failed to prune stale client discounts:", e);
  }
}
