import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Search, Plus, Minus, Trash2, ShoppingCart, Save, X, Pencil, RotateCcw, Receipt,
    Package, AlertCircle, CreditCard, Phone, Printer, MessageSquare, Percent, Wallet,
    CheckCircle, ArrowLeft, LayoutGrid, Landmark, Banknote, FileText, Building2
} from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import { customersApi } from '../features/customers/customersApi';
import { productsApi } from '../features/products/productsApi';
import { stockApi } from '../features/stock/stockApi';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useCategories } from '../features/products/useProducts';
import { useCreateSalesOrder } from '../features/salesOrders/useSalesOrders';
import { useCreateCustomer, useUpdateCustomer } from '../features/customers/useCustomers';
import { posSessionsApi } from '../features/posSessions/posSessionsApi';
import PosSessionModal from '../features/posSessions/PosSessionModal';
import CloseRegisterModal from '../features/posSessions/CloseRegisterModal';
import RegisterCloseReminderBanner from '../features/posSessions/RegisterCloseReminderBanner';
import ThermalReceipt from '../components/print/ThermalReceipt';
import PosInvoiceReturnPanel from '../components/pos/PosInvoiceReturnPanel';
import api from '../api/axios';
import { useCompanySettings } from '../features/settings/useSettings';
import { settingsApi } from '../features/settings/settingsApi';

import { useAuthStore } from '../store/authStore';
import { useMobile } from '../hooks/useMobile';

export default function PosPage() {
    const { user } = useAuthStore();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const createOrder = useCreateSalesOrder();
    const isMobile = useMobile();
    const [showCartOnMobile, setShowCartOnMobile] = useState(false);

    // Pre-fetch settings for receipt
    useCompanySettings();

    // Cart & Return/Exchange state
    const [posMode, setPosMode] = useState('sale'); // 'sale' | 'return'
    const [customerId, setCustomerId] = useState('');
    const [sourceWarehouseId, setSourceWarehouseId] = useState('');
    const [cart, setCart] = useState([]); // [{ productId, name, code, price, qty, available, taxRate, taxable }]
    const [returnCart, setReturnCart] = useState([]); // [{ productId, name, code, price, qty, maxQty, invoiceId, invoiceNumber }]
    const [returnInvoiceMeta, setReturnInvoiceMeta] = useState(null);
    const [invoiceLookupQuery, setInvoiceLookupQuery] = useState('');
    const [isProcessingReturn, setIsProcessingReturn] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState('all');
    const [customerSearch, setCustomerSearch] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [phoneSearch, setPhoneSearch] = useState('');
    const [discountMode, setDiscountMode] = useState('percent'); // 'percent' | 'fixed'
    const [orderDiscountPercent, setOrderDiscountPercent] = useState('');
    const [orderDiscountAmount, setOrderDiscountAmount] = useState('');
    const [otherChargeLabel, setOtherChargeLabel] = useState('Other / Transport');
    const [otherChargeAmount, setOtherChargeAmount] = useState('');
    const createCustomer = useCreateCustomer();
    const updateCustomer = useUpdateCustomer();

    // Modals
    const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
    const [isCloseRegisterModalOpen, setIsCloseRegisterModalOpen] = useState(false);
    const [isCalculatorModalOpen, setIsCalculatorModalOpen] = useState(false);
    const [isEditCustomerModalOpen, setIsEditCustomerModalOpen] = useState(false);
    const [editCustomerForm, setEditCustomerForm] = useState({ displayName: '', phone: '' });
    const [calculatorCashReceived, setCalculatorCashReceived] = useState('');
    const [calculatorChangeReturned, setCalculatorChangeReturned] = useState(0);
    const [posPaymentMethod, setPosPaymentMethod] = useState('cash'); // 'cash' | 'card' | 'bank_transfer' | 'cheque' | 'credit'
    const [billDelivery, setBillDelivery] = useState('print'); // 'print' | 'sms' | 'print_sms'
    const [posBankAccountId, setPosBankAccountId] = useState('');
    const [posTransactionRef, setPosTransactionRef] = useState('');
    const [posBankName, setPosBankName] = useState('');
    const [posChequeNumber, setPosChequeNumber] = useState('');
    const [posChequeDate, setPosChequeDate] = useState(new Date().toISOString().split('T')[0]);

    // Direct Printing
    const [recentInvoice, setRecentInvoice] = useState(null);
    const [paymentForPrint, setPaymentForPrint] = useState([]);

    // Data
    const { data: activeSessionData, isLoading: isLoadingSession } = useQuery({
        queryKey: ['pos-sessions', 'active'],
        queryFn: posSessionsApi.getActive,
        retry: false
    });
    const activeSession = activeSessionData?.data;
    const { data: bankAccountsData } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => (await api.get('/bank-accounts')).data
    });
    const bankAccounts = bankAccountsData?.data || [];
    const { data: warehousesData } = useWarehouses({ isActive: true });
    const { data: customersData } = useQuery({
        queryKey: ['customers', 'active'],
        queryFn: () => customersApi.list({ status: 'active', limit: 500 }),
    });
    const { data: productsData } = useQuery({
        queryKey: ['products', 'active', 'pos'],
        queryFn: () => productsApi.list({ status: 'active', limit: 2000 }),
        staleTime: 0,
        refetchOnMount: 'always',
    });
    const { data: returnInvoicesData, isFetching: isSearchingInvoices } = useQuery({
        queryKey: ['pos-return-invoices', invoiceLookupQuery],
        queryFn: async () => (await api.get('/invoices', { params: { search: invoiceLookupQuery.trim(), limit: 5 } })).data,
        enabled: posMode === 'return' && invoiceLookupQuery.trim().length >= 2,
    });
    const matchedReturnInvoices = returnInvoicesData?.data || [];
    const { data: categoriesData } = useCategories({ isActive: 'true' });
    const { data: stockData } = useQuery({
        queryKey: ['stock', 'pos', sourceWarehouseId],
        queryFn: () => stockApi.list({ warehouseId: sourceWarehouseId, limit: 2000 }),
        enabled: !!sourceWarehouseId,
        staleTime: 0,
        refetchOnMount: 'always',
    });

    const warehouses = warehousesData?.data || [];
    const customers = customersData?.data || [];
    const products = productsData?.data || [];
    const categories = categoriesData?.data || [];
    const stockItems = stockData?.data || [];

    // Set default warehouse
    useEffect(() => {
        if (!sourceWarehouseId && warehouses.length > 0) {
            const assignedVan = warehouses.find((w) => w.assignedRep === user?._id || w.assignedRep?._id === user?._id);
            const def = assignedVan || warehouses.find((w) => w.isDefault) || warehouses[0];
            if (def) setSourceWarehouseId(def._id);
        }
    }, [warehouses, sourceWarehouseId, user]);

    // Removed auto-select walk-in logic per user request

    // Build stock map
    const stockMap = useMemo(() => {
        const map = new Map();
        stockItems.forEach((s) => {
            const pid = s.productId?._id || s.productId;
            const existing = map.get(pid) || { onHand: 0, reserved: 0 };
            existing.onHand += s.quantities?.onHand || 0;
            existing.reserved += s.quantities?.reserved || 0;
            map.set(pid, existing);
        });
        return map;
    }, [stockItems]);

    // Filter products
    const filteredProducts = useMemo(() => {
        let result = products;
        if (activeCategory !== 'all') {
            result = result.filter((p) => (p.categoryId?._id || p.categoryId) === activeCategory);
        }
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            result = result.filter((p) =>
                p.name?.toLowerCase().includes(q)
                || p.productCode?.toLowerCase().includes(q)
                || p.barcode?.toLowerCase().includes(q)
                || p._id?.toLowerCase().includes(q)
            );
        }
        return result;
    }, [products, activeCategory, searchQuery]);

    const customerSuggestions = useMemo(() => {
        if ((!customerSearch && !phoneSearch) || customerId) return [];
        const q = customerSearch.toLowerCase();
        const ph = phoneSearch.toLowerCase();
        return customers.filter(c => {
            if (customerSearch) return (
                c.displayName?.toLowerCase().includes(q) ||
                c.primaryContact?.phone?.includes(q) ||
                c.customerCode?.toLowerCase().includes(q)
            );
            if (phoneSearch) return c.primaryContact?.phone?.includes(ph);
            return false;
        }).slice(0, 5);
    }, [customerSearch, phoneSearch, customers, customerId]);

    const phoneSuggestions = useMemo(() => {
        if (!phoneSearch || customerId) return [];
        const ph = phoneSearch.toLowerCase();
        return customers.filter(c => c.primaryContact?.phone?.includes(ph)).slice(0, 5);
    }, [phoneSearch, customers, customerId]);

    // Helper: get tier price for product at given quantity
    const getTierPrice = (product, qty) => {
        if (!product.tierPricing || product.tierPricing.length === 0) return product.basePrice;
        const tiers = [...product.tierPricing].sort((a, b) => (b.minQuantity || 0) - (a.minQuantity || 0));
        for (const tier of tiers) {
            if (qty >= (tier.minQuantity || 0)) {
                const maxOk = !tier.maxQuantity || qty <= tier.maxQuantity;
                if (maxOk && tier.price > 0) return tier.price;
            }
        }
        return product.basePrice;
    };

    const selectedCustomer = customers.find((c) => c._id === customerId);
    const customerOptions = customers.map((c) => ({
        value: c._id,
        label: `${c.displayName} (${c.customerCode})`,
    }));

    // Cart actions
    const addToCart = (product) => {
        const stock = stockMap.get(product._id);
        const available = stock ? Math.max(0, stock.onHand - stock.reserved) : 0;

        if (available <= 0) {
            toast.error(`${product.name} is out of stock at this warehouse`);
            return;
        }

        setCart((prev) => {
            const existing = prev.find((i) => i.productId === product._id);
            if (existing) {
                if (existing.qty >= available) {
                    toast.error(`Only ${available} available`);
                    return prev;
                }
                const newQty = existing.qty + 1;
                const tierPrice = getTierPrice(product, newQty);
                let price = tierPrice;
                if (selectedCustomer?.defaultDiscountPercent) {
                    price = price * (1 - selectedCustomer.defaultDiscountPercent / 100);
                }
                return prev.map((i) => i.productId === product._id
                    ? { ...i, qty: newQty, price: +price.toFixed(2), tierPricing: product.tierPricing } : i);
            }

            const tierPrice = getTierPrice(product, 1);
            let price = tierPrice;
            if (selectedCustomer?.defaultDiscountPercent) {
                price = price * (1 - selectedCustomer.defaultDiscountPercent / 100);
            }

            return [...prev, {
                productId: product._id,
                name: product.name,
                code: product.productCode,
                price: +price.toFixed(2),
                qty: 1,
                available,
                unitOfMeasure: product.unitOfMeasure,
                tierPricing: product.tierPricing || [],
                basePrice: product.basePrice,
            }];
        });
    };

    const updateQty = (productId, delta) => {
        setCart((prev) => prev.map((i) => {
            if (i.productId !== productId) return i;
            const newQty = i.qty + delta;
            if (newQty <= 0) return null;
            if (newQty > i.available) {
                toast.error(`Only ${i.available} available`);
                return i;
            }
            // Recalculate tier price on qty change
            const newPrice = getTierPrice({ basePrice: i.basePrice || i.price, tierPricing: i.tierPricing || [] }, newQty);
            let finalPrice = newPrice;
            if (selectedCustomer?.defaultDiscountPercent) {
                finalPrice = finalPrice * (1 - selectedCustomer.defaultDiscountPercent / 100);
            }
            return { ...i, qty: newQty, price: +finalPrice.toFixed(2) };
        }).filter(Boolean));
    };

    const setQty = (productId, qty) => {
        setCart((prev) => prev.map((i) => {
            if (i.productId !== productId) return i;
            const newQty = Math.max(0, +qty || 0);
            if (newQty > i.available) {
                toast.error(`Only ${i.available} available`);
                return i;
            }
            // Recalculate tier price on qty change
            const newPrice = getTierPrice({ basePrice: i.basePrice || i.price, tierPricing: i.tierPricing || [] }, newQty);
            let finalPrice = newPrice;
            if (selectedCustomer?.defaultDiscountPercent) {
                finalPrice = finalPrice * (1 - selectedCustomer.defaultDiscountPercent / 100);
            }
            return { ...i, qty: newQty, price: +finalPrice.toFixed(2) };
        }).filter((i) => i.qty > 0));
    };

    const removeFromCart = (productId) => {
        setCart((prev) => prev.filter((i) => i.productId !== productId));
    };

    const clearCart = () => {
        if (cart.length === 0 && returnCart.length === 0) return;
        if (window.confirm('Clear all items from cart?')) {
            setCart([]);
            setReturnCart([]);
            setReturnInvoiceMeta(null);
        }
    };

    // Return cart helpers
    const addToReturnCart = ({ productId, name, code, price, qty = 1, maxQty = 9999, invoiceId = null, invoiceNumber = null, invoiceCustomer = null }) => {
        if (!productId) {
            toast.error('Product ID missing on this item');
            return;
        }
        setReturnCart((prev) => {
            const existing = prev.find((i) => i.productId === productId);
            if (existing) {
                const nextQty = Math.min(existing.maxQty || maxQty, existing.qty + qty);
                return prev.map((i) => (i.productId === productId ? { ...i, qty: nextQty } : i));
            }
            return [...prev, { productId, name, code, price: Number(price) || 0, qty, maxQty, invoiceId, invoiceNumber }];
        });
        if (invoiceId && invoiceNumber) {
            setReturnInvoiceMeta({ invoiceId, invoiceNumber });
        }
        if (invoiceCustomer && !customerId) {
            const matchedCust = invoiceCustomer._id
                ? customers.find((c) => c._id === invoiceCustomer._id)
                : null;
            if (matchedCust) {
                setCustomerId(matchedCust._id);
                setCustomerPhone(matchedCust.primaryContact?.phone || '');
                setCustomerSearch('');
            } else if (invoiceCustomer.name || invoiceCustomer.phone) {
                setCustomerSearch(invoiceCustomer.name || '');
                setCustomerPhone(invoiceCustomer.phone || '');
            }
        }
        toast.success(`Added ${name} to Return Cart`);
    };

    const handleReturnAllFromInvoice = (inv) => {
        const items = Array.isArray(inv.items) ? inv.items : [];
        if (items.length === 0) return;
        items.forEach((item) => {
            addToReturnCart({
                productId: item.productId?._id || item.productId,
                name: item.productName || item.description || 'Returned Item',
                code: item.productCode || '',
                price: Number(item.unitPrice) || 0,
                qty: Math.max(1, Number(item.quantity) || 1),
                maxQty: Math.max(1, Number(item.quantity) || 1),
                invoiceId: inv._id,
                invoiceNumber: inv.invoiceNumber,
                invoiceCustomer: inv.customerId || inv.customerSnapshot,
            });
        });
    };

    const updateReturnQty = (productId, delta) => {
        setReturnCart((prev) =>
            prev
                .map((i) => {
                    if (i.productId !== productId) return i;
                    const nextQty = i.qty + delta;
                    if (nextQty <= 0) return null;
                    if (i.maxQty && nextQty > i.maxQty) {
                        toast.error(`Max returnable quantity is ${i.maxQty}`);
                        return i;
                    }
                    return { ...i, qty: nextQty };
                })
                .filter(Boolean)
        );
    };

    const removeFromReturnCart = (productId) => {
        setReturnCart((prev) => prev.filter((i) => i.productId !== productId));
    };

    const handleProcessReturnOnly = async () => {
        if (!sourceWarehouseId) { toast.error('Select a warehouse / branch'); return; }
        if (returnCart.length === 0) { toast.error('Return cart is empty'); return; }
        try {
            setIsProcessingReturn(true);
            await api.post('/returns/pos-return', {
                warehouseId: sourceWarehouseId,
                customerId: customerId || undefined,
                invoiceId: returnInvoiceMeta?.invoiceId || undefined,
                invoiceNumber: returnInvoiceMeta?.invoiceNumber || undefined,
                isExchange: false,
                items: returnCart.map((i) => ({
                    productId: i.productId,
                    quantity: i.qty,
                    unitPrice: i.price,
                })),
            });
            queryClient.invalidateQueries({ queryKey: ['stock'] });
            toast.success(`Return processed & restocked (${fmt(totals.returnCredit)})`);
            setReturnCart([]);
            setReturnInvoiceMeta(null);
            setInvoiceLookupQuery('');
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to process return');
        } finally {
            setIsProcessingReturn(false);
        }
    };

    // Totals (Sale + Return Credit / Exchange Net Payable)
    const totals = useMemo(() => {
        let subtotal = 0;
        cart.forEach((item) => {
            subtotal += item.qty * item.price;
        });
        const rawDiscount = discountMode === 'percent'
            ? subtotal * (Math.min(100, Math.max(0, +orderDiscountPercent || 0)) / 100)
            : Math.max(0, +orderDiscountAmount || 0);
        const totalDiscount = Math.min(subtotal, rawDiscount);
        const otherCharges = Math.max(0, +otherChargeAmount || 0);
        const saleGrandTotal = Math.max(0, subtotal - totalDiscount + otherCharges);
        const returnCredit = returnCart.reduce((s, i) => s + i.qty * i.price, 0);
        const grandTotal = Math.max(0, saleGrandTotal - returnCredit);
        const refundDue = Math.max(0, returnCredit - saleGrandTotal);
        return {
            subtotal: +subtotal.toFixed(2),
            orderDiscount: +totalDiscount.toFixed(2),
            otherCharges: +otherCharges.toFixed(2),
            saleGrandTotal: +saleGrandTotal.toFixed(2),
            returnCredit: +returnCredit.toFixed(2),
            grandTotal: +grandTotal.toFixed(2),
            refundDue: +refundDue.toFixed(2),
            itemCount: cart.reduce((s, i) => s + i.qty, 0) + returnCart.reduce((s, i) => s + i.qty, 0),
        };
    }, [cart, returnCart, discountMode, orderDiscountPercent, orderDiscountAmount, otherChargeAmount]);

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

    const normalizePhoneDigits = (p) => (p || '').replace(/[\s\-()]/g, '');

    const autoMatchPhone = (rawPhone, exactOnly = false) => {
        const digits = normalizePhoneDigits(rawPhone);
        if (!digits || (!exactOnly && digits.length < 7)) return null;
        const found = customers.find(
            (c) => c.primaryContact?.phone && normalizePhoneDigits(c.primaryContact.phone) === digits
        );
        if (found) {
            setCustomerId(found._id);
            setCustomerSearch('');
            setPhoneSearch('');
            setCustomerPhone(found.primaryContact?.phone || rawPhone);
            return found;
        }
        return null;
    };

    const handleCheckout = async (saveAsDraft = false, paymentInfo = null) => {
        let finalCustomerId = customerId;
        const enteredPhone = customerPhone.trim();

        // When opening Checkout Modal, validate prerequisites before auto-creating a customer
        if (!saveAsDraft && paymentInfo === null) {
            if (!sourceWarehouseId) { toast.error('Select a warehouse'); return; }
            if (cart.length === 0) { toast.error('Cart is empty'); return; }
            if (!activeSession) { toast.error('You must open the cash register first'); setIsSessionModalOpen(true); return; }

            setCalculatorCashReceived(totals.grandTotal.toString());
            setCalculatorChangeReturned(0);
            setIsCalculatorModalOpen(true);
            return;
        }

        // Auto-add or update customer from POS Terminal checkout details
        const enteredName = customerSearch.trim();
        const normalizePhone = (p) => (p || '').replace(/[\s\-()]/g, '');
        const normalizedEnteredPhone = normalizePhone(enteredPhone);

        if (finalCustomerId && enteredPhone) {
            const currentCust = customers.find((c) => c._id === finalCustomerId);
            const currentPhone = normalizePhone(currentCust?.primaryContact?.phone);
            if (currentCust && normalizedEnteredPhone && normalizedEnteredPhone !== currentPhone) {
                try {
                    await updateCustomer.mutateAsync({
                        id: finalCustomerId,
                        data: {
                            primaryContact: {
                                ...currentCust.primaryContact,
                                name: currentCust.primaryContact?.name || currentCust.displayName,
                                phone: enteredPhone,
                            },
                        },
                    });
                } catch (err) {
                    console.error('Auto-update customer phone error:', err);
                }
            }
        } else if (!finalCustomerId && (enteredName || enteredPhone)) {
            const matchedByPhone = normalizedEnteredPhone
                ? customers.find(
                      (c) =>
                          c.primaryContact?.phone &&
                          normalizePhone(c.primaryContact.phone) === normalizedEnteredPhone
                  )
                : null;

            const matchedByName = !matchedByPhone && enteredName
                ? customers.find(
                      (c) => c.displayName?.trim().toLowerCase() === enteredName.toLowerCase()
                  )
                : null;

            const matchedCustomer = matchedByPhone || matchedByName;

            if (matchedCustomer) {
                finalCustomerId = matchedCustomer._id;
                const updatePayload = {};
                const existingPhone = normalizePhone(matchedCustomer.primaryContact?.phone);
                if (normalizedEnteredPhone && normalizedEnteredPhone !== existingPhone) {
                    updatePayload.primaryContact = {
                        ...matchedCustomer.primaryContact,
                        name: enteredName || matchedCustomer.primaryContact?.name || matchedCustomer.displayName,
                        phone: enteredPhone,
                    };
                }
                if (
                    enteredName &&
                    matchedCustomer.displayName?.startsWith('Customer (') &&
                    enteredName !== matchedCustomer.displayName
                ) {
                    updatePayload.displayName = enteredName;
                    updatePayload.primaryContact = {
                        ...matchedCustomer.primaryContact,
                        ...(updatePayload.primaryContact || {}),
                        name: enteredName,
                    };
                }
                if (Object.keys(updatePayload).length > 0) {
                    try {
                        await updateCustomer.mutateAsync({
                            id: matchedCustomer._id,
                            data: updatePayload,
                        });
                    } catch (err) {
                        console.error('Auto-update matched customer error:', err);
                    }
                }
            } else {
                try {
                    const autoName = enteredName || `Customer (${enteredPhone})`;
                    const newCust = await createCustomer.mutateAsync({
                        displayName: autoName,
                        primaryContact: {
                            name: autoName,
                            phone: enteredPhone || undefined,
                        },
                        warehouseId: sourceWarehouseId || undefined,
                        customerType: 'individual',
                        status: 'active',
                    });
                    finalCustomerId = newCust.data._id;
                } catch (err) {
                    console.error('Auto-create customer error:', err);
                    toast.error(err.response?.data?.message || err.message || 'Failed to auto-create customer');
                    return;
                }
            }
        }

        if (!finalCustomerId) { toast.error('Select or type a customer'); return; }
        if (!sourceWarehouseId) { toast.error('Select a warehouse'); return; }
        if (cart.length === 0) { toast.error('Cart is empty'); return; }
        if (!activeSession) { toast.error('You must open the cash register first'); setIsSessionModalOpen(true); return; }

        const isCash = !paymentInfo || paymentInfo.method === 'cash';
        const cashAmt = isCash ? (paymentInfo?.cashReceived || totals.grandTotal) : totals.grandTotal;
        const changeAmt = isCash ? (paymentInfo?.changeReturned || 0) : 0;

        const appliedExchangeCredit = Math.min(totals.saleGrandTotal, totals.returnCredit);
        const combinedDiscount = +(totals.orderDiscount + appliedExchangeCredit).toFixed(2);

        const payload = {
            customerId: finalCustomerId,
            sourceWarehouseId,
            source: 'pos',
            items: cart.map((i) => ({
                productId: i.productId,
                orderedQuantity: i.qty,
                unitPrice: i.price,
                discountPercent: 0,
            })),
            orderDiscount: combinedDiscount > 0
                ? { type: 'fixed', value: combinedDiscount }
                : undefined,
            otherCharges: totals.otherCharges > 0 ? totals.otherCharges : undefined,
            otherChargeLabel: totals.otherCharges > 0 ? (otherChargeLabel.trim() || 'Other / Transport') : undefined,
            status: saveAsDraft ? 'draft' : 'approved',
            paymentMethod: saveAsDraft ? undefined : (paymentInfo?.method || 'cash'),
            cashReceived: saveAsDraft ? undefined : cashAmt,
            changeReturned: saveAsDraft ? undefined : changeAmt,
            transactionReference: saveAsDraft ? undefined : paymentInfo?.transactionReference,
            bankName: saveAsDraft ? undefined : paymentInfo?.bankName,
            chequeNumber: saveAsDraft ? undefined : paymentInfo?.chequeNumber,
            chequeDate: saveAsDraft ? undefined : paymentInfo?.chequeDate,
            bankAccountId: saveAsDraft ? undefined : paymentInfo?.bankAccountId,
        };

        try {
            // If this is an Exchange (Return + Sale), restock returned items to selected warehouse first
            if (!saveAsDraft && returnCart.length > 0) {
                await api.post('/returns/pos-return', {
                    warehouseId: sourceWarehouseId,
                    customerId: finalCustomerId,
                    invoiceId: returnInvoiceMeta?.invoiceId || undefined,
                    invoiceNumber: returnInvoiceMeta?.invoiceNumber || undefined,
                    isExchange: true,
                    items: returnCart.map((i) => ({
                        productId: i.productId,
                        quantity: i.qty,
                        unitPrice: i.price,
                    })),
                });
                queryClient.invalidateQueries({ queryKey: ['stock'] });
            }

            const result = await createOrder.mutateAsync(payload);
            if (saveAsDraft) {
                toast.success('Order saved as draft');
                navigate(`/sales-orders/${result.data._id}`);
            } else {
                let fetchedInvoiceId = result.invoiceId || result.data?.invoiceId || null;
                if (!fetchedInvoiceId) {
                    try {
                        const invoicesRes = await api.get('/invoices', { params: { salesOrderId: result.data._id } });
                        if (invoicesRes.data?.data?.length > 0) {
                            fetchedInvoiceId = invoicesRes.data.data[0]._id;
                        }
                    } catch (err) {
                        console.error('Could not fetch invoice as fallback', err);
                    }
                }

                const deliveryMode = paymentInfo?.billDelivery || billDelivery || 'print';
                const targetPhone = (enteredPhone || selectedCustomer?.primaryContact?.phone || '').trim();
                const billUrl = fetchedInvoiceId ? `${window.location.origin}/bill/${fetchedInvoiceId}` : '';

                if ((deliveryMode === 'sms' || deliveryMode === 'print_sms') && targetPhone) {
                    const smsBody = `Thank you for shopping with JSS Studio! Total: ${fmt(totals.grandTotal)}${billUrl ? ` | View bill: ${billUrl}` : ''}`;
                    const smsLink = document.createElement('a');
                    smsLink.href = `sms:${targetPhone.replace(/\s+/g, '')}?body=${encodeURIComponent(smsBody)}`;
                    smsLink.style.display = 'none';
                    document.body.appendChild(smsLink);
                    smsLink.click();
                    document.body.removeChild(smsLink);
                    toast.success(`Sale complete! SMS bill opened for ${targetPhone}.`);
                } else {
                    toast.success('Sale complete! Invoice generated.');
                }

                setCart([]);
                setReturnCart([]);
                setReturnInvoiceMeta(null);
                setInvoiceLookupQuery('');
                setCustomerId('');
                setCustomerSearch('');
                setCustomerPhone('');
                setPhoneSearch('');
                setOrderDiscountPercent('');
                setOrderDiscountAmount('');
                setOtherChargeLabel('Other / Transport');
                setOtherChargeAmount('');
                setPosTransactionRef('');
                setPosBankName('');
                setPosChequeNumber('');
                setPosBankAccountId('');

                // Navigate to receipt print page for 'print' or 'print_sms'
                if (fetchedInvoiceId && (deliveryMode === 'print' || deliveryMode === 'print_sms')) {
                    navigate(`/receipt/${fetchedInvoiceId}`);
                }
            }
        } catch (err) {
            console.error('Checkout failed:', err);
        }
    };

    const activeWarehouseName = warehouses.find((w) => w._id === sourceWarehouseId)?.name || 'Selected Branch';
    const isReturnMode = posMode === 'return';

    return (
        <div className={`h-screen flex flex-col -m-4 md:-m-6 ${isReturnMode ? 'bg-rose-50/30 font-poppins' : 'bg-gray-50'}`}>
            {/* Top bar — uniform standardized controls + Sale / Return Mode Switcher */}
            <div className={`border-b px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xs ${isReturnMode ? 'bg-rose-50/70 border-rose-200' : 'bg-white border-gray-200'}`}>
                <div className="flex items-center flex-wrap gap-2.5">
                    <Button variant="outline" size="sm" className="h-9 px-3 text-xs font-semibold bg-white" onClick={() => navigate('/sales-orders')}>
                        <ArrowLeft size={14} className="mr-1.5" /> Back
                    </Button>

                    {/* Sale / Return Mode Switcher */}
                    <div className="inline-flex h-9 p-0.5 bg-white border border-gray-200 rounded-lg shadow-xs">
                        <button
                            type="button"
                            onClick={() => setPosMode('sale')}
                            className={`flex items-center gap-1.5 px-3 rounded-md text-xs font-semibold transition-all ${
                                !isReturnMode
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            <ShoppingCart size={13} /> Sale
                        </button>
                        <button
                            type="button"
                            onClick={() => setPosMode('return')}
                            className={`flex items-center gap-1.5 px-3 rounded-md text-xs font-semibold transition-all ${
                                isReturnMode
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'text-gray-600 hover:text-rose-700'
                            }`}
                        >
                            <RotateCcw size={13} /> Return Mode
                            {returnCart.length > 0 && (
                                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${isReturnMode ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'}`}>
                                    {returnCart.reduce((s, i) => s + i.qty, 0)}
                                </span>
                            )}
                        </button>
                    </div>

                    {/* Standardized Branch / Warehouse Selector */}
                    <div className={`flex items-center gap-2 h-9 px-3 border rounded-lg ${isReturnMode ? 'bg-white border-rose-200' : 'bg-gray-50 border-gray-200'}`}>
                        <Building2 size={14} className={isReturnMode ? 'text-rose-600 shrink-0' : 'text-indigo-600 shrink-0'} />
                        <select
                            aria-label="Select branch or warehouse"
                            value={sourceWarehouseId}
                            onChange={(e) => { setSourceWarehouseId(e.target.value); setCart([]); setReturnCart([]); }}
                            className="bg-transparent text-xs font-semibold text-gray-800 focus:outline-none cursor-pointer max-w-[180px]"
                        >
                            <option value="">Select Branch</option>
                            {warehouses.map((w) => (
                                <option key={w._id} value={w._id}>{w.name}</option>
                            ))}
                        </select>
                    </div>

                    {selectedCustomer && (
                        <div className="hidden xl:flex items-center gap-2 px-3 h-9 rounded-lg bg-indigo-50/70 border border-indigo-100 text-xs">
                            <span className="font-semibold text-indigo-900">{selectedCustomer.displayName}</span>
                            <span className="text-indigo-300">|</span>
                            <span className={(selectedCustomer.creditStatus?.currentBalance || 0) > 0 ? 'font-bold text-amber-700' : 'text-emerald-700 font-medium'}>
                                Debt: {fmt(selectedCustomer.creditStatus?.currentBalance || 0)}
                            </span>
                            {selectedCustomer.creditStatus?.onCreditHold && (
                                <Badge variant="danger">Credit Hold</Badge>
                            )}
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2.5">
                    {activeSession ? (
                        <Button variant="outline" size="sm" className="h-9 px-3 text-xs font-semibold border-red-200 text-red-600 hover:bg-red-50" onClick={() => setIsCloseRegisterModalOpen(true)}>
                            Close Register
                        </Button>
                    ) : (
                        <Button variant="primary" size="sm" className="h-9 px-3 text-xs font-semibold" onClick={() => setIsSessionModalOpen(true)}>
                            Open Register
                        </Button>
                    )}
                    <div className="hidden md:flex items-center gap-1.5 pl-2 border-l border-gray-200 font-bold text-sm text-gray-900">
                        <ShoppingCart size={17} className="text-indigo-600" /> POS Terminal
                    </div>
                </div>
            </div>

            {/* Shift-End Register Close Reminder inside POS Terminal */}
            {activeSession && (
                <div className="px-4 pt-2 bg-gray-50">
                    <RegisterCloseReminderBanner
                        session={activeSession}
                        onCloseRegister={() => setIsCloseRegisterModalOpen(true)}
                        compact
                    />
                </div>
            )}

            {/* Main 2-column layout */}
            <div className="flex-1 flex overflow-hidden relative">
                {/* Backdrop for mobile cart drawer */}
                {showCartOnMobile && (
                    <div 
                        className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-40 transition-opacity duration-300 lg:hidden"
                        onClick={() => setShowCartOnMobile(false)}
                    />
                )}

                {/* Left: Product catalog & Return Invoice Lookup */}
                <div className={`flex-1 flex flex-col p-4 overflow-hidden ${isReturnMode ? 'bg-rose-50/35' : 'bg-gray-50'}`}>
                    {isReturnMode && (
                        <div className="mb-3 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-rose-800 flex items-center gap-1.5">
                                <RotateCcw size={14} className="text-rose-600" />
                                Return Mode — Search by Product Name, SKU / ID, or Invoice / Bill Number
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-rose-200 text-rose-700 font-semibold text-[11px]">
                                Restocking to: {activeWarehouseName}
                            </span>
                        </div>
                    )}

                    {/* Multi-Field Search */}
                    <div className="flex gap-2 mb-3">
                        <div className="relative flex-1">
                            <Search size={16} className={`absolute left-3 top-1/2 -translate-y-1/2 ${isReturnMode ? 'text-rose-400' : 'text-gray-400'}`} />
                            <input
                                type="text"
                                placeholder={
                                    isReturnMode
                                        ? 'Search by Product Name, SKU / ID, or Invoice / Bill No. (e.g. INV-...)...'
                                        : 'Search products by name, SKU, or barcode...'
                                }
                                className={`w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm bg-white outline-none transition-colors ${
                                    isReturnMode
                                        ? 'border-rose-200 focus:ring-2 focus:ring-rose-200 focus:border-rose-400'
                                        : 'border-gray-200 focus:ring-2 focus:ring-primary-500'
                                }`}
                                value={searchQuery}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setSearchQuery(val);
                                    if (isReturnMode) {
                                        setInvoiceLookupQuery(val.trim().length >= 2 ? val.trim() : '');
                                    }
                                }}
                                onKeyDown={(e) => {
                                    if (isReturnMode && e.key === 'Enter' && searchQuery.trim()) {
                                        e.preventDefault();
                                        setInvoiceLookupQuery(searchQuery.trim());
                                    }
                                }}
                            />
                        </div>
                        {isReturnMode ? (
                            <Button
                                type="button"
                                variant="outline"
                                className="h-[42px] px-3.5 border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold shrink-0 bg-white"
                                onClick={() => setInvoiceLookupQuery(searchQuery.trim())}
                                disabled={searchQuery.trim().length < 2}
                            >
                                <Receipt size={15} className="mr-1.5" /> Find Bill
                            </Button>
                        ) : (
                            <div className="flex border border-gray-200 rounded-lg p-0.5 shrink-0 bg-white">
                                <div
                                    className="p-2 rounded-md bg-primary-500 text-white shadow-sm"
                                    title="Grid View"
                                >
                                    <LayoutGrid size={16} />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Invoice / Bill Number Return Lookup Results */}
                    {isReturnMode && invoiceLookupQuery && (
                        <PosInvoiceReturnPanel
                            invoices={matchedReturnInvoices}
                            isLoading={isSearchingInvoices}
                            searchQuery={invoiceLookupQuery}
                            onAddReturnItem={addToReturnCart}
                            onReturnAllFromInvoice={handleReturnAllFromInvoice}
                            onClose={() => setInvoiceLookupQuery('')}
                        />
                    )}

                    {/* Category tabs */}
                    <div className="flex gap-1 mb-3 overflow-x-auto pb-1 no-scrollbar">
                        <button onClick={() => setActiveCategory('all')}
                            className={`px-3 py-1.5 rounded-lg text-sm whitespace-nowrap ${activeCategory === 'all' ? 'bg-primary-600 text-white' : 'bg-white border hover:bg-gray-100'
                                }`}>
                            All
                        </button>
                        {categories.map((c) => (
                            <button key={c._id} onClick={() => setActiveCategory(c._id)}
                                className={`px-3 py-1.5 rounded-lg text-sm whitespace-nowrap ${activeCategory === c._id ? 'bg-primary-600 text-white' : 'bg-white border hover:bg-gray-100'
                                    }`}>
                                {c.name}
                            </button>
                        ))}
                    </div>

                    {/* Product Catalog */}
                    <div className="flex-1 overflow-y-auto">
                        {filteredProducts.length === 0 ? (
                            <div className="text-center py-16 text-gray-500">
                                <Package size={32} className="mx-auto mb-2 text-gray-300" />
                                <p>No products found</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                                {filteredProducts.map((p) => {
                                    const stock = stockMap.get(p._id);
                                    const available = stock ? Math.max(0, stock.onHand - stock.reserved) : 0;
                                    const inCart = isReturnMode
                                        ? (returnCart.find((i) => i.productId === p._id)?.qty || 0)
                                        : (cart.find((i) => i.productId === p._id)?.qty || 0);
                                    const outOfStock = !isReturnMode && available <= 0;

                                    return (
                                        <button
                                            key={p._id}
                                            onClick={() =>
                                                isReturnMode
                                                    ? addToReturnCart({
                                                        productId: p._id,
                                                        name: p.name,
                                                        code: p.productCode,
                                                        price: p.basePrice,
                                                        qty: 1,
                                                    })
                                                    : addToCart(p)
                                            }
                                            disabled={outOfStock}
                                            className={`relative text-left bg-white border rounded-xl p-3 flex flex-col justify-between transition-all min-h-[104px] ${outOfStock
                                                ? 'opacity-50 cursor-not-allowed'
                                                : isReturnMode
                                                    ? 'hover:shadow-md active:scale-95 hover:border-rose-300 border-rose-100'
                                                    : 'hover:shadow-md active:scale-95 hover:border-primary-300 border-gray-200'
                                                } ${inCart > 0
                                                    ? isReturnMode
                                                        ? 'border-rose-500 bg-rose-50/40 ring-1 ring-rose-400'
                                                        : 'border-primary-500 bg-primary-50/50 ring-1 ring-primary-500'
                                                    : ''
                                                }`}>
                                            <div>
                                                <p className="text-[13px] font-semibold text-gray-900 line-clamp-2 mb-0.5 leading-snug">{p.name}</p>
                                                <p className="text-[11px] text-gray-500 font-mono">{p.productCode}</p>
                                            </div>
                                            <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-100">
                                                <p className={`text-xs font-bold tabular-nums ${isReturnMode ? 'text-rose-700' : 'text-primary-600'}`}>
                                                    {fmt(p.basePrice)}
                                                </p>
                                                <span className={`text-[11px] font-semibold ${
                                                    isReturnMode
                                                        ? 'text-rose-600'
                                                        : available <= 0 ? 'text-red-500' : available <= 5 ? 'text-amber-600' : 'text-emerald-600'
                                                }`}>
                                                    {isReturnMode ? `Stock: ${available}` : (available <= 0 ? 'Out' : `${available} Left`)}
                                                </span>
                                            </div>
                                            {inCart > 0 && (
                                                <div className="absolute top-1.5 right-1.5">
                                                    <span className={`${isReturnMode ? 'bg-rose-600' : 'bg-primary-600'} text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow-sm`}>
                                                        {inCart}
                                                    </span>
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right: Cart (Fixed width on desktop, sliding drawer on mobile/tablet when active) */}
                <div className={`
                    fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] shadow-2xl flex flex-col bg-white border-l h-full transition-transform duration-300 ease-in-out
                    lg:static lg:w-96 lg:translate-x-0 lg:shadow-none lg:flex
                    ${showCartOnMobile ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}
                `}>
                    <div className="p-4 border-b flex items-center justify-between bg-white sticky top-0 z-10">
                        <div className="flex items-center gap-2">
                            <button onClick={() => setShowCartOnMobile(false)} className="p-2 -ml-2 text-gray-400 lg:hidden" aria-label="Close cart">
                                <ArrowLeft size={20} />
                            </button>
                            <h2 className="font-bold flex items-center gap-2">
                                <ShoppingCart size={18} /> Cart
                                {totals.itemCount > 0 && <Badge>{totals.itemCount}</Badge>}
                            </h2>
                        </div>
                        {(cart.length > 0 || returnCart.length > 0) && (
                            <button onClick={clearCart} className="text-xs text-red-600 font-semibold hover:underline">Clear all</button>
                        )}
                    </div>

                    <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-gray-50/40">
                        {cart.length === 0 && returnCart.length === 0 ? (
                            <div className="text-center text-gray-500 py-14">
                                <ShoppingCart size={36} className="mx-auto mb-2.5 text-gray-300" />
                                <p className="text-sm font-medium text-gray-600">Cart is empty</p>
                                <p className="text-xs text-gray-400 mt-1">
                                    {isReturnMode ? 'Search an invoice or click a product to return' : 'Click products on the left to add them'}
                                </p>
                                <button onClick={() => setShowCartOnMobile(false)} className="mt-4 text-primary-600 text-sm font-bold lg:hidden">Browse Products</button>
                            </div>
                        ) : (
                            <>
                                {/* Return Items Section (Refined Rose/Red Accents + Poppins) */}
                                {returnCart.length > 0 && (
                                    <div className="space-y-2 font-poppins">
                                        <div className="flex items-center justify-between px-1">
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1">
                                                <RotateCcw size={12} /> Return Items ({returnCart.reduce((s, i) => s + i.qty, 0)})
                                            </span>
                                            <span className="text-[11px] font-semibold text-rose-600">
                                                → {activeWarehouseName}
                                            </span>
                                        </div>
                                        {returnCart.map((item) => (
                                            <div key={`ret-${item.productId}`} className="border border-rose-200 rounded-xl p-3 bg-rose-50/40 shadow-xs">
                                                <div className="flex items-start justify-between gap-2 mb-2">
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-semibold text-gray-900 break-words leading-snug">{item.name}</p>
                                                        <p className="text-[11px] text-rose-700 font-medium mt-0.5 tabular-nums">
                                                            {fmt(item.price)}
                                                            {item.invoiceNumber && <span className="ml-1.5 text-gray-500">· Bill {item.invoiceNumber}</span>}
                                                        </p>
                                                    </div>
                                                    <button
                                                        onClick={() => removeFromReturnCart(item.productId)}
                                                        className="p-1.5 text-rose-400 hover:text-rose-700 hover:bg-rose-100 rounded-lg transition-colors shrink-0"
                                                        title="Remove return item"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                                <div className="flex items-center justify-between gap-3 pt-2 border-t border-rose-200/60">
                                                    <div className="flex items-center gap-1 bg-white border border-rose-200 rounded-lg p-0.5">
                                                        <button
                                                            onClick={() => updateReturnQty(item.productId, -1)}
                                                            className="w-7 h-7 flex items-center justify-center hover:bg-rose-50 text-rose-700 rounded-md transition-colors"
                                                        >
                                                            <Minus size={13} />
                                                        </button>
                                                        <span className="w-9 text-center text-sm font-bold text-gray-900 tabular-nums">{item.qty}</span>
                                                        <button
                                                            onClick={() => updateReturnQty(item.productId, 1)}
                                                            className="w-7 h-7 flex items-center justify-center hover:bg-rose-50 text-rose-700 rounded-md transition-colors"
                                                        >
                                                            <Plus size={13} />
                                                        </button>
                                                    </div>
                                                    <p className="text-sm font-bold text-rose-700 tabular-nums">
                                                        − {fmt(item.qty * item.price)}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Sale Items Section */}
                                {cart.length > 0 && (
                                    <div className="space-y-2">
                                        {returnCart.length > 0 && (
                                            <span className="block px-1 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                                                New Sale / Exchange Items ({cart.reduce((s, i) => s + i.qty, 0)})
                                            </span>
                                        )}
                                        {cart.map((item) => (
                                            <div key={item.productId} className="border border-gray-200 rounded-xl p-3.5 bg-white shadow-xs hover:border-indigo-200 transition-colors">
                                                <div className="flex items-start justify-between gap-2 mb-2.5">
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-bold text-gray-900 break-words leading-snug">{item.name}</p>
                                                        <p className="text-xs text-gray-500 font-medium mt-0.5 tabular-nums">
                                                            {fmt(item.price)}{item.unitOfMeasure ? ` / ${item.unitOfMeasure}` : ''}
                                                        </p>
                                                    </div>
                                                    <button onClick={() => removeFromCart(item.productId)}
                                                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                                                        title="Remove item">
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                                <div className="flex items-center justify-between gap-3 pt-2 border-t border-gray-100">
                                                    <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-lg p-0.5">
                                                        <button onClick={() => updateQty(item.productId, -1)}
                                                            className="w-8 h-8 flex items-center justify-center hover:bg-white text-gray-700 rounded-md transition-colors">
                                                            <Minus size={14} />
                                                        </button>
                                                        <input type="number" value={item.qty} min="1" max={item.available}
                                                            onChange={(e) => setQty(item.productId, e.target.value)}
                                                            className="w-11 text-center text-sm font-bold text-gray-900 bg-transparent border-0 focus:ring-0 p-0 tabular-nums" />
                                                        <button onClick={() => updateQty(item.productId, 1)}
                                                            className="w-8 h-8 flex items-center justify-center hover:bg-white text-gray-700 rounded-md transition-colors">
                                                            <Plus size={14} />
                                                        </button>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-base font-extrabold text-indigo-700 tabular-nums">{fmt(item.qty * item.price)}</p>
                                                        <span className="inline-block text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full mt-0.5">
                                                            {item.available} in stock
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {/* Summary */}
                    <div className="border-t border-gray-200 p-4 space-y-3 bg-white sticky bottom-0 shadow-[0_-4px_12px_rgba(0,0,0,0.03)]">
                        <div className="space-y-2.5">
                            <div className="flex justify-between text-sm text-gray-600 font-medium">
                                <span>Subtotal</span>
                                <span className="font-semibold text-gray-900 tabular-nums">{fmt(totals.subtotal)}</span>
                            </div>

                            {/* Cart Discount with % vs Fixed LKR Toggle */}
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-gray-600">Discount</span>
                                    <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5">
                                        <button
                                            type="button"
                                            onClick={() => { setDiscountMode('percent'); setOrderDiscountAmount(''); }}
                                            className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition-all ${
                                                discountMode === 'percent'
                                                    ? 'bg-indigo-600 text-white shadow-xs'
                                                    : 'text-gray-600 hover:text-gray-900'
                                            }`}
                                        >
                                            <Percent size={11} /> %
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => { setDiscountMode('fixed'); setOrderDiscountPercent(''); }}
                                            className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all ${
                                                discountMode === 'fixed'
                                                    ? 'bg-indigo-600 text-white shadow-xs'
                                                    : 'text-gray-600 hover:text-gray-900'
                                            }`}
                                        >
                                            LKR
                                        </button>
                                    </div>
                                </div>
                                <div className="flex items-center bg-gray-50 border border-gray-200 rounded-lg px-3 h-9 focus-within:border-indigo-500 focus-within:bg-white transition-colors">
                                    <span className="text-xs font-bold text-gray-500 mr-2">
                                        {discountMode === 'percent' ? 'Discount %' : 'Fixed LKR'}
                                    </span>
                                    {discountMode === 'percent' ? (
                                        <input
                                            type="number"
                                            min="0"
                                            max="100"
                                            step="0.01"
                                            placeholder="0"
                                            value={orderDiscountPercent}
                                            onChange={(e) => setOrderDiscountPercent(e.target.value)}
                                            className="flex-1 text-right font-bold text-sm text-gray-900 focus:outline-none bg-transparent border-0 p-0 tabular-nums"
                                        />
                                    ) : (
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            placeholder="0.00"
                                            value={orderDiscountAmount}
                                            onChange={(e) => setOrderDiscountAmount(e.target.value)}
                                            className="flex-1 text-right font-bold text-sm text-gray-900 focus:outline-none bg-transparent border-0 p-0 tabular-nums"
                                        />
                                    )}
                                </div>
                            </div>
                            {totals.orderDiscount > 0 && (
                                <div className="flex justify-between text-xs font-bold text-red-600 bg-red-50 px-2.5 py-1.5 rounded-lg">
                                    <span>
                                        Discount Applied {discountMode === 'percent' ? `(${orderDiscountPercent}%)` : '(Fixed)'}
                                    </span>
                                    <span className="tabular-nums">− {fmt(totals.orderDiscount)}</span>
                                </div>
                            )}

                            <div className="grid grid-cols-12 gap-2">
                                <div className="col-span-7 flex items-center bg-gray-50 border border-gray-200 rounded-lg px-2.5 h-9">
                                    <input
                                        type="text"
                                        placeholder="Other / Transport"
                                        value={otherChargeLabel}
                                        onChange={(e) => setOtherChargeLabel(e.target.value)}
                                        className="w-full text-xs font-semibold text-gray-700 focus:outline-none bg-transparent border-0 p-0"
                                    />
                                </div>
                                <div className="col-span-5 flex justify-between items-center bg-gray-50 border border-gray-200 rounded-lg px-2.5 h-9">
                                    <span className="text-[11px] text-gray-500 font-bold">LKR</span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="0"
                                        value={otherChargeAmount}
                                        onChange={(e) => setOtherChargeAmount(e.target.value)}
                                        className="w-16 text-right font-bold focus:outline-none text-xs bg-transparent border-0 p-0 tabular-nums"
                                    />
                                </div>
                            </div>
                            {totals.otherCharges > 0 && (
                                <div className="flex justify-between text-xs font-semibold text-gray-700">
                                    <span>{otherChargeLabel.trim() || 'Other / Transport'}</span>
                                    <span className="tabular-nums">+{fmt(totals.otherCharges)}</span>
                                </div>
                            )}

                        </div>

                        {totals.returnCredit > 0 && (
                            <div className="flex justify-between items-center text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200/80 px-2.5 py-1.5 rounded-lg">
                                <span>Return Credit</span>
                                <span className="tabular-nums">− {fmt(totals.returnCredit)}</span>
                            </div>
                        )}

                        <div className="flex items-baseline justify-between pt-3 border-t border-gray-200">
                            <span className="text-sm font-bold text-gray-900">
                                {totals.refundDue > 0 && cart.length === 0
                                    ? 'Return Refund'
                                    : totals.returnCredit > 0
                                        ? 'Net Payable'
                                        : 'Grand Total'}
                            </span>
                            <span className={`text-xl font-black leading-none tabular-nums ${totals.refundDue > 0 && cart.length === 0 ? 'text-rose-600' : 'text-indigo-700'}`}>
                                {totals.refundDue > 0 && cart.length === 0 ? fmt(totals.refundDue) : fmt(totals.grandTotal)}
                            </span>
                        </div>
                        {totals.refundDue > 0 && cart.length > 0 && (
                            <p className="text-xs font-semibold text-emerald-700 text-right tabular-nums">
                                Balance Refund to Customer: {fmt(totals.refundDue)}
                            </p>
                        )}

                        {cart.length === 0 && returnCart.length > 0 ? (
                            <Button
                                variant="primary"
                                className="w-full h-10 text-xs font-semibold bg-rose-600 hover:bg-rose-700"
                                onClick={handleProcessReturnOnly}
                                loading={isProcessingReturn}
                            >
                                <RotateCcw size={14} className="mr-1.5" /> Process Return &amp; Restock
                            </Button>
                        ) : (
                            <div className="grid grid-cols-2 gap-2 pt-1">
                                <Button variant="outline" className="h-10 text-xs font-semibold" onClick={() => handleCheckout(true)}
                                    disabled={cart.length === 0} loading={createOrder.isPending}>
                                    <Save size={14} className="mr-1.5" /> Draft
                                </Button>
                                <Button variant="primary" className="h-10 text-xs font-semibold" onClick={() => handleCheckout(false)}
                                    disabled={cart.length === 0} loading={createOrder.isPending}>
                                    <CreditCard size={14} className="mr-1.5" />
                                    {returnCart.length > 0 ? 'Exchange & Pay' : 'Checkout'}
                                </Button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Mobile Cart Toggle Button */}
                {!showCartOnMobile && (
                    <button
                        onClick={() => setShowCartOnMobile(true)}
                        className="lg:hidden fixed bottom-6 right-6 w-14 h-14 bg-primary-600 text-white rounded-full shadow-2xl flex items-center justify-center z-40 active:scale-95 hover:scale-105 active:scale-90 transition-all duration-200"
                    >
                        <div className="relative">
                            <ShoppingCart size={24} />
                            {totals.itemCount > 0 && (
                                <span className="absolute -top-3 -right-3 bg-red-500 text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center border-2 border-white animate-pulse">
                                    {totals.itemCount}
                                </span>
                            )}
                        </div>
                    </button>
                )}
            </div>

            <PosSessionModal isOpen={isSessionModalOpen} onClose={() => setIsSessionModalOpen(false)} />
            <CloseRegisterModal isOpen={isCloseRegisterModalOpen} onClose={() => setIsCloseRegisterModalOpen(false)} session={activeSession} />

            <Modal
                isOpen={isCalculatorModalOpen}
                onClose={() => setIsCalculatorModalOpen(false)}
                title="POS Payment & Checkout"
                size="md"
            >
                <div className="p-6 space-y-5">
                    {/* Grand Total Display */}
                    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-4 border border-blue-100 flex justify-between items-center">
                        <div>
                            <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">Total Payable</p>
                            <p className="text-2xl font-bold text-indigo-950 mt-0.5">{fmt(totals.grandTotal)}</p>
                        </div>
                        <div className="bg-indigo-600 text-white rounded-xl p-2.5 shadow-sm shadow-indigo-200">
                            <CreditCard size={24} />
                        </div>
                    </div>

                    {/* Customer Details — Phone No. FIRST with Auto-Lookup & Previous Debt */}
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-3">
                        <div className="flex items-center justify-between">
                            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                                Customer Details <span className="text-red-500">*</span>
                            </label>
                            {selectedCustomer ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2.5 text-xs font-semibold text-indigo-700 border-indigo-200 hover:bg-indigo-50"
                                    onClick={() => {
                                        setEditCustomerForm({
                                            displayName: selectedCustomer.displayName || '',
                                            phone: selectedCustomer.primaryContact?.phone || customerPhone || '',
                                        });
                                        setIsEditCustomerModalOpen(true);
                                    }}
                                    title="Edit selected customer details"
                                >
                                    <Pencil size={12} className="mr-1" /> Edit
                                </Button>
                            ) : (
                                <span className="text-[11px] font-medium text-indigo-600">
                                    Auto-saved on checkout
                                </span>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* 1. Phone No. FIRST */}
                            <div className="relative">
                                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                                    Phone No. <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                    <Phone size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="tel"
                                        required
                                        placeholder="Enter phone to auto-lookup..."
                                        className="w-full pl-8 pr-7 py-2 border rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500 outline-none border-gray-300"
                                        value={customerPhone}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setCustomerPhone(val);
                                            if (customerId) {
                                                // If phone is cleared or edited, allow re-matching
                                                setCustomerId('');
                                            }
                                            setPhoneSearch(val);
                                            autoMatchPhone(val);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                const match = autoMatchPhone(customerPhone, true);
                                                if (!match && phoneSuggestions.length === 1) {
                                                    const c = phoneSuggestions[0];
                                                    setCustomerId(c._id);
                                                    setCustomerSearch('');
                                                    setPhoneSearch('');
                                                    setCustomerPhone(c.primaryContact?.phone || '');
                                                }
                                            }
                                        }}
                                    />
                                    {customerPhone && (
                                        <button
                                            type="button"
                                            onClick={() => { setCustomerId(''); setCustomerSearch(''); setCustomerPhone(''); setPhoneSearch(''); }}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>
                                {phoneSearch && !customerId && phoneSuggestions.length > 0 && (
                                    <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden">
                                        {phoneSuggestions.map((c) => (
                                            <button
                                                type="button"
                                                key={c._id}
                                                className="w-full text-left px-3 py-2 text-xs hover:bg-indigo-50 border-b last:border-0 flex items-center justify-between gap-2"
                                                onClick={() => {
                                                    setCustomerId(c._id);
                                                    setCustomerSearch('');
                                                    setPhoneSearch('');
                                                    setCustomerPhone(c.primaryContact?.phone || '');
                                                }}
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-bold text-gray-800 truncate">{c.displayName}</p>
                                                    <p className="text-[11px] text-gray-500">{c.primaryContact?.phone}</p>
                                                </div>
                                                {(c.creditStatus?.currentBalance || 0) > 0 && (
                                                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded shrink-0">
                                                        Debt: {fmt(c.creditStatus.currentBalance)}
                                                    </span>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* 2. Customer Name SECOND */}
                            <div className="relative">
                                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                                    Customer Name <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder="Customer Name..."
                                    className="w-full px-3 py-2 border rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500 outline-none border-gray-300"
                                    value={customerId ? (selectedCustomer?.displayName || '') : customerSearch}
                                    onChange={(e) => {
                                        setCustomerSearch(e.target.value);
                                        setCustomerId('');
                                    }}
                                />
                                {(customerId || customerSearch) && (
                                    <button
                                        type="button"
                                        onClick={() => { setCustomerId(''); setCustomerSearch(''); setCustomerPhone(''); setPhoneSearch(''); }}
                                        className="absolute right-2 top-[30px] text-gray-400 hover:text-gray-600 p-0.5"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                                {customerSearch && !customerId && customerSuggestions.length > 0 && (
                                    <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden">
                                        {customerSuggestions.map((c) => (
                                            <button
                                                type="button"
                                                key={c._id}
                                                className="w-full text-left px-3 py-2 text-xs hover:bg-indigo-50 border-b last:border-0 flex items-center justify-between gap-2"
                                                onClick={() => {
                                                    setCustomerId(c._id);
                                                    setCustomerSearch('');
                                                    setPhoneSearch('');
                                                    setCustomerPhone(c.primaryContact?.phone || '');
                                                }}
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-bold text-gray-800 truncate">{c.displayName}</p>
                                                    <p className="text-[11px] text-gray-500">{c.primaryContact?.phone || 'No phone'}</p>
                                                </div>
                                                {(c.creditStatus?.currentBalance || 0) > 0 && (
                                                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded shrink-0">
                                                        Debt: {fmt(c.creditStatus.currentBalance)}
                                                    </span>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Previous Outstanding Debt Banner when existing customer is matched */}
                        {selectedCustomer && (
                            <div
                                className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                                    (selectedCustomer.creditStatus?.currentBalance || 0) > 0
                                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                }`}
                            >
                                <span className="font-semibold">Previous Outstanding Debt</span>
                                <span className="font-extrabold tabular-nums">
                                    {fmt(selectedCustomer.creditStatus?.currentBalance || 0)}
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Payment Method Selector (Cash, Card, Bank Transfer, Cheque, Credit) */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                            Select Payment Method
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            {[
                                { id: 'cash', label: 'Cash', icon: Banknote },
                                { id: 'card', label: 'Card', icon: CreditCard },
                                { id: 'bank_transfer', label: 'Bank Transfer', icon: Landmark },
                                { id: 'cheque', label: 'Cheque', icon: FileText },
                                { id: 'credit', label: 'Credit Payment', icon: Wallet },
                            ].map((m) => {
                                const Icon = m.icon;
                                const active = posPaymentMethod === m.id;
                                return (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => {
                                            setPosPaymentMethod(m.id);
                                            if (m.id === 'cash' || m.id === 'credit') {
                                                setPosBankAccountId('');
                                            }
                                        }}
                                        className={`flex items-center justify-center gap-1.5 h-10 px-2 rounded-xl border text-xs font-semibold transition ${
                                            active
                                                ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-xs'
                                                : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                                        }`}
                                    >
                                        <Icon size={15} className="shrink-0" />
                                        <span className="truncate">{m.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* METHOD 1: CASH (no bank account field) */}
                    {posPaymentMethod === 'cash' && (
                        <div className="space-y-3.5 pt-1">
                            <div className="space-y-1.5">
                                <label className="block text-xs font-medium text-gray-700">Cash Received (LKR)</label>
                                <div className="relative">
                                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-base">Rs.</span>
                                    <input
                                        type="number"
                                        step="any"
                                        autoFocus
                                        placeholder="0.00"
                                        value={calculatorCashReceived}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setCalculatorCashReceived(val);
                                            const parsed = parseFloat(val) || 0;
                                            setCalculatorChangeReturned(Math.max(0, parsed - totals.grandTotal));
                                        }}
                                        className="w-full bg-white border border-gray-300 rounded-xl py-2.5 pl-11 pr-4 text-xl font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition shadow-sm tabular-nums"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <span className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Quick Cash Shortcuts</span>
                                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setCalculatorCashReceived(totals.grandTotal.toString());
                                            setCalculatorChangeReturned(0);
                                        }}
                                        className="py-1.5 px-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-medium rounded-lg transition border border-gray-200 active:scale-95"
                                    >
                                        Exact Cash
                                    </button>
                                    {[1000, 2000, 5000, 10000].map((denom) => (
                                        <button
                                            key={denom}
                                            type="button"
                                            onClick={() => {
                                                setCalculatorCashReceived(denom.toString());
                                                setCalculatorChangeReturned(Math.max(0, denom - totals.grandTotal));
                                            }}
                                            className="py-1.5 px-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-medium rounded-lg transition border border-indigo-100 active:scale-95"
                                        >
                                            {denom.toLocaleString('en-LK')}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="bg-emerald-50 rounded-xl p-3.5 border border-emerald-100 flex justify-between items-center">
                                <div>
                                    <p className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Change to Return</p>
                                    <p className="text-xl font-bold text-emerald-950 mt-0.5 tabular-nums">{fmt(calculatorChangeReturned)}</p>
                                </div>
                                <div className="bg-emerald-500 text-white rounded-lg p-2 shadow-sm shadow-emerald-200">
                                    <CheckCircle size={20} />
                                </div>
                            </div>

                            {calculatorCashReceived && (parseFloat(calculatorCashReceived) || 0) < totals.grandTotal && (
                                <div className="flex items-center gap-2 text-xs font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg p-2.5">
                                    <AlertCircle size={16} />
                                    <span>Cash received is less than total payable!</span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* METHOD 2: CARD (Bank Account selector + optional Terminal Ref) */}
                    {posPaymentMethod === 'card' && (
                        <div className="space-y-3.5 pt-1">
                            <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl flex items-center justify-between text-xs">
                                <span className="text-gray-600">Card Payment Amount:</span>
                                <span className="font-bold text-blue-900 text-sm tabular-nums">{fmt(totals.grandTotal)}</span>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                    Bank Account {bankAccounts.length > 0 && <span className="text-red-500">*</span>}
                                </label>
                                <select
                                    value={posBankAccountId}
                                    onChange={(e) => setPosBankAccountId(e.target.value)}
                                    className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                                >
                                    <option value="">
                                        {bankAccounts.length > 0 ? 'Select Bank Account for Reconciliation...' : 'No bank accounts configured'}
                                    </option>
                                    {bankAccounts.map((b) => (
                                        <option key={b._id} value={b._id}>
                                            {b.accountName} — {b.bankName} ({b.accountNumber})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                    Card / Terminal Reference / Approval Code <span className="text-gray-400 font-normal">(Optional)</span>
                                </label>
                                <input
                                    type="text"
                                    placeholder="e.g. Auth Code / Slip # 49201"
                                    value={posTransactionRef}
                                    onChange={(e) => setPosTransactionRef(e.target.value)}
                                    className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                        </div>
                    )}

                    {/* METHOD 3: BANK TRANSFER (Bank Account selector) */}
                    {posPaymentMethod === 'bank_transfer' && (
                        <div className="space-y-3.5 pt-1">
                            <div className="p-3 bg-purple-50/70 border border-purple-100 rounded-xl flex items-center justify-between text-xs">
                                <span className="text-gray-600">Transfer Amount:</span>
                                <span className="font-bold text-purple-900 text-sm tabular-nums">{fmt(totals.grandTotal)}</span>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                    Receiving Bank Account {bankAccounts.length > 0 && <span className="text-red-500">*</span>}
                                </label>
                                <select
                                    value={posBankAccountId}
                                    onChange={(e) => setPosBankAccountId(e.target.value)}
                                    className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                                >
                                    <option value="">
                                        {bankAccounts.length > 0 ? 'Select Bank Account...' : 'No bank accounts configured'}
                                    </option>
                                    {bankAccounts.map((b) => (
                                        <option key={b._id} value={b._id}>
                                            {b.accountName} — {b.bankName} ({b.accountNumber})
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">Customer Bank Name</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Commercial / BOC / Sampath"
                                        value={posBankName}
                                        onChange={(e) => setPosBankName(e.target.value)}
                                        className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">Transfer Ref / Slip No.</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. TXN9872145"
                                        value={posTransactionRef}
                                        onChange={(e) => setPosTransactionRef(e.target.value)}
                                        className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* METHOD 4: CHEQUE (Cheque Number + Bank Account selector) */}
                    {posPaymentMethod === 'cheque' && (
                        <div className="space-y-3.5 pt-1">
                            <div className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl flex items-center justify-between text-xs">
                                <span className="text-gray-600">Cheque Amount:</span>
                                <span className="font-bold text-amber-900 text-sm tabular-nums">{fmt(totals.grandTotal)}</span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">Cheque Number *</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. CHQ-482910"
                                        value={posChequeNumber}
                                        onChange={(e) => setPosChequeNumber(e.target.value)}
                                        className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">Cheque Date</label>
                                    <input
                                        type="date"
                                        value={posChequeDate}
                                        onChange={(e) => setPosChequeDate(e.target.value)}
                                        className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                    Deposit Bank Account {bankAccounts.length > 0 && <span className="text-red-500">*</span>}
                                </label>
                                <select
                                    value={posBankAccountId}
                                    onChange={(e) => setPosBankAccountId(e.target.value)}
                                    className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                                >
                                    <option value="">
                                        {bankAccounts.length > 0 ? 'Select Deposit Bank Account...' : 'No bank accounts configured'}
                                    </option>
                                    {bankAccounts.map((b) => (
                                        <option key={b._id} value={b._id}>
                                            {b.accountName} — {b.bankName} ({b.accountNumber})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    )}

                    {/* METHOD 5: CREDIT (no bank account field) */}
                    {posPaymentMethod === 'credit' && (
                        <div className="space-y-2.5 pt-1">
                            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="font-semibold text-amber-900">Added to Customer Outstanding Balance</span>
                                    <span className="font-extrabold text-amber-900 text-sm tabular-nums">{fmt(totals.grandTotal)}</span>
                                </div>
                                {selectedCustomer && (
                                    <div className="flex items-center justify-between pt-1.5 border-t border-amber-200/70 text-amber-800">
                                        <span>New Total Outstanding</span>
                                        <span className="font-bold tabular-nums">
                                            {fmt((selectedCustomer.creditStatus?.currentBalance || 0) + totals.grandTotal)}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Bill Delivery Option: Print Bill | Send SMS | Print & SMS */}
                    <div className="pt-1">
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                            Bill Delivery Option
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                            {[
                                { id: 'print', label: 'Print Bill', icon: Printer },
                                { id: 'sms', label: 'Send SMS', icon: MessageSquare },
                                { id: 'print_sms', label: 'Print & SMS', icon: Printer },
                            ].map((opt) => {
                                const Icon = opt.icon;
                                const active = billDelivery === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setBillDelivery(opt.id)}
                                        className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-xl border text-xs font-semibold transition ${
                                            active
                                                ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-xs'
                                                : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                                        }`}
                                    >
                                        <Icon size={14} />
                                        <span>{opt.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-3 pt-3 border-t">
                        <Button
                            variant="outline"
                            className="flex-1 h-10"
                            onClick={() => setIsCalculatorModalOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="primary"
                            className="flex-1 h-10 bg-indigo-600 hover:bg-indigo-700 text-white"
                            disabled={
                                (!customerId && !customerSearch.trim()) ||
                                !customerPhone.trim() ||
                                (posPaymentMethod === 'cash' && (!calculatorCashReceived || (parseFloat(calculatorCashReceived) || 0) < totals.grandTotal)) ||
                                (posPaymentMethod === 'cheque' && !posChequeNumber.trim()) ||
                                (['card', 'bank_transfer', 'cheque'].includes(posPaymentMethod) && bankAccounts.length > 0 && !posBankAccountId) ||
                                createOrder.isPending
                            }
                            onClick={async () => {
                                setIsCalculatorModalOpen(false);
                                await handleCheckout(false, {
                                    method: posPaymentMethod,
                                    billDelivery,
                                    cashReceived: posPaymentMethod === 'cash' ? parseFloat(calculatorCashReceived) : (posPaymentMethod === 'credit' ? 0 : totals.grandTotal),
                                    changeReturned: posPaymentMethod === 'cash' ? calculatorChangeReturned : 0,
                                    transactionReference: posTransactionRef || undefined,
                                    bankName: posBankName || undefined,
                                    chequeNumber: posChequeNumber || undefined,
                                    chequeDate: posChequeDate || undefined,
                                    bankAccountId: ['card', 'bank_transfer', 'cheque'].includes(posPaymentMethod) ? (posBankAccountId || undefined) : undefined,
                                });
                            }}
                        >
                            {createOrder.isPending
                                ? 'Processing...'
                                : billDelivery === 'sms'
                                    ? 'Complete & Send SMS'
                                    : billDelivery === 'print_sms'
                                        ? 'Complete, Print & SMS'
                                        : 'Complete & Print Bill'}
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Stacked Edit Customer Modal (always renders above POS Checkout Modal) */}
            <Modal
                isOpen={isEditCustomerModalOpen}
                onClose={() => setIsEditCustomerModalOpen(false)}
                title="Edit Customer Details"
                size="sm"
                zIndexClass="z-[70]"
            >
                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Phone No. <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="tel"
                            value={editCustomerForm.phone}
                            onChange={(e) => setEditCustomerForm((f) => ({ ...f, phone: e.target.value }))}
                            placeholder="07X XXX XXXX"
                            className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Customer Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={editCustomerForm.displayName}
                            onChange={(e) => setEditCustomerForm((f) => ({ ...f, displayName: e.target.value }))}
                            placeholder="Customer Name"
                            className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsEditCustomerModalOpen(false)}
                        disabled={updateCustomer.isPending}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="primary"
                        loading={updateCustomer.isPending}
                        onClick={async () => {
                            if (!selectedCustomer?._id) return;
                            const cleanName = editCustomerForm.displayName.trim();
                            const cleanPhone = editCustomerForm.phone.trim();
                            if (!cleanName) { toast.error('Customer name is required'); return; }
                            if (!cleanPhone) { toast.error('Phone number is required'); return; }
                            try {
                                await updateCustomer.mutateAsync({
                                    id: selectedCustomer._id,
                                    data: {
                                        displayName: cleanName,
                                        primaryContact: {
                                            ...selectedCustomer.primaryContact,
                                            name: cleanName,
                                            phone: cleanPhone,
                                        },
                                    },
                                });
                                setCustomerPhone(cleanPhone);
                                setIsEditCustomerModalOpen(false);
                            } catch { /* handled by mutation toast */ }
                        }}
                    >
                        Save Changes
                    </Button>
                </div>
            </Modal>



            <style dangerouslySetInnerHTML={{
                __html: `
                .no-scrollbar::-webkit-scrollbar { display: none; }
                .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            `}} />
        </div>
    );
}