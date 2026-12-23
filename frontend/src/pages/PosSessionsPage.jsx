import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
    X, RefreshCw, Clock, User, ArrowDownRight, ArrowUpRight,
    ShieldAlert, FileDown, FileSpreadsheet, Lock,
} from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import Select from '../components/ui/Select';
import Input from '../components/ui/Input';
import CloseRegisterModal from '../features/posSessions/CloseRegisterModal';
import RegisterCloseReminderBanner from '../features/posSessions/RegisterCloseReminderBanner';
import { posSessionsApi } from '../features/posSessions/posSessionsApi';
import { usersApi } from '../features/users/usersApi';
import { useCompanySettings } from '../features/settings/useSettings';
import { useAuthStore } from '../store/authStore';
import { exportTableToPdf, exportTableToExcel } from '../utils/reportExport';

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(Number(n) || 0);

const fmtDate = (d) =>
    d
        ? new Date(d).toLocaleString('en-LK', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
        : '—';

const getCashierName = (u) => {
    if (!u) return 'Unknown User';
    return `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || 'Unknown User';
};

export default function PosSessionsPage() {
    const navigate = useNavigate();
    const { user: currentUser } = useAuthStore();
    const { data: settingsRes } = useCompanySettings();
    const companyName = settingsRes?.data?.companyName || 'JSS Studio';

    const [filters, setFilters] = useState({
        userId: '',
        startDate: '',
        endDate: '',
        page: 1,
        limit: 15,
    });
    const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
    const [isExporting, setIsExporting] = useState(false);

    // Fetch logged-in cashier's active open register for Close flow & shift-end reminder
    const { data: activeSessionRes } = useQuery({
        queryKey: ['pos-sessions', 'active'],
        queryFn: posSessionsApi.getActive,
        retry: false,
    });
    const activeSession = activeSessionRes?.data || null;

    // Fetch all cashiers/users for dropdown
    const { data: usersRes } = useQuery({
        queryKey: ['users', { limit: 500 }],
        queryFn: () => usersApi.list({ limit: 500 }),
    });

    const queryParams = useMemo(() => ({
        page: filters.page,
        limit: filters.limit,
        userId: filters.userId || undefined,
        startDate: filters.startDate || undefined,
        endDate: filters.endDate || undefined,
    }), [filters]);

    // Fetch POS register sessions
    const { data: sessionsRes, isLoading, refetch } = useQuery({
        queryKey: ['pos-sessions', queryParams],
        queryFn: () => posSessionsApi.list(queryParams),
    });

    const sessions = sessionsRes?.data || [];
    const total = sessionsRes?.total || 0;
    const totalPages = sessionsRes?.totalPages || 1;
    const users = useMemo(() => usersRes?.data || [], [usersRes]);

    // Backend summary covers all filtered sessions across pages
    const summary = sessionsRes?.summary || {
        activeRegisters: sessions.filter((s) => s.status === 'open').length,
        totalCashSales: sessions.reduce((acc, s) => acc + (s.cashSales || 0), 0),
        totalCashExpenses: sessions.reduce((acc, s) => acc + (s.cashExpenses || 0), 0),
        totalDiscrepancies: sessions.reduce((acc, s) => {
            if (s.status === 'open') return acc;
            const expected = (s.openingBalance || 0) + (s.cashSales || 0) - (s.cashExpenses || 0);
            return acc + ((s.actualClosingBalance || 0) - expected);
        }, 0),
    };

    const cashierOptions = useMemo(
        () =>
            users.map((u) => ({
                value: u._id,
                label: `${getCashierName(u)}${u.email ? ` (${u.email})` : ''}`,
            })),
        [users]
    );

    const selectedCashierLabel = useMemo(() => {
        if (!filters.userId) return 'All Cashiers';
        const match = users.find((u) => u._id === filters.userId);
        return match ? getCashierName(match) : 'Selected Cashier';
    }, [filters.userId, users]);

    const clearFilters = () => {
        setFilters({ userId: '', startDate: '', endDate: '', page: 1, limit: 15 });
    };

    const hasFilters = Boolean(filters.userId || filters.startDate || filters.endDate);

    const buildExportPayload = async () => {
        const res = await posSessionsApi.list({
            userId: filters.userId || undefined,
            startDate: filters.startDate || undefined,
            endDate: filters.endDate || undefined,
            page: 1,
            limit: 1000,
        });
        const allRows = res?.data || [];
        const exportSummary = res?.summary || summary;

        const filterLines = [
            `Cashier: ${selectedCashierLabel}`,
            ...(filters.startDate ? [`From: ${filters.startDate}`] : []),
            ...(filters.endDate ? [`To: ${filters.endDate}`] : []),
        ];

        const kpis = [
            { label: 'Active Registers', value: String(exportSummary.activeRegisters) },
            { label: 'Total Cash Sales', value: fmt(exportSummary.totalCashSales) },
            { label: 'Total Cash Expenses', value: fmt(exportSummary.totalCashExpenses) },
            { label: 'Total Discrepancies', value: fmt(exportSummary.totalDiscrepancies) },
        ];

        const headers = [
            'Cashier',
            'Status',
            'Opened At',
            'Closed At',
            'Opening Bal (LKR)',
            'Cash Sales (LKR)',
            'Cash Exp (LKR)',
            'Expected Bal (LKR)',
            'Actual Bal (LKR)',
            'Discrepancy (LKR)',
            'Notes',
        ];

        const pdfRows = allRows.map((row) => {
            const expected = (row.openingBalance || 0) + (row.cashSales || 0) - (row.cashExpenses || 0);
            const diff = row.status === 'closed' ? (row.actualClosingBalance || 0) - expected : null;
            return [
                getCashierName(row.userId),
                row.status === 'open' ? 'Open' : 'Closed',
                fmtDate(row.openedAt),
                row.closedAt ? fmtDate(row.closedAt) : 'Active Session',
                fmt(row.openingBalance),
                fmt(row.cashSales),
                fmt(row.cashExpenses),
                fmt(expected),
                row.status === 'closed' ? fmt(row.actualClosingBalance) : 'Open',
                diff === null ? '—' : diff === 0 ? 'Balanced' : `${diff > 0 ? '+' : ''}${fmt(diff)}`,
                row.notes || '—',
            ];
        });

        const excelRows = allRows.map((row) => {
            const expected = (row.openingBalance || 0) + (row.cashSales || 0) - (row.cashExpenses || 0);
            const diff = row.status === 'closed' ? (row.actualClosingBalance || 0) - expected : 0;
            return [
                getCashierName(row.userId),
                row.status === 'open' ? 'Open' : 'Closed',
                fmtDate(row.openedAt),
                row.closedAt ? fmtDate(row.closedAt) : 'Active Session',
                +(row.openingBalance || 0).toFixed(2),
                +(row.cashSales || 0).toFixed(2),
                +(row.cashExpenses || 0).toFixed(2),
                +expected.toFixed(2),
                row.status === 'closed' ? +(row.actualClosingBalance || 0).toFixed(2) : '',
                row.status === 'closed' ? +diff.toFixed(2) : '',
                row.notes || '',
            ];
        });

        const pdfFoot = [
            'Total',
            `${allRows.length} session(s)`,
            '',
            '',
            '',
            fmt(exportSummary.totalCashSales),
            fmt(exportSummary.totalCashExpenses),
            '',
            '',
            fmt(exportSummary.totalDiscrepancies),
            '',
        ];

        const excelFoot = [
            'Total',
            `${allRows.length} session(s)`,
            '',
            '',
            '',
            +(exportSummary.totalCashSales || 0).toFixed(2),
            +(exportSummary.totalCashExpenses || 0).toFixed(2),
            '',
            '',
            +(exportSummary.totalDiscrepancies || 0).toFixed(2),
            '',
        ];

        return { filterLines, kpis, headers, pdfRows, excelRows, pdfFoot, excelFoot, count: allRows.length };
    };

    const handleExportPdf = async () => {
        try {
            setIsExporting(true);
            const payload = await buildExportPayload();
            exportTableToPdf({
                title: 'POS Register Sessions Report',
                companyName,
                filterLines: payload.filterLines,
                kpis: payload.kpis,
                headers: payload.headers,
                rows: payload.pdfRows,
                footRow: payload.pdfFoot,
                orientation: 'landscape',
                fileName: 'POS-Sessions-Report',
            });
            toast.success(`PDF exported (${payload.count} session${payload.count === 1 ? '' : 's'})`);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to export PDF');
        } finally {
            setIsExporting(false);
        }
    };

    const handleExportExcel = async () => {
        try {
            setIsExporting(true);
            const payload = await buildExportPayload();
            await exportTableToExcel({
                title: 'POS Sessions Report',
                companyName,
                filterLines: payload.filterLines,
                kpis: payload.kpis,
                headers: payload.headers,
                rows: payload.excelRows,
                footRow: payload.excelFoot,
                fileName: 'POS-Sessions-Report',
            });
            toast.success(`Excel exported (${payload.count} session${payload.count === 1 ? '' : 's'})`);
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to export Excel');
        } finally {
            setIsExporting(false);
        }
    };

    const columns = [
        {
            key: 'cashier',
            label: 'Cashier',
            render: (row) => {
                const name = getCashierName(row.userId);
                const isOwnOpen =
                    row.status === 'open' &&
                    currentUser?._id &&
                    String(row.userId?._id || row.userId) === String(currentUser._id);
                return (
                    <div className="flex items-center gap-2">
                        <div className="bg-indigo-50 text-indigo-700 p-1.5 rounded-full shrink-0">
                            <User size={14} />
                        </div>
                        <div className="min-w-0">
                            <span className="font-semibold text-gray-900 block truncate">{name}</span>
                            {isOwnOpen && (
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); setIsCloseModalOpen(true); }}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-900 hover:underline mt-0.5"
                                >
                                    <Lock size={10} /> Close My Register
                                </button>
                            )}
                        </div>
                    </div>
                );
            },
        },
        {
            key: 'status',
            label: 'Status',
            render: (row) => (
                <Badge variant={row.status === 'open' ? 'success' : 'default'} className="capitalize">
                    {row.status}
                </Badge>
            ),
        },
        {
            key: 'openedAt',
            label: 'Opened At',
            render: (row) => (
                <div className="flex items-center gap-1.5 text-xs text-gray-600 whitespace-nowrap">
                    <Clock size={12} className="text-gray-400" />
                    <span>{fmtDate(row.openedAt)}</span>
                </div>
            ),
        },
        {
            key: 'closedAt',
            label: 'Closed At',
            render: (row) => (
                <div className="flex items-center gap-1.5 text-xs text-gray-600 whitespace-nowrap">
                    <Clock size={12} className="text-gray-400" />
                    <span>{row.closedAt ? fmtDate(row.closedAt) : <span className="text-emerald-600 font-medium">Active Session</span>}</span>
                </div>
            ),
        },
        {
            key: 'openingBalance',
            label: 'Opening Bal',
            render: (row) => <span className="font-mono text-xs tabular-nums">{fmt(row.openingBalance)}</span>,
        },
        {
            key: 'cashSales',
            label: 'Cash Sales',
            render: (row) => <span className="font-mono text-xs text-emerald-600 font-semibold tabular-nums">+{fmt(row.cashSales)}</span>,
        },
        {
            key: 'cashExpenses',
            label: 'Cash Exp',
            render: (row) => <span className="font-mono text-xs text-rose-600 font-semibold tabular-nums">-{fmt(row.cashExpenses)}</span>,
        },
        {
            key: 'expectedClosing',
            label: 'Expected Bal',
            render: (row) => {
                const expected = (row.openingBalance || 0) + (row.cashSales || 0) - (row.cashExpenses || 0);
                return <span className="font-mono text-xs font-semibold tabular-nums">{fmt(expected)}</span>;
            },
        },
        {
            key: 'actualClosing',
            label: 'Actual Bal',
            render: (row) => (
                row.status === 'closed' ? (
                    <span className="font-mono text-xs font-semibold tabular-nums">{fmt(row.actualClosingBalance)}</span>
                ) : (
                    <span className="text-xs text-gray-400 italic">Open Register</span>
                )
            ),
        },
        {
            key: 'difference',
            label: 'Discrepancy',
            render: (row) => {
                if (row.status === 'open') return <span className="text-xs text-gray-400">—</span>;
                const expected = (row.openingBalance || 0) + (row.cashSales || 0) - (row.cashExpenses || 0);
                const difference = (row.actualClosingBalance || 0) - expected;

                if (difference === 0) {
                    return <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full">Balanced</span>;
                }
                const isOver = difference > 0;
                return (
                    <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded-full tabular-nums ${isOver ? 'text-amber-700 bg-amber-50' : 'text-rose-700 bg-rose-50'}`}>
                        {isOver ? '+' : ''}{fmt(difference)}
                    </span>
                );
            },
        },
        {
            key: 'notes',
            label: 'Notes',
            render: (row) => (
                <span className="text-xs text-gray-500 max-w-[200px] truncate block" title={row.notes}>
                    {row.notes || '—'}
                </span>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <PageHeader
                title="POS Sessions"
                description="Monitor active and closed cashier register sessions, cash flows, and balance discrepancies."
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => refetch()}>
                            <RefreshCw size={14} className="mr-1.5" /> Refresh
                        </Button>
                        <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={isExporting}>
                            <FileSpreadsheet size={14} className="mr-1.5 text-emerald-600" /> Export Excel
                        </Button>
                        <Button variant="outline" size="sm" onClick={handleExportPdf} disabled={isExporting}>
                            <FileDown size={14} className="mr-1.5 text-indigo-600" /> Export PDF
                        </Button>
                        <Button variant="primary" size="sm" onClick={() => navigate('/pos')}>
                            Open POS Terminal
                        </Button>
                    </div>
                }
            />

            {/* Shift-End Register Close Reminder & Active Session Bar */}
            <RegisterCloseReminderBanner
                session={activeSession}
                onCloseRegister={() => setIsCloseModalOpen(true)}
            />

            {/* Overview KPI Row (reflects full filtered dataset) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-4 flex items-center gap-3.5">
                    <div className="bg-indigo-50 text-indigo-600 p-3 rounded-xl shrink-0">
                        <Clock size={22} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Active Registers</p>
                        <p className="text-xl font-bold text-gray-900 tabular-nums mt-0.5">
                            {summary.activeRegisters}
                        </p>
                    </div>
                </Card>

                <Card className="p-4 flex items-center gap-3.5">
                    <div className="bg-emerald-50 text-emerald-600 p-3 rounded-xl shrink-0">
                        <ArrowUpRight size={22} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Cash Sales</p>
                        <p className="text-lg font-bold text-emerald-600 tabular-nums mt-0.5 truncate">
                            {fmt(summary.totalCashSales)}
                        </p>
                    </div>
                </Card>

                <Card className="p-4 flex items-center gap-3.5">
                    <div className="bg-rose-50 text-rose-600 p-3 rounded-xl shrink-0">
                        <ArrowDownRight size={22} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Cash Expenses</p>
                        <p className="text-lg font-bold text-rose-600 tabular-nums mt-0.5 truncate">
                            {fmt(summary.totalCashExpenses)}
                        </p>
                    </div>
                </Card>

                <Card className="p-4 flex items-center gap-3.5">
                    <div className="bg-amber-50 text-amber-600 p-3 rounded-xl shrink-0">
                        <ShieldAlert size={22} />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Discrepancies</p>
                        <p className={`text-lg font-bold tabular-nums mt-0.5 truncate ${summary.totalDiscrepancies < 0 ? 'text-rose-600' : 'text-amber-700'}`}>
                            {summary.totalDiscrepancies > 0 ? '+' : ''}{fmt(summary.totalDiscrepancies)}
                        </p>
                    </div>
                </Card>
            </div>

            {/* Filters Bar: Cashier Dropdown + Start Date + End Date */}
            <Card className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-5">
                        <Select
                            label="Cashier"
                            placeholder="All Cashiers"
                            options={cashierOptions}
                            value={filters.userId}
                            onChange={(e) => setFilters((f) => ({ ...f, userId: e.target.value, page: 1 }))}
                        />
                    </div>

                    <div className="md:col-span-3">
                        <Input
                            label="Start Date"
                            type="date"
                            value={filters.startDate}
                            max={filters.endDate || undefined}
                            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value, page: 1 }))}
                        />
                    </div>

                    <div className="md:col-span-3">
                        <Input
                            label="End Date"
                            type="date"
                            value={filters.endDate}
                            min={filters.startDate || undefined}
                            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value, page: 1 }))}
                        />
                    </div>

                    <div className="md:col-span-1 flex justify-end">
                        {hasFilters && (
                            <Button
                                variant="outline"
                                onClick={clearFilters}
                                className="w-full h-[42px] text-gray-600"
                                title="Clear filters"
                            >
                                <X size={15} />
                            </Button>
                        )}
                    </div>
                </div>
            </Card>

            {/* Register Sessions Table */}
            <Card className="overflow-hidden">
                {isLoading ? (
                    <div className="flex justify-center items-center py-20">
                        <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-indigo-600" />
                    </div>
                ) : sessions.length === 0 ? (
                    <EmptyState
                        title="No POS Sessions Found"
                        description={
                            hasFilters
                                ? 'No register sessions match your selected cashier or date range.'
                                : 'Open a cash register in the POS Terminal to start tracking sessions.'
                        }
                        icon={Clock}
                        action={
                            hasFilters ? (
                                <Button variant="outline" onClick={clearFilters}>Clear Filters</Button>
                            ) : (
                                <Button variant="primary" onClick={() => navigate('/pos')}>Open POS Terminal</Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <Table columns={columns} data={sessions} />
                        </div>
                        <Pagination
                            page={filters.page}
                            totalPages={totalPages}
                            total={total}
                            onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
                        />
                    </>
                )}
            </Card>

            <CloseRegisterModal
                isOpen={isCloseModalOpen}
                onClose={() => setIsCloseModalOpen(false)}
                session={activeSession}
            />
        </div>
    );
}
