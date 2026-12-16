

import React, { useState, useEffect, useMemo } from "react";
import { View, Text, StyleSheet, FlatList, ScrollView, TouchableOpacity, TextInput, Alert, RefreshControl } from "react-native";
import { useTranslation } from "react-i18next";

import { useTheme } from "../../context/ThemeContext";
import { OrdersService, OrderFilter } from "../../services/orders.service";
import { useOrdersStore } from "../../store/orders.store";
import { Order, OrderStatus } from "../../models/Order";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import OrderCreateScreen from "../orders/OrderCreateScreen";
import { OrderAnalysisModal } from "../crm/documents/OrderAnalysisModal";

interface OrdersScreenProps {
    onBack: () => void;
    role?: string;
    onOpenDetails?: (orderId: string) => void;
}

export default function OrdersScreen({ onBack, onOpenDetails }: OrdersScreenProps) {
    const { t } = useTranslation();
    const { colors, isDark } = useTheme();
    const insets = useSafeAreaInsets();
    const styles = getStyles(colors, isDark);

    // Store state
    const { orders, loading, loadAllOrders, loadOrderForEditing, archiveOrder, discardDraft, clearDraft } = useOrdersStore();
    const [filteredOrders, setFilteredOrders] = useState<Order[]>([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
    const [isCreating, setIsCreating] = useState(false);
    const [isAnalysisOpen, setIsAnalysisOpen] = useState(false);

    // Default dates
    const [startDate, setStartDate] = useState(() => {
        const date = new Date();
        date.setDate(1); 
        return date.toISOString().split('T')[0];
    });
    const [endDate, setEndDate] = useState(() => {
        const date = new Date();
        return new Date(date.getFullYear(), date.getMonth() + 1, 0).toISOString().split('T')[0];
    });

    // Auto-load on mount
    useEffect(() => {
        loadAllOrders();
    }, []);

    // Filter logic
    useEffect(() => {
        let result = orders || [];
        
        if (startDate) {
            const start = new Date(startDate);
            start.setHours(0, 0, 0, 0);
            result = result.filter(o => new Date(o.date) >= start);
        }

        if (endDate) {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            result = result.filter(o => new Date(o.date) <= end);
        }

        if (searchTerm) {
            const searchLower = searchTerm.toLowerCase();
            result = result.filter(o =>
                (o.counterpartyName || '').toLowerCase().includes(searchLower) ||
                (o.docNumber || '').toLowerCase().includes(searchLower) ||
                (o.id || '').toLowerCase().includes(searchLower)
            );
        }
        
        setFilteredOrders(result);
    }, [orders, startDate, endDate, searchTerm]);

    const getStatusPriority = (status: OrderStatus): number => {
        switch (status) {
            case "NEW": return 1;
            case "ACCEPTED": return 2;
            case "COMPLETED": return 3;
            default: return 4;
        }
    };

    const sortedOrders = useMemo(() => {
        return [...filteredOrders].sort((a, b) => {
            const dA = new Date(a.date || a.createdAt || 0);
            const dB = new Date(b.date || b.createdAt || 0);
            const dateStrA = isNaN(dA.getTime()) ? "" : dA.toISOString().split("T")[0];
            const dateStrB = isNaN(dB.getTime()) ? "" : dB.toISOString().split("T")[0];

            if (dateStrA !== dateStrB) {
                return sortOrder === "asc"
                    ? dateStrA.localeCompare(dateStrB)
                    : dateStrB.localeCompare(dateStrA);
            }

            const pA = getStatusPriority(a.status);
            const pB = getStatusPriority(b.status);
            if (pA !== pB) return pA - pB;

            return dB.getTime() - dA.getTime();
        });
    }, [filteredOrders, sortOrder]);

    const handleCreateOrder = () => {
        discardDraft();
        setIsCreating(true);
    };
    const handleSaveSuccess = () => { setIsCreating(false); loadAllOrders(); };

    const handleEditOrder = (order: Order) => {
        loadOrderForEditing(order);
        setIsCreating(true);
    };

    const handleDeleteOrder = (order: Order) => {
        Alert.alert(
            t('common.delete', 'Delete'),
            t('order.archiveConfirmation', 'Are you sure you want to delete this order? It will be moved to archive.'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                { 
                    text: t('common.delete'), 
                    style: 'destructive', 
                    onPress: async () => {
                        await archiveOrder(order.id);
                        loadAllOrders();
                    }
                }
            ]
        );
    };

    const getStatusStyle = (status: OrderStatus) => {
        switch (status) {
            case "NEW":
                return {
                    bg: isDark ? "rgba(220, 38, 38, 0.22)" : "#FEE2E2",
                    text: isDark ? "#F87171" : "#991B1B",
                    border: isDark ? "#991B1B" : "#FECACA",
                    fallback: "Нове",
                };
            case "ACCEPTED":
                return {
                    bg: isDark ? "rgba(37, 99, 235, 0.22)" : "#DBEAFE",
                    text: isDark ? "#60A5FA" : "#1E40AF",
                    border: isDark ? "#1E40AF" : "#BFDBFE",
                    fallback: "Прийнято",
                };
            case "COMPLETED":
                return {
                    bg: isDark ? "rgba(16, 185, 129, 0.22)" : "#D1FAE5",
                    text: isDark ? "#34D399" : "#065F46",
                    border: isDark ? "#065F46" : "#A7F3D0",
                    fallback: "Виконано",
                };
            default:
                return {
                    bg: isDark ? "#374151" : "#F3F4F6",
                    text: colors.text,
                    border: colors.border,
                    fallback: status,
                };
        }
    };

    const StatusBadge = ({ status }: { status: OrderStatus }) => {
        const st = getStatusStyle(status);
        return (
            <View style={[styles.badge, { backgroundColor: st.bg, borderColor: st.border }]}>
                <Text style={[styles.badgeText, { color: st.text }]} numberOfLines={1}>
                    {t(`status.${status}`, st.fallback)}
                </Text>
            </View>
        );
    };

    const renderItem = ({ item }: { item: Order }) => (
        <TouchableOpacity
            style={styles.tableRow}
            activeOpacity={0.75}
            onPress={() => onOpenDetails ? onOpenDetails(item.id) : handleEditOrder(item)}
        >
            <View style={[styles.cell, styles.colDate]}>
                <Text style={styles.cellText} numberOfLines={1}>
                    {new Date(item.date).toLocaleDateString('uk-UA')}
                </Text>
            </View>

            <View style={[styles.cell, styles.colStatus]}>
                <View style={styles.statusCellInner}>
                    <StatusBadge status={item.status} />
                    {item.syncStatus === 'PENDING' && (
                        <View style={styles.pendingPill}>
                            <Ionicons name="cloud-upload-outline" size={10} color="#B45309" />
                            <Text style={styles.pendingPillText}>Очікує</Text>
                        </View>
                    )}
                </View>
            </View>

            <View style={[styles.cell, styles.colCounterparty]}>
                <Text style={[styles.cellText, styles.counterpartyText]} numberOfLines={1}>
                    {item.counterpartyName}
                </Text>
            </View>

            <View style={[styles.cell, styles.colAmount]}>
                <Text style={[styles.cellText, styles.amountText]} numberOfLines={1}>
                    {Number(item.amount || 0).toFixed(2)} {item.currency || '₴'}
                </Text>
            </View>

            <View style={[styles.cell, styles.colNumber]}>
                <Text style={[styles.cellText, styles.numberText]} numberOfLines={1}>
                    {item.docNumber || item.id.slice(0, 8)}
                </Text>
            </View>

            <View style={[styles.cell, styles.colActions]}>
                <View style={styles.actionsRow}>
                    {onOpenDetails && (
                        <TouchableOpacity onPress={() => onOpenDetails(item.id)} style={styles.actionButton}>
                            <Ionicons name="eye-outline" size={18} color="#2563EB" />
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => handleEditOrder(item)} style={styles.actionButton}>
                        <Ionicons name="pencil" size={18} color={colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDeleteOrder(item)} style={styles.actionButton}>
                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                    </TouchableOpacity>
                </View>
            </View>
        </TouchableOpacity>
    );

    if (isCreating) {
        return (
            <OrderCreateScreen
                onBack={() => {
                    clearDraft();
                    setIsCreating(false);
                }}
                onSaveSuccess={handleSaveSuccess}
            />
        );
    }

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={onBack} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>{t('menu.orders')}</Text>
                
                <View style={{flexDirection: 'row', gap: 10, alignItems: 'center'}}>
                    <TouchableOpacity onPress={() => setIsAnalysisOpen(true)} style={styles.createButton} activeOpacity={0.7}>
                         <Ionicons name="stats-chart-outline" size={18} color={colors.background} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => loadAllOrders()} style={styles.createButton} activeOpacity={0.7}>
                         <Ionicons name="refresh" size={20} color={colors.background} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={handleCreateOrder} style={styles.createButton}>
                         <Ionicons name="add" size={24} color={colors.background} />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Filters */}
            <View style={styles.filtersContainer}>
                <View style={styles.dateRow}>
                     <TextInput 
                        style={styles.dateInput}
                        value={startDate}
                        onChangeText={setStartDate}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={colors.text + '50'}
                     />
                     <Text style={styles.dateSeparator}>-</Text>
                     <TextInput 
                        style={styles.dateInput}
                        value={endDate}
                        onChangeText={setEndDate}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor={colors.text + '50'}
                     />
                </View>

                <View style={styles.searchContainer}>
                    <Ionicons name="search" size={20} color={colors.text + '80'} style={{ marginRight: 8 }} />
                    <TextInput
                        style={styles.searchInput}
                        value={searchTerm}
                        onChangeText={setSearchTerm}
                        placeholder={t('common.search')}
                        placeholderTextColor={colors.text + '80'}
                    />
                </View>
            </View>

            {/* Horizontally Scrollable Orders Table (matches Web OrderList) */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator
                style={styles.tableScroll}
                contentContainerStyle={styles.tableScrollContent}
            >
                <View style={styles.tableWrapper}>
                    <View style={styles.tableHeaderRow}>
                        <TouchableOpacity
                            style={[styles.headerCell, styles.colDate]}
                            onPress={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
                            activeOpacity={0.7}
                        >
                            <View style={styles.sortHeaderInner}>
                                <Text style={styles.tableHeaderText} numberOfLines={1}>
                                    {t('common.date', 'Дата')}
                                </Text>
                                <Ionicons
                                    name={sortOrder === "asc" ? "arrow-down" : "arrow-up"}
                                    size={13}
                                    color={colors.text}
                                />
                            </View>
                        </TouchableOpacity>

                        <View style={[styles.headerCell, styles.colStatus]}>
                            <Text style={styles.tableHeaderText} numberOfLines={1}>
                                {t('common.status', 'Статус')}
                            </Text>
                        </View>

                        <View style={[styles.headerCell, styles.colCounterparty]}>
                            <Text style={styles.tableHeaderText} numberOfLines={1}>
                                {t('menu.counterparties', 'Контрагент')}
                            </Text>
                        </View>

                        <View style={[styles.headerCell, styles.colAmount]}>
                            <Text style={[styles.tableHeaderText, styles.textRight]} numberOfLines={1}>
                                {t('common.sum', 'Сума')}
                            </Text>
                        </View>

                        <View style={[styles.headerCell, styles.colNumber]}>
                            <Text style={styles.tableHeaderText} numberOfLines={1}>
                                {t('common.number', 'Номер')}
                            </Text>
                        </View>

                        <View style={[styles.headerCell, styles.colActions]}>
                            <Text style={[styles.tableHeaderText, styles.textRight]} numberOfLines={1}>
                                {t('common.actions', 'Дії')}
                            </Text>
                        </View>
                    </View>

                    <FlatList
                        data={sortedOrders}
                        renderItem={renderItem}
                        keyExtractor={item => item.id}
                        contentContainerStyle={styles.listContent}
                        refreshControl={
                            <RefreshControl refreshing={loading} onRefresh={loadAllOrders} colors={[colors.primary]} />
                        }
                        ListEmptyComponent={
                            <Text style={styles.emptyText}>
                                {loading ? t('common.loading', 'Завантаження...') : t('common.noData', 'Замовлень не знайдено')}
                            </Text>
                        }
                    />
                </View>
            </ScrollView>

            <OrderAnalysisModal
                visible={isAnalysisOpen}
                onClose={() => setIsAnalysisOpen(false)}
            />
        </View>
    );
}

const TABLE_WIDTH = 738;

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 10,
        height: 50
    },
    backButton: {
        padding: 5
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.text
    },
    createButton: {
        backgroundColor: colors.primary,
        borderRadius: 20,
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center'
    },
    filtersContainer: {
        padding: 16,
        gap: 12
    },
    dateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between'
    },
    dateInput: {
        flex: 1,
        backgroundColor: colors.card,
        color: colors.text,
        padding: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        textAlign: 'center'
    },
    dateSeparator: {
        paddingHorizontal: 10,
        color: colors.text
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: colors.border
    },
    searchInput: {
        flex: 1,
        color: colors.text
    },
    tableScroll: {
        flex: 1,
    },
    tableScrollContent: {
        flexGrow: 1,
    },
    tableWrapper: {
        width: TABLE_WIDTH,
        flex: 1,
        backgroundColor: colors.card,
        borderTopWidth: 1,
        borderColor: colors.border,
    },
    tableHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: isDark ? '#111827' : '#F9FAFB',
        borderBottomWidth: 1,
        borderColor: colors.border,
        paddingVertical: 10,
    },
    headerCell: {
        paddingHorizontal: 10,
        justifyContent: 'center',
    },
    sortHeaderInner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    tableHeaderText: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        color: colors.text,
        opacity: 0.65,
    },
    textRight: {
        textAlign: 'right',
    },
    listContent: {
        paddingBottom: 32,
    },
    tableRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderBottomWidth: 1,
        borderColor: colors.border,
        paddingVertical: 11,
    },
    cell: {
        paddingHorizontal: 10,
        justifyContent: 'center',
    },
    colDate: {
        width: 96,
    },
    colStatus: {
        width: 108,
    },
    colCounterparty: {
        width: 210,
    },
    colAmount: {
        width: 112,
    },
    colNumber: {
        width: 100,
    },
    colActions: {
        width: 112,
    },
    cellText: {
        fontSize: 13,
        color: colors.text,
    },
    counterpartyText: {
        fontWeight: '600',
    },
    amountText: {
        fontWeight: '700',
        textAlign: 'right',
    },
    numberText: {
        fontWeight: '500',
        opacity: 0.85,
    },
    badge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 12,
        borderWidth: 1,
    },
    badgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    statusCellInner: {
        gap: 4,
    },
    pendingPill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 3,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 8,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#F59E0B',
    },
    pendingPillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#B45309',
    },
    actionsRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 6,
    },
    actionButton: {
        padding: 4,
    },
    emptyText: {
        textAlign: 'left',
        color: colors.text,
        marginTop: 24,
        marginLeft: 24,
        opacity: 0.6,
    }
});
