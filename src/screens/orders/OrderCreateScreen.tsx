
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { View, Text, StyleSheet, FlatList, SectionList, TouchableOpacity, TextInput, ActivityIndicator, Alert, Modal, ScrollView } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../context/ThemeContext";
import { useOrdersStore } from "../../store/orders.store";
import { Order, OrderItem, OrderStatus } from "../../models/Order";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Counterparty } from "../../types/counterparty";
import * as CounterpartiesDb from "../../db/counterpartiesDb";
// ...
import { Product } from "../../types/product";
import { PriceType } from "../../types/priceType";
import { ActiveClientDiscount } from "../../types/clientPriceDocument";
import * as ProductsDb from "../../db/productsDb";
import { OrganizationService } from "../../services/organization.service";
import { ProductsService } from "../../services/products.service";
import { PriceTypesService } from "../../services/priceTypes.service";
import { CounterpartyService } from "../../services/counterparty.service";
import { ClientPriceDocumentsService } from "../../services/clientPriceDocuments.service";
import { getEffectiveProductPrice, formatMoney } from "../../utils/price.utils";
import { calculateVatDocumentTotals, priceNoVatToWithVat } from "../../utils/vat.utils";
import {
    getCachedAllowedCategoriesSync,
    loadCachedAllowedCategories,
    subscribeAllowedCategories,
    filterProductsByAllowedCategories,
    getAllowedCategoryList,
    groupProductsByCategory,
} from "../../utils/categories.utils";

// Mock or import proper service/store for counterparties
// For now, let's use a local fetch or mock
const getCounterparties = async () => {
    // Fetch from Local DB
    return CounterpartiesDb.getAllCounterparties();
};

interface OrderCreateScreenProps {
    onBack: () => void;
    onSaveSuccess: () => void;
}

export default function OrderCreateScreen({ onBack, onSaveSuccess }: OrderCreateScreenProps) {
    const { t } = useTranslation();
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const styles = getStyles(colors);

    const { 
        draft, 
        initDraft, 
        setDraft,
        addItemToDraft, 
        updateDraftItem, 
        removeDraftItem, 
        updateDraftComment,
        updateDraftDate,
        updateDraftStatus,
        saveDraft, 
        submitOrder,
        discardDraft,
        clearDraft,
        updateDraftCounterparty,
        updateDraftPriceMode 
    } = useOrdersStore();

    // Local state for UI
    const [clients, setClients] = useState<any[]>([]);
    const [clientModalVisible, setClientModalVisible] = useState(false);
    const [clientSearch, setClientSearch] = useState("");
    const [saving, setSaving] = useState(false);
    const [editingItem, setEditingItem] = useState<OrderItem | null>(null);
    
    const [products, setProducts] = useState<Product[]>([]);
    const [productModalVisible, setProductModalVisible] = useState(false);
    const [productSearch, setProductSearch] = useState("");
    const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
    const [allowedCategories, setAllowedCategories] = useState<string[] | null | undefined>(() =>
        getCachedAllowedCategoriesSync()
    );

    const toggleGroup = (title: string) => {
        setCollapsedGroups((prev) => {
            const next = new Set(prev);
            if (next.has(title)) next.delete(title);
            else next.add(title);
            return next;
        });
    };

    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
    const [quantityModalVisible, setQuantityModalVisible] = useState(false);
    const [quantity, setQuantity] = useState("1");
    const [price, setPrice] = useState("0");
    const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);
    const [discountsMap, setDiscountsMap] = useState<Record<string, ActiveClientDiscount>>({});

    // Initialize Draft on Mount if not exists
    useEffect(() => {
        if (!draft) {
             // Try to load existing draft from DB first? 
             // For now, valid requirement: "create new draft"
             // But if we want to restore "after sudden crash", we should check DB for existing drafts
             // and maybe prompt user or auto-load. 
             // Simplification: We assume the user wants to continue the *latest* draft or create new.
             // Let's create new for now as requested "when creating new document".
             // The autosave handles the crash recovery logic implicitly if we load it on app start.
             // Here we just init a fresh one if null.
             // Wait, if it's "create new", we init new.
             // If we wanted to resume, we'd do it in the list screen.
        }
    }, []);

    // Load Clients, Products, Price Types (SQLite first for instant UI, then live refresh)
    useEffect(() => {
        let active = true;
        // 1. Local SQLite immediate load
        getCounterparties().then((localClients) => {
            if (active && localClients.length > 0) setClients(localClients);
        });
        try {
            const localProds = ProductsDb.getAllProducts();
            if (localProds.length > 0) setProducts(localProds);
        } catch {}
        try {
            const localTypes = ProductsDb.getAllPriceTypes();
            if (localTypes.length > 0) setPriceTypes(localTypes);
        } catch {}

        // 2. Refresh fresh data from server (ensures all client price types & full prices map are present)
        Promise.all([
            CounterpartyService.getAll().catch(() => null),
            ProductsService.fetchProducts().catch(() => null),
            PriceTypesService.fetchPriceTypes().catch(() => null),
        ]).then(([remoteClients, remoteProdRes, remoteTypes]) => {
            if (!active) return;
            if (Array.isArray(remoteClients) && remoteClients.length > 0) {
                setClients(remoteClients);
                try { CounterpartiesDb.bulkUpsertCounterparties(remoteClients); } catch {}
            }
            if (remoteProdRes && Array.isArray(remoteProdRes.products) && remoteProdRes.products.length > 0) {
                const activeProds = remoteProdRes.products.filter((p) => !p.isDeleted);
                setProducts(activeProds);
                try { ProductsDb.bulkUpsertProducts(remoteProdRes.products); } catch {}
            }
            if (Array.isArray(remoteTypes) && remoteTypes.length > 0) {
                setPriceTypes(remoteTypes);
                try {
                    ProductsDb.bulkUpsertPriceTypes(
                        remoteTypes.map((pt) => ({
                            ...pt,
                            createdAt: new Date(pt.createdAt || Date.now()).getTime(),
                            updatedAt: new Date(pt.updatedAt || Date.now()).getTime(),
                        }))
                    );
                } catch {}
            }
        });

        return () => {
            active = false;
        };
    }, []);

    // Load individual client discounts whenever counterparty changes (SQLite first for instant offline pricing, then refresh online)
    useEffect(() => {
        const cpId = draft?.counterpartyId;
        if (!cpId) {
            setDiscountsMap({});
            return;
        }
        // 1. Immediate offline-capable read from SQLite cache
        const cached = ClientPriceDocumentsService.getCachedDiscountsMap(cpId);
        setDiscountsMap(cached);

        // 2. Refresh from server if online (automatically updates SQLite & falls back to SQLite if offline)
        let active = true;
        ClientPriceDocumentsService.fetchActiveDiscounts(cpId)
            .then((list) => {
                if (!active) return;
                const map: Record<string, ActiveClientDiscount> = {};
                (list || []).forEach((d) => {
                    if (d.productId) {
                        const key = String(d.productId);
                        map[key] = d;
                        map[key.toLowerCase()] = d;
                    }
                });
                setDiscountsMap(map);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [draft?.counterpartyId]);

    // Subscribe and refresh allowed product categories from organization settings
    useEffect(() => {
        const unsubscribe = subscribeAllowedCategories((cats) => {
            setAllowedCategories(cats);
        });
        let active = true;
        loadCachedAllowedCategories().then((cached) => {
            if (active && cached !== undefined) {
                setAllowedCategories((prev) => (prev === undefined ? cached : prev));
            }
        });
        OrganizationService.getAllowedCategories().then((cats) => {
            if (active) setAllowedCategories(cats);
        });
        return () => {
            active = false;
            unsubscribe();
        };
    }, []);

    useEffect(() => {
        if (!productModalVisible) return;
        let active = true;
        OrganizationService.getAllowedCategories().then((cats) => {
            if (active) setAllowedCategories(cats);
        });
        return () => {
            active = false;
        };
    }, [productModalVisible]);

    const productCategories = useMemo(() => {
        if (allowedCategories === undefined) return ["ALL"];
        return ["ALL", ...getAllowedCategoryList(products, allowedCategories)];
    }, [products, allowedCategories]);

    useEffect(() => {
        if (selectedCategory !== "ALL" && !productCategories.includes(selectedCategory)) {
            setSelectedCategory("ALL");
        }
    }, [productCategories, selectedCategory]);

    const filteredProducts = useMemo(() => {
        if (allowedCategories === undefined) return [];
        const allowedList = filterProductsByAllowedCategories(products, allowedCategories);
        const lower = productSearch.trim().toLowerCase();
        const selCatLower = selectedCategory.trim().toLowerCase();
        return allowedList.filter((p) => {
            if (
                selectedCategory !== "ALL" &&
                (p.category || "").trim().toLowerCase() !== selCatLower
            ) {
                return false;
            }
            if (lower && !p.name.toLowerCase().includes(lower)) {
                return false;
            }
            return true;
        });
    }, [products, allowedCategories, selectedCategory, productSearch]);

    const productSections = useMemo(() => {
        const activeCollapsed = productSearch.trim().length > 0 ? undefined : collapsedGroups;
        return groupProductsByCategory(filteredProducts, allowedCategories, activeCollapsed);
    }, [filteredProducts, allowedCategories, collapsedGroups, productSearch]);

    const clientPriceType = useMemo(() => {
        if (!draft?.counterpartyId) return null;
        const currentClient = clients.find((c) => String(c.id) === String(draft.counterpartyId));
        if (!currentClient?.priceTypeId) return null;
        return (
            priceTypes.find(
                (pt) => String(pt.id) === String(currentClient.priceTypeId)
            ) || null
        );
    }, [draft?.counterpartyId, clients, priceTypes]);

    const clientPriceSlug = clientPriceType?.slug || "standard";
    const isNetVatOrder = draft?.priceIncludesVat === false;
    const vatTotals = useMemo(
        () => (isNetVatOrder ? calculateVatDocumentTotals(draft?.items || []) : null),
        [isNetVatOrder, draft?.items]
    );

    // For brand-new empty drafts, sync priceIncludesVat automatically once priceTypes finish loading
    useEffect(() => {
        if (!draft || draft.isDraft !== 1 || (draft.items && draft.items.length > 0)) return;
        if (!clientPriceType) return;
        const desiredIncludesVat = !Boolean(clientPriceType.isVat);
        if ((draft.priceIncludesVat !== false) !== desiredIncludesVat) {
            updateDraftPriceMode(desiredIncludesVat);
        }
    }, [draft?.id, draft?.isDraft, draft?.items?.length, draft?.priceIncludesVat, clientPriceType, updateDraftPriceMode]);

    const getProductEffectivePrice = useCallback(
        (product: Product) => getEffectiveProductPrice(product, clientPriceSlug, discountsMap),
        [clientPriceSlug, discountsMap]
    );

    const handleSelectClient = async (client: any) => {
        const matchedPriceType = priceTypes.find(
            (pt) => String(pt.id) === String(client.priceTypeId)
        );
        const nextPriceIncludesVat = !Boolean(matchedPriceType?.isVat);

        if (draft) {
             updateDraftCounterparty({ id: client.id, name: client.name }, nextPriceIncludesVat);
             
             // Recalculate prices for existing items using new client's priceType + discounts
             if (draft.items && draft.items.length > 0) {
                 const priceKey = matchedPriceType?.slug || 'standard';
                 let newDiscounts: Record<string, ActiveClientDiscount> =
                     ClientPriceDocumentsService.getCachedDiscountsMap(client.id);
                 try {
                     const list = await ClientPriceDocumentsService.fetchActiveDiscounts(client.id);
                     if (Array.isArray(list)) {
                         const refreshed: Record<string, ActiveClientDiscount> = {};
                         list.forEach((d) => {
                             if (d.productId) {
                                 const key = String(d.productId);
                                 refreshed[key] = d;
                                 refreshed[key.toLowerCase()] = d;
                             }
                         });
                         newDiscounts = refreshed;
                     }
                 } catch {}

                 (draft.items || []).forEach(item => {
                     const product = products.find(p => String(p.id) === String(item.productId));
                     if (product) {
                         const eff = getEffectiveProductPrice(product, priceKey, newDiscounts);
                         if (eff.price !== item.price) {
                             updateDraftItem(item.id, { 
                                 price: eff.price, 
                                 total: Math.round(eff.price * item.quantity * 100) / 100
                             });
                         }
                     }
                 });
             }
        } else {
             initDraft({ id: client.id, name: client.name });
             updateDraftPriceMode(nextPriceIncludesVat);
        }
        setClientModalVisible(false);
    };

    const filteredClients = useMemo(() => {
        const q = clientSearch.trim().toLowerCase();
        if (!q) return clients;
        return clients.filter((c) => (c.name || "").toLowerCase().includes(q));
    }, [clients, clientSearch]);

    const handleSelectProduct = (product: Product) => {
        setEditingItem(null);
        setSelectedProduct(product);
        const eff = getProductEffectivePrice(product);
        setPrice(String(eff.price || 0));
        setQuantity("1");
        setProductModalVisible(false);
        setQuantityModalVisible(true);
    };

    const handleEditExistingItem = (item: OrderItem) => {
        setSelectedProduct(null);
        setEditingItem(item);
        setPrice(String(item.price ?? 0));
        setQuantity(String(item.quantity ?? 1));
        setQuantityModalVisible(true);
    };

    const handleConfirmQuantityModal = () => {
        const parsedQty = parseFloat(quantity.replace(",", "."));
        const parsedPrice = parseFloat(price.replace(",", "."));
        if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
            Alert.alert("Помилка", "Вкажіть коректну кількість (більше 0)");
            return;
        }
        const safePrice = Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0;

        if (editingItem) {
            updateDraftItem(editingItem.id, {
                quantity: parsedQty,
                price: safePrice,
                total: Math.round(parsedQty * safePrice * 100) / 100,
            });
            setEditingItem(null);
            setQuantityModalVisible(false);
            return;
        }

        if (selectedProduct) {
            addItemToDraft({
                productId: selectedProduct.id,
                productName: selectedProduct.name,
                quantity: parsedQty,
                price: safePrice,
                unit: selectedProduct.unit
            });
            setQuantityModalVisible(false);
            setSelectedProduct(null);
        }
    };

    const handleSearchProduct = (text: string) => {
        setProductSearch(text);
    };

    const handleBackPress = () => {
        if (draft && draft.isDraft === 0) {
            clearDraft();
        }
        onBack();
    };

    const handleSubmit = async () => {
        if (!draft || saving) return;
        if (!draft.items || draft.items.length === 0) {
            Alert.alert("Помилка", "Замовлення повинно містити хоча б один товар");
            return;
        }
        setSaving(true);
        try {
            const result = await submitOrder();
            if (result && !result.synced) {
                Alert.alert(
                    "Збережено офлайн",
                    "Немає звʼязку з сервером. Замовлення збережено на телефоні та буде автоматично відправлено, щойно зʼявиться інтернет."
                );
            }
            onSaveSuccess();
        } finally {
            setSaving(false);
        }
    };

    if (!draft) {
        return (
            <View style={[styles.container, { paddingTop: insets.top, justifyContent: 'center', alignItems: 'center' }]}>
                <Text style={styles.label}>{t('counterparties.title')}:</Text>
                <TouchableOpacity 
                    style={styles.selectButton} 
                    onPress={() => setClientModalVisible(true)}
                >
                    <Text style={styles.selectButtonText}>{t('action.selectClient', 'Select Client')}</Text>
                </TouchableOpacity>

                {/* Client Selection Modal */}
                <Modal visible={clientModalVisible} animationType="slide">
                    <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
                        <View style={styles.modalHeader}>
                             <TextInput
                                style={styles.searchInput}
                                placeholder="Пошук клієнта..."
                                placeholderTextColor={colors.text + '80'}
                                value={clientSearch}
                                onChangeText={setClientSearch}
                             />
                             <TouchableOpacity onPress={() => setClientModalVisible(false)} style={{ marginLeft: 10 }}>
                                 <Ionicons name="close" size={24} color={colors.text} />
                             </TouchableOpacity>
                        </View>
                        <FlatList 
                            data={filteredClients}
                            keyExtractor={item => item.id}
                            keyboardShouldPersistTaps="handled"
                            renderItem={({ item }) => (
                                <TouchableOpacity 
                                    style={styles.listItem} 
                                    onPress={() => handleSelectClient(item)}
                                >
                                    <Text style={styles.listItemText}>{item.name}</Text>
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                </Modal>
            </View>
        );
    }

    const draftDateOnly = (() => {
        const raw = draft.date || "";
        return raw.length >= 10 ? raw.slice(0, 10) : raw;
    })();

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={handleBackPress} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle} numberOfLines={1}>
                    {draft.isDraft === 0
                        ? `Редагувати ${draft.docNumber ? `№${draft.docNumber}` : 'замовлення'}`
                        : 'Нове замовлення'}
                </Text>
                <TouchableOpacity
                    onPress={handleSubmit}
                    disabled={saving}
                    style={[styles.saveButton, saving && { opacity: 0.6 }]}
                >
                     <Text style={styles.saveButtonText}>
                        {saving ? '...' : t('common.save', 'Зберегти')}
                     </Text>
                </TouchableOpacity>
            </View>

            <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
                {/* Client Info */}
                <TouchableOpacity style={styles.sectionCard} onPress={() => setClientModalVisible(true)}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={styles.label}>Контрагент</Text>
                            <Text style={styles.clientValue} numberOfLines={1}>{draft.counterpartyName}</Text>
                        </View>
                        <Ionicons name="pencil" size={18} color={colors.primary} />
                    </View>
                </TouchableOpacity>

                {/* Date & Status */}
                <View style={styles.metaCard}>
                    <View style={styles.dateFieldRow}>
                        <Text style={styles.label}>Дата (РРРР-ММ-ДД)</Text>
                        <TextInput
                            style={styles.inlineDateInput}
                            value={draftDateOnly}
                            onChangeText={(txt) => updateDraftDate(txt)}
                            placeholder="YYYY-MM-DD"
                            placeholderTextColor={colors.text + '60'}
                        />
                    </View>

                    {draft.isDraft === 0 && (
                        <View style={{ marginTop: 10 }}>
                            <Text style={styles.label}>Статус</Text>
                            <View style={styles.statusPillsRow}>
                                {(['NEW', 'ACCEPTED', 'COMPLETED'] as OrderStatus[]).map((st) => {
                                    const active = draft.status === st;
                                    return (
                                        <TouchableOpacity
                                            key={st}
                                            onPress={() => updateDraftStatus(st)}
                                            style={[
                                                styles.statusPillBtn,
                                                active && { backgroundColor: colors.primary, borderColor: colors.primary },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.statusPillText,
                                                    active && { color: '#fff' },
                                                ]}
                                            >
                                                {st === 'NEW' ? 'Нове' : st === 'ACCEPTED' ? 'Прийнято' : 'Виконано'}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    )}
                </View>

                {/* Items Table (tap any row to edit qty/price) */}
                <View style={styles.table}>
                    <View style={styles.tableHeader}>
                        <Text style={[styles.tableHeaderText, { flex: 0.5 }]}>#</Text>
                        <Text style={[styles.tableHeaderText, { flex: 4 }]}>{t('common.product', 'Товар')}</Text>
                        <Text style={[styles.tableHeaderText, { flex: 1.1, textAlign: 'right' }]}>{t('common.qty', 'К-сть')}</Text>
                        <Text style={[styles.tableHeaderText, { flex: 2, textAlign: 'right' }]}>{t('common.sum', 'Сума')}</Text>
                        <View style={{ width: 34 }} />
                    </View>
                    
                    {(draft.items || []).map((item, index) => (
                        <View key={item.id} style={styles.tableRow}>
                            <TouchableOpacity
                                style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                                activeOpacity={0.65}
                                onPress={() => handleEditExistingItem(item)}
                            >
                                <Text style={[styles.tableText, { flex: 0.5 }]}>{index + 1}</Text>
                                <View style={{ flex: 4, paddingRight: 6 }}>
                                    <Text style={styles.tableTextMain}>{item.productName}</Text>
                                    <Text style={styles.tableTextSub}>
                                        {isNetVatOrder
                                            ? `${Number(item.price || 0).toFixed(2)} без ПДВ / ${priceNoVatToWithVat(item.price).toFixed(2)} з ПДВ  ✎`
                                            : `${Number(item.price || 0).toFixed(2)} ₴ × ${item.quantity} ${item.unit}  ✎`}
                                    </Text>
                                </View>
                                <Text style={[styles.tableText, { flex: 1.1, textAlign: 'right', fontWeight: '600' }]}>
                                    {item.quantity}
                                </Text>
                                <Text style={[styles.tableText, { flex: 2, textAlign: 'right', fontWeight: '700' }]}>
                                    {Number(item.total || 0).toFixed(2)}
                                </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => removeDraftItem(item.id)}
                                style={{ width: 34, alignItems: 'center', paddingVertical: 6 }}
                            >
                                <Ionicons name="trash-outline" size={20} color={colors.danger} />
                            </TouchableOpacity>
                        </View>
                    ))}
                </View>

                 {isNetVatOrder && vatTotals ? (
                    <View style={[styles.totalContainer, { flexDirection: 'column', alignItems: 'flex-end', gap: 4 }]}>
                        <Text style={styles.tableTextSub}>
                            Разом без ПДВ: {vatTotals.totalWithoutVat.toFixed(2)} {draft.currency}
                        </Text>
                        <Text style={[styles.tableTextSub, { color: '#7E22CE' }]}>
                            ПДВ (20%): {vatTotals.vatAmount.toFixed(2)} {draft.currency}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={styles.totalLabel}>Всього з ПДВ:</Text>
                            <Text style={styles.totalValue}>{vatTotals.totalWithVat.toFixed(2)} {draft.currency}</Text>
                        </View>
                    </View>
                 ) : (
                    <View style={styles.totalContainer}>
                        <Text style={styles.totalLabel}>{t('common.total', 'Разом')}:</Text>
                        <Text style={styles.totalValue}>{Number(draft.amount || 0).toFixed(2)} {draft.currency}</Text>
                    </View>
                 )}

                {/* Comment */}
                <View style={styles.commentContainer}>
                    <TextInput 
                        style={styles.commentInput}
                        placeholder={t('priceDocument.comment', 'Коментар')}
                        placeholderTextColor={colors.text + '80'}
                        value={draft.comment || ''}
                        onChangeText={updateDraftComment}
                        multiline
                    />
                </View>

                <TouchableOpacity 
                    style={styles.addProductButton} 
                    onPress={() => setProductModalVisible(true)}
                >
                    <Text style={styles.addProductButtonText}>+ {t('common.addProduct', 'Додати товар')}</Text>
                </TouchableOpacity>

                <View style={{ height: 100 }} /> 
            </ScrollView>


            {/* Client Selection Modal */}
            <Modal visible={clientModalVisible} animationType="slide">
                <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
                    <View style={styles.modalHeader}>
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Пошук клієнта..."
                                placeholderTextColor={colors.text + '80'}
                                value={clientSearch}
                                onChangeText={setClientSearch}
                            />
                            <TouchableOpacity onPress={() => setClientModalVisible(false)} style={{ marginLeft: 10 }}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                    </View>
                    <FlatList 
                        data={filteredClients}
                        keyExtractor={item => item.id}
                        keyboardShouldPersistTaps="handled"
                        renderItem={({ item }) => (
                            <TouchableOpacity 
                                style={styles.listItem} 
                                onPress={() => handleSelectClient(item)}
                            >
                                <Text style={styles.listItemText}>{item.name}</Text>
                            </TouchableOpacity>
                        )}
                    />
                </View>
            </Modal>

            {/* Product Selection Modal */}
            <Modal visible={productModalVisible} animationType="slide">
                 <View style={[styles.modalContainer, { paddingTop: insets.top }]}>
                        <View style={styles.modalHeader}>
                             <TextInput 
                                style={styles.searchInput}
                                placeholder={t('common.search')}
                                placeholderTextColor={colors.text + '80'}
                                value={productSearch}
                                onChangeText={handleSearchProduct}
                             />
                             <TouchableOpacity onPress={() => setProductModalVisible(false)} style={{ marginLeft: 10 }}>
                                 <Ionicons name="close" size={24} color={colors.text} />
                             </TouchableOpacity>
                        </View>
                        {productCategories.length > 1 && (
                            <View style={styles.categoryBar}>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.categoryBarContent}
                                >
                                    {productCategories.map((cat) => {
                                        const active = selectedCategory === cat;
                                        return (
                                            <TouchableOpacity
                                                key={cat}
                                                onPress={() => setSelectedCategory(cat)}
                                                style={[
                                                    styles.categoryChip,
                                                    active && styles.categoryChipActive,
                                                ]}
                                            >
                                                <Text
                                                    style={[
                                                        styles.categoryChipText,
                                                        active && styles.categoryChipTextActive,
                                                    ]}
                                                >
                                                    {cat === "ALL" ? "Всі категорії" : cat}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        )}
                        <SectionList 
                            sections={productSections}
                            keyExtractor={item => item.id}
                            initialNumToRender={20}
                            stickySectionHeadersEnabled
                            keyboardShouldPersistTaps="handled"
                            ListEmptyComponent={
                                <View style={{ padding: 24, alignItems: 'center' }}>
                                    <Text style={styles.listItemSubText}>Товарів не знайдено</Text>
                                </View>
                            }
                            renderSectionHeader={({ section }) => {
                                const isCollapsed = productSearch.trim().length === 0 && collapsedGroups.has(section.title);
                                return (
                                    <TouchableOpacity
                                        activeOpacity={0.7}
                                        onPress={() => toggleGroup(section.title)}
                                        style={styles.groupHeader}
                                    >
                                        <Text style={styles.groupHeaderText} numberOfLines={1}>
                                            {section.title}
                                        </Text>
                                        <View style={styles.groupHeaderRight}>
                                            <Text style={styles.groupCountText}>{section.count}</Text>
                                            <Ionicons
                                                name={isCollapsed ? "chevron-down" : "chevron-up"}
                                                size={16}
                                                color={colors.text}
                                            />
                                        </View>
                                    </TouchableOpacity>
                                );
                            }}
                            renderItem={({ item }) => {
                                const eff = getProductEffectivePrice(item);
                                return (
                                    <TouchableOpacity 
                                        style={styles.listItem} 
                                        onPress={() => handleSelectProduct(item)}
                                    >
                                        <View style={styles.productRow}>
                                            <View style={{ flex: 1, marginRight: 10 }}>
                                                <Text style={styles.listItemText}>{item.name}</Text>
                                                <Text style={styles.listItemSubText}>{item.unit}</Text>
                                            </View>
                                            <View style={{ alignItems: 'flex-end' }}>
                                                <Text
                                                    style={[
                                                        styles.productPriceText,
                                                        eff.discountPercent > 0
                                                            ? { color: '#059669' }
                                                            : eff.discountPercent < 0
                                                            ? { color: '#D97706' }
                                                            : null,
                                                    ]}
                                                >
                                                    {formatMoney(eff.price)}
                                                </Text>
                                                {isNetVatOrder && (
                                                    <Text style={{ fontSize: 11, color: '#7E22CE', fontWeight: '600' }}>
                                                        з ПДВ: {formatMoney(priceNoVatToWithVat(eff.price))}
                                                    </Text>
                                                )}
                                                {eff.discountPercent !== 0 && (
                                                    <Text style={styles.basePriceStrike}>
                                                        {formatMoney(eff.basePrice, '')} (
                                                        {eff.discountPercent > 0
                                                            ? `-${eff.discountPercent}%`
                                                            : `+${Math.abs(eff.discountPercent)}%`}
                                                        )
                                                    </Text>
                                                )}
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                );
                            }}
                        />
                </View>
            </Modal>

            {/* Quantity & Price Modal (Add or Edit existing item) */}
            <Modal
                visible={quantityModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => {
                    setQuantityModalVisible(false);
                    setEditingItem(null);
                    setSelectedProduct(null);
                }}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.quantityModal}>
                         <Text style={styles.modalTitle}>
                            {editingItem ? editingItem.productName : selectedProduct?.name}
                         </Text>
                         
                         <View style={styles.inputGroup}>
                            <Text style={styles.label}>
                                {isNetVatOrder ? 'Ціна без ПДВ (₴)' : `${t('common.price', 'Ціна')} (₴)`}
                            </Text>
                            {isNetVatOrder && (
                                <Text style={{ fontSize: 12, color: '#7E22CE', marginBottom: 4 }}>
                                    Ціна з ПДВ: {priceNoVatToWithVat(parseFloat(price.replace(',', '.')) || 0).toFixed(2)} ₴
                                </Text>
                            )}
                            <TextInput 
                                style={styles.input}
                                keyboardType="decimal-pad"
                                value={price}
                                onChangeText={setPrice}
                                selectTextOnFocus
                            />
                         </View>

                         <View style={styles.inputGroup}>
                            <Text style={styles.label}>
                                {t('common.quantity', 'Кількість')} ({editingItem?.unit || selectedProduct?.unit || 'шт'})
                            </Text>
                            <TextInput 
                                style={styles.input}
                                keyboardType="decimal-pad"
                                value={quantity}
                                onChangeText={setQuantity}
                                autoFocus
                                selectTextOnFocus
                            />
                         </View>

                         <Text style={styles.lineTotalPreview}>
                            Сума:{' '}
                            {(
                                (parseFloat(quantity.replace(',', '.')) || 0) *
                                (parseFloat(price.replace(',', '.')) || 0)
                            ).toFixed(2)}{' '}
                            ₴
                         </Text>

                         <View style={styles.modalActions}>
                             <TouchableOpacity
                                onPress={() => {
                                    setQuantityModalVisible(false);
                                    setEditingItem(null);
                                    setSelectedProduct(null);
                                }}
                                style={styles.cancelButton}
                             >
                                 <Text style={styles.cancelButtonText}>{t('common.cancel', 'Скасувати')}</Text>
                             </TouchableOpacity>
                             <TouchableOpacity onPress={handleConfirmQuantityModal} style={styles.confirmButton}>
                                 <Text style={styles.confirmButtonText}>
                                    {editingItem ? 'Оновити' : t('common.add', 'Додати')}
                                 </Text>
                             </TouchableOpacity>
                         </View>
                    </View>
                </View>
            </Modal>

        </View>
    );
}

const getStyles = (colors: any) => StyleSheet.create({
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
        height: 50,
        borderBottomWidth: 1,
        borderColor: colors.border
    },
    backButton: {
        padding: 5
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.text
    },
    saveButton: {
        backgroundColor: colors.primary,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 6
    },
    saveButtonText: {
        color: '#fff',
        fontWeight: 'bold'
    },
    content: {
        flex: 1,
        padding: 16
    },
    section: {
        marginBottom: 20
    },
    sectionCard: {
        backgroundColor: colors.card,
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 12,
    },
    clientValue: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.text,
    },
    metaCard: {
        backgroundColor: colors.card,
        padding: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 16,
    },
    dateFieldRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    inlineDateInput: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        color: colors.text,
        fontSize: 14,
        fontWeight: '600',
        minWidth: 130,
        textAlign: 'center',
    },
    statusPillsRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 4,
    },
    statusPillBtn: {
        flex: 1,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
    },
    statusPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.text,
    },
    lineTotalPreview: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.primary,
        textAlign: 'right',
        marginBottom: 6,
    },
    label: {
        fontSize: 14,
        color: colors.text,
        marginBottom: 5,
        opacity: 0.7
    },
    selectButton: {
        backgroundColor: colors.card,
        padding: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center'
    },
    selectButtonText: {
        color: colors.primary,
        fontWeight: '600'
    },
    table: {
        marginBottom: 20
    },
    tableHeader: {
        flexDirection: 'row',
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderColor: colors.border,
        marginBottom: 8
    },
    tableHeaderText: {
        fontSize: 12,
        fontWeight: 'bold',
        color: colors.text
    },
    tableRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderColor: colors.border + '40'
    },
    tableText: {
        fontSize: 13,
        color: colors.text
    },
    tableTextMain: {
        fontSize: 13,
        color: colors.text,
        fontWeight: '500'
    },
    tableTextSub: {
        fontSize: 11,
        color: colors.text,
        opacity: 0.6
    },
    totalContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderColor: colors.border
    },
    totalLabel: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.text
    },
    totalValue: {
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.primary
    },
    commentContainer: {
        marginTop: 20,
        backgroundColor: colors.card,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border
    },
    commentInput: {
        padding: 12,
        color: colors.text,
        minHeight: 40
    },
    addProductButton: {
        marginTop: 20,
        backgroundColor: colors.card,
        padding: 15,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.primary,
        borderStyle: 'dashed',
        alignItems: 'center'
    },
    addProductButtonText: {
        color: colors.primary,
        fontSize: 16,
        fontWeight: '600'
    },
    modalContainer: {
        flex: 1,
        backgroundColor: colors.background
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderBottomWidth: 1,
        borderColor: colors.border
    },
    modalTitle: {
        flex: 1,
        fontSize: 18,
        fontWeight: 'bold',
        color: colors.text
    },
    listItem: {
        padding: 16,
        borderBottomWidth: 1,
        borderColor: colors.border
    },
    listItemText: {
        fontSize: 16,
        color: colors.text
    },
    listItemSubText: {
        fontSize: 12,
        color: colors.text,
        opacity: 0.7
    },
    searchInput: {
        flex: 1,
        backgroundColor: colors.card,
        padding: 8,
        borderRadius: 8,
        color: colors.text
    },
    categoryBar: {
        borderBottomWidth: 1,
        borderColor: colors.border,
        paddingVertical: 8,
    },
    categoryBarContent: {
        paddingHorizontal: 16,
        gap: 8,
    },
    categoryChip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    categoryChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    categoryChipText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.text,
    },
    categoryChipTextActive: {
        color: '#fff',
    },
    groupHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: colors.card,
        borderBottomWidth: 1,
        borderColor: colors.border,
    },
    groupHeaderText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.text,
        flex: 1,
        marginRight: 8,
    },
    groupHeaderRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    groupCountText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.text,
        opacity: 0.65,
    },
    productRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    productPriceText: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.primary,
    },
    basePriceStrike: {
        fontSize: 11,
        color: '#9CA3AF',
        textDecorationLine: 'line-through',
        marginTop: 2,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 20
    },
    quantityModal: {
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: 20,
        shadowColor: "#000",
        elevation: 5
    },
    inputGroup: {
        marginBottom: 15
    },
    input: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        padding: 10,
        fontSize: 16,
        color: colors.text,
        marginTop: 5
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginTop: 10,
        gap: 10
    },
    cancelButton: {
        padding: 10
    },
    cancelButtonText: {
        color: colors.danger,
        fontSize: 16
    },
    confirmButton: {
        backgroundColor: colors.primary,
        padding: 10,
        borderRadius: 8
    },
    confirmButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold'
    }
});
