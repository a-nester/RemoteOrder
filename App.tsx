import React, { useEffect } from "react";
import AppRouter from "./src/app/AppRouter";
import { initDB } from "./src/db/database";
import { useProductsStore } from "./src/store/products.store";

import "./src/i18n";
import { ThemeProvider } from "./src/context/ThemeContext";

import { SafeAreaProvider } from "react-native-safe-area-context";

export default function App() {
  const loadProducts = useProductsStore((state) => state.loadProducts);

  useEffect(() => {
    // 1. Initialize DB (All Tables)
    initDB();

    // 2. Load cached local data immediately (authenticated server sync runs in useOfflineSyncManager)
    loadProducts();
  }, [loadProducts]);

  return (
    <ThemeProvider>
        <SafeAreaProvider>
            <AppRouter />
        </SafeAreaProvider>
    </ThemeProvider>
  );
}
