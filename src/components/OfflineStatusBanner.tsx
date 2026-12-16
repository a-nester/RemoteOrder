import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, AppState, AppStateStatus, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNetworkStore } from '../store/network.store';
import { useOrdersStore } from '../store/orders.store';
import { useProductsStore } from '../store/products.store';
import { useAuthStore } from '../store/auth.store';

const RETRY_INTERVAL_MS = 10000;

/**
 * Watches app foreground transitions and network reachability.
 * Automatically flushes the offline order queue and refreshes catalogs/discounts
 * as soon as connectivity is available.
 */
export function useOfflineSyncManager() {
  const token = useAuthStore((s) => s.token);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const checkConnection = useNetworkStore((s) => s.checkConnection);
  const pendingCount = useOrdersStore((s) => s.pendingCount);
  const refreshPendingCount = useOrdersStore((s) => s.refreshPendingCount);
  const syncPendingOrders = useOrdersStore((s) => s.syncPendingOrders);
  const syncCatalogs = useProductsStore((s) => s.sync);

  const prevOnlineRef = useRef<boolean>(isOnline);
  const didInitialAuthSyncRef = useRef<boolean>(false);

  // Initial authenticated sync (after auth hydration so Bearer token is present!)
  useEffect(() => {
    if (!isHydrated || !token) {
      didInitialAuthSyncRef.current = false;
      return;
    }
    refreshPendingCount();

    if (!didInitialAuthSyncRef.current) {
      didInitialAuthSyncRef.current = true;
      checkConnection().then((online) => {
        if (online) {
          syncPendingOrders();
          syncCatalogs();
        }
      });
    }
  }, [isHydrated, token, checkConnection, refreshPendingCount, syncPendingOrders, syncCatalogs]);

  // Flush pending orders immediately whenever connection transitions offline -> online
  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;

    if (!wasOnline && isOnline && token) {
      syncPendingOrders();
      syncCatalogs();
    }
  }, [isOnline, token, syncPendingOrders, syncCatalogs]);

  // Re-check connection & flush queue when returning to foreground
  useEffect(() => {
    if (!token) return;
    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        refreshPendingCount();
        checkConnection().then((online) => {
          if (online) {
            syncPendingOrders();
          }
        });
      }
    };
    const sub = AppState.addEventListener('change', handleAppState);
    return () => sub.remove();
  }, [token, checkConnection, refreshPendingCount, syncPendingOrders]);

  // Periodic background retry ONLY while offline or while pending orders exist
  useEffect(() => {
    if (!token) return;
    if (isOnline && pendingCount === 0) return;

    const timer = setInterval(async () => {
      const online = await checkConnection();
      if (online) {
        const res = await syncPendingOrders();
        if (res.synced > 0) {
          syncCatalogs();
        }
      }
    }, RETRY_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [token, isOnline, pendingCount, checkConnection, syncPendingOrders, syncCatalogs]);
}

export const OfflineStatusBanner: React.FC = () => {
  const insets = useSafeAreaInsets();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const isChecking = useNetworkStore((s) => s.isChecking);
  const checkConnection = useNetworkStore((s) => s.checkConnection);
  const pendingCount = useOrdersStore((s) => s.pendingCount);
  const isSyncingPending = useOrdersStore((s) => s.isSyncingPending);
  const syncPendingOrders = useOrdersStore((s) => s.syncPendingOrders);

  if (isOnline && pendingCount === 0 && !isSyncingPending) {
    return null;
  }

  const handleManualSync = async () => {
    const online = await checkConnection();
    if (online) {
      await syncPendingOrders();
    }
  };

  const bgColor = !isOnline
    ? '#B91C1C'
    : isSyncingPending
    ? '#2563EB'
    : '#D97706';

  return (
    <View style={[styles.banner, { backgroundColor: bgColor, paddingTop: Math.max(insets.top, 6) }]}>
      <View style={styles.left}>
        {isSyncingPending || isChecking ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Ionicons
            name={!isOnline ? 'cloud-offline-outline' : 'cloud-upload-outline'}
            size={16}
            color="#FFFFFF"
          />
        )}
        <Text style={styles.text} numberOfLines={2}>
          {!isOnline
            ? pendingCount > 0
              ? `Немає інтернету • Очікує відправки: ${pendingCount}`
              : 'Немає інтернету • Офлайн-режим'
            : isSyncingPending
            ? `Відправка замовлень (${pendingCount})...`
            : `Очікує відправки на сервер: ${pendingCount}`}
        </Text>
      </View>

      {!isSyncingPending && !isChecking && (
        <TouchableOpacity onPress={handleManualSync} style={styles.actionBtn} activeOpacity={0.75}>
          <Text style={styles.actionText}>
            {!isOnline ? 'Перевірити' : 'Надіслати'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 8,
    gap: 10,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  actionBtn: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  actionText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});
