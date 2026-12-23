import { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, Trash2, ArrowLeft, Save, Search, X, User } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';

import { customersApi } from '../features/customers/customersApi';
import { productsApi } from '../features/products/productsApi';
import { useCreateInvoice } from '../features/invoices/useInvoices';

export default function InvoiceFormPage() {
    const navigate = useNavigate();
    const createMutation = useCreateInvoice();
    const customerBoxRef = useRef(null);

    const [customerId, setCustomerId] = useState('');
    const [customerSearch, setCustomerSearch] = useState('');
    const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);

    const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
    const [dueDate, setDueDate] = useState('');
    const [invoiceType, setInvoiceType] = useState('standard');
    const [notes, setNotes] = useState('');
    const [paymentInstructions, setPaymentInstructions] = useState('');
    const [shippingCost, setShippingCost] = useState(0);
    const [discountType, setDiscountType] = useState('percentage');
    const [discountValue, setDiscountValue] = useState(0);
    const [items, setItems] = useState([{ productName: '', quantity: 1, unitPrice: 0 }]);

    const { data: customersData } = useQuery({
        queryKey: ['customers', 'active'],
        queryFn: () => customersApi.list({ status: 'active', limit: 500 }),
    });
    const { data: productsData } = useQuery({
        queryKey: ['products', 'active'],
        queryFn: () => productsApi.list({ status: 'active', limit: 500 }),
    });

    const customers = useMemo(() => customersData?.data || [], [customersData]);
    const selectedCustomer = useMemo(
        () => customers.find((c) => c._id === customerId) || null,
        [customers, customerId]
    );

    const filteredCustomers = useMemo(() => {
        const q = customerSearch.trim().toLowerCase();
        if (!q) return customers.slice(0, 10);
        return customers
            .filter((c) =>
                (c.displayName || '').toLowerCase().includes(q) ||
                (c.companyName || '').toLowerCase().includes(q) ||
                (c.primaryContact?.phone || '').toLowerCase().includes(q) ||
                (c.primaryContact?.name || '').toLowerCase().includes(q)
            )
            .slice(0, 10);
    }, [customers, customerSearch]);

    // Close combobox when clicking outside
    useEffect(() => {
        const handleOutside = (e) => {
            if (customerBoxRef.current && !customerBoxRef.current.contains(e.target)) {
                setIsCustomerDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, []);

    const productOptions = (productsData?.data || []).map((p) => ({
        value: p._id, label: `${p.name} — ${p.productCode}`,
    }));

    const addItem = () => setItems((prev) => [...prev, { productName: '', quantity: 1, unitPrice: 0 }]);
    const removeItem = (idx) => setItems((prev) => prev.filter((_, i) => i !== idx));
    const updateItem = (idx, field, value) => {
        const newItems = [...items];
        newItems[idx] = { ...newItems[idx], [field]: value };
        if (field === 'productId' && value) {
            const p = productsData?.data?.find((x) => x._id === value);
            if (p) {
                newItems[idx].productName = p.name;
                newItems[idx].productCode = p.productCode;
                newItems[idx].unitPrice = p.basePrice;
                newItems[idx].unitOfMeasure = p.unitOfMeasure;
            }
        }
        setItems(newItems);
    };

    const totals = useMemo(() => {
        let sub = 0;
        items.forEach((i) => {
            const q = +i.quantity || 0;
            const p = +i.unitPrice || 0;
            sub += q * p;
        });
        const discAmount = discountType === 'percentage' ? (sub * (+discountValue || 0) / 100) : (+discountValue || 0);
        const grand = Math.max(0, sub - discAmount + (+shippingCost || 0));
        return { sub: +sub.toFixed(2), discAmount: +discAmount.toFixed(2), grand: +grand.toFixed(2) };
    }, [items, shippingCost, discountType, discountValue]);

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

    const submit = async () => {
        if (!customerId) { toast.error('Select a customer'); return; }
        if (items.length === 0 || items.some((i) => !i.productName?.trim() || !(+i.quantity > 0))) {
            toast.error('All items need a description/name and quantity');
            return;
        }

        try {
            const result = await createMutation.mutateAsync({
                customerId,
                source: 'manual',
                invoiceType,
                invoiceDate,
                dueDate: dueDate || undefined,
                items: items.map((i) => ({
                    productId: i.productId || undefined,
                    productCode: i.productCode || undefined,
                    productName: i.productName.trim(),
                    quantity: +i.quantity,
                    unitOfMeasure: i.unitOfMeasure || undefined,
                    unitPrice: +i.unitPrice || 0,
                })),
                orderDiscount: discountValue > 0 ? { type: discountType, value: +discountValue } : undefined,
                shippingCost: +shippingCost || 0,
                notes: notes || undefined,
                paymentInstructions: paymentInstructions || undefined,
                status: 'approved',
            });
            navigate(`/invoices/${result.data._id}`);
        } catch { /* handled by mutation toast */ }
    };

    return (
        <div>
            <PageHeader
                title="Manual Invoice"
                description="Create a manual invoice for services or miscellaneous billing (automatically synced with Financials)"
                actions={
                    <Button variant="outline" onClick={() => navigate('/invoice-orders')}>
                        <ArrowLeft size={16} className="mr-1.5" /> Back
                    </Button>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Customer &amp; Dates</h3>
                        <div className="space-y-4">
                            {/* Searchable Customer Autocomplete / Combobox */}
                            <div ref={customerBoxRef} className="relative">
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Customer <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="text"
                                        placeholder="Search customer by name or phone..."
                                        value={selectedCustomer ? `${selectedCustomer.displayName}${selectedCustomer.primaryContact?.phone ? ` (${selectedCustomer.primaryContact.phone})` : ''}` : customerSearch}
                                        onFocus={() => setIsCustomerDropdownOpen(true)}
                                        onChange={(e) => {
                                            setCustomerSearch(e.target.value);
                                            if (customerId) setCustomerId('');
                                            setIsCustomerDropdownOpen(true);
                                        }}
                                        className="w-full pl-9 pr-8 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                                    />
                                    {(customerId || customerSearch) && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCustomerId('');
                                                setCustomerSearch('');
                                                setIsCustomerDropdownOpen(true);
                                            }}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                                            title="Clear customer"
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>

                                {isCustomerDropdownOpen && !customerId && (
                                    <div className="absolute z-40 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-xl max-h-60 overflow-y-auto divide-y divide-gray-100">
                                        {filteredCustomers.length === 0 ? (
                                            <div className="px-4 py-3 text-xs text-gray-500">
                                                No matching customers found. Customers are added via POS Terminal checkout.
                                            </div>
                                        ) : (
                                            filteredCustomers.map((c) => (
                                                <button
                                                    key={c._id}
                                                    type="button"
                                                    onClick={() => {
                                                        setCustomerId(c._id);
                                                        setCustomerSearch('');
                                                        setIsCustomerDropdownOpen(false);
                                                    }}
                                                    className="w-full text-left px-3.5 py-2.5 hover:bg-indigo-50 flex items-center justify-between gap-2 transition-colors"
                                                >
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <div className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                                            <User size={13} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-semibold text-gray-900 truncate">{c.displayName}</p>
                                                            <p className="text-xs text-gray-500 truncate">
                                                                {c.primaryContact?.phone || 'No phone'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    {(c.creditStatus?.currentBalance || 0) > 0 && (
                                                        <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded shrink-0 tabular-nums">
                                                            Due: {fmt(c.creditStatus.currentBalance)}
                                                        </span>
                                                    )}
                                                </button>
                                            ))
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <Input label="Invoice Date" type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
                                <Input label="Due Date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                                <Select
                                    label="Type"
                                    options={[
                                        { value: 'standard', label: 'Standard' },
                                        { value: 'proforma', label: 'Proforma' },
                                        { value: 'service', label: 'Service' },
                                    ]}
                                    value={invoiceType}
                                    onChange={(e) => setInvoiceType(e.target.value)}
                                />
                            </div>
                        </div>
                    </Card>

                    <Card className="p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-sm font-semibold text-gray-700">Line Items</h3>
                            <Button type="button" variant="outline" size="sm" onClick={addItem}>
                                <Plus size={14} className="mr-1" /> Add Item
                            </Button>
                        </div>
                        <div className="space-y-3">
                            {items.map((item, idx) => {
                                const lTot = (+item.quantity || 0) * (+item.unitPrice || 0);
                                return (
                                    <div key={idx} className="border border-gray-200 rounded-xl p-3.5 bg-gray-50/30">
                                        <div className="flex gap-2 mb-2.5">
                                            <span className="text-xs font-semibold text-gray-500 mt-2.5 w-5">{idx + 1}.</span>
                                            <div className="flex-1">
                                                <Select
                                                    placeholder="Product (or type description below for service)..."
                                                    options={productOptions}
                                                    value={item.productId || ''}
                                                    onChange={(e) => updateItem(idx, 'productId', e.target.value)}
                                                />
                                            </div>
                                            {items.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => removeItem(idx)}
                                                    className="text-red-600 hover:bg-red-50 p-2 rounded-lg mt-0.5"
                                                    title="Remove item"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            )}
                                        </div>
                                        <Input
                                            label="Description / Name"
                                            required
                                            placeholder="Enter item or service description..."
                                            value={item.productName}
                                            onChange={(e) => updateItem(idx, 'productName', e.target.value)}
                                        />
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-2.5">
                                            <Input
                                                label="Qty"
                                                type="number"
                                                step="0.01"
                                                min="0.01"
                                                value={item.quantity}
                                                onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                                            />
                                            <Input
                                                label="Unit Price"
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                value={item.unitPrice}
                                                onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)}
                                            />
                                            <div>
                                                <label className="block text-sm font-medium text-gray-700 mb-1">Total</label>
                                                <p className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-semibold text-indigo-700 tabular-nums">
                                                    {fmt(lTot)}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>

                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Notes</h3>
                        <div className="space-y-4">
                            <Textarea label="Invoice Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                            <Textarea label="Payment Instructions" rows={2} value={paymentInstructions} onChange={(e) => setPaymentInstructions(e.target.value)} />
                        </div>
                    </Card>
                </div>

                <div>
                    <Card className="p-6 sticky top-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Summary</h3>
                        <div className="space-y-3 text-sm">
                            <div className="flex justify-between">
                                <span className="text-gray-600">Subtotal</span>
                                <span className="tabular-nums">{fmt(totals.sub)}</span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                                <span className="text-gray-600">Discount</span>
                                <div className="flex items-center gap-1">
                                    <select
                                        value={discountType}
                                        onChange={(e) => setDiscountType(e.target.value)}
                                        className="border border-gray-300 rounded px-1.5 py-1 text-xs bg-white"
                                    >
                                        <option value="percentage">%</option>
                                        <option value="fixed">LKR</option>
                                    </select>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={discountValue}
                                        onChange={(e) => setDiscountValue(e.target.value)}
                                        className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right tabular-nums"
                                    />
                                </div>
                            </div>
                            {totals.discAmount > 0 && (
                                <div className="flex justify-between text-xs text-red-600">
                                    <span>Discount Amount</span>
                                    <span className="tabular-nums">-{fmt(totals.discAmount)}</span>
                                </div>
                            )}
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-gray-600">Shipping</span>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={shippingCost}
                                    onChange={(e) => setShippingCost(e.target.value)}
                                    className="w-28 px-2 py-1 border border-gray-300 rounded text-sm text-right tabular-nums"
                                />
                            </div>
                            <div className="flex justify-between pt-3 border-t font-bold text-base">
                                <span>Total</span>
                                <span className="text-indigo-700 tabular-nums">{fmt(totals.grand)}</span>
                            </div>
                        </div>
                        <Button
                            variant="primary"
                            fullWidth
                            className="mt-6"
                            onClick={submit}
                            loading={createMutation.isPending}
                            disabled={!customerId || items.length === 0}
                        >
                            <Save size={16} className="mr-1.5" /> Create Invoice
                        </Button>
                    </Card>
                </div>
            </div>
        </div>
    );
}
