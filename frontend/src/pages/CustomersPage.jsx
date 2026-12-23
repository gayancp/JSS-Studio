import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Eye, Search, Trash2, Users, AlertTriangle, Ban, CheckCircle,
    FileDown, FileText, RotateCcw, ShoppingCart, ArrowUpDown, Building2, Calendar,
} from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { customersApi } from '../features/customers/customersApi';
import {
    useCustomers, useDeleteCustomer, useToggleCreditHold,
} from '../features/customers/useCustomers';
import { exportCustomerReportPdf } from '../features/customers/customerReportPdf';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useCompanySettings } from '../features/settings/useSettings';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    active: 'success',
    inactive: 'default',
    prospect: 'info',
    on_hold: 'warning',
    blacklisted: 'danger',
};

const SORT_OPTIONS = [
    { value: 'createdAt:desc', label: 'Newest First' },
    { value: 'creditStatus.currentBalance:desc', label: 'Highest Outstanding Balance' },
    { value: 'creditStatus.currentBalance:asc', label: 'Lowest Outstanding Balance' },
    { value: 'displayName:asc', label: 'Customer Name (A–Z)' },
];

const DEFAULT_FILTERS = {
    search: '',
    warehouseId: 'all',
    status: '',
    minBalance: '',
    maxBalance: '',
    sort: 'createdAt:desc',
    page: 1,
    limit: 10,
};

export default function CustomersPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canDelete = ['admin', 'manager'].includes(user?.role);
    const canHoldCredit = ['admin', 'manager', 'accountant'].includes(user?.role);

    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [viewingCustomer, setViewingCustomer] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [togglingHold, setTogglingHold] = useState(null);
    const [holdReason, setHoldReason] = useState('');
    const [isExportingPdf, setIsExportingPdf] = useState(false);
    const [reportPreview, setReportPreview] = useState(null);

    const { data: settingsRes } = useCompanySettings();
    const companyName = settingsRes?.data?.companyName || 'JSS Studio';

    const { data: warehousesRes } = useWarehouses({ isActive: true });
    const branches = useMemo(() => {
        const raw = warehousesRes?.data;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.warehouses)) return raw.warehouses;
        return [];
    }, [warehousesRes]);

    const activeBranchLabel = useMemo(() => {
        if (!filters.warehouseId || filters.warehouseId === 'all') return 'All Branches';
        const match = branches.find((b) => b._id === filters.warehouseId);
        return match ? match.name : 'Selected Branch';
    }, [filters.warehouseId, branches]);

    const queryParams = useMemo(() => {
        const [sortBy, sortOrder] = (filters.sort || 'createdAt:desc').split(':');
        const params = {
            page: filters.page,
            limit: filters.limit,
            sortBy,
            sortOrder,
        };
        if (filters.search.trim()) params.search = filters.search.trim();
        if (filters.warehouseId && filters.warehouseId !== 'all') params.warehouseId = filters.warehouseId;
        if (filters.status) params.status = filters.status;
        if (filters.minBalance !== '') params.minBalance = filters.minBalance;
        if (filters.maxBalance !== '') params.maxBalance = filters.maxBalance;
        return params;
    }, [filters]);

    const { data, isLoading } = useCustomers(queryParams);
    const deleteMutation = useDeleteCustomer();
    const holdMutation = useToggleCreditHold();

    const customers = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;
    const summary = data?.summary || { totalOutstanding: 0, overdueCount: 0, onCreditHoldCount: 0 };

    const activeSortLabel = SORT_OPTIONS.find((o) => o.value === filters.sort)?.label || 'Newest First';
    const hasActiveFilters = Boolean(
        filters.search.trim() ||
        (filters.warehouseId && filters.warehouseId !== 'all') ||
        filters.status ||
        filters.minBalance !== '' ||
        filters.maxBalance !== '' ||
        filters.sort !== 'createdAt:desc'
    );

    const formatMoney = (n) =>
        new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);

    const formatDate = (d) => {
        if (!d) return '—';
        const parsed = new Date(d);
        return Number.isNaN(parsed.getTime())
            ? '—'
            : parsed.toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: 'numeric' });
    };

    const fetchAllFilteredForReport = async () => {
        const res = await customersApi.list({
            ...queryParams,
            page: 1,
            limit: 1000,
        });
        return {
            customers: res?.data || [],
            summary: res?.summary || summary,
        };
    };

    const handleDownloadPdf = async (preloaded = null) => {
        try {
            setIsExportingPdf(true);
            const payload = preloaded || (await fetchAllFilteredForReport());
            exportCustomerReportPdf({
                customers: payload.customers,
                summary: payload.summary,
                filters: {
                    search: filters.search.trim(),
                    branchLabel: filters.warehouseId !== 'all' ? activeBranchLabel : '',
                    status: filters.status,
                    minBalance: filters.minBalance,
                    maxBalance: filters.maxBalance,
                    sortLabel: activeSortLabel,
                },
                companyName,
            });
            toast.success(`Customer report exported (${payload.customers.length} customer${payload.customers.length === 1 ? '' : 's'})`);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to generate PDF report');
        } finally {
            setIsExportingPdf(false);
        }
    };

    const handleOpenReportPreview = async () => {
        try {
            setIsExportingPdf(true);
            const payload = await fetchAllFilteredForReport();
            setReportPreview(payload);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to load customer report');
        } finally {
            setIsExportingPdf(false);
        }
    };

    const columns = [
        {
            key: 'displayName', label: 'Customer',
            render: (r) => (
                <div>
                    <p className="font-medium text-gray-900 flex items-center gap-2">
                        {r.displayName}
                        {r.creditStatus?.onCreditHold && (
                            <span title="On credit hold"><Ban size={14} className="text-red-500" /></span>
                        )}
                        {r.creditStatus?.isOverdue && (
                            <span title="Overdue"><AlertTriangle size={14} className="text-amber-500" /></span>
                        )}
                    </p>
                    {r.companyName && r.companyName !== r.displayName && (
                        <p className="text-xs text-gray-500">{r.companyName}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                        {r.warehouseId?.name && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                                <Building2 size={10} /> {r.warehouseId.name}
                            </span>
                        )}
                        {r.analytics?.lastOrderDate && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-gray-500">
                                <Calendar size={10} /> Last visit: {formatDate(r.analytics.lastOrderDate)}
                            </span>
                        )}
                    </div>
                </div>
            ),
        },
        {
            key: 'contact', label: 'Contact',
            render: (r) => (
                <div className="text-xs">
                    {r.primaryContact?.name && <p className="font-medium text-gray-800">{r.primaryContact.name}</p>}
                    {r.primaryContact?.phone && <p className="text-gray-600">{r.primaryContact.phone}</p>}
                    {r.primaryContact?.email && <p className="text-gray-400">{r.primaryContact.email}</p>}
                    {!r.primaryContact?.name && !r.primaryContact?.phone && !r.primaryContact?.email && (
                        <span className="text-gray-400">—</span>
                    )}
                </div>
            ),
        },
        {
            key: 'creditStatus', label: 'Outstanding',
            render: (r) => {
                const bal = r.creditStatus?.currentBalance || 0;
                if (bal === 0) return <span className="text-gray-400 text-xs tabular-nums">LKR 0.00</span>;
                return (
                    <span className={`tabular-nums font-semibold text-sm ${r.creditStatus?.isOverdue ? 'text-red-600' : 'text-gray-900'}`}>
                        LKR {formatMoney(bal)}
                    </span>
                );
            },
        },
        {
            key: 'status', label: 'Status',
            render: (r) => <Badge variant={statusVariant[r.status] || 'default'}>{r.status}</Badge>,
        },
        {
            key: 'actions', label: 'Action', width: '130px',
            render: (r) => (
                <div className="flex gap-1">
                    <button
                        onClick={(e) => { e.stopPropagation(); setViewingCustomer(r); }}
                        className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                        title="View customer details"
                    >
                        <Eye size={16} />
                    </button>
                    {canHoldCredit && (
                        <button
                            onClick={(e) => { e.stopPropagation(); setTogglingHold(r); setHoldReason(''); }}
                            className="p-1.5 text-gray-500 hover:bg-gray-100 rounded"
                            title={r.creditStatus?.onCreditHold ? 'Remove credit hold' : 'Place on credit hold'}
                        >
                            {r.creditStatus?.onCreditHold ? <CheckCircle size={16} className="text-green-600" /> : <Ban size={16} />}
                        </button>
                    )}
                    {canDelete && (
                        <button
                            onClick={(e) => { e.stopPropagation(); setDeleting(r); }}
                            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Delete"
                        >
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
            ),
        },
    ];

    const handleDelete = async () => {
        await deleteMutation.mutateAsync(deleting._id);
        setDeleting(null);
    };

    const handleToggleHold = async () => {
        await holdMutation.mutateAsync({ id: togglingHold._id, reason: holdReason });
        setTogglingHold(null);
    };

    return (
        <div>
            <PageHeader
                title="Customers"
                description="Customers are automatically added and updated during POS Terminal checkout"
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant="outline"
                            onClick={handleOpenReportPreview}
                            disabled={isExportingPdf}
                        >
                            <FileText size={16} className="mr-1.5" /> Customer Report
                        </Button>
                        <Button
                            variant="primary"
                            onClick={() => handleDownloadPdf()}
                            disabled={isExportingPdf}
                        >
                            <FileDown size={16} className="mr-1.5" />
                            {isExportingPdf ? 'Generating...' : 'Export PDF'}
                        </Button>
                    </div>
                }
            />

            {/* Filtered Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
                <Card className="p-4">
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Matching Customers</p>
                    <p className="text-xl font-bold text-gray-900 tabular-nums mt-1">{total}</p>
                </Card>
                <Card className="p-4">
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Outstanding Balance</p>
                    <p className="text-[11px] font-semibold text-gray-500 leading-none mt-1">LKR</p>
                    <p className="text-xl font-bold text-indigo-700 tabular-nums leading-tight">
                        {formatMoney(summary.totalOutstanding)}
                    </p>
                </Card>
                <Card className="p-4">
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Overdue / Credit Hold</p>
                    <p className="text-xl font-bold text-gray-900 tabular-nums mt-1">
                        <span className={summary.overdueCount > 0 ? 'text-red-600' : 'text-gray-900'}>
                            {summary.overdueCount}
                        </span>
                        <span className="text-gray-300 mx-1.5">/</span>
                        <span className={summary.onCreditHoldCount > 0 ? 'text-amber-600' : 'text-gray-900'}>
                            {summary.onCreditHoldCount}
                        </span>
                    </p>
                </Card>
            </div>

            <Card>
                {/* Branch / Warehouse Filter Chips */}
                <div className="px-4 pt-4 pb-3 border-b border-gray-100 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-gray-500 flex items-center gap-1 mr-1">
                        <Building2 size={13} className="text-indigo-600" /> Branch:
                    </span>
                    <button
                        type="button"
                        onClick={() => setFilters((f) => ({ ...f, warehouseId: 'all', page: 1 }))}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                            filters.warehouseId === 'all'
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                        }`}
                    >
                        All Branches
                    </button>
                    {branches.map((b) => {
                        const selected = filters.warehouseId === b._id;
                        return (
                            <button
                                key={b._id}
                                type="button"
                                onClick={() => setFilters((f) => ({ ...f, warehouseId: b._id, page: 1 }))}
                                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                                    selected
                                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                {b.name}
                            </button>
                        );
                    })}
                </div>

                {/* Search, Balance Range, Status & Sort Controls */}
                <div className="p-4 border-b border-gray-200 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        {/* Search */}
                        <div className="relative md:col-span-4">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search customer by name, phone, or email..."
                                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 text-sm"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                            />
                        </div>

                        {/* Min Balance */}
                        <div className="md:col-span-2">
                            <input
                                type="number"
                                min="0"
                                step="any"
                                placeholder="Min Balance (LKR)"
                                aria-label="Minimum Balance"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 text-sm"
                                value={filters.minBalance}
                                onChange={(e) => setFilters((f) => ({ ...f, minBalance: e.target.value, page: 1 }))}
                            />
                        </div>

                        {/* Max Balance */}
                        <div className="md:col-span-2">
                            <input
                                type="number"
                                min="0"
                                step="any"
                                placeholder="Max Balance (LKR)"
                                aria-label="Maximum Balance"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 text-sm"
                                value={filters.maxBalance}
                                onChange={(e) => setFilters((f) => ({ ...f, maxBalance: e.target.value, page: 1 }))}
                            />
                        </div>

                        {/* Status Filter */}
                        <div className="md:col-span-2">
                            <Select
                                placeholder="All Statuses"
                                options={[
                                    { value: 'active', label: 'Active' },
                                    { value: 'on_hold', label: 'On Hold' },
                                    { value: 'inactive', label: 'Inactive' },
                                    { value: 'prospect', label: 'Prospect' },
                                    { value: 'blacklisted', label: 'Blacklisted' },
                                ]}
                                value={filters.status}
                                onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                            />
                        </div>

                        {/* Sort Selector */}
                        <div className="md:col-span-2 relative">
                            <select
                                aria-label="Sort customers"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 text-sm bg-white"
                                value={filters.sort}
                                onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value, page: 1 }))}
                            >
                                {SORT_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Quick Balance Sort Chips + Reset */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-gray-500 flex items-center gap-1 mr-1">
                                <ArrowUpDown size={12} /> Quick Sort:
                            </span>
                            <button
                                type="button"
                                onClick={() => setFilters((f) => ({ ...f, sort: 'creditStatus.currentBalance:desc', page: 1 }))}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                    filters.sort === 'creditStatus.currentBalance:desc'
                                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                Highest Credit / Outstanding
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilters((f) => ({ ...f, sort: 'creditStatus.currentBalance:asc', page: 1 }))}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                    filters.sort === 'creditStatus.currentBalance:asc'
                                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                Lowest Balance
                            </button>
                            <button
                                type="button"
                                onClick={() => setFilters((f) => ({ ...f, minBalance: '1', sort: 'creditStatus.currentBalance:desc', page: 1 }))}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                    filters.minBalance === '1'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                With Outstanding Only
                            </button>
                        </div>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={() => setFilters(DEFAULT_FILTERS)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-900"
                            >
                                <RotateCcw size={12} /> Reset Filters
                            </button>
                        )}
                    </div>
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading customers...</div>
                ) : customers.length === 0 ? (
                    <EmptyState
                        icon={Users}
                        title="No customers found"
                        description={
                            hasActiveFilters
                                ? 'No customers match your current search or balance filters.'
                                : 'Customers are automatically created when details are entered during POS Terminal checkout.'
                        }
                        action={
                            hasActiveFilters ? (
                                <Button variant="outline" onClick={() => setFilters(DEFAULT_FILTERS)}>
                                    <RotateCcw size={15} className="mr-1.5" /> Clear Filters
                                </Button>
                            ) : (
                                <Button variant="primary" onClick={() => navigate('/pos')}>
                                    <ShoppingCart size={16} className="mr-1.5" /> Open POS Terminal
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={customers} />
                        <Pagination
                            page={filters.page}
                            totalPages={totalPages}
                            total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                        />
                    </>
                )}
            </Card>

            {/* Read-Only Customer Details Modal */}
            <Modal
                isOpen={!!viewingCustomer}
                onClose={() => setViewingCustomer(null)}
                title="Customer Details"
                size="md"
            >
                {viewingCustomer && (
                    <div className="space-y-4 text-sm">
                        <div className="flex items-start justify-between gap-3 pb-3 border-b">
                            <div>
                                <h3 className="text-base font-bold text-gray-900">{viewingCustomer.displayName}</h3>
                                {viewingCustomer.companyName && viewingCustomer.companyName !== viewingCustomer.displayName && (
                                    <p className="text-xs text-gray-500">{viewingCustomer.companyName}</p>
                                )}
                            </div>
                            <Badge variant={statusVariant[viewingCustomer.status] || 'default'}>
                                {viewingCustomer.status}
                            </Badge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-3 bg-gray-50 rounded-lg">
                                <p className="text-xs text-gray-500">Primary Contact</p>
                                <p className="font-medium text-gray-900 mt-0.5">
                                    {viewingCustomer.primaryContact?.name || '—'}
                                </p>
                                <p className="text-xs text-gray-600 mt-0.5">
                                    Phone: {viewingCustomer.primaryContact?.phone || '—'}
                                </p>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Email: {viewingCustomer.primaryContact?.email || '—'}
                                </p>
                            </div>
                            <div className="p-3 bg-gray-50 rounded-lg">
                                <p className="text-xs text-gray-500">Outstanding Balance</p>
                                <p className={`text-base font-bold tabular-nums mt-0.5 ${viewingCustomer.creditStatus?.isOverdue ? 'text-red-600' : 'text-gray-900'}`}>
                                    LKR {formatMoney(viewingCustomer.creditStatus?.currentBalance || 0)}
                                </p>
                                {viewingCustomer.creditStatus?.onCreditHold && (
                                    <p className="text-xs text-red-600 mt-1">
                                        On Credit Hold{viewingCustomer.creditStatus?.creditHoldReason ? `: ${viewingCustomer.creditStatus.creditHoldReason}` : ''}
                                    </p>
                                )}
                            </div>
                            <div className="p-3 bg-gray-50 rounded-lg">
                                <p className="text-xs text-gray-500">Branch / Warehouse</p>
                                <p className="font-semibold text-gray-900 mt-0.5">
                                    {viewingCustomer.warehouseId?.name || 'Unassigned'}
                                </p>
                            </div>
                            <div className="p-3 bg-gray-50 rounded-lg">
                                <p className="text-xs text-gray-500">Last Visit / Purchase</p>
                                <p className="font-semibold text-gray-900 mt-0.5">
                                    {formatDate(viewingCustomer.analytics?.lastOrderDate)}
                                </p>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Total Orders: {viewingCustomer.analytics?.totalOrders || 0}
                                </p>
                            </div>
                        </div>

                        <p className="text-xs text-gray-500 bg-indigo-50/70 border border-indigo-100 rounded-lg p-3">
                            Customer records are automatically created and updated from the POS Terminal during checkout.
                        </p>

                        <div className="flex justify-end pt-2">
                            <Button variant="outline" onClick={() => setViewingCustomer(null)}>Close</Button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Customer Report Preview Modal */}
            <Modal
                isOpen={!!reportPreview}
                onClose={() => setReportPreview(null)}
                title="Customer Report Preview"
                size="lg"
            >
                {reportPreview && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="p-3 bg-gray-50 rounded-lg">
                                <p className="text-xs text-gray-500">Customers</p>
                                <p className="text-lg font-bold text-gray-900">{reportPreview.customers.length}</p>
                            </div>
                            <div className="p-3 bg-gray-50 rounded-lg">
                                <p className="text-xs text-gray-500">Total Outstanding</p>
                                <p className="text-lg font-bold text-indigo-700 tabular-nums">
                                    LKR {formatMoney(reportPreview.summary?.totalOutstanding)}
                                </p>
                            </div>
                            <div className="p-3 bg-gray-50 rounded-lg">
                                <p className="text-xs text-gray-500">Overdue / Hold</p>
                                <p className="text-lg font-bold text-gray-900">
                                    {reportPreview.summary?.overdueCount || 0} / {reportPreview.summary?.onCreditHoldCount || 0}
                                </p>
                            </div>
                        </div>

                        <div className="max-h-72 overflow-y-auto border border-gray-200 rounded-lg">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-gray-50 text-gray-600 uppercase sticky top-0">
                                    <tr>
                                        <th className="px-3 py-2">Customer</th>
                                        <th className="px-3 py-2">Contact</th>
                                        <th className="px-3 py-2 text-right">Outstanding</th>
                                        <th className="px-3 py-2">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {reportPreview.customers.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-3 py-6 text-center text-gray-400">
                                                No matching customers for current filters
                                            </td>
                                        </tr>
                                    ) : (
                                        reportPreview.customers.map((c) => (
                                            <tr key={c._id}>
                                                <td className="px-3 py-2 font-medium text-gray-900">{c.displayName}</td>
                                                <td className="px-3 py-2 text-gray-600">
                                                    {c.primaryContact?.phone || c.primaryContact?.name || '—'}
                                                </td>
                                                <td className="px-3 py-2 text-right font-semibold tabular-nums">
                                                    LKR {formatMoney(c.creditStatus?.currentBalance || 0)}
                                                </td>
                                                <td className="px-3 py-2 capitalize">{c.status}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="outline" onClick={() => setReportPreview(null)}>Close</Button>
                            <Button
                                variant="primary"
                                onClick={() => handleDownloadPdf(reportPreview)}
                                disabled={isExportingPdf}
                            >
                                <FileDown size={15} className="mr-1.5" /> Download PDF
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={handleDelete}
                title="Delete Customer"
                message={`Delete "${deleting?.displayName}"? This is a soft delete.`}
                confirmText="Delete"
                variant="danger"
                loading={deleteMutation.isPending}
            />

            <ConfirmDialog
                isOpen={!!togglingHold}
                onClose={() => setTogglingHold(null)}
                onConfirm={handleToggleHold}
                title={togglingHold?.creditStatus?.onCreditHold ? 'Remove Credit Hold' : 'Place on Credit Hold'}
                message={
                    togglingHold?.creditStatus?.onCreditHold
                        ? `Remove credit hold for "${togglingHold?.displayName}"? They will be able to place orders again.`
                        : (
                            <div>
                                <p className="mb-3">Place "{togglingHold?.displayName}" on credit hold?</p>
                                <input
                                    type="text"
                                    placeholder="Reason (required)"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                                    value={holdReason}
                                    onChange={(e) => setHoldReason(e.target.value)}
                                />
                            </div>
                        )
                }
                confirmText={togglingHold?.creditStatus?.onCreditHold ? 'Remove Hold' : 'Place Hold'}
                variant={togglingHold?.creditStatus?.onCreditHold ? 'primary' : 'danger'}
                loading={holdMutation.isPending}
            />
        </div>
    );
}
