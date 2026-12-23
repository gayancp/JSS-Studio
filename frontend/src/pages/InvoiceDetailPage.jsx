import { useState, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Send, Ban, Printer, Receipt, RotateCcw } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useInvoice, useChangeInvoiceStatus } from '../features/invoices/useInvoices';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useAuthStore } from '../store/authStore';
import AdminVerificationModal from '../features/auth/AdminVerificationModal';
import { useAdminVerify } from '../features/auth/useAdminVerify';
import PrintableInvoice from '../components/print/PrintableInvoice';
import ThermalReceipt from '../components/print/ThermalReceipt';
import { paymentsApi } from '../features/payments/paymentsApi';
import { getBluetoothPrintUrl } from '../utils/printHelpers';
import api from '../api/axios';

const paymentStatusVariant = {
    unpaid: 'warning', partially_paid: 'info', paid: 'success',
    overdue: 'danger', cancelled: 'default', written_off: 'default',
};

export default function InvoiceDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { user } = useAuthStore();
    const [action, setAction] = useState(null);
    const [reason, setReason] = useState('');
    const [printFormat, setPrintFormat] = useState('a4');

    // Return modal state
    const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
    const [returnSelections, setReturnSelections] = useState({});
    const [returnWarehouseId, setReturnWarehouseId] = useState('');
    const [returnReason, setReturnReason] = useState('customer_changed_mind');
    const [returnNotes, setReturnNotes] = useState('');
    const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);

    const { data, isLoading } = useInvoice(id);
    const { data: warehousesRes } = useWarehouses({ isActive: true });
    const changeStatus = useChangeInvoiceStatus();
    const inv = data?.data;
    const warehouses = useMemo(() => {
        const raw = warehousesRes?.data;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.warehouses)) return raw.warehouses;
        return [];
    }, [warehousesRes]);

    const selectedReturnTotal = useMemo(() => {
        if (!inv?.items) return 0;
        return inv.items.reduce((sum, item, idx) => {
            const key = item._id || String(idx);
            const sel = returnSelections[key];
            if (!sel?.selected || sel.qty <= 0) return sum;
            return sum + sel.qty * (Number(item.unitPrice) || 0);
        }, 0);
    }, [inv, returnSelections]);

    const { isVerifyModalOpen, requestAdminVerify, handleVerified, closeVerifyModal } = useAdminVerify();

    // Fetch payments allocated to this invoice
    const { data: paymentsData } = useQuery({
        queryKey: ['paymentsForInvoice', inv?._id],
        queryFn: () => paymentsApi.list({
            documentId: inv?._id,
            limit: 50,
        }),
        enabled: !!inv?._id,
    });

    const printRef = useRef();

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);
    const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-LK') : '—';

    if (isLoading || !inv) return <div className="py-16 text-center text-gray-500">Loading...</div>;

    const canCancel = ['admin', 'manager', 'accountant'].includes(user?.role);
    const canSend = ['admin', 'manager', 'accountant', 'sales_manager'].includes(user?.role);
    const canReturn = ['admin', 'manager', 'sales_manager', 'sales_rep', 'warehouse_staff', 'accountant', 'staff'].includes(user?.role);

    const linkedWarehouse = Array.isArray(inv.salesOrderIds) ? inv.salesOrderIds[0]?.sourceWarehouseId : null;

    const openReturnModal = () => {
        const initial = {};
        (inv.items || []).forEach((item, idx) => {
            const key = item._id || String(idx);
            const maxQty = Math.max(1, Number(item.quantity) || 1);
            initial[key] = { selected: false, qty: maxQty, maxQty };
        });
        setReturnSelections(initial);
        const defaultWh = linkedWarehouse?._id || linkedWarehouse || warehouses.find((w) => w.isDefault)?._id || warehouses[0]?._id || '';
        setReturnWarehouseId(defaultWh);
        setReturnReason('customer_changed_mind');
        setReturnNotes('');
        setIsReturnModalOpen(true);
    };

    const handleSubmitReturn = async () => {
        if (!returnWarehouseId) {
            toast.error('Select a branch / warehouse for restocking');
            return;
        }
        const selectedItems = (inv.items || [])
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
                warehouseId: returnWarehouseId,
                customerId: inv.customerId?._id || inv.customerId || undefined,
                salesOrderId: inv.salesOrderIds?.[0]?._id || inv.salesOrderIds?.[0] || undefined,
                invoiceId: inv._id,
                invoiceNumber: inv.invoiceNumber,
                isExchange: false,
                notes: returnNotes.trim() || undefined,
                items: selectedItems,
            });
            queryClient.invalidateQueries({ queryKey: ['invoice', id] });
            queryClient.invalidateQueries({ queryKey: ['invoices'] });
            queryClient.invalidateQueries({ queryKey: ['salesOrders'] });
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

    const actions = [];
    if (inv.status === 'approved' && canSend) {
        actions.push({ label: 'Mark Sent', icon: Send, variant: 'primary', status: 'sent' });
    }
    if (['approved', 'sent'].includes(inv.status) && inv.paymentStatus !== 'paid' && canCancel) {
        actions.push({ label: 'Cancel', icon: Ban, variant: 'danger', status: 'cancelled', needsReason: true });
    }

    const handleAction = async () => {
        if (action.status === 'cancelled') {
            requestAdminVerify(async () => {
                await changeStatus.mutateAsync({ id: inv._id, status: action.status, reason });
                setAction(null); setReason('');
            }, {
                title: "Authorize Cancellation",
                message: `Please verify admin credentials to cancel invoice ${inv.invoiceNumber}.`
            });
        } else {
            await changeStatus.mutateAsync({ id: inv._id, status: action.status, reason });
            setAction(null); setReason('');
        }
    };


    const payments = paymentsData?.data || [];

    const handlePrint = (format) => {
        setPrintFormat(format);
        // Small delay to let React render the correct component before printing
        setTimeout(() => {
            window.print();
        }, 100);
    };

    // Hard-code your company info for now (we'll move to settings later)
    const companyInfo = {
        name: 'JSS Studio',
        address: 'Your Street, City',
        taxNumber: 'TAX-12345',
        phone: '+94 11 XXX XXXX',
        email: 'jssstudio@gmail.com',
    };

    return (
        <div>
            <PageHeader
                title={<span className="flex items-center gap-3">
                    Invoice {inv.invoiceNumber}
                    <Badge variant={paymentStatusVariant[inv.paymentStatus]}>{inv.paymentStatus.replace('_', ' ')}</Badge>
                    {inv.daysPastDue > 0 && <Badge variant="danger">{inv.daysPastDue}d overdue</Badge>}
                </span>}
                description={`Issued ${fmtDate(inv.invoiceDate)} · Due ${fmtDate(inv.dueDate)}`}
                actions={
                    <div className="flex gap-2 flex-wrap">
                        <Button variant="outline" onClick={() => navigate('/invoice-orders')}>
                            <ArrowLeft size={16} className="mr-1.5" /> Back
                        </Button>
                        <Button variant="outline" onClick={() => handlePrint('thermal')} className="text-gray-700">
                            <Receipt size={16} className="mr-1.5" /> POS Receipt
                        </Button>
                        <Button variant="outline" onClick={() => window.location.href = getBluetoothPrintUrl(inv._id)} className="text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800">
                            <Printer size={16} className="mr-1.5 text-emerald-600" /> Bluetooth Print
                        </Button>
                        {canReturn && inv.paymentStatus !== 'cancelled' && (inv.items?.length || 0) > 0 && (
                            <Button
                                variant="outline"
                                className="border-rose-200 text-rose-700 hover:bg-rose-50"
                                onClick={openReturnModal}
                            >
                                <RotateCcw size={16} className="mr-1.5" /> Return
                            </Button>
                        )}
                        {inv.balanceDue > 0 && inv.paymentStatus !== 'cancelled' && (
                            <Button variant="outline" onClick={() => navigate(`/payments/new?invoiceId=${inv._id}`)}>
                                <Receipt size={16} className="mr-1.5" /> Record Payment
                            </Button>
                        )}
                        {actions.map((a) => (
                            <Button key={a.label} variant={a.variant} onClick={() => setAction(a)}>
                                <a.icon size={16} className="mr-1.5" /> {a.label}
                            </Button>
                        ))}
                    </div>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Customer</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            <div>
                                <p className="text-xs text-gray-500 uppercase mb-1">Bill To</p>
                                <p className="font-medium">{inv.customerSnapshot?.name}</p>
                                <p className="text-sm text-gray-600">{inv.customerSnapshot?.code}</p>
                                {inv.customerSnapshot?.taxRegistrationNumber && (
                                    <p className="text-sm text-gray-600">VAT: {inv.customerSnapshot.taxRegistrationNumber}</p>
                                )}
                                {inv.billingAddress && (
                                    <div className="text-sm text-gray-600 mt-2">
                                        {inv.billingAddress.line1}
                                        {inv.billingAddress.city && <br />}
                                        {inv.billingAddress.city}{inv.billingAddress.postalCode && ` ${inv.billingAddress.postalCode}`}
                                    </div>
                                )}
                            </div>
                            <div>
                                <p className="text-xs text-gray-500 uppercase mb-1">Payment Terms</p>
                                <p className="text-sm">{inv.paymentTerms?.type?.toUpperCase()}
                                    {inv.paymentTerms?.type === 'credit' && ` (${inv.paymentTerms.creditDays} days)`}
                                </p>
                                {inv.salesOrderNumbers?.length > 0 && (
                                    <>
                                        <p className="text-xs text-gray-500 uppercase mt-3 mb-1">Related Orders</p>
                                        <div className="text-sm">
                                            {inv.salesOrderNumbers.map((n) => (
                                                <span key={n} className="inline-block mr-2 font-mono">{n}</span>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </Card>

                    <Card>
                        <div className="px-6 py-4 border-b">
                            <h3 className="text-sm font-semibold text-gray-700">Line Items</h3>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[500px]">
                                <thead className="bg-gray-50 border-b">
                                    <tr>
                                        <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Item</th>
                                        <th className="px-4 py-2 text-right text-xs font-semibold text-gray-600">Qty</th>
                                        <th className="px-4 py-2 text-right text-xs font-semibold text-gray-600">Price</th>
                                        <th className="px-4 py-2 text-right text-xs font-semibold text-gray-600">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {inv.items.map((item) => (
                                        <tr key={item._id || item.lineNumber}>
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-sm">{item.productName}</p>
                                                {item.productCode && <p className="text-xs text-gray-500 font-mono">{item.productCode}</p>}
                                                {item.description && <p className="text-xs text-gray-600 mt-1">{item.description}</p>}
                                            </td>
                                            <td className="px-4 py-3 text-right text-sm">{item.quantity} {item.unitOfMeasure}</td>
                                            <td className="px-4 py-3 text-right text-sm">{fmt(item.unitPrice)}</td>
                                            <td className="px-4 py-3 text-right text-sm font-medium">{fmt(item.lineTotal)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                    
                    {payments.length > 0 && (
                        <Card>
                            <div className="px-6 py-4 border-b flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-gray-700">Payment History</h3>
                                <Badge variant="success">{payments.length} Payments</Badge>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[500px]">
                                    <thead className="bg-gray-50 border-b">
                                        <tr>
                                            <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Date</th>
                                            <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Method</th>
                                            <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Ref #</th>
                                            <th className="px-4 py-2 text-right text-xs font-semibold text-gray-600">Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y">
                                        {payments.map((p) => (
                                            <tr key={p._id} className="hover:bg-gray-50 cursor-pointer" onClick={() => navigate(`/payments/${p._id}`)}>
                                                <td className="px-4 py-3 text-sm">{fmtDate(p.paymentDate)}</td>
                                                <td className="px-4 py-3 text-sm capitalize">{p.method.replace('_', ' ')}</td>
                                                <td className="px-4 py-3 text-sm font-mono">{p.paymentNumber}</td>
                                                <td className="px-4 py-3 text-right text-sm font-medium text-green-600">{fmt(p.amount)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    )}

                    {(inv.notes || inv.paymentInstructions) && (
                        <Card className="p-6">
                            <h3 className="text-sm font-semibold text-gray-700 mb-2">Notes</h3>
                            {inv.notes && (
                                <div className="mb-3">
                                    <p className="text-xs text-gray-500 uppercase mb-1">Notes</p>
                                    <p className="text-sm whitespace-pre-wrap">{inv.notes}</p>
                                </div>
                            )}
                            {inv.paymentInstructions && (
                                <div>
                                    <p className="text-xs text-gray-500 uppercase mb-1">Payment Instructions</p>
                                    <p className="text-sm whitespace-pre-wrap bg-blue-50 p-2 rounded">{inv.paymentInstructions}</p>
                                </div>
                            )}
                        </Card>
                    )}
                </div>

                <div className="space-y-6">
                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Summary</h3>
                        <div className="space-y-2 text-sm">
                            <div className="flex justify-between"><span className="text-gray-600">Subtotal</span><span>{fmt(inv.subtotal)}</span></div>
                            {inv.totalDiscount > 0 && (
                                <div className="flex justify-between">
                                    <span className="text-gray-600">
                                        Discount {inv.orderDiscount?.type === 'percentage' ? `(${inv.orderDiscount.value}%)` : ''}
                                    </span>
                                    <span className="text-red-600">-{fmt(inv.totalDiscount)}</span>
                                </div>
                            )}
                            {inv.shippingCost > 0 && (
                                <div className="flex justify-between"><span className="text-gray-600">Shipping</span><span>{fmt(inv.shippingCost)}</span></div>
                            )}
                            <div className="flex justify-between pt-3 border-t">
                                <span className="font-semibold">Total</span>
                                <span className="font-bold">{fmt(inv.grandTotal)}</span>
                            </div>
                            <div className="flex justify-between pt-2">
                                <span className="text-gray-600">Paid</span>
                                <span className="text-green-600">-{fmt(inv.amountPaid)}</span>
                            </div>
                            <div className="flex justify-between pt-2 border-t">
                                <span className="font-semibold">Balance Due</span>
                                <span className={`font-bold text-lg ${inv.balanceDue > 0 ? 'text-red-600' : 'text-green-600'}`}>
                                    {fmt(inv.balanceDue)}
                                </span>
                            </div>
                        </div>
                    </Card>

                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Details</h3>
                        <div className="space-y-2 text-sm">
                            <div className="flex justify-between"><span className="text-gray-500">Invoice Date</span><span>{fmtDate(inv.invoiceDate)}</span></div>
                            {inv.dueDate && <div className="flex justify-between"><span className="text-gray-500">Due Date</span><span>{fmtDate(inv.dueDate)}</span></div>}
                            <div className="flex justify-between"><span className="text-gray-500">Type</span><span className="capitalize">{inv.invoiceType}</span></div>
                            {inv.daysOutstanding > 0 && (
                                <div className="flex justify-between"><span className="text-gray-500">Days outstanding</span><span>{inv.daysOutstanding}</span></div>
                            )}
                            {inv.salesRepId && (
                                <div className="flex justify-between"><span className="text-gray-500">Sales Rep</span>
                                    <span>{inv.salesRepId.firstName} {inv.salesRepId.lastName}</span>
                                </div>
                            )}
                        </div>
                    </Card>

                    {inv.lastPaymentDate && (
                        <Card className="p-6 border-l-4 border-l-green-500">
                            <h3 className="text-sm font-semibold text-gray-700 mb-1">Last Payment</h3>
                            <p className="text-sm">{fmtDate(inv.lastPaymentDate)}</p>
                            {inv.fullyPaidAt && <p className="text-xs text-green-600 mt-1">Fully paid on {fmtDate(inv.fullyPaidAt)}</p>}
                        </Card>
                    )}

                    {inv.cancelledAt && (
                        <Card className="p-6 border-l-4 border-l-red-500 bg-red-50">
                            <h3 className="text-sm font-semibold text-red-800 mb-1">Cancelled</h3>
                            <p className="text-sm text-red-700">{inv.cancellationReason}</p>
                            <p className="text-xs text-red-600 mt-1">By {inv.cancelledBy?.firstName} on {fmtDate(inv.cancelledAt)}</p>
                        </Card>
                    )}
                </div>
            </div>

            {/* Direct Return Items Modal (Synced with POS Return Logic) */}
            <Modal
                isOpen={isReturnModalOpen}
                onClose={() => setIsReturnModalOpen(false)}
                title={`Return Items — ${inv.invoiceNumber}`}
                size="lg"
            >
                <div className="p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Restock To Branch / Warehouse *</label>
                            <select
                                value={returnWarehouseId}
                                onChange={(e) => setReturnWarehouseId(e.target.value)}
                                className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm bg-white"
                            >
                                <option value="">Select Branch...</option>
                                {warehouses.map((w) => (
                                    <option key={w._id} value={w._id}>{w.name}</option>
                                ))}
                            </select>
                        </div>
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
                    </div>

                    <div className="border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100 max-h-64 overflow-y-auto">
                        {(inv.items || []).map((item, idx) => {
                            const key = item._id || String(idx);
                            const sel = returnSelections[key] || { selected: false, qty: 1, maxQty: item.quantity || 1 };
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
                                            <p className="text-sm font-semibold text-gray-900 truncate">
                                                {item.productName || item.description}
                                            </p>
                                            <p className="text-xs text-gray-500 tabular-nums">
                                                Invoiced: {item.quantity} × {fmt(item.unitPrice)}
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

                    <div className="flex items-center justify-between p-3.5 rounded-xl bg-rose-50 border border-rose-200">
                        <span className="text-sm font-bold text-rose-900">Total Return Value</span>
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
                            <textarea rows={3} className="w-full px-3 py-2 border border-gray-300 rounded text-sm"
                                value={reason} onChange={(e) => setReason(e.target.value)} />
                        </div>
                    ) : `${action?.label} this invoice?`
                }
                confirmText={action?.label}
                variant={action?.variant === 'danger' ? 'danger' : 'primary'}
                loading={changeStatus.isPending}
            />

            <div className="hidden print:block">
                {printFormat === 'a4' ? (
                    <PrintableInvoice
                        ref={printRef}
                        companyInfo={companyInfo}
                        invoice={inv}
                        payments={payments}
                    />
                ) : (
                    <ThermalReceipt
                        ref={printRef}
                        companyInfo={companyInfo}
                        invoice={inv}
                        payments={payments}
                    />
                )}
            </div>

            <AdminVerificationModal
                isOpen={isVerifyModalOpen}
                onClose={closeVerifyModal}
                onVerified={handleVerified}
            />
        </div>
    );
}