import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, Modal, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PriceDocument, PriceDocumentItem, PriceDocumentsService } from '../../../services/priceDocuments.service';
import { PriceType } from '../../../types/priceType';
import { getAllPriceTypes } from '../../../db/productsDb';
import { useProductsStore } from '../../../store/products.store';
import ProductsScreen from '../../common/ProductsScreen';
import { priceNoVatToWithVat, priceWithVatToNoVat, round2 } from '../../../utils/vat.utils';

interface Props {
    onBack: () => void;
    documentId?: string; // If undefined, creating new
}

export default function PriceDocumentEditorScreen({ onBack, documentId }: Props) {
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    
    // Header Data
    const [date, setDate] = useState(new Date());
    const [comment, setComment] = useState('');
    const [targetPriceTypeId, setTargetPriceTypeId] = useState<string | null>(null);
    const [inputMethod, setInputMethod] = useState<'MANUAL' | 'FORMULA'>('MANUAL');
    const [sourcePriceTypeId, setSourcePriceTypeId] = useState<string | null>(null);
    const [markupPercentage, setMarkupPercentage] = useState<string>('0');
    const [roundingMethod, setRoundingMethod] = useState<string>('NONE');
    const [status, setStatus] = useState<'DRAFT' | 'APPLIED'>('DRAFT');

    // Items
    const [items, setItems] = useState<PriceDocumentItem[]>([]);
    
    // Refs
    const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);
    const [showProductSelector, setShowProductSelector] = useState(false);
    
    // UI State
    const [targetTypeModalVisible, setTargetTypeModalVisible] = useState(false);
    const [sourceTypeModalVisible, setSourceTypeModalVisible] = useState(false);
    const [methodModalVisible, setMethodModalVisible] = useState(false);
    const [roundingModalVisible, setRoundingModalVisible] = useState(false);

    const [isEditing, setIsEditing] = useState(!documentId);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            // Load Price Types
            const types = getAllPriceTypes();
            setPriceTypes(types);
            if (types.length > 0 && !targetPriceTypeId) {
                setTargetPriceTypeId(types[0].id);
            }

            // Load Document if editing
            if (documentId) {
                const doc = await PriceDocumentsService.getDocument(documentId);
                setDate(new Date(doc.date));
                setComment(doc.comment || '');
                setTargetPriceTypeId(doc.targetPriceTypeId);
                setInputMethod(doc.inputMethod);
                setSourcePriceTypeId(doc.sourcePriceTypeId || null);
                setMarkupPercentage(doc.markupPercentage?.toString() || '0');
                setRoundingMethod(doc.roundingMethod || 'NONE');
                setStatus(doc.status);
                setItems(doc.items || []);
                setIsEditing(false); // Start in view mode for existing docs
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to load document data');
        } finally {
            setLoading(false);
        }
    };

    // Get products to access source prices for recalculation
    const { products, loadProducts } = useProductsStore();

    useEffect(() => {
        loadProducts();
    }, []);

    // Helper to round price
    const roundPrice = (price: number, method: string) => {
        switch (method) {
            case 'NEAREST_1_00': return Math.round(price);
            case 'NEAREST_0_50': return Math.round(price * 2) / 2;
            case 'NEAREST_0_10': return Math.round(price * 10) / 10;
            case 'NEAREST_0_05': return Math.round(price * 20) / 20;
            default: return Number(price.toFixed(2));
        }
    };

    const targetTypeObj = priceTypes.find(t => t.id === targetPriceTypeId);
    const sourceTypeObj = priceTypes.find(t => t.id === sourcePriceTypeId);
    const isTargetVat = Boolean(targetTypeObj?.isVat);

    // Recalculate prices when formula settings change
    useEffect(() => {
        if (!isEditing || inputMethod !== 'FORMULA' || !sourcePriceTypeId) return;

        if (!sourceTypeObj) return;

        const markup = parseFloat(markupPercentage);
        if (isNaN(markup)) return;

        setItems(prevItems => prevItems.map(item => {
            const product = products.find(p => p.id === item.productId);
            if (!product || !product.prices) return item;

            const rawSourcePrice = product.prices[sourceTypeObj.slug];
            if (rawSourcePrice === undefined) return item;

            const basePrice = isTargetVat && sourceTypeObj.isVat
                ? priceNoVatToWithVat(Number(rawSourcePrice))
                : Number(rawSourcePrice);

            let newPrice = basePrice * (1 + markup / 100);
            newPrice = roundPrice(newPrice, roundingMethod);

            const finalStoredPrice = isTargetVat ? priceWithVatToNoVat(newPrice) : newPrice;
            return { ...item, price: finalStoredPrice };
        }));

    }, [inputMethod, sourcePriceTypeId, targetPriceTypeId, markupPercentage, roundingMethod, isEditing, products, priceTypes, isTargetVat, sourceTypeObj]);


    const removeItem = (productId: string) => {
        setItems(prev => prev.filter(i => i.productId !== productId));
    };

    const handleSave = async (apply = false) => {
        if (!targetPriceTypeId) {
            Alert.alert('Validation', 'Please select a target price type');
            return;
        }
        if (inputMethod === 'FORMULA' && !sourcePriceTypeId) {
            Alert.alert('Validation', 'Please select a source price type for formula');
            return;
        }

        setSaving(true);
        try {
            const data: Partial<PriceDocument> = {
                date: date.toISOString(),
                comment,
                targetPriceTypeId,
                inputMethod,
                sourcePriceTypeId: inputMethod === 'FORMULA' ? sourcePriceTypeId! : undefined,
                markupPercentage: inputMethod === 'FORMULA' ? parseFloat(markupPercentage) : undefined,
                roundingMethod: inputMethod === 'FORMULA' ? roundingMethod : undefined,
            };

            let docId = documentId;
            if (docId) {
                await PriceDocumentsService.updateDocument(docId, data);
            } else {
                const newDoc = await PriceDocumentsService.createDocument(data);
                docId = newDoc.id;
            }

            // Save Items
            const itemsPayload = items.map(i => ({ productId: i.productId, price: i.price }));
            await PriceDocumentsService.updateDocumentItems(docId!, itemsPayload);

            if (apply) {
                await PriceDocumentsService.applyDocument(docId!);
                Alert.alert('Success', 'Prices applied successfully!', [{ text: 'OK', onPress: onBack }]);
            } else {
                // If saving without applying, verify if we want to stay in edit mode
                setIsEditing(false); // Switch back to view mode after save
                Alert.alert('Success', 'Document saved.', [
                   { text: 'Keep Editing', onPress: () => setIsEditing(true) },
                   { text: 'OK', onPress: () => { /* Stay in view mode */ } }
                ]);
            }
        } catch (error: any) {
            Alert.alert('Error', error.message);
        } finally {
            setSaving(false);
        }
    };
    

    const handleAddProduct = (product: any) => {
        // Check if already exists
        if (items.find(i => i.productId === product.id)) return;

        // Determine initial price
        let initialPrice = 0;
        if (inputMethod === 'FORMULA' && sourcePriceTypeId) {
            const sourceType = priceTypes.find(t => t.id === sourcePriceTypeId);
            if (sourceType && product.prices) {
                const rawSource = Number(product.prices[sourceType.slug] || 0);
                const basePrice = isTargetVat && sourceType.isVat ? priceNoVatToWithVat(rawSource) : rawSource;
                const markup = parseFloat(markupPercentage) || 0;
                const calcGross = roundPrice(basePrice * (1 + markup / 100), roundingMethod);
                initialPrice = isTargetVat ? priceWithVatToNoVat(calcGross) : calcGross;
            }
        } else {
            const targetType = priceTypes.find(t => t.id === targetPriceTypeId);
            if (targetType && product.prices) {
                initialPrice = Number(product.prices[targetType.slug] || 0);
            }
        }

        const newItem: PriceDocumentItem = {
            documentId: documentId || 'temp', // irrelevant for UI
            productId: product.id,
            productName: product.name,
            unit: product.unit,
            price: initialPrice
        };
        setItems(prev => [...prev, newItem]);
        setShowProductSelector(false);
    };

    const updateItemPrice = (productId: string, price: string) => {
        const parsed = parseFloat(price.replace(',', '.'));
        if (!Number.isNaN(parsed) && parsed >= 0) {
            setItems(prev => prev.map(i => i.productId === productId ? { ...i, price: round2(parsed) } : i));
        }
    };

    const updateItemPriceWithVat = (productId: string, priceWithVatStr: string) => {
        const parsed = parseFloat(priceWithVatStr.replace(',', '.'));
        if (!Number.isNaN(parsed) && parsed >= 0) {
            setItems(prev => prev.map(i => i.productId === productId ? { ...i, price: priceWithVatToNoVat(parsed) } : i));
        }
    };

    const SelectionModal = ({ visible, onClose, title, options, onSelect }: any) => (
        <Modal visible={visible} transparent animationType="slide">
            <View style={styles.modalParams}>
                <View style={styles.modalContent}>
                    <Text style={styles.modalTitle}>{title}</Text>
                    {options.map((opt: any) => (
                        <TouchableOpacity key={opt.id} style={styles.option} onPress={() => { onSelect(opt.id); onClose(); }}>
                            <Text style={styles.optionText}>{opt.name}</Text>
                        </TouchableOpacity>
                    ))}
                    <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
                        <Text style={styles.cancelText}>Cancel</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );

    if (showProductSelector) {
        return <ProductsScreen onBack={() => setShowProductSelector(false)} onSelectProduct={handleAddProduct} role="admin" />;
    }

    const handleDelete = () => {
        if (!documentId || status !== 'DRAFT') return;
        Alert.alert(
            'Видалити чернетку',
            'Ви впевнені, що хочете видалити цю чернетку встановлення цін?',
            [
                { text: 'Скасувати', style: 'cancel' },
                {
                    text: 'Видалити',
                    style: 'destructive',
                    onPress: async () => {
                        setSaving(true);
                        try {
                            await PriceDocumentsService.deleteDocument(documentId);
                            onBack();
                        } catch (error: any) {
                            Alert.alert('Помилка', error?.message || 'Не вдалося видалити документ');
                        } finally {
                            setSaving(false);
                        }
                    },
                },
            ]
        );
    };

    const currentTargetName = priceTypes.find(t => t.id === targetPriceTypeId)?.name || 'Select...';
    const currentSourceName = priceTypes.find(t => t.id === sourcePriceTypeId)?.name || 'Select...';

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={onBack}><Text style={styles.backText}>Back</Text></TouchableOpacity>
                <Text style={styles.title}>{documentId ? (isEditing ? 'Editing Document' : 'View Document') : 'New Document'}</Text>
                
                {/* Header Action Button */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {documentId && status === 'DRAFT' && (
                        <TouchableOpacity onPress={handleDelete} disabled={saving}>
                            <Text style={{ fontSize: 15, color: '#DC2626', fontWeight: '600' }}>Видалити</Text>
                        </TouchableOpacity>
                    )}
                    {!isEditing ? (
                        <TouchableOpacity onPress={() => setIsEditing(true)}>
                             <Text style={styles.saveText}>Edit</Text>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity onPress={() => handleSave(false)} disabled={saving || !isEditing}>
                            {isEditing && <Text style={[styles.saveText, (!isEditing) && styles.disabledText]}>Save</Text>}
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* Document Details (Context Menus) */}
            <View style={styles.form}>
                {/* ... fields ... */}
                <View style={styles.row}>
                    <Text style={styles.label}>Date:</Text>
                    <Text style={styles.value}>{date.toLocaleDateString()}</Text>
                </View>

                {/* Input Method */}
                <TouchableOpacity style={styles.row} onPress={() => setMethodModalVisible(true)} disabled={!isEditing}>
                    <Text style={styles.label}>Method:</Text>
                    <Text style={styles.value}>{inputMethod}</Text>
                </TouchableOpacity>

                {/* Target Price Type */}
                <TouchableOpacity style={styles.row} onPress={() => setTargetTypeModalVisible(true)} disabled={!isEditing}>
                    <Text style={styles.label}>Target Price:</Text>
                    <Text style={styles.value}>{currentTargetName}</Text>
                </TouchableOpacity>

                {/* Formula Config */}
                {inputMethod === 'FORMULA' && (
                    <>
                        <TouchableOpacity style={styles.row} onPress={() => setSourceTypeModalVisible(true)} disabled={!isEditing}>
                            <Text style={styles.label}>Base Price:</Text>
                            <Text style={styles.value}>{currentSourceName}</Text>
                        </TouchableOpacity>
                        <View style={styles.row}>
                            <Text style={styles.label}>Markup %:</Text>
                            <TextInput
                                style={styles.input}
                                value={markupPercentage}
                                onChangeText={setMarkupPercentage}
                                keyboardType="numeric"
                                editable={isEditing}
                            />
                        </View>
                        <TouchableOpacity style={styles.row} onPress={() => setRoundingModalVisible(true)} disabled={!isEditing}>
                            <Text style={styles.label}>Rounding:</Text>
                            <Text style={styles.value}>{
                                roundingMethod === 'NONE' ? 'None (0.01)' : 
                                roundingMethod === 'NEAREST_0_05' ? 'To 0.05' :
                                roundingMethod === 'NEAREST_0_10' ? 'To 0.10' :
                                roundingMethod === 'NEAREST_0_50' ? 'To 0.50' :
                                roundingMethod === 'NEAREST_1_00' ? 'To 1.00' : roundingMethod
                            }</Text>
                        </TouchableOpacity>
                    </>
                )}
                
                <TextInput 
                    style={styles.commentInput} 
                    placeholder="Comment..." 
                    value={comment} 
                    onChangeText={setComment} 
                    editable={isEditing}
                />
            </View>

            {/* Items List */}
            <View style={styles.listContainer}>
                <View style={styles.listHeader}>
                    <Text style={styles.colsName}>Product</Text>
                    <Text style={[styles.colsPrice, isTargetVat && { width: 76 }]}>
                        {isTargetVat ? 'Без ПДВ' : 'Price'}
                    </Text>
                    {isTargetVat && (
                        <Text style={[styles.colsPrice, { width: 76, color: '#7E22CE', marginLeft: 6 }]}>
                            З ПДВ
                        </Text>
                    )}
                     <View style={{ width: 40 }} />
                </View>
                <FlatList
                    data={items}
                    keyExtractor={item => item.productId}
                    renderItem={({ item, index }) => (
                        <View style={styles.itemRow}>
                            <View style={{ flex: 1, paddingRight: 6 }}>
                                <Text style={styles.itemName}>{index + 1}. {item.productName || 'Product'}</Text>
                                <Text style={styles.itemUnit}>{item.unit}</Text>
                            </View>
                            <TextInput
                                style={[styles.priceInput, isTargetVat && { width: 76 }]}
                                defaultValue={String(item.price)}
                                value={isTargetVat ? undefined : item.price.toString()}
                                key={isTargetVat ? `nv-${item.productId}-${item.price}` : undefined}
                                onEndEditing={isTargetVat ? (e) => updateItemPrice(item.productId, e.nativeEvent.text) : undefined}
                                onChangeText={isTargetVat ? undefined : (text) => updateItemPrice(item.productId, text)}
                                keyboardType="decimal-pad"
                                editable={isEditing}
                            />
                            {isTargetVat && (
                                <TextInput
                                    style={[styles.priceInput, { width: 76, marginLeft: 6, backgroundColor: '#FAF5FF', borderColor: '#D8B4FE', color: '#6B21A8' }]}
                                    defaultValue={priceNoVatToWithVat(item.price).toFixed(2)}
                                    key={`wv-${item.productId}-${item.price}`}
                                    onEndEditing={(e) => updateItemPriceWithVat(item.productId, e.nativeEvent.text)}
                                    keyboardType="decimal-pad"
                                    editable={isEditing}
                                />
                            )}
                            {isEditing && (
                                <TouchableOpacity 
                                    style={styles.deleteButton} 
                                    onPress={() => removeItem(item.productId)}
                                >
                                    <Text style={styles.deleteButtonText}>×</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    )}
                />
            </View>


            {/* Footer Actions */}
            <View style={styles.footer}>
                {isEditing && (
                    <>
                        <TouchableOpacity style={styles.addButton} onPress={() => setShowProductSelector(true)}>
                            <Text style={styles.addButtonText}>+ Add Item</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.applyButton} onPress={() => handleSave(true)}>
                            <Text style={styles.applyText}>Apply Prices</Text>
                        </TouchableOpacity>
                    </>
                )}
            </View>

            {/* Modals */}
            <SelectionModal 
                visible={methodModalVisible} 
                title="Select Input Method" 
                options={[{ id: 'MANUAL', name: 'Manual Entry' }, { id: 'FORMULA', name: 'Markup by Formula' }]}
                onClose={() => setMethodModalVisible(false)}
                onSelect={(id: any) => setInputMethod(id)}
            />
            <SelectionModal 
                visible={roundingModalVisible} 
                title="Select Rounding Method" 
                options={[
                    { id: 'NONE', name: 'None (0.01)' },
                    { id: 'NEAREST_0_05', name: 'To 0.05' },
                    { id: 'NEAREST_0_10', name: 'To 0.10' },
                    { id: 'NEAREST_0_50', name: 'To 0.50' },
                    { id: 'NEAREST_1_00', name: 'To 1.00' },
                ]}
                onClose={() => setRoundingModalVisible(false)}
                onSelect={setRoundingMethod}
            />
            <SelectionModal 
                visible={targetTypeModalVisible} 
                title="Select Target Price" 
                options={priceTypes}
                onClose={() => setTargetTypeModalVisible(false)}
                onSelect={setTargetPriceTypeId}
            />
            <SelectionModal 
                visible={sourceTypeModalVisible} 
                title="Select Base Price" 
                options={priceTypes}
                onClose={() => setSourceTypeModalVisible(false)}
                onSelect={setSourcePriceTypeId}
            />
            
            {loading && (
                <View style={styles.loader}>
                    <ActivityIndicator size="large" />
                </View>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F5F7FA' },
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        padding: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
    },
    backText: { fontSize: 16, color: '#64748B' },
    title: { fontSize: 18, fontWeight: '700' },
    saveText: { fontSize: 16, color: '#3B82F6', fontWeight: '600' },
    disabledText: { color: '#94A3B8' },
    
    form: { padding: 16, backgroundColor: '#fff', marginBottom: 12 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    label: { fontSize: 16, fontWeight: '500', color: '#334155' },
    value: { fontSize: 16, color: '#3B82F6', fontWeight: '500' },
    input: { 
        backgroundColor: '#F1F5F9', borderRadius: 4, padding: 8, width: 80, textAlign: 'right',
        borderWidth: 1, borderColor: '#CBD5E1' 
    },
    commentInput: {
        backgroundColor: '#F1F5F9', borderRadius: 8, padding: 12, marginTop: 4,
        borderWidth: 1, borderColor: '#CBD5E1', minHeight: 60
    },

    listContainer: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 16 },
    listHeader: { 
        flexDirection: 'row', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
        marginBottom: 8
    },
    colsName: { flex: 1, fontWeight: '600', color: '#64748B' },
    colsPrice: { width: 100, fontWeight: '600', color: '#64748B', textAlign: 'right' },
    
    itemRow: { 
        flexDirection: 'row', alignItems: 'center', paddingVertical: 12, 
        borderBottomWidth: 1, borderBottomColor: '#F1F5F9' 
    },
    itemName: { fontSize: 16, color: '#1E293B', fontWeight: '500' },
    itemUnit: { fontSize: 12, color: '#64748B' },
    priceInput: {
        width: 100, textAlign: 'right', padding: 8, backgroundColor: '#F8FAFC',
        borderRadius: 4, borderWidth: 1, borderColor: '#E2E8F0'
    },

    footer: { padding: 16, flexDirection: 'row', gap: 12 },
    addButton: { 
        flex: 1, padding: 16, backgroundColor: '#E2E8F0', borderRadius: 8, 
        alignItems: 'center' 
    },
    addButtonText: { color: '#334155', fontWeight: '600', fontSize: 16 },
    applyButton: { 
        flex: 1, padding: 16, backgroundColor: '#22C55E', borderRadius: 8, 
        alignItems: 'center' 
    },
    applyText: { color: '#fff', fontWeight: '600', fontSize: 16 },

    // Modal
    modalParams: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
    modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 20 },
    modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
    option: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    optionText: { fontSize: 16, textAlign: 'center', color: '#334155' },
    cancelButton: { marginTop: 16, padding: 16, backgroundColor: '#F1F5F9', borderRadius: 8 },
    cancelText: { textAlign: 'center', fontWeight: '600', color: '#64748B' },
    
    loader: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.7)' },
    
    deleteButton: {
        marginLeft: 12, width: 32, height: 32, borderRadius: 16, backgroundColor: '#FEE2E2',
        justifyContent: 'center', alignItems: 'center'
    },
    deleteButtonText: { color: '#EF4444', fontSize: 18, fontWeight: 'bold', marginTop: -2 }
});
