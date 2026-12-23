import { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    Plus, Search, Eye, FileText, ShoppingCart, CreditCard,
    CheckCircle2, AlertTriangle, Wallet, Receipt, RotateCcw,
} from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import { useInvoices, useAgingSummary } from '../features/invoices/useInvoices';
import { useAuthStore } from '../store/authStore';

const paymentStatusVariant = {
    unpaid: 'warning',
    partially_paid: 'info',
    paid: 'success',
    overdue: 'danger',
    cancelled: 'default',
    written_off: 'default',
};

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(Number(n) || 0);

const fmtDate = (d) =>
    d ? new Date(d).toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

const fmtTime = (d) =>
    d ? new Date(d).toLocaleTimeString('en-LK', { hour: '2-digit', minute: '2-digit' }) : '';

const resolveSalesRep = (row) => {
    const direct = row.salesRepId;
    if (direct && (direct.firstName || direct.lastName)) {
        return `${direct.firstName || ''} ${direct.lastName || ''}`.trim();
    }
    const orderRep = Array.isArray(row.salesOrderIds) ? row.salesOrderIds[0]?.salesRepId : null;
    if (orderRep && (orderRep.firstName || orderRep.lastName)) {
        return `${orderRep.firstName || ''} ${orderRep.lastName || ''}`.trim();
    }
    return '—';
};

export default function InvoiceOrdersPage() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { user } = useAuthStore();
    const canCreate = ['admin', 'manager', 'accountant', 'sales_manager', 'sales_rep'].includes(user?.role);

    const activeTab = searchParams.get('tab') === 'credit' ? 'credit' : 'all';

    const [filters, setFilters] = useState({
        search: '',
        paymentStatus: '',
        agingBucket: '',
        page: 1,
        limit: 15,
    });

    const queryParams = useMemo(() => {
        const params = {
            page: filters.page,
            limit: filters.limit,
        };
        if (filters.search.trim()) params.search = filters.search.trim();
        if (activeTab === 'credit') {
            params.paymentStatus = filters.paymentStatus || 'unpaid,partially_paid,overdue';
            if (filters.agingBucket) params.agingBucket = filters.agingBucket;
        } else {
            if (filters.paymentStatus) params.paymentStatus = filters.paymentStatus;
        }
        return params;
    }, [filters, activeTab]);

    const { data, isLoading } = useInvoices(queryParams);
    const { data: agingData } = useAgingSummary();

    const invoices = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;
    const creditSummary = data?.creditSummary || {
        totalCredit: 0,
        totalCollected: 0,
        outstandingBalance: 0,
        creditCount: 0,
    };
    const aging = agingData?.data || { buckets: {}, counts: {}, totalOutstanding: 0 };

    const switchTab = (tab) => {
        const next = new URLSearchParams(searchParams);
        if (tab === 'credit') next.set('tab', 'credit');
        else next.delete('tab');
        setSearchParams(next, { replace: true });
        setFilters((f) => ({ ...f, paymentStatus: '', agingBucket: '', page: 1 }));
    };

    const hasFilters = Boolean(filters.search.trim() || filters.paymentStatus || filters.agingBucket);

    const columns = [
        {
            key: 'invoiceNumber',
            label: 'Invoice #',
            width: '140px',
            render: (r) => (
                <div>
                    <span className="font-mono text-xs font-semibold text-indigo-700">
                        {r.invoiceNumber}
                    </span>
                    {Array.isArray(r.salesOrderIds) && r.salesOrderIds[0]?.orderNumber && (
                        <p className="text-[10px] text-gray-400 font-mono">{r.salesOrderIds[0].orderNumber}</p>
                    )}
                </div>
            ),
        },
        {
            key: 'invoiceDate',
            label: 'Date & Time',
            render: (r) => {
                const dt = r.invoiceDate || r.createdAt;
                return (
                    <div className="whitespace-nowrap">
                        <p className="text-xs font-medium text-gray-900">{fmtDate(dt)}</p>
                        <p className="text-[11px] text-gray-500">{fmtTime(dt)}</p>
                    </div>
                );
            },
        },
        {
            key: 'customer',
            label: 'Customer',
            render: (r) => (
                <div>
                    <p className="font-medium text-gray-900 text-sm">
                        {r.customerSnapshot?.name || r.customerId?.displayName || '—'}
                    </p>
                    {(r.customerId?.primaryContact?.phone || r.customerSnapshot?.phone) && (
                        <p className="text-xs text-gray-500">
                            {r.customerId?.primaryContact?.phone || r.customerSnapshot?.phone}
                        </p>
                    )}
                </div>
            ),
        },
        {
            key: 'salesRep',
            label: 'Sales Rep',
            render: (r) => <span className="text-xs font-medium text-gray-700">{resolveSalesRep(r)}</span>,
        },
        {
            key: 'source',
            label: 'Source',
            render: (r) => {
                const isPos = r.source === 'pos';
                const isSalesOrder = r.source === 'sales_order' || (!r.source && Array.isArray(r.salesOrderIds) && r.salesOrderIds.length > 0);
                if (isPos) {
                    return (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100 whitespace-nowrap">
                            POS Terminal
                        </span>
                    );
                }
                if (isSalesOrder) {
                    return (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-100 whitespace-nowrap">
                            Sales Order
                        </span>
                    );
                }
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                        Manual Invoice
                    </span>
                );
            },
        },
        {
            key: 'grandTotal',
            label: 'Total',
            render: (r) => <span className="font-semibold text-sm text-gray-900 tabular-nums">{fmt(r.grandTotal)}</span>,
        },
        {
            key: 'balanceDue',
            label: 'Outstanding',
            render: (r) => (
                r.balanceDue > 0 ? (
                    <div>
                        <span className="font-bold text-sm text-rose-600 tabular-nums">{fmt(r.balanceDue)}</span>
                        {r.amountPaid > 0 && (
                            <p className="text-[10px] text-emerald-600 font-medium tabular-nums">
                                Paid: {fmt(r.amountPaid)}
                            </p>
                        )}
                    </div>
                ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                        <CheckCircle2 size={11} /> Paid
                    </span>
                )
            ),
        },
        {
            key: 'paymentStatus',
            label: 'Status',
            render: (r) => (
                <div className="flex flex-col items-start gap-0.5">
                    <Badge variant={paymentStatusVariant[r.paymentStatus] || 'default'}>
                        {(r.paymentStatus || 'unpaid').replace('_', ' ')}
                    </Badge>
                    {r.daysPastDue > 0 && (
                        <span className="text-[10px] font-semibold text-red-600">{r.daysPastDue}d overdue</span>
                    )}
                </div>
            ),
        },
        {
            key: 'actions',
            label: 'Action',
            width: activeTab === 'credit' ? '140px' : '80px',
            render: (r) => (
                <div className="flex items-center justify-end gap-1">
                    {activeTab === 'credit' && r.balanceDue > 0 && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); navigate(`/payments/new?invoiceId=${r._id}`); }}
                            className="px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors"
                            title="Record payment"
                        >
                            Pay
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); navigate(`/invoices/${r._id}`); }}
                        className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                        title="View invoice details"
                    >
                        <Eye size={16} />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <PageHeader
                title="Invoice Orders"
                description="Unified sales orders, customer invoices, credit balances, and returns"
                actions={
                    canCreate && (
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" onClick={() => navigate('/pos')}>
                                <ShoppingCart size={15} className="mr-1.5" /> POS Terminal
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => navigate('/sales-orders/new')}>
                                <Plus size={15} className="mr-1.5" /> New Order
                            </Button>
                            <Button variant="primary" size="sm" onClick={() => navigate('/invoices/new')}>
                                <Receipt size={15} className="mr-1.5" /> Manual Invoice
                            </Button>
                        </div>
                    )
                }
            />

            {/* View Switcher: All Invoice Orders | Credit Invoices */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 bg-white border border-gray-200 rounded-xl shadow-xs">
                    <button
                        type="button"
                        onClick={() => switchTab('all')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                            activeTab === 'all'
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                        }`}
                    >
                        <FileText size={15} /> All Invoice Orders
                    </button>
                    <button
                        type="button"
                        onClick={() => switchTab('credit')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                            activeTab === 'credit'
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                        }`}
                    >
                        <CreditCard size={15} /> Credit Invoices
                        {creditSummary.creditCount > 0 && (
                            <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    activeTab === 'credit' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                                }`}
                            >
                                {creditSummary.creditCount}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* Upgraded Credit Invoices KPI Summary + Aging Buckets */}
            {activeTab === 'credit' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <Card className="p-5 border-l-4 border-l-indigo-500">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Credit</p>
                                    <p className="text-xl font-extrabold text-gray-900 tabular-nums mt-1">
                                        {fmt(creditSummary.totalCredit)}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Across {creditSummary.creditCount} credit invoice{creditSummary.creditCount === 1 ? '' : 's'}
                                    </p>
                                </div>
                                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                                    <CreditCard size={22} />
                                </div>
                            </div>
                        </Card>

                        <Card className="p-5 border-l-4 border-l-emerald-500">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Collected</p>
                                    <p className="text-xl font-extrabold text-emerald-700 tabular-nums mt-1">
                                        {fmt(creditSummary.totalCollected)}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        {creditSummary.totalCredit > 0
                                            ? `${((creditSummary.totalCollected / creditSummary.totalCredit) * 100).toFixed(1)}% collection rate`
                                            : 'Partial & full settlements'}
                                    </p>
                                </div>
                                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                    <Wallet size={22} />
                                </div>
                            </div>
                        </Card>

                        <Card className="p-5 border-l-4 border-l-rose-500">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Outstanding Balance</p>
                                    <p className="text-xl font-extrabold text-rose-600 tabular-nums mt-1">
                                        {fmt(creditSummary.outstandingBalance)}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-0.5">Remaining receivable</p>
                                </div>
                                <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                                    <AlertTriangle size={22} />
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* Aging Filter Buckets */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                        {[
                            { key: 'current', label: 'Current', cls: 'bg-emerald-50/80 text-emerald-800 border-emerald-200' },
                            { key: '1_30', label: '1–30 Days', cls: 'bg-amber-50/80 text-amber-800 border-amber-200' },
                            { key: '31_60', label: '31–60 Days', cls: 'bg-orange-50/80 text-orange-800 border-orange-200' },
                            { key: '61_90', label: '61–90 Days', cls: 'bg-rose-50/80 text-rose-800 border-rose-200' },
                            { key: '91_plus', label: '90+ Days', cls: 'bg-red-100/80 text-red-900 border-red-300' },
                        ].map((b) => (
                            <button
                                key={b.key}
                                type="button"
                                onClick={() =>
                                    setFilters((f) => ({
                                        ...f,
                                        agingBucket: f.agingBucket === b.key ? '' : b.key,
                                        page: 1,
                                    }))
                                }
                                className={`border rounded-xl p-3 text-left transition-all ${b.cls} ${
                                    filters.agingBucket === b.key ? 'ring-2 ring-offset-1 ring-indigo-500 shadow-xs' : 'hover:shadow-xs'
                                }`}
                            >
                                <p className="text-[11px] font-semibold uppercase tracking-wide">{b.label}</p>
                                <p className="text-sm font-extrabold tabular-nums mt-0.5">{fmt(aging.buckets?.[b.key] || 0)}</p>
                                <p className="text-[11px] opacity-75">{aging.counts?.[b.key] || 0} invoice(s)</p>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Main Table Card */}
            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[220px]">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search by invoice # or customer..."
                            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                            value={filters.search}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-48">
                        <Select
                            placeholder={activeTab === 'credit' ? 'All Open Credit' : 'All Statuses'}
                            options={
                                activeTab === 'credit'
                                    ? [
                                        { value: 'unpaid', label: 'Unpaid' },
                                        { value: 'partially_paid', label: 'Partially Paid' },
                                        { value: 'overdue', label: 'Overdue' },
                                    ]
                                    : [
                                        { value: 'paid', label: 'Paid' },
                                        { value: 'unpaid', label: 'Unpaid' },
                                        { value: 'partially_paid', label: 'Partially Paid' },
                                        { value: 'overdue', label: 'Overdue' },
                                        { value: 'cancelled', label: 'Cancelled' },
                                    ]
                            }
                            value={filters.paymentStatus}
                            onChange={(e) => setFilters((f) => ({ ...f, paymentStatus: e.target.value, page: 1 }))}
                        />
                    </div>
                    {hasFilters && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setFilters({ search: '', paymentStatus: '', agingBucket: '', page: 1, limit: 15 })}
                        >
                            <RotateCcw size={13} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading invoice orders...</div>
                ) : invoices.length === 0 ? (
                    <EmptyState
                        icon={FileText}
                        title={activeTab === 'credit' ? 'No credit invoices found' : 'No invoice orders yet'}
                        description={
                            hasFilters
                                ? 'Try adjusting your search or status filter.'
                                : 'Complete a sale in POS Terminal or create an invoice order to see records here.'
                        }
                        action={
                            canCreate && (
                                <Button variant="primary" onClick={() => navigate('/pos')}>
                                    <ShoppingCart size={15} className="mr-1.5" /> Open POS Terminal
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <Table
                            columns={columns}
                            data={invoices}
                            onRowClick={(r) => navigate(`/invoices/${r._id}`)}
                        />
                        <Pagination
                            page={filters.page}
                            totalPages={totalPages}
                            total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                        />
                    </>
                )}
            </Card>
        </div>
    );
}
