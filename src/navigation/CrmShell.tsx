import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  BackHandler,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useAuthStore, hasUserAccess } from '../store/auth.store';
import { useOrdersStore } from '../store/orders.store';
import { useWarehouseStore } from '../store/warehouse.store';
import { CrmNavContext, CrmRoute, CrmTab } from './crmNavigation';
import { ScreenHeader } from '../components/crm/ScreenHeader';

// Existing mobile screens (preserving offline SQLite flows)
import CollectionPlannerScreen from '../screens/common/CollectionPlannerScreen';
import ProductsScreen from '../screens/common/ProductsScreen';
import OrdersScreen from '../screens/common/OrdersScreen';
import OrdersArchiveScreen from '../screens/common/OrdersArchiveScreen';
import { SettingsScreen } from '../screens/common/SettingsScreen';
import WarehouseListScreen from '../screens/admin/WarehouseListScreen';
import TerritoriesScreen from '../screens/admin/TerritoriesScreen';
import OrganizationSettingsScreen from '../screens/admin/OrganizationSettingsScreen';
import PriceTypesScreen from '../screens/admin/PriceTypesScreen';
import PriceDocumentsListScreen from '../screens/admin/price-documents/PriceDocumentsListScreen';
import PriceDocumentEditorScreen from '../screens/admin/price-documents/PriceDocumentEditorScreen';
import GoodsReceiptListScreen from '../screens/admin/GoodsReceiptListScreen';
import GoodsReceiptEditScreen from '../screens/admin/GoodsReceiptEditScreen';
import { CounterpartiesListScreen } from '../screens/admin/counterparties/CounterpartiesListScreen';
import { CounterpartyEditScreen } from '../screens/admin/counterparties/CounterpartyEditScreen';

// New CRM screens ported from RemoteOrderWeb
import ManagerDashboardPanel from '../screens/crm/dashboard/ManagerDashboardPanel';
import OrderDetailsScreen from '../screens/crm/documents/OrderDetailsScreen';
import RealizationsListScreen from '../screens/crm/documents/RealizationsListScreen';
import RealizationDetailsScreen from '../screens/crm/documents/RealizationDetailsScreen';
import RealizationFormScreen from '../screens/crm/documents/RealizationFormScreen';
import RouteSheetsScreen from '../screens/crm/documents/RouteSheetsScreen';
import BuyerReturnsScreen from '../screens/crm/documents/BuyerReturnsScreen';
import BuyerReturnDetailsScreen from '../screens/crm/documents/BuyerReturnDetailsScreen';
import BuyerReturnFormScreen from '../screens/crm/documents/BuyerReturnFormScreen';
import SupplierReturnsScreen from '../screens/crm/documents/SupplierReturnsScreen';
import SupplierReturnDetailsScreen from '../screens/crm/documents/SupplierReturnDetailsScreen';
import SupplierReturnFormScreen from '../screens/crm/documents/SupplierReturnFormScreen';
import InventoryCountsScreen from '../screens/crm/documents/InventoryCountsScreen';
import StockTransfersScreen from '../screens/crm/documents/StockTransfersScreen';
import CashTransactionsScreen from '../screens/crm/finance/CashTransactionsScreen';
import CashboxesScreen from '../screens/crm/finance/CashboxesScreen';
import StockBalancesReportScreen from '../screens/crm/reports/StockBalancesReportScreen';
import InventoryReportScreen from '../screens/crm/reports/InventoryReportScreen';
import SalesReportScreen from '../screens/crm/reports/SalesReportScreen';
import ReconciliationReportScreen from '../screens/crm/reports/ReconciliationReportScreen';
import CashFlowReportScreen from '../screens/crm/reports/CashFlowReportScreen';
import ClientPriceDocumentsScreen from '../screens/crm/prices/ClientPriceDocumentsScreen';
import ClientPriceDocumentEditorScreen from '../screens/crm/prices/ClientPriceDocumentEditorScreen';
import RealizationsArchiveScreen from '../screens/crm/archive/RealizationsArchiveScreen';
import UsersListScreen from '../screens/crm/admin/UsersListScreen';
import RepostDocumentsScreen from '../screens/crm/service/RepostDocumentsScreen';
import DatabaseBackupScreen from '../screens/crm/service/DatabaseBackupScreen';
import UserSessionsScreen from '../screens/crm/service/UserSessionsScreen';

interface HubItem {
  title: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  route: CrmRoute;
  visible: boolean;
}

export default function CrmShell() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const loadOrders = useOrdersStore((s) => s.loadAllOrders);
  const loadWarehouses = useWarehouseStore((s) => s.loadWarehouses);

  const [activeTab, setActiveTab] = useState<CrmTab>('dashboard');
  const [stack, setStack] = useState<CrmRoute[]>([]);
  const [dashMode, setDashMode] = useState<'planner' | 'summary'>('planner');

  useEffect(() => {
    loadOrders();
    loadWarehouses();
  }, []);

  const push = useCallback((route: CrmRoute) => {
    setStack((prev) => [...prev, route]);
  }, []);

  const replace = useCallback((route: CrmRoute) => {
    setStack((prev) => (prev.length === 0 ? [route] : [...prev.slice(0, -1), route]));
  }, []);

  const pop = useCallback(() => {
    setStack((prev) => prev.slice(0, -1));
  }, []);

  const popToRoot = useCallback(() => {
    setStack([]);
  }, []);

  const setTab = useCallback((tab: CrmTab) => {
    setStack([]);
    setActiveTab(tab);
  }, []);

  // Android hardware Back button
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 0) {
        setStack((prev) => prev.slice(0, -1));
        return true;
      }
      if (activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, activeTab]);

  const navValue = useMemo(
    () => ({ activeTab, stack, setTab, push, replace, pop, popToRoot }),
    [activeTab, stack, setTab, push, replace, pop, popToRoot]
  );

  const isAdmin = user?.role === 'admin';
  const hasFinance = hasUserAccess(user, 'finance');

  // Documents Hub Items
  const allDocumentHubItems: HubItem[] = [
    {
      title: 'Замовлення',
      subtitle: 'Офлайн + сервер + аналіз',
      icon: 'cart-outline',
      color: '#4F46E5',
      route: { name: 'Orders' },
      visible: hasUserAccess(user, 'documents', 'orders') || !user?.permissions,
    },
    {
      title: 'Реалізації',
      subtitle: 'Накладні, ПДВ, ТТН',
      icon: 'receipt-outline',
      color: '#059669',
      route: { name: 'Realizations' },
      visible: hasUserAccess(user, 'documents', 'realizations'),
    },
    {
      title: 'Маршрутні листи',
      subtitle: 'Доставка та оплати',
      icon: 'map-outline',
      color: '#0284C7',
      route: { name: 'RouteSheets' },
      visible:
        hasUserAccess(user, 'documents', 'routeSheets') ||
        hasUserAccess(user, 'documents', 'realizations'),
    },
    {
      title: 'Надходження',
      subtitle: 'Прихід на склад',
      icon: 'download-outline',
      color: '#7C3AED',
      route: { name: 'GoodsReceipts' },
      visible: hasUserAccess(user, 'documents', 'goodsReceipts'),
    },
    {
      title: 'Повернення покупця',
      subtitle: 'Повернення товару',
      icon: 'return-down-back-outline',
      color: '#DC2626',
      route: { name: 'BuyerReturns' },
      visible: hasUserAccess(user, 'documents', 'buyerReturns'),
    },
    {
      title: 'Повернення постач.',
      subtitle: 'З імпортом повернень',
      icon: 'return-up-forward-outline',
      color: '#EA580C',
      route: { name: 'SupplierReturns' },
      visible: hasUserAccess(user, 'documents', 'supplierReturns'),
    },
    {
      title: 'Інвентаризація',
      subtitle: 'Звірка залишків',
      icon: 'clipboard-outline',
      color: '#0D9488',
      route: { name: 'InventoryCounts' },
      visible: hasUserAccess(user, 'documents'),
    },
    {
      title: 'Переміщення',
      subtitle: 'Між складами',
      icon: 'swap-horizontal-outline',
      color: '#2563EB',
      route: { name: 'StockTransfers' },
      visible: hasUserAccess(user, 'documents'),
    },
  ];
  const documentHubItems = allDocumentHubItems.filter((i) => i.visible);

  const renderStackedRoute = (route: CrmRoute) => {
    switch (route.name) {
      case 'Orders':
        return (
          <OrdersScreen
            onBack={pop}
            role={user?.role}
            onOpenDetails={(orderId) => push({ name: 'OrderDetails', orderId })}
          />
        );
      case 'OrderDetails':
        return <OrderDetailsScreen orderId={route.orderId} />;
      case 'Realizations':
        return <RealizationsListScreen />;
      case 'RealizationDetails':
        return <RealizationDetailsScreen id={route.id} />;
      case 'RealizationForm':
        return <RealizationFormScreen id={route.id} copyFromId={route.copyFromId} />;
      case 'RouteSheets':
        return <RouteSheetsScreen />;
      case 'GoodsReceipts':
        return (
          <GoodsReceiptListScreen
            onBack={pop}
            onCreateDocument={() => push({ name: 'GoodsReceiptEdit' })}
            onSelectDocument={(doc) => push({ name: 'GoodsReceiptEdit', id: doc.id })}
          />
        );
      case 'GoodsReceiptEdit':
        return <GoodsReceiptEditScreen onBack={pop} receiptId={route.id} />;
      case 'BuyerReturns':
        return <BuyerReturnsScreen />;
      case 'BuyerReturnDetails':
        return <BuyerReturnDetailsScreen id={route.id} />;
      case 'BuyerReturnForm':
        return (
          <BuyerReturnFormScreen
            id={route.id}
            copyFromId={route.copyFromId}
            fromRealizationId={route.fromRealizationId}
          />
        );
      case 'SupplierReturns':
        return <SupplierReturnsScreen />;
      case 'SupplierReturnDetails':
        return <SupplierReturnDetailsScreen id={route.id} />;
      case 'SupplierReturnForm':
        return <SupplierReturnFormScreen id={route.id} copyFromId={route.copyFromId} />;
      case 'InventoryCounts':
        return <InventoryCountsScreen />;
      case 'StockTransfers':
        return <StockTransfersScreen />;
      case 'CashTransactions':
        return (
          <CashTransactionsScreen
            showBack
            prefillCounterpartyId={route.prefillCounterpartyId}
            prefillAmount={route.prefillAmount}
            prefillType={route.prefillType}
          />
        );
      case 'Cashboxes':
        return <CashboxesScreen />;
      case 'ReportStockBalances':
        return <StockBalancesReportScreen />;
      case 'ReportInventory':
        return <InventoryReportScreen />;
      case 'ReportSales':
        return <SalesReportScreen />;
      case 'ReportReconciliation':
        return <ReconciliationReportScreen />;
      case 'ReportCashFlow':
        return <CashFlowReportScreen />;
      case 'PriceTypes':
        return <PriceTypesScreen onBack={pop} />;
      case 'PriceDocuments':
        return (
          <PriceDocumentsListScreen
            onBack={pop}
            onCreateDocument={() => push({ name: 'PriceDocumentEditor' })}
            onSelectDocument={(doc) => push({ name: 'PriceDocumentEditor', id: doc.id })}
          />
        );
      case 'PriceDocumentEditor':
        return <PriceDocumentEditorScreen documentId={route.id} onBack={pop} />;
      case 'ClientPriceDocuments':
        return <ClientPriceDocumentsScreen />;
      case 'ClientPriceDocumentEditor':
        return <ClientPriceDocumentEditorScreen id={route.id} />;
      case 'Counterparties':
        return (
          <CounterpartiesListScreen
            onBack={pop}
            onCreate={() => push({ name: 'CounterpartyEdit' })}
            onEdit={(cp) => push({ name: 'CounterpartyEdit', counterparty: cp })}
          />
        );
      case 'CounterpartyEdit':
        return <CounterpartyEditScreen onBack={pop} counterparty={route.counterparty} />;
      case 'OrdersArchive':
        return <OrdersArchiveScreen onBack={pop} />;
      case 'RealizationsArchive':
        return <RealizationsArchiveScreen />;
      case 'OrganizationSettings':
        return <OrganizationSettingsScreen onBack={pop} />;
      case 'Warehouses':
        return <WarehouseListScreen onBack={pop} />;
      case 'Territories':
        return (
          <View style={{ flex: 1, backgroundColor: colors.background }}>
            <ScreenHeader title="Території" onBack={pop} />
            <TerritoriesScreen />
          </View>
        );
      case 'UsersList':
        return <UsersListScreen />;
      case 'RepostDocuments':
        return <RepostDocumentsScreen />;
      case 'DatabaseBackup':
        return <DatabaseBackupScreen />;
      case 'UserSessions':
        return <UserSessionsScreen />;
      case 'Settings':
        return <SettingsScreen onBack={pop} />;
      default:
        return null;
    }
  };

  const renderMenuRow = (
    title: string,
    icon: keyof typeof Ionicons.glyphMap,
    onPress: () => void,
    color = colors.primary
  ) => (
    <TouchableOpacity
      key={title}
      style={[styles.menuRow, { borderBottomColor: colors.border }]}
      onPress={onPress}
    >
      <View style={[styles.menuIconWrap, { backgroundColor: color + '18' }]}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <Text style={[styles.menuRowText, { color: colors.text }]}>{title}</Text>
      <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
    </TouchableOpacity>
  );

  const renderTabContent = () => {
    if (activeTab === 'dashboard') {
      return (
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <ScreenHeader
            title="RemoteOrder CRM"
            subtitle={user?.email}
            actions={[
              {
                icon: dashMode === 'planner' ? 'stats-chart-outline' : 'calendar-outline',
                label: dashMode === 'planner' ? 'Зведення' : 'Планувальник',
                onPress: () => setDashMode((m) => (m === 'planner' ? 'summary' : 'planner')),
              },
            ]}
          />
          {dashMode === 'planner' ? <CollectionPlannerScreen /> : <ManagerDashboardPanel />}
        </View>
      );
    }

    if (activeTab === 'documents') {
      return (
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <ScreenHeader title="Документи" subtitle="Операційний облік" />
          <ScrollView contentContainerStyle={styles.hubGrid}>
            {documentHubItems.map((item) => (
              <TouchableOpacity
                key={item.title}
                style={[styles.hubCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                activeOpacity={0.78}
                onPress={() => push(item.route)}
              >
                <View style={[styles.hubIcon, { backgroundColor: item.color + '18' }]}>
                  <Ionicons name={item.icon} size={26} color={item.color} />
                </View>
                <Text style={[styles.hubTitle, { color: colors.text }]} numberOfLines={2}>
                  {item.title}
                </Text>
                {item.subtitle ? (
                  <Text style={styles.hubSub} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                ) : null}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      );
    }

    if (activeTab === 'products') {
      const canPriceSettings = hasUserAccess(user, 'priceEditor', 'priceSettings');
      const canPriceTypes = hasUserAccess(user, 'priceEditor', 'priceTypes');
      return (
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          {(canPriceSettings || canPriceTypes) && (
            <View
              style={[
                styles.priceQuickBar,
                {
                  paddingTop: Math.max(insets.top, 10) + 4,
                  backgroundColor: colors.card,
                  borderBottomColor: colors.border,
                },
              ]}
            >
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {canPriceSettings && (
                  <TouchableOpacity
                    style={[styles.quickPill, { backgroundColor: isDark ? '#374151' : '#EEF2FF' }]}
                    onPress={() => push({ name: 'PriceDocuments' })}
                  >
                    <Ionicons name="pricetags-outline" size={15} color={colors.primary} />
                    <Text style={[styles.quickPillText, { color: colors.primary }]}>Установка цін</Text>
                  </TouchableOpacity>
                )}
                {canPriceSettings && (
                  <TouchableOpacity
                    style={[styles.quickPill, { backgroundColor: isDark ? '#374151' : '#ECFDF5' }]}
                    onPress={() => push({ name: 'ClientPriceDocuments' })}
                  >
                    <Ionicons name="person-outline" size={15} color="#059669" />
                    <Text style={[styles.quickPillText, { color: '#059669' }]}>Ціни клієнтів</Text>
                  </TouchableOpacity>
                )}
                {canPriceTypes && (
                  <TouchableOpacity
                    style={[styles.quickPill, { backgroundColor: isDark ? '#374151' : '#FEF3C7' }]}
                    onPress={() => push({ name: 'PriceTypes' })}
                  >
                    <Ionicons name="list-outline" size={15} color="#D97706" />
                    <Text style={[styles.quickPillText, { color: '#D97706' }]}>Типи цін</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            </View>
          )}
          <ProductsScreen onBack={() => setTab('dashboard')} role={user?.role || 'manager'} />
        </View>
      );
    }

    if (activeTab === 'finance') {
      if (hasFinance) {
        return <CashTransactionsScreen />;
      }
      return (
        <CounterpartiesListScreen
          onBack={() => setTab('dashboard')}
          onCreate={() => push({ name: 'CounterpartyEdit' })}
          onEdit={(cp) => push({ name: 'CounterpartyEdit', counterparty: cp })}
        />
      );
    }

    // Menu Tab
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="Меню CRM" subtitle={`${user?.email} (${user?.role})`} />
        <ScrollView contentContainerStyle={styles.menuScroll}>
          {/* Directories */}
          <Text style={styles.sectionHeader}>Довідники</Text>
          <View style={[styles.sectionBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {renderMenuRow('Контрагенти', 'people-outline', () => push({ name: 'Counterparties' }), '#4F46E5')}
            {isAdmin && renderMenuRow('Території', 'location-outline', () => push({ name: 'Territories' }), '#0284C7')}
            {isAdmin && renderMenuRow('Склади', 'business-outline', () => push({ name: 'Warehouses' }), '#7C3AED')}
          </View>

          {/* Reports */}
          {hasUserAccess(user, 'reports') && (
            <>
              <Text style={styles.sectionHeader}>Звіти</Text>
              <View style={[styles.sectionBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {hasUserAccess(user, 'reports', 'stockBalances') &&
                  renderMenuRow('Залишки на складах', 'cube-outline', () => push({ name: 'ReportStockBalances' }), '#059669')}
                {hasUserAccess(user, 'reports', 'inventory') &&
                  renderMenuRow('Відомість по товарах', 'layers-outline', () => push({ name: 'ReportInventory' }), '#0D9488')}
                {hasUserAccess(user, 'reports', 'sales') &&
                  renderMenuRow('Продажі', 'bar-chart-outline', () => push({ name: 'ReportSales' }), '#4F46E5')}
                {hasUserAccess(user, 'reports', 'reconciliation') &&
                  renderMenuRow('Акт звірки', 'document-text-outline', () => push({ name: 'ReportReconciliation' }), '#D97706')}
                {hasUserAccess(user, 'reports', 'cashflow') &&
                  renderMenuRow('Рух коштів', 'wallet-outline', () => push({ name: 'ReportCashFlow' }), '#16A34A')}
              </View>
            </>
          )}

          {/* Price Editor */}
          {hasUserAccess(user, 'priceEditor') && (
            <>
              <Text style={styles.sectionHeader}>Редактор цін</Text>
              <View style={[styles.sectionBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {hasUserAccess(user, 'priceEditor', 'priceSettings') &&
                  renderMenuRow('Установка цін', 'pricetags-outline', () => push({ name: 'PriceDocuments' }), '#4F46E5')}
                {hasUserAccess(user, 'priceEditor', 'priceSettings') &&
                  renderMenuRow('Установка цін клієнтів', 'person-circle-outline', () => push({ name: 'ClientPriceDocuments' }), '#059669')}
                {hasUserAccess(user, 'priceEditor', 'priceTypes') &&
                  renderMenuRow('Типи цін', 'list-outline', () => push({ name: 'PriceTypes' }), '#D97706')}
              </View>
            </>
          )}

          {/* Finance */}
          {hasFinance && (
            <>
              <Text style={styles.sectionHeader}>Фінанси</Text>
              <View style={[styles.sectionBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {hasUserAccess(user, 'finance', 'transactions') &&
                  renderMenuRow('Каса (Операції)', 'cash-outline', () => push({ name: 'CashTransactions' }), '#059669')}
                {hasUserAccess(user, 'finance', 'cashboxes') &&
                  renderMenuRow('Налаштування каси та статей', 'card-outline', () => push({ name: 'Cashboxes' }), '#0284C7')}
              </View>
            </>
          )}

          {/* Archive */}
          {isAdmin && (
            <>
              <Text style={styles.sectionHeader}>Архів</Text>
              <View style={[styles.sectionBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {renderMenuRow('Всі замовлення (Архів)', 'archive-outline', () => push({ name: 'OrdersArchive' }), '#6B7280')}
                {renderMenuRow('Видалені реалізації', 'trash-outline', () => push({ name: 'RealizationsArchive' }), '#DC2626')}
              </View>
            </>
          )}

          {/* Organization */}
          {isAdmin && (
            <>
              <Text style={styles.sectionHeader}>Організація</Text>
              <View style={[styles.sectionBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {renderMenuRow('Основні налаштування', 'storefront-outline', () => push({ name: 'OrganizationSettings' }), '#4F46E5')}
                {renderMenuRow('Користувачі та права', 'shield-outline', () => push({ name: 'UsersList' }), '#7C3AED')}
              </View>
            </>
          )}

          {/* Service */}
          {isAdmin && (
            <>
              <Text style={styles.sectionHeader}>Сервіс</Text>
              <View style={[styles.sectionBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {renderMenuRow('Перепроведення документів', 'refresh-circle-outline', () => push({ name: 'RepostDocuments' }), '#EA580C')}
                {renderMenuRow('Резервне копіювання', 'cloud-done-outline', () => push({ name: 'DatabaseBackup' }), '#0284C7')}
                {renderMenuRow('Моніторинг сесій входу', 'finger-print-outline', () => push({ name: 'UserSessions' }), '#059669')}
              </View>
            </>
          )}

          {/* App Settings & Logout */}
          <Text style={styles.sectionHeader}>Додаток</Text>
          <View style={[styles.sectionBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {renderMenuRow('Налаштування (Тема / Мова)', 'settings-outline', () => push({ name: 'Settings' }), '#4B5563')}
          </View>

          <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
            <Ionicons name="log-out-outline" size={20} color="#DC2626" />
            <Text style={styles.logoutText}>Вийти з акаунту</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  };

  const tabs: { key: CrmTab; label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'dashboard', label: 'Дашборд', icon: 'calendar-outline', activeIcon: 'calendar' },
    { key: 'documents', label: 'Документи', icon: 'documents-outline', activeIcon: 'documents' },
    { key: 'products', label: 'Товари', icon: 'cube-outline', activeIcon: 'cube' },
    hasFinance
      ? { key: 'finance', label: 'Фінанси', icon: 'wallet-outline', activeIcon: 'wallet' }
      : { key: 'finance', label: 'Клієнти', icon: 'people-outline', activeIcon: 'people' },
    { key: 'menu', label: 'Меню', icon: 'grid-outline', activeIcon: 'grid' },
  ];

  const topRoute = stack.length > 0 ? stack[stack.length - 1] : null;

  return (
    <CrmNavContext.Provider value={navValue}>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <View style={styles.body}>
          {topRoute ? renderStackedRoute(topRoute) : renderTabContent()}
        </View>

        {/* Bottom Tab Bar (shown on root tab screens) */}
        {!topRoute && (
          <View
            style={[
              styles.tabBar,
              {
                backgroundColor: colors.card,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 8),
              },
            ]}
          >
            {tabs.map((t) => {
              const active = activeTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={styles.tabItem}
                  onPress={() => setTab(t.key)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={active ? t.activeIcon : t.icon}
                    size={22}
                    color={active ? colors.primary : '#9CA3AF'}
                  />
                  <Text
                    style={[
                      styles.tabLabel,
                      { color: active ? colors.primary : '#9CA3AF', fontWeight: active ? '700' : '500' },
                    ]}
                    numberOfLines={1}
                  >
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    </CrmNavContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: { fontSize: 11 },
  hubGrid: {
    padding: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 28,
  },
  hubCard: {
    width: '48%',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  hubIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubTitle: { fontSize: 15, fontWeight: '700' },
  hubSub: { fontSize: 12, color: '#6B7280' },
  priceQuickBar: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  quickPillText: { fontSize: 12, fontWeight: '700' },
  menuScroll: { padding: 12, paddingBottom: 32 },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
    marginTop: 14,
    marginBottom: 6,
    marginLeft: 4,
  },
  sectionBox: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  menuIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowText: { flex: 1, fontSize: 15, fontWeight: '600' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 22,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
  },
  logoutText: { color: '#DC2626', fontSize: 15, fontWeight: '700' },
});
