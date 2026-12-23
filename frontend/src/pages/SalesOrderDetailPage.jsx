import { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
    ArrowLeft, CheckCircle, Truck, PackageCheck, Ban, FileText,
    RotateCcw, Building2, CreditCard, Receipt,
} from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useSalesOrder, useChangeOrderStatus } from '../features/salesOrders/useSalesOrders';
import { useAuthStore } from '../store/authStore';
import api from '../api/axios';

const statusVariant = {
    draft: 'default',
    pending_approval: 'warning',
    approved: 'info',
    dispatched: 'info',
    delivered: 'success',
    completed: 'success',
    on_hold: 'warning',
    cancelled: 'danger',
};

const paymentStatusVariant = {
    paid: 'success',
    partially_paid: 'warning',
    unpaid: 'warning',
    overdue: 'danger',
    cancelled: 'default',
};

export default function SalesOrderDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { user } = useAuthStore();

    const [action, setAction] = useState(null);
    const [reason, setReason] = useState('');

    // Return modal state
    const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
    const [returnSelections, setReturnSelections] = useState({});
    const [returnReason, setReturnReason] = useState('customer_changed_mind');
    const [returnNotes, setReturnNotes] = useState('');
    const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);

    const { data, isLoading } = useSalesOrder(id);
    const changeStatus = useChangeOrderStatus();

    const order = data?.data;
    const inv = order?.invoice || null;

    const fmt = (n) => new Intl.NumberFormat('en-LK', {
        style: 'currency', currency: 'LKR', minimumFractionDigits: 2,
    }).format(Number(n) || 0);

    const fmtDateTime = (d) =>
        d
            ? new Date(d).toLocaleString('en-LK', {
                day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit',
            })
            : '—';

    const selectedReturnTotal = useMemo(() => {
        if (!order?.items) return 0;
        return order.items.reduce((sum, item, idx) => {
            const key = item._id || String(idx);
            const sel = returnSelections[key];
            if (!sel?.selected || sel.qty <= 0) return sum;
            return sum + sel.qty * (Number(item.unitPrice) || 0);
        }, 0);
    }, [order, returnSelections]);

    if (isLoading || !order) {
        return <div className="py-16 text-center text-gray-500">Loading order &amp; invoice details...</div>;
    }

    const canApprove = ['admin', 'manager', 'sales_manager', 'accountant'].includes(user?.role);
    const canDispatch = ['admin', 'manager', 'warehouse_staff'].includes(user?.role);
    const canCancel = ['admin', 'manager', 'sales_manager'].includes(user?.role);
    const canReturn = ['admin', 'manager', 'sales_manager', 'sales_rep', 'warehouse_staff', 'accountant', 'staff'].includes(user?.role);

    const handleAction = async () => {
        await changeStatus.mutateAsync({ id: order._id, status: action.status, reason });
        setAction(null);
        setReason('');
    };

    const openReturnModal = () => {
        const initial = {};
        (order.items || []).forEach((item, idx) => {
            const key = item._id || String(idx);
            initial[key] = {
                selected: false,
                qty: Math.max(1, Number(item.orderedQuantity) || 1),
                maxQty: Math.max(1, Number(item.orderedQuantity) || 1),
            };
        });
        setReturnSelections(initial);
        setReturnReason('customer_changed_mind');
        setReturnNotes('');
        setIsReturnModalOpen(true);
    };

    const handleSubmitReturn = async () => {
        const warehouseId = order.sourceWarehouseId?._id || order.sourceWarehouseId;
        if (!warehouseId) {
            toast.error('Order has no branch/warehouse assigned for restocking');
            return;
        }

        const selectedItems = (order.items || [])
            .map((item, idx) => {
                const key = item._id || String(idx);
                const sel = returnSelections[key];
                if (!sel?.selected || sel.qty <= 0) return null;
                return {
                    productId: item.productId?._id || item.productId,
                    quantity: sel.qty,
                    unitPrice: Number(item.unitPrice) || 0,
                    reason: returnReason,
                };
            })
            .filter(Boolean);

        if (selectedItems.length === 0) {
            toast.error('Select at least one item to return');
            return;
        }

        try {
            setIsSubmittingReturn(true);
            await api.post('/returns/pos-return', {
                warehouseId,
                customerId: order.customerId?._id || order.customerId || undefined,
                salesOrderId: order._id,
                invoiceId: inv?._id || order.invoiceId || undefined,
                invoiceNumber: inv?.invoiceNumber || order.invoiceNumber || order.orderNumber,
                isExchange: false,
                notes: returnNotes.trim() || undefined,
                items: selectedItems,
            });

            queryClient.invalidateQueries({ queryKey: ['salesOrder', id] });
            queryClient.invalidateQueries({ queryKey: ['salesOrders'] });
            queryClient.invalidateQueries({ queryKey: ['invoices'] });
            queryClient.invalidateQueries({ queryKey: ['customers'] });
            queryClient.invalidateQueries({ queryKey: ['stock'] });
            queryClient.invalidateQueries({ queryKey: ['returns'] });

            toast.success(`Return processed & restocked (${fmt(selectedReturnTotal)})`);
            setIsReturnModalOpen(false);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to process return');
        } finally {
            setIsSubmittingReturn(false);
        }
    };

    const actionButtons = [];
    if (['draft', 'pending_approval'].includes(order.status) && canApprove) {
        actionButtons.push({ label: 'Approve', icon: CheckCircle, variant: 'primary', status: 'approved' });
    }
    if (order.status === 'approved' && canDispatch) {
        actionButtons.push({ label: 'Mark Dispatched', icon: Truck, variant: 'primary', status: 'dispatched' });
    }
    if (order.status === 'dispatched' && canDispatch) {
        actionButtons.push({ label: 'Mark Delivered', icon: PackageCheck, variant: 'primary', status: 'delivered' });
    }
    if (order.status === 'delivered' && canApprove) {
        actionButtons.push({ label: 'Mark Completed', icon: CheckCircle, variant: 'primary', status: 'completed' });
    }
    if (!['draft', 'cancelled'].includes(order.status) && canReturn && (order.items?.length || 0) > 0) {
        actionButtons.push({
            label: 'Return',
            icon: RotateCcw,
            variant: 'outline',
            className: 'border-rose-200 text-rose-700 hover:bg-rose-50',
            onClick: openReturnModal,
        });
    }
    if (order.status === 'delivered' && !order.invoiceId && canApprove) {
        actionButtons.push({
            label: 'Create Invoice',
            icon: FileText,
            variant: 'primary',
            onClick: () => navigate(`/invoices/from-sales-order?orderIds=${order._id}`),
        });
    }
    if (order.invoiceId) {
        actionButtons.push({
            label: 'Print Receipt',
            icon: Receipt,
            variant: 'outline',
            onClick: () => navigate(`/receipt/${order.invoiceId._id || order.invoiceId}`),
        });
    }
    if (!['completed', 'cancelled'].includes(order.status) && canCancel) {
        actionButtons.push({ label: 'Cancel', icon: Ban, variant: 'danger', status: 'cancelled', needsReason: true });
    }

    const displayTitle = order.invoiceNumber
        ? `Invoice ${order.invoiceNumber}`
        : `Order ${order.orderNumber}`;

    return (
        <div>
            <PageHeader
                title={
                    <span className="flex flex-wrap items-center gap-3">
                        {displayTitle}
                        <Badge variant={statusVariant[order.status]}>{order.status.replace('_', ' ')}</Badge>
                        {inv?.paymentStatus && (
                            <Badge variant={paymentStatusVariant[inv.paymentStatus] || 'default'}>
                                {inv.paymentStatus.replace('_', ' ')}
                            </Badge>
                        )}
                    </span>
                }
                description={`Order ${order.orderNumber} · ${fmtDateTime(inv?.invoiceDate || order.orderDate || order.createdAt)}`}
                actions={
                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={() => navigate('/sales-orders')}>
                            <ArrowLeft size={16} className="mr-1.5" /> Back
                        </Button>
                        {actionButtons.map((btn) => (
                            <Button
                                key={btn.label}
                                variant={btn.variant}
                                className={btn.className}
                                onClick={btn.onClick ? btn.onClick : () => setAction(btn)}
                            >
                                <btn.icon size={16} className="mr-1.5" /> {btn.label}
                            </Button>
                        ))}
                    </div>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                    {/* Customer, Branch & Delivery */}
                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Customer, Branch &amp; Delivery</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                            <div>
                                <p className="text-xs text-gray-500 uppercase mb-1">Customer</p>
                                <p className="font-semibold text-gray-900">
                                    {order.customerSnapshot?.name || order.customerId?.displayName || '—'}
                                </p>
                                {(order.customerId?.primaryContact?.phone || order.customerSnapshot?.phone) && (
                                    <p className="text-xs text-gray-600 mt-0.5">
                                        {order.customerId?.primaryContact?.phone || order.customerSnapshot?.phone}
                                    </p>
                                )}
                                {order.customerId?.primaryContact?.email && (
                                    <p className="text-xs text-gray-500 mt-0.5">{order.customerId.primaryContact.email}</p>
                                )}
                                {order.billingAddress?.line1 && (
                                    <p className="text-xs text-gray-500 mt-1.5">
                                        {order.billingAddress.line1}
                                        {order.billingAddress.city && `, ${order.billingAddress.city}`}
                                    </p>
                                )}
                            </div>

                            <div>
                                <p className="text-xs text-gray-500 uppercase mb-1">Branch / Warehouse</p>
                                <p className="font-semibold text-gray-900 flex items-center gap-1.5 text-sm">
                                    <Building2 size={14} className="text-indigo-600" />
                                    {order.sourceWarehouseId?.name || '—'}
                                </p>
                                {order.sourceWarehouseId?.warehouseCode && (
                                    <p className="text-xs text-gray-500 font-mono mt-0.5">{order.sourceWarehouseId.warehouseCode}</p>
                                )}
                            </div>

                            <div>
                                <p className="text-xs text-gray-500 uppercase mb-1">Ship To</p>
                                {order.shippingAddress?.line1 ? (
                                    <div className="text-xs text-gray-700">
                                        {order.shippingAddress.label && <p className="font-medium">{order.shippingAddress.label}</p>}
                                        <p>{order.shippingAddress.line1}</p>
                                        <p>
                                            {order.shippingAddress.city}
                                            {order.shippingAddress.postalCode && ` ${order.shippingAddress.postalCode}`}
                                        </p>
                                    </div>
                                ) : <p className="text-xs text-gray-400">Counter / Walk-in</p>}
                            </div>
                        </div>
                    </Card>

                    {/* Complete Line-Item Breakdown */}
                    <Card>
                        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-gray-700">
                                Invoice &amp; Order Line Items ({order.items?.length || 0})
                            </h3>
                            {order.invoiceNumber && (
                                <span className="font-mono text-xs font-semibold text-indigo-700">
                                    {order.invoiceNumber}
                                </span>
                            )}
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[600px]">
                                <thead className="bg-gray-50 border-b border-gray-200">
                                    <tr>
                                        <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">Product</th>
                                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-600">Qty</th>
                                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-600">Unit Price</th>
                                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-600">Discount</th>
                                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-600">Tax</th>
                                        <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-600">Line Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                    {(order.items || []).map((item) => (
                                        <tr key={item._id || item.lineNumber}>
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-sm text-gray-900">{item.productName}</p>
                                                <p className="text-xs text-gray-500 font-mono">{item.productCode}</p>
                                            </td>
                                            <td className="px-4 py-3 text-right text-sm tabular-nums">
                                                {item.orderedQuantity} {item.unitOfMeasure}
                                            </td>
                                            <td className="px-4 py-3 text-right text-sm tabular-nums">{fmt(item.unitPrice)}</td>
                                            <td className="px-4 py-3 text-right text-sm text-red-600 tabular-nums">
                                                {item.lineDiscount > 0 ? `-${fmt(item.lineDiscount)}` : '—'}
                                            </td>
                                            <td className="px-4 py-3 text-right text-sm tabular-nums">{fmt(item.lineTax)}</td>
                                            <td className="px-4 py-3 text-right text-sm font-semibold text-gray-900 tabular-nums">
                                                {fmt(item.lineTotal)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {(order.customerNotes || order.internalNotes) && (
                        <Card className="p-6">
                            <h3 className="text-sm font-semibold text-gray-700 mb-3">Notes</h3>
                            {order.customerNotes && (
                                <div className="mb-3">
                                    <p className="text-xs text-gray-500 uppercase mb-1">Customer Notes</p>
                                    <p className="text-sm whitespace-pre-wrap">{order.customerNotes}</p>
                                </div>
                            )}
                            {order.internalNotes && (
                                <div>
                                    <p className="text-xs text-gray-500 uppercase mb-1">Internal Notes</p>
                                    <p className="text-sm whitespace-pre-wrap bg-amber-50 p-2 rounded">{order.internalNotes}</p>
                                </div>
                            )}
                        </Card>
                    )}
                </div>

                {/* Right Column: Totals, Payment & Invoice Details */}
                <div className="space-y-6">
                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Financial Summary</h3>
                        <div className="space-y-2 text-sm">
                            <div className="flex justify-between">
                                <span className="text-gray-600">Subtotal</span>
                                <span className="tabular-nums">{fmt(inv?.subtotal ?? order.subtotal)}</span>
                            </div>
                            {(inv?.totalDiscount ?? order.totalDiscount) > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-gray-600">Line Discounts</span>
                                    <span className="text-red-600 tabular-nums">-{fmt(inv?.totalDiscount ?? order.totalDiscount)}</span>
                                </div>
                            )}
                            {order.orderDiscount?.amount > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-gray-600">Order Discount</span>
                                    <span className="text-red-600 tabular-nums">-{fmt(order.orderDiscount.amount)}</span>
                                </div>
                            )}
                            <div className="flex justify-between">
                                <span className="text-gray-600">Tax (VAT)</span>
                                <span className="tabular-nums">{fmt(inv?.totalTax ?? order.totalTax)}</span>
                            </div>
                            {(inv?.shippingCost ?? order.shippingCost) > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-gray-600">Shipping</span>
                                    <span className="tabular-nums">{fmt(inv?.shippingCost ?? order.shippingCost)}</span>
                                </div>
                            )}
                            {(inv?.otherCharges ?? order.otherCharges) > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-gray-600">{inv?.otherChargeLabel || order.otherChargeLabel || 'Other Charges'}</span>
                                    <span className="tabular-nums">{fmt(inv?.otherCharges ?? order.otherCharges)}</span>
                                </div>
                            )}
                            <div className="flex justify-between pt-3 border-t border-gray-200 font-bold text-base">
                                <span>Grand Total</span>
                                <span className="text-indigo-700 tabular-nums">{fmt(inv?.grandTotal ?? order.grandTotal)}</span>
                            </div>
                            {inv && (
                                <>
                                    <div className="flex justify-between pt-2 border-t border-gray-100 text-xs">
                                        <span className="text-gray-500">Amount Paid</span>
                                        <span className="font-semibold text-emerald-700 tabular-nums">{fmt(inv.amountPaid)}</span>
                                    </div>
                                    <div className="flex justify-between text-xs">
                                        <span className="text-gray-500">Balance Due</span>
                                        <span className={`font-bold tabular-nums ${(inv.balanceDue || 0) > 0 ? 'text-red-600' : 'text-gray-700'}`}>
                                            {fmt(inv.balanceDue)}
                                        </span>
                                    </div>
                                </>
                            )}
                        </div>
                    </Card>

                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-1.5">
                            <CreditCard size={15} className="text-indigo-600" /> Invoice &amp; Payment Info
                        </h3>
                        <div className="space-y-2 text-sm">
                            <div className="flex justify-between">
                                <span className="text-gray-500">Invoice #</span>
                                <span className="font-mono font-semibold text-indigo-700">{order.invoiceNumber || 'Not invoiced'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Order #</span>
                                <span className="font-mono text-xs text-gray-700">{order.orderNumber}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Date &amp; Time</span>
                                <span className="text-xs font-medium">{fmtDateTime(inv?.invoiceDate || order.orderDate)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Payment Method</span>
                                <span className="uppercase text-xs font-semibold">
                                    {(inv?.paymentMethod || order.paymentMethod || order.paymentTerms?.type || '—').replace('_', ' ')}
                                </span>
                            </div>
                            {inv?.bankAccountId && (
                                <div className="flex justify-between">
                                    <span className="text-gray-500">Bank Account</span>
                                    <span className="text-xs font-medium text-right">
                                        {inv.bankAccountId.accountName} ({inv.bankAccountId.bankName})
                                    </span>
                                </div>
                            )}
                            {inv?.transactionReference && (
                                <div className="flex justify-between">
                                    <span className="text-gray-500">Reference</span>
                                    <span className="font-mono text-xs">{inv.transactionReference}</span>
                                </div>
                            )}
                            {inv?.chequeNumber && (
                                <div className="flex justify-between">
                                    <span className="text-gray-500">Cheque #</span>
                                    <span className="font-mono text-xs">{inv.chequeNumber}</span>
                                </div>
                            )}
                            <div className="flex justify-between">
                                <span className="text-gray-500">Sales Rep</span>
                                <span>{order.salesRepId ? `${order.salesRepId.firstName} ${order.salesRepId.lastName}` : '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Source</span>
                                <span className="capitalize">{order.source}</span>
                            </div>
                        </div>
                    </Card>

                    {order.cancelledAt && (
                        <Card className="p-6 border-l-4 border-l-red-500 bg-red-50">
                            <h3 className="text-sm font-semibold text-red-800 mb-1">Cancelled</h3>
                            <p className="text-sm text-red-700">{order.cancellationReason}</p>
                            <p className="text-xs text-red-600 mt-1">
                                By {order.cancelledBy?.firstName} on {fmtDateTime(order.cancelledAt)}
                            </p>
                        </Card>
                    )}
                </div>
            </div>

            {/* Direct Return Items Modal (Synced with POS Return Logic) */}
            <Modal
                isOpen={isReturnModalOpen}
                onClose={() => setIsReturnModalOpen(false)}
                title={`Return Items — ${order.invoiceNumber || order.orderNumber}`}
                size="lg"
            >
                <div className="p-6 space-y-4">
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
                        <span>
                            Returned items will be restocked to{' '}
                            <strong>{order.sourceWarehouseId?.name || 'selected branch'}</strong> and synced with invoice &amp; customer balances.
                        </span>
                    </div>

                    <div className="border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100 max-h-64 overflow-y-auto">
                        {(order.items || []).map((item, idx) => {
                            const key = item._id || String(idx);
                            const sel = returnSelections[key] || { selected: false, qty: 1, maxQty: item.orderedQuantity || 1 };
                            return (
                                <div key={key} className="p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-white hover:bg-gray-50">
                                    <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={sel.selected}
                                            onChange={(e) =>
                                                setReturnSelections((prev) => ({
                                                    ...prev,
                                                    [key]: { ...sel, selected: e.target.checked },
                                                }))
                                            }
                                            className="w-4 h-4 accent-rose-600 rounded"
                                        />
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-gray-900 truncate">{item.productName}</p>
                                            <p className="text-xs text-gray-500 tabular-nums">
                                                Bought: {item.orderedQuantity} × {fmt(item.unitPrice)}
                                            </p>
                                        </div>
                                    </label>

                                    <div className="flex items-center gap-3 shrink-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xs text-gray-500">Qty:</span>
                                            <input
                                                type="number"
                                                min="1"
                                                max={sel.maxQty}
                                                disabled={!sel.selected}
                                                value={sel.qty}
                                                onChange={(e) => {
                                                    const val = Math.min(sel.maxQty, Math.max(1, Number(e.target.value) || 1));
                                                    setReturnSelections((prev) => ({
                                                        ...prev,
                                                        [key]: { ...sel, qty: val },
                                                    }));
                                                }}
                                                className="w-16 h-8 px-2 border border-gray-300 rounded-lg text-center text-xs font-bold disabled:bg-gray-100 tabular-nums"
                                            />
                                        </div>
                                        <span className="text-xs font-bold text-rose-700 w-24 text-right tabular-nums">
                                            {sel.selected ? fmt(sel.qty * (Number(item.unitPrice) || 0)) : '—'}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Return Reason</label>
                            <select
                                value={returnReason}
                                onChange={(e) => setReturnReason(e.target.value)}
                                className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm bg-white"
                            >
                                <option value="customer_changed_mind">Customer Changed Mind</option>
                                <option value="defective">Defective</option>
                                <option value="damaged_on_arrival">Damaged</option>
                                <option value="wrong_item">Wrong Item</option>
                                <option value="other">Other</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Notes (Optional)</label>
                            <input
                                type="text"
                                value={returnNotes}
                                onChange={(e) => setReturnNotes(e.target.value)}
                                placeholder="Additional return notes..."
                                className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm"
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                        <span className="text-sm font-bold text-gray-800">Total Return Value</span>
                        <span className="text-lg font-extrabold text-rose-700 tabular-nums">
                            {fmt(selectedReturnTotal)}
                        </span>
                    </div>
                </div>

                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => setIsReturnModalOpen(false)} disabled={isSubmittingReturn}>
                        Cancel
                    </Button>
                    <Button
                        variant="primary"
                        className="bg-rose-600 hover:bg-rose-700"
                        loading={isSubmittingReturn}
                        disabled={selectedReturnTotal <= 0}
                        onClick={handleSubmitReturn}
                    >
                        <RotateCcw size={15} className="mr-1.5" /> Confirm Return &amp; Restock
                    </Button>
                </div>
            </Modal>

            <ConfirmDialog
                isOpen={!!action}
                onClose={() => { setAction(null); setReason(''); }}
                onConfirm={handleAction}
                title={action?.label}
                message={
                    action?.needsReason ? (
                        <div>
                            <p className="mb-3">Please provide a reason:</p>
                            <textarea
                                rows={3}
                                className="w-full px-3 py-2 border border-gray-300 rounded text-sm"
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                            />
                        </div>
                    ) : `Are you sure you want to ${action?.label?.toLowerCase()} this order?`
                }
                confirmText={action?.label}
                variant={action?.variant === 'danger' ? 'danger' : 'primary'}
                loading={changeStatus.isPending}
            />
        </div>
    );
}
