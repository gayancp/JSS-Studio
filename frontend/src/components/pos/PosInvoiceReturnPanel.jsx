import { useState } from 'react';
import { Receipt, RotateCcw, CheckCircle2, X, PackageCheck } from 'lucide-react';
import Button from '../ui/Button';
import Badge from '../ui/Badge';

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(Number(n) || 0);

export default function PosInvoiceReturnPanel({
    invoices = [],
    isLoading = false,
    searchQuery = '',
    onAddReturnItem,
    onReturnAllFromInvoice,
    onClose,
}) {
    const [qtyMap, setQtyMap] = useState({});

    if (!isLoading && invoices.length === 0) {
        return null;
    }

    const getQty = (invId, itemKey, maxQty) => {
        const key = `${invId}:${itemKey}`;
        const val = qtyMap[key];
        if (val === undefined) return maxQty;
        return Math.min(maxQty, Math.max(1, Number(val) || 1));
    };

    const setQty = (invId, itemKey, val, maxQty) => {
        const key = `${invId}:${itemKey}`;
        const parsed = Math.min(maxQty, Math.max(1, Number(val) || 1));
        setQtyMap((prev) => ({ ...prev, [key]: parsed }));
    };

    return (
        <div className="mb-4 rounded-2xl border border-rose-200 bg-white shadow-sm overflow-hidden font-poppins">
            <div className="px-4 py-2.5 bg-rose-50/90 border-b border-rose-200/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <Receipt size={16} className="text-rose-600 shrink-0" />
                    <span className="text-xs font-bold text-rose-900 truncate">
                        {isLoading
                            ? `Searching invoices for "${searchQuery}"...`
                            : `Matching Invoice / Bill Lookup (${invoices.length})`}
                    </span>
                </div>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-100 hover:text-rose-700 transition-colors"
                        title="Dismiss bill lookup"
                    >
                        <X size={15} />
                    </button>
                )}
            </div>

            {isLoading ? (
                <div className="p-5 text-center text-xs text-gray-500">
                    Looking up invoice line items...
                </div>
            ) : (
                <div className="divide-y divide-rose-100 max-h-72 overflow-y-auto">
                    {invoices.map((inv) => {
                        const items = Array.isArray(inv.items) ? inv.items : [];
                        const customerName = inv.customerId?.displayName || inv.customerSnapshot?.name || 'Walk-in Customer';
                        const customerPhone = inv.customerId?.primaryContact?.phone || inv.customerSnapshot?.phone || '';
                        const invDate = inv.invoiceDate
                            ? new Date(inv.invoiceDate).toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: 'numeric' })
                            : '—';

                        return (
                            <div key={inv._id} className="p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-sm font-bold text-gray-900">{inv.invoiceNumber}</span>
                                            <Badge variant="danger">{items.length} item{items.length === 1 ? '' : 's'}</Badge>
                                            <span className="text-xs text-gray-500">{invDate}</span>
                                        </div>
                                        <p className="text-xs text-gray-600 mt-0.5">
                                            <span className="font-semibold text-gray-800">{customerName}</span>
                                            {customerPhone && <span className="text-gray-500"> · {customerPhone}</span>}
                                            <span className="text-gray-400"> · Total: </span>
                                            <span className="font-semibold text-gray-900 tabular-nums">{fmt(inv.grandTotal)}</span>
                                        </p>
                                    </div>
                                    {items.length > 0 && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-8 px-3 text-xs font-semibold border-rose-200 text-rose-700 hover:bg-rose-50"
                                            onClick={() => onReturnAllFromInvoice(inv)}
                                        >
                                            <PackageCheck size={13} className="mr-1.5" /> Return All Items
                                        </Button>
                                    )}
                                </div>

                                {items.length === 0 ? (
                                    <p className="text-xs text-gray-400">No line items recorded on this invoice.</p>
                                ) : (
                                    <div className="space-y-1.5">
                                        {items.map((item, idx) => {
                                            const itemKey = item._id || item.productId || idx;
                                            const maxQty = Math.max(1, Number(item.quantity) || 1);
                                            const selectedQty = getQty(inv._id, itemKey, maxQty);
                                            const unitPrice = Number(item.unitPrice) || 0;

                                            return (
                                                <div
                                                    key={itemKey}
                                                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-50/80 border border-gray-100 hover:border-rose-200 transition-colors"
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-xs font-semibold text-gray-900 truncate">
                                                            {item.productName || item.description || 'Item'}
                                                        </p>
                                                        <p className="text-[11px] text-gray-500 tabular-nums">
                                                            {item.productCode && <span className="font-mono mr-1.5">{item.productCode}</span>}
                                                            Bought: <span className="font-semibold text-gray-700">{maxQty}</span> × {fmt(unitPrice)}
                                                        </p>
                                                    </div>

                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-lg px-2 h-8">
                                                            <span className="text-[10px] font-semibold text-gray-400">QTY</span>
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                max={maxQty}
                                                                value={selectedQty}
                                                                onChange={(e) => setQty(inv._id, itemKey, e.target.value, maxQty)}
                                                                className="w-11 text-center text-xs font-bold text-gray-900 focus:outline-none tabular-nums"
                                                            />
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                onAddReturnItem({
                                                                    productId: item.productId?._id || item.productId,
                                                                    name: item.productName || item.description || 'Returned Item',
                                                                    code: item.productCode || '',
                                                                    price: unitPrice,
                                                                    qty: selectedQty,
                                                                    maxQty,
                                                                    invoiceId: inv._id,
                                                                    invoiceNumber: inv.invoiceNumber,
                                                                    invoiceCustomer: inv.customerId || inv.customerSnapshot,
                                                                })
                                                            }
                                                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors shadow-xs"
                                                        >
                                                            <RotateCcw size={12} /> Return
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
