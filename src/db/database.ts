import * as SQLite from "expo-sqlite";
import { initOrdersTable, initOrderItemsTable } from "./ordersDb";
import { initProductsTable, initPriceTypesTable } from "./productsDb";
import { initCounterpartiesTable } from "./counterpartiesDb";
import { initWarehousesTable } from "./warehousesDb";
import { initClientDiscountsTable } from "./clientDiscountsDb";

export async function initDB() {
  console.log("Initializing Database...");
  const db = SQLite.openDatabaseSync("app.db");
  try {
    console.log("Init Orders Table...");
    initOrdersTable();
    console.log("Init Order Items Table...");
    initOrderItemsTable();
    console.log("Init Products Table...");
    initProductsTable();
    console.log("Init Price Types Table...");
    initPriceTypesTable();
    console.log("Init Counterparties Table...");
    initCounterpartiesTable();
    console.log("Init Warehouses Table...");
    initWarehousesTable();
    console.log("Init Client Discounts Table...");
    initClientDiscountsTable();
    console.log("Database Initialization Complete.");
  } catch (e) {
    console.error("Database Initialization Failed:", e);
  }
}
