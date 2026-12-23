import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    DollarSign, ShoppingCart, TrendingUp, AlertTriangle,
    Package, Factory, FileText, Users, CreditCard, ArrowRight,
    Calendar, Building2, LayoutDashboard, Sparkles, Calculator, FlaskConical,
} from 'lucide-react';
import {
    LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
    CartesianGrid,
} from 'recharts';

import Card from '../components/ui/Card';
import KpiCard from '../components/ui/KpiCard';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import ModuleHubSection from '../components/dashboard/ModuleHubSection';
import AiDashboardView from '../components/dashboard/AiDashboardView';
import CalculationSection from '../components/dashboard/CalculationSection';
import CurrentMonthSuggestions from '../components/dashboard/CurrentMonthSuggestions';
import { DEMO_BRANCHES, buildDemoDashboardData } from '../components/dashboard/demoDashboardData';
import { useAuthStore } from '../store/authStore';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import {
    useDashboardKpis,
    useRevenueChart,
    useTopProducts,
    useTopCustomers,
    useTwoMonthComparison,
} from '../features/reports/useReports';

const toIsoDate = (d) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const getPresetRange = (preset) => {
    const now = new Date();
    const today = toIsoDate(now);
    if (preset === 'today') return { startDate: today, endDate: today };
    if (preset === '7d') {
        const s = new Date(now);
        s.setDate(s.getDate() - 6);
        return { startDate: toIsoDate(s), endDate: today };
    }
    if (preset === 'last_month') {
        const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const e = new Date(now.getFullYear(), now.getMonth(), 0);
        return { startDate: toIsoDate(s), endDate: toIsoDate(e) };
    }
    if (preset === '90d') {
        const s = new Date(now);
        s.setDate(s.getDate() - 89);
        return { startDate: toIsoDate(s), endDate: today };
    }
    if (preset === 'ytd') {
        const s = new Date(now.getFullYear(), 0, 1);
        return { startDate: toIsoDate(s), endDate: today };
    }
    // Default: this_month
    const s = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startDate: toIsoDate(s), endDate: today };
};

const DATE_PRESETS = [
    { id: 'today', label: 'Today' },
    { id: '7d', label: '7D' },
    { id: 'this_month', label: 'This Month' },
    { id: 'last_month', label: 'Last Month' },
    { id: '90d', label: '90D' },
    { id: 'ytd', label: 'YTD' },
];

const VIEW_MODES = [
    { id: 'normal', label: 'Normal Dashboard', icon: LayoutDashboard },
    { id: 'ai', label: 'AI Dashboard', icon: Sparkles },
    { id: 'calculations', label: 'Calculations', icon: Calculator },
];

export default function DashboardPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();

    const defaultRange = useMemo(() => getPresetRange('this_month'), []);
    const [activePreset, setActivePreset] = useState('this_month');
    const [startDate, setStartDate] = useState(defaultRange.startDate);
    const [endDate, setEndDate] = useState(defaultRange.endDate);
    const [selectedBranch, setSelectedBranch] = useState('all');
    const [viewMode, setViewMode] = useState('normal');
    const [useDemoData, setUseDemoData] = useState(false);

    const { data: warehousesRes } = useWarehouses({ isActive: true });
    const liveBranches = useMemo(() => {
        const raw = warehousesRes?.data;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.warehouses)) return raw.warehouses;
        return [];
    }, [warehousesRes]);

    const branches = useDemoData ? DEMO_BRANCHES : liveBranches;

    const branchLabel = useMemo(() => {
        if (selectedBranch === 'all') return 'All Branches';
        const match = branches.find((b) => b._id === selectedBranch);
        return match ? `${match.name} (${match.warehouseCode})` : 'Selected Branch';
    }, [selectedBranch, branches]);

    const queryParams = useMemo(() => {
        const p = { startDate, endDate };
        if (!useDemoData && selectedBranch && selectedBranch !== 'all') p.warehouseId = selectedBranch;
        return p;
    }, [startDate, endDate, selectedBranch, useDemoData]);

    const comparisonParams = useMemo(() => (
        !useDemoData && selectedBranch && selectedBranch !== 'all' ? { warehouseId: selectedBranch } : {}
    ), [selectedBranch, useDemoData]);

    const { data: kpisData, isLoading, isFetching } = useDashboardKpis(queryParams);
    const { data: revenueData } = useRevenueChart({ ...queryParams, months: 6 });
    const { data: topProductsData } = useTopProducts({ ...queryParams, limit: 5 });
    const { data: topCustomersData } = useTopCustomers({ ...queryParams, limit: 5 });
    const { data: comparisonData, isLoading: isLoadingComparison } = useTwoMonthComparison(comparisonParams);

    const demoBundle = useMemo(() => (
        useDemoData ? buildDemoDashboardData({ startDate, endDate, branchId: selectedBranch }) : null
    ), [useDemoData, startDate, endDate, selectedBranch]);

    const k = useDemoData ? demoBundle.kpis : kpisData?.data;
    const revenueSeries = useDemoData
        ? demoBundle.revenueChart
        : (Array.isArray(revenueData?.data) ? revenueData.data : []);
    const topProductsList = useDemoData
        ? demoBundle.topProducts
        : (Array.isArray(topProductsData?.data) ? topProductsData.data : []);
    const topCustomersList = useDemoData
        ? demoBundle.topCustomers
        : (Array.isArray(topCustomersData?.data) ? topCustomersData.data : []);
    const comparison = useDemoData ? demoBundle.comparison : comparisonData?.data;

    const handleToggleDemoData = () => {
        setSelectedBranch('all');
        setUseDemoData((prev) => !prev);
    };

    const handlePresetClick = (presetId) => {
        const range = getPresetRange(presetId);
        setActivePreset(presetId);
        setStartDate(range.startDate);
        setEndDate(range.endDate);
    };

    const handleStartDateChange = (val) => {
        setActivePreset('custom');
        setStartDate(val);
        if (endDate && val > endDate) setEndDate(val);
    };

    const handleEndDateChange = (val) => {
        setActivePreset('custom');
        setEndDate(val);
        if (startDate && val < startDate) setStartDate(val);
    };

    const getTimeGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning';
        if (hour < 18) return 'Good Afternoon';
        return 'Good Evening';
    };

    const periodLabel = useMemo(() => {
        if (!startDate || !endDate) return 'Selected Period';
        const fmtShortDate = (iso) => {
            const d = new Date(`${iso}T00:00:00`);
            return Number.isNaN(d.getTime())
                ? iso
                : d.toLocaleDateString('en-LK', { month: 'short', day: 'numeric', year: 'numeric' });
        };
        return startDate === endDate ? fmtShortDate(startDate) : `${fmtShortDate(startDate)} – ${fmtShortDate(endDate)}`;
    }, [startDate, endDate]);

    const fmt = (n) =>
        new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 0 }).format(n || 0);
    const fmtAmount = (n) =>
        new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);

    if (isLoading && !k) {
        return <div className="py-16 text-center text-gray-500">Loading dashboard...</div>;
    }

    return (
        <div>
            {/* Top Header: Greeting + Branch Selector + Interactive Date Range Filter */}
            <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
                        {getTimeGreeting()}, <span className="text-indigo-600">{user?.firstName}!</span>
                    </h1>
                    <p className="text-gray-500 text-sm mt-1 flex flex-wrap items-center gap-2">
                        <span>Centralized summary for <span className="font-semibold text-gray-700">{branchLabel}</span></span>
                        <span className="text-gray-300">•</span>
                        <span>{periodLabel}</span>
                        {isFetching && <span className="text-xs text-indigo-600 font-medium">(Updating...)</span>}
                    </p>
                </div>

                {/* Controls Bar: Demo Toggle + Branch Selector + Editable Date Range Picker */}
                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                    {/* Client-Side Demo Data Toggle (Zero DB Writes) */}
                    <button
                        type="button"
                        onClick={handleToggleDemoData}
                        className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold shadow-sm transition-all ${
                            useDemoData
                                ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                                : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                        }`}
                        title="Preview dashboard with sample data without modifying the database"
                    >
                        <FlaskConical size={14} className={useDemoData ? 'text-amber-600' : 'text-gray-400'} />
                        <span>{useDemoData ? 'Demo Data: ON' : 'Preview Demo Data'}</span>
                    </button>

                    {/* Multi-Branch Selector */}
                    <div className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-xl shadow-sm">
                        <Building2 size={15} className="text-indigo-600 flex-shrink-0" />
                        <select
                            aria-label="Select branch"
                            value={selectedBranch}
                            onChange={(e) => setSelectedBranch(e.target.value)}
                            className="text-xs font-semibold text-gray-700 bg-transparent focus:outline-none pr-1 cursor-pointer"
                        >
                            <option value="all">All Branches ({branches.length || 1})</option>
                            {branches.map((b) => (
                                <option key={b._id} value={b._id}>
                                    {b.name} {b.type ? `(${b.type})` : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Interactive Date Range Picker */}
                    <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 bg-white border border-gray-200 rounded-xl shadow-sm">
                        <Calendar size={15} className="text-indigo-600 flex-shrink-0" />
                        <input
                            type="date"
                            aria-label="Start date"
                            value={startDate}
                            max={endDate || undefined}
                            onChange={(e) => handleStartDateChange(e.target.value)}
                            className="text-xs font-medium text-gray-700 bg-transparent focus:outline-none cursor-pointer"
                        />
                        <span className="text-xs text-gray-400">to</span>
                        <input
                            type="date"
                            aria-label="End date"
                            value={endDate}
                            min={startDate || undefined}
                            onChange={(e) => handleEndDateChange(e.target.value)}
                            className="text-xs font-medium text-gray-700 bg-transparent focus:outline-none cursor-pointer"
                        />
                    </div>
                </div>
            </div>

            {/* View Mode Switcher + Quick Date Presets */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
                {/* Main View Switcher: Normal Dashboard | AI Dashboard | Calculations */}
                <div className="inline-flex p-1 bg-white border border-gray-200 rounded-xl shadow-sm self-start">
                    {VIEW_MODES.map((mode) => {
                        const Icon = mode.icon;
                        const active = viewMode === mode.id;
                        return (
                            <button
                                key={mode.id}
                                type="button"
                                onClick={() => setViewMode(mode.id)}
                                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                                    active
                                        ? 'bg-indigo-600 text-white shadow-sm'
                                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                                }`}
                            >
                                <Icon size={15} />
                                <span>{mode.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* Quick Date Range Presets */}
                <div className="flex items-center gap-1.5 flex-wrap">
                    {DATE_PRESETS.map((preset) => (
                        <button
                            key={preset.id}
                            type="button"
                            onClick={() => handlePresetClick(preset.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
                                activePreset === preset.id
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                            }`}
                        >
                            {preset.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* ==================== VIEW MODE: NORMAL DASHBOARD ==================== */}
            {viewMode === 'normal' && k && (
                <>
                    {/* Primary KPIs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
                        <KpiCard
                            label="Revenue"
                            currency="LKR"
                            value={fmtAmount(k.revenue?.thisMonth)}
                            icon={TrendingUp}
                            iconColor="text-indigo-600"
                            iconBg="bg-indigo-50"
                            trend={k.revenue?.growth}
                            accentColor="bg-indigo-500"
                            subtext="Selected Period"
                        />
                        <KpiCard
                            label="Gross Profit"
                            currency="LKR"
                            value={fmtAmount(k.grossProfit?.thisMonth)}
                            icon={DollarSign}
                            iconColor="text-emerald-600"
                            iconBg="bg-emerald-50"
                            trend={k.grossProfit?.growth}
                            accentColor="bg-emerald-500"
                            subtext={`${k.revenue?.thisMonth > 0 ? ((k.grossProfit?.thisMonth / k.revenue?.thisMonth) * 100).toFixed(1) : '0.0'}% Gross Margin`}
                        />
                        <KpiCard
                            label="Net Cash Flow"
                            currency="LKR"
                            value={fmtAmount(k.cashFlow?.thisMonth)}
                            icon={CreditCard}
                            iconColor="text-blue-600"
                            iconBg="bg-blue-50"
                            trend={k.cashFlow?.growth}
                            accentColor="bg-blue-500"
                            subtext={`${k.revenue?.thisMonth > 0 ? ((k.cashFlow?.thisMonth / k.revenue?.thisMonth) * 100).toFixed(1) : '0.0'}% of Revenue`}
                        />
                        <KpiCard
                            label="Orders (Period)"
                            value={k.orders?.thisMonth ?? 0}
                            icon={ShoppingCart}
                            iconColor="text-purple-600"
                            iconBg="bg-purple-50"
                            accentColor="bg-purple-500"
                            subtext={`${k.orders?.today ?? 0} today`}
                            onClick={() => navigate('/sales-orders')}
                        />
                        <KpiCard
                            label="Receivables"
                            currency="LKR"
                            value={fmtAmount(k.receivables?.total)}
                            icon={ArrowRight}
                            iconColor="text-amber-600"
                            iconBg="bg-amber-50"
                            accentColor="bg-amber-500"
                            subtext={`${k.receivables?.overdueCount ?? 0} overdue`}
                            onClick={() => navigate('/invoices')}
                        />
                        <KpiCard
                            label="Low Stock"
                            value={k.stock?.lowStockCount ?? 0}
                            icon={AlertTriangle}
                            iconColor="text-red-600"
                            iconBg="bg-red-50"
                            accentColor="bg-red-500"
                            onClick={() => navigate('/reports/inventory/low-stock')}
                        />
                    </div>

                    {/* Secondary KPIs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                        <KpiCard
                            label="Pending Approvals"
                            value={k.orders?.pendingApproval ?? 0}
                            icon={FileText}
                            iconColor="text-indigo-600"
                            iconBg="bg-indigo-50"
                            accentColor="bg-indigo-500"
                            onClick={() => navigate('/sales-orders')}
                        />
                        <KpiCard
                            label="Pending Dispatch"
                            value={k.orders?.pendingDispatch ?? 0}
                            icon={Package}
                            iconColor="text-purple-600"
                            iconBg="bg-purple-50"
                            accentColor="bg-purple-500"
                            onClick={() => navigate('/sales-orders')}
                        />
                        <KpiCard
                            label="Active Production"
                            value={k.production?.active ?? 0}
                            icon={Factory}
                            iconColor="text-pink-600"
                            iconBg="bg-pink-50"
                            accentColor="bg-pink-500"
                            subtext={`${k.production?.completedThisMonth ?? 0} completed in period`}
                            onClick={() => navigate('/production-orders')}
                        />
                        <KpiCard
                            label="Active Customers"
                            value={k.customers?.total ?? 0}
                            icon={Users}
                            iconColor="text-cyan-600"
                            iconBg="bg-cyan-50"
                            accentColor="bg-cyan-400"
                            subtext={`${k.customers?.newThisMonth ?? 0} new in period`}
                            onClick={() => navigate('/customers')}
                        />
                    </div>

                    {/* Centralized Navigation Modules Hub */}
                    <ModuleHubSection kpis={k} userRole={user?.role} />

                    {/* Revenue Trend Chart + Quick Actions */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                        <Card className="lg:col-span-2 p-6">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-sm font-semibold text-gray-700">Revenue Trend</h3>
                                <span className="text-xs text-gray-400">{branchLabel}</span>
                            </div>
                            <ResponsiveContainer width="100%" height={280}>
                                <LineChart data={revenueSeries}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                    <XAxis dataKey="monthLabel" tick={{ fontSize: 12 }} />
                                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                                    <Tooltip formatter={(v) => fmt(v)} />
                                    <Line
                                        type="monotone"
                                        dataKey="revenue"
                                        stroke="#6366f1"
                                        strokeWidth={2}
                                        dot={{ fill: '#6366f1', r: 4 }}
                                        activeDot={{ r: 6 }}
                                    />
                                </LineChart>
                            </ResponsiveContainer>
                        </Card>

                        <Card className="p-6">
                            <h3 className="text-sm font-semibold text-gray-700 mb-4">Quick Actions</h3>
                            <div className="space-y-2">
                                <Button fullWidth variant="outline" onClick={() => navigate('/pos')}>
                                    Open POS Terminal <ArrowRight size={14} className="ml-auto" />
                                </Button>
                                <Button fullWidth variant="outline" onClick={() => navigate('/sales-orders/new')}>
                                    New Sales Order <ArrowRight size={14} className="ml-auto" />
                                </Button>
                                <Button fullWidth variant="outline" onClick={() => navigate('/payments/new')}>
                                    Record Payment <ArrowRight size={14} className="ml-auto" />
                                </Button>
                                <Button fullWidth variant="outline" onClick={() => navigate('/purchase-orders/new')}>
                                    New Purchase Order <ArrowRight size={14} className="ml-auto" />
                                </Button>
                                <Button fullWidth variant="outline" onClick={() => setViewMode('calculations')}>
                                    Open Calculations <ArrowRight size={14} className="ml-auto" />
                                </Button>
                            </div>
                        </Card>
                    </div>

                    {/* Top Products & Top Customers */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                        <Card className="p-6">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-sm font-semibold text-gray-700">Top Products ({periodLabel})</h3>
                                <Button variant="outline" size="sm" onClick={() => navigate('/reports/sales-by-product')}>
                                    View All
                                </Button>
                            </div>
                            {topProductsList.length === 0 ? (
                                <p className="text-center text-gray-500 py-8 text-sm">No product sales in this period</p>
                            ) : (
                                <div className="space-y-2">
                                    {topProductsList.map((p, idx) => (
                                        <div key={p._id} className="flex items-center justify-between py-2 border-b last:border-0">
                                            <div className="flex items-center gap-3">
                                                <span className="w-6 h-6 bg-indigo-50 text-indigo-700 rounded-full flex items-center justify-center text-xs font-semibold">
                                                    {idx + 1}
                                                </span>
                                                <div>
                                                    <p className="text-sm font-medium">{p.productName}</p>
                                                    <p className="text-xs text-gray-500 font-mono">{p.productCode}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-sm font-semibold">{fmt(p.revenue)}</p>
                                                <p className="text-xs text-gray-500">{p.quantitySold} units</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>

                        <Card className="p-6">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-sm font-semibold text-gray-700">Top Customers ({periodLabel})</h3>
                                <Button variant="outline" size="sm" onClick={() => navigate('/customers')}>
                                    View All
                                </Button>
                            </div>
                            {topCustomersList.length === 0 ? (
                                <p className="text-center text-gray-500 py-8 text-sm">No invoices in this period</p>
                            ) : (
                                <div className="space-y-2">
                                    {topCustomersList.map((c, idx) => (
                                        <div key={c._id} className="flex items-center justify-between py-2 border-b last:border-0">
                                            <div className="flex items-center gap-3">
                                                <span className="w-6 h-6 bg-indigo-50 text-indigo-700 rounded-full flex items-center justify-center text-xs font-semibold">
                                                    {idx + 1}
                                                </span>
                                                <div>
                                                    <p className="text-sm font-medium">{c.customerName}</p>
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-sm font-semibold">{fmt(c.totalInvoiced)}</p>
                                                <p className="text-xs text-gray-500">
                                                    {c.invoiceCount} invoice{c.invoiceCount !== 1 ? 's' : ''}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>
                    </div>

                    {/* Low Stock Alerts */}
                    {k.stock?.lowStockItems?.length > 0 && (
                        <Card className="p-6 border-l-4 border-l-red-500 mb-6">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-sm font-semibold text-red-700 flex items-center gap-2">
                                    <AlertTriangle size={18} /> Low Stock Alerts ({branchLabel})
                                </h3>
                                <Button variant="outline" size="sm" onClick={() => navigate('/stock')}>
                                    View Stock
                                </Button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {(Array.isArray(k.stock?.lowStockItems) ? k.stock.lowStockItems : []).slice(0, 10).map((item) => (
                                    <div key={item.productId} className="flex items-center justify-between py-2 px-3 bg-red-50 rounded">
                                        <div>
                                            <p className="text-sm font-medium">{item.productName}</p>
                                            <p className="text-xs text-gray-600 font-mono">{item.productCode}</p>
                                        </div>
                                        <div className="text-right">
                                            <Badge variant="danger">{item.available} left</Badge>
                                            <p className="text-xs text-gray-600 mt-1">Reorder at: {item.reorderLevel}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </>
            )}

            {/* ==================== VIEW MODE: AI DASHBOARD ==================== */}
            {viewMode === 'ai' && (
                <AiDashboardView
                    kpis={k}
                    comparison={comparison}
                    isLoadingComparison={useDemoData ? false : isLoadingComparison}
                    branchLabel={branchLabel}
                />
            )}

            {/* ==================== VIEW MODE: CALCULATIONS ==================== */}
            {viewMode === 'calculations' && (
                <CalculationSection
                    kpis={k}
                    periodLabel={periodLabel}
                    branchLabel={branchLabel}
                />
            )}

            {/* ==================== BOTTOM SECTION: CURRENT MONTH SUGGESTIONS ==================== */}
            <CurrentMonthSuggestions
                comparison={comparison}
                isLoading={useDemoData ? false : isLoadingComparison}
                branchLabel={branchLabel}
            />
        </div>
    );
}
