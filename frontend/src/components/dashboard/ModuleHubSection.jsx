import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ShoppingCart, Package, ShoppingBag, Landmark, Factory,
    Users, Building2, BarChart3, ArrowUpRight, Layers,
} from 'lucide-react';
import Card from '../ui/Card';
import Badge from '../ui/Badge';
import { useAuthStore } from '../../store/authStore';
import { canAccessPath } from '../../features/users/accessConfig';

const fmtShort = (n) => {
    const val = Number(n) || 0;
    const sign = val < 0 ? '-' : '';
    const abs = Math.abs(val);
    if (abs >= 1_000_000) return `${sign}LKR ${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}LKR ${(abs / 1_000).toFixed(0)}k`;
    return `${sign}LKR ${abs.toFixed(0)}`;
};

export default function ModuleHubSection({ kpis }) {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const [activeTab, setActiveTab] = useState('all');

    const moduleGroups = useMemo(() => {
        const m = kpis?.modules || {};
        const groups = [
            {
                id: 'sales',
                label: 'Sales & POS',
                icon: ShoppingCart,
                color: 'text-indigo-600',
                bg: 'bg-indigo-50',
                stats: [
                    { label: 'Orders (Period)', value: m.sales?.ordersInPeriod ?? kpis?.orders?.thisMonth ?? 0 },
                    { label: 'Invoices', value: m.sales?.invoicesInPeriod ?? kpis?.revenue?.invoiceCount ?? 0 },
                    { label: 'Pending Dispatch', value: m.sales?.pendingDispatch ?? kpis?.orders?.pendingDispatch ?? 0 },
                    { label: 'Returns', value: m.sales?.returnsInPeriod ?? kpis?.returns?.thisMonth ?? 0 },
                ],
                links: [
                    { label: 'POS Terminal', path: '/pos', desc: 'Fast retail & counter checkout' },
                    { label: 'POS Registers', path: '/pos-sessions', desc: 'Open/close shift sessions' },
                    { label: 'Invoice Orders', path: '/invoice-orders', desc: 'Unified orders, invoices & credit' },
                    { label: 'Wholesale Prices', path: '/wholesale-prices', desc: 'Tiered & bulk pricing' },
                    { label: 'Payments Received', path: '/payments', desc: 'Customer receipts' },
                    { label: 'Customer Returns', path: '/returns', desc: 'RMA & restocking' },
                    { label: 'Repairs Workshop', path: '/repairs', desc: 'Service & repair jobs' },
                ],
            },
            {
                id: 'inventory',
                label: 'Inventory',
                icon: Package,
                color: 'text-emerald-600',
                bg: 'bg-emerald-50',
                stats: [
                    { label: 'Products', value: m.inventory?.totalProducts ?? 0 },
                    { label: 'Warehouses', value: m.inventory?.totalWarehouses ?? 0 },
                    { label: 'Low Stock', value: m.inventory?.lowStockCount ?? kpis?.stock?.lowStockCount ?? 0, alert: (m.inventory?.lowStockCount ?? 0) > 0 },
                    { label: 'Damages (Period)', value: m.inventory?.damagesInPeriod ?? 0 },
                ],
                links: [
                    { label: 'Products', path: '/products', desc: 'Catalog & SKUs' },
                    { label: 'Categories', path: '/categories', desc: 'Product taxonomy' },
                    { label: 'Brands', path: '/brands', desc: 'Brand directory' },
                    { label: 'Stock Levels', path: '/stock', desc: 'Live stock by branch' },
                    { label: 'Opening Stock', path: '/stock/opening', desc: 'Initial stock balances' },
                    { label: 'Warehouses', path: '/warehouses', desc: 'Branches & locations' },
                    { label: 'Stock Transfers', path: '/stock/transfer', desc: 'Inter-branch moves' },
                    { label: 'Stock Adjustment', path: '/stock/adjustment', desc: 'Manual corrections' },
                    { label: 'Stock Movements', path: '/stock/movements', desc: 'Full ledger trail' },
                    { label: 'Damages Register', path: '/damages', desc: 'Write-offs & spoilage' },
                    { label: 'Price Checker', path: '/price-checker', desc: 'Instant barcode lookup' },
                ],
            },
            {
                id: 'procurement',
                label: 'Procurement',
                icon: ShoppingBag,
                color: 'text-amber-600',
                bg: 'bg-amber-50',
                stats: [
                    { label: 'Open POs', value: m.procurement?.openPurchaseOrders ?? 0 },
                    { label: 'GRNs (Period)', value: m.procurement?.grnsInPeriod ?? 0 },
                    { label: 'Unpaid Bills', value: m.procurement?.unpaidBills ?? 0 },
                    { label: 'Payables', value: fmtShort(m.procurement?.payablesTotal ?? kpis?.payables?.total ?? 0) },
                ],
                links: [
                    { label: 'Purchase Orders', path: '/purchase-orders', desc: 'Supplier ordering' },
                    { label: 'Goods Received (GRN)', path: '/grns', desc: 'Inbound receiving' },
                    { label: 'Supplier Returns', path: '/supplier-returns', desc: 'Vendor returns' },
                    { label: 'Purchase Bills', path: '/bills', desc: 'Accounts payable' },
                ],
            },
            {
                id: 'finance',
                label: 'Finance',
                icon: Landmark,
                color: 'text-blue-600',
                bg: 'bg-blue-50',
                stats: [
                    { label: 'Bank Accounts', value: m.finance?.bankAccounts ?? 0 },
                    { label: 'Pending Cheques', value: m.finance?.pendingCheques ?? 0 },
                    { label: 'Expenses (Period)', value: fmtShort(m.finance?.expensesInPeriod ?? 0) },
                    { label: 'Net Cash Flow', value: fmtShort(m.finance?.netCashFlow ?? kpis?.cashFlow?.thisMonth ?? 0) },
                ],
                links: [
                    { label: 'Bank Accounts', path: '/bank-accounts', desc: 'Cash & bank ledgers' },
                    { label: 'Expenses', path: '/expenses', desc: 'Operating costs' },
                    { label: 'Fund Transfers', path: '/fund-transfers', desc: 'Internal transfers' },
                    { label: 'Cheque Registry', path: '/cheques', desc: 'PDC & cheque tracking' },
                    { label: 'Credit Notes', path: '/credit-notes', desc: 'Customer credits' },
                ],
            },
            {
                id: 'production',
                label: 'Manufacturing',
                icon: Factory,
                color: 'text-purple-600',
                bg: 'bg-purple-50',
                stats: [
                    { label: 'Active Orders', value: m.manufacturing?.activeProduction ?? kpis?.production?.active ?? 0 },
                    { label: 'Completed (Period)', value: m.manufacturing?.completedInPeriod ?? kpis?.production?.completedThisMonth ?? 0 },
                    { label: 'BOM Recipes', value: m.manufacturing?.totalBoms ?? 0 },
                ],
                links: [
                    { label: 'BOMs (Recipes)', path: '/boms', desc: 'Bill of materials' },
                    { label: 'Production Orders', path: '/production-orders', desc: 'Batch manufacturing' },
                ],
            },
            {
                id: 'people',
                label: 'People',
                icon: Users,
                color: 'text-cyan-600',
                bg: 'bg-cyan-50',
                stats: [
                    { label: 'Active Customers', value: m.people?.totalCustomers ?? kpis?.customers?.total ?? 0 },
                    { label: 'New Customers', value: m.people?.newCustomersInPeriod ?? kpis?.customers?.newThisMonth ?? 0 },
                    { label: 'Suppliers', value: m.people?.totalSuppliers ?? 0 },
                    { label: 'Credit Hold', value: m.people?.customersOnHold ?? kpis?.customers?.onHold ?? 0, alert: (m.people?.customersOnHold ?? 0) > 0 },
                ],
                links: [
                    { label: 'Customers', path: '/customers', desc: 'Wholesale & retail clients' },
                    { label: 'Suppliers', path: '/suppliers', desc: 'Vendors & manufacturers' },
                    { label: 'Customer Groups', path: '/customer-groups', desc: 'Credit & discount tiers' },
                    { label: 'Staff / Users', path: '/users', desc: 'System user accounts' },
                    { label: 'User Roles', path: '/roles', desc: 'Access permissions' },
                ],
            },
            {
                id: 'hr',
                label: 'HR & Payroll',
                icon: Building2,
                color: 'text-pink-600',
                bg: 'bg-pink-50',
                stats: [
                    { label: 'Employees', value: m.hr?.totalEmployees ?? 0 },
                    { label: 'Pending Leaves', value: m.hr?.pendingLeaves ?? 0, alert: (m.hr?.pendingLeaves ?? 0) > 0 },
                ],
                links: [
                    { label: 'Employees', path: '/employees', desc: 'Staff directory' },
                    { label: 'Shifts', path: '/shifts', desc: 'Work schedules' },
                    { label: 'Attendance', path: '/attendance', desc: 'Daily logs & check-ins' },
                    { label: 'Leave Management', path: '/leaves', desc: 'Approvals & balances' },
                    { label: 'Payroll', path: '/payroll', desc: 'Monthly salary runs' },
                    { label: 'Policies', path: '/policy-management', desc: 'Attendance & leave rules' },
                ],
            },
            {
                id: 'analytics',
                label: 'Analytics & System',
                icon: BarChart3,
                color: 'text-slate-700',
                bg: 'bg-slate-100',
                stats: [
                    { label: 'Report Suites', value: 6 },
                    { label: 'System Settings', value: 'Active' },
                ],
                links: [
                    { label: 'All Reports', path: '/reports', desc: 'BI & operational reports' },
                    { label: 'Financial Snapshot', path: '/reports/financial', desc: 'P&L, A/R & A/P aging' },
                    { label: 'Sales Summary', path: '/reports/sales', desc: 'Detailed sales breakdown' },
                    { label: 'Stock Valuation', path: '/reports/stock-valuation', desc: 'Inventory asset value' },
                    { label: 'HR Reports', path: '/reports/hr', desc: 'Headcount & payroll' },
                    { label: 'Settings', path: '/settings', desc: 'Company & system config' },
                ],
            },
        ];
        return groups
            .map((group) => ({
                ...group,
                links: group.links.filter((link) => canAccessPath(user, link.path)),
            }))
            .filter((group) => group.links.length > 0);
    }, [kpis, user]);

    const activeGroup = moduleGroups.find((g) => g.id === activeTab);

    return (
        <Card className="p-5 md:p-6 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                    <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <Layers size={18} className="text-indigo-600" />
                        Operations &amp; Module Hub
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        All ERP modules summarized in one place — jump directly into any workspace
                    </p>
                </div>
                <Badge variant="info">{moduleGroups.length} Modules</Badge>
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4 border-b border-gray-100">
                <button
                    type="button"
                    onClick={() => setActiveTab('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                        activeTab === 'all'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-gray-50 text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                >
                    All Modules
                </button>
                {moduleGroups.map((group) => {
                    const Icon = group.icon;
                    const isSelected = activeTab === group.id;
                    return (
                        <button
                            key={group.id}
                            type="button"
                            onClick={() => setActiveTab(group.id)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                                isSelected
                                    ? 'bg-indigo-600 text-white shadow-sm'
                                    : 'bg-gray-50 text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                            }`}
                        >
                            <Icon size={13} />
                            {group.label}
                        </button>
                    );
                })}
            </div>

            {/* Content: Overview Grid or Focused Module Panel */}
            {activeTab === 'all' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                    {moduleGroups.map((group) => {
                        const Icon = group.icon;
                        return (
                            <div
                                key={group.id}
                                className="border border-gray-100 rounded-xl p-4 hover:border-indigo-200 hover:shadow-sm transition-all bg-gray-50/40 flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="flex items-center gap-2.5">
                                            <div className={`${group.bg} ${group.color} w-9 h-9 rounded-lg flex items-center justify-center`}>
                                                <Icon size={17} />
                                            </div>
                                            <h3 className="text-sm font-bold text-gray-900">{group.label}</h3>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab(group.id)}
                                            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                                        >
                                            Expand
                                        </button>
                                    </div>

                                    {/* Live Summary Stats */}
                                    <div className="grid grid-cols-2 gap-2 mb-3">
                                        {group.stats.slice(0, 4).map((stat) => (
                                            <div key={stat.label} className="bg-white rounded-lg px-2.5 py-2 border border-gray-100">
                                                <p className="text-[10px] font-medium text-gray-400 truncate">{stat.label}</p>
                                                <p className={`text-sm font-bold mt-0.5 truncate ${stat.alert ? 'text-red-600' : 'text-gray-900'}`}>
                                                    {stat.value}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Top Quick Links */}
                                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-gray-100">
                                    {group.links.slice(0, 3).map((link) => (
                                        <button
                                            key={link.path}
                                            type="button"
                                            onClick={() => navigate(link.path)}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-gray-200 text-[11px] font-medium text-gray-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors"
                                        >
                                            {link.label}
                                            <ArrowUpRight size={11} />
                                        </button>
                                    ))}
                                    {group.links.length > 3 && (
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab(group.id)}
                                            className="px-2 py-1 rounded-md text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50"
                                        >
                                            +{group.links.length - 3} more
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : activeGroup ? (
                <div>
                    {/* Module Live Stats Bar */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                        {activeGroup.stats.map((stat) => (
                            <div key={stat.label} className="bg-gray-50 border border-gray-100 rounded-xl px-4 py-3">
                                <p className="text-xs font-medium text-gray-500">{stat.label}</p>
                                <p className={`text-xl font-bold mt-1 ${stat.alert ? 'text-red-600' : 'text-gray-900'}`}>
                                    {stat.value}
                                </p>
                            </div>
                        ))}
                    </div>

                    {/* All Sub-Module Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {activeGroup.links.map((link) => (
                            <button
                                key={link.path}
                                type="button"
                                onClick={() => navigate(link.path)}
                                className="text-left p-3.5 rounded-xl border border-gray-100 bg-white hover:border-indigo-300 hover:shadow-sm transition-all group flex items-start justify-between gap-2"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-gray-900 group-hover:text-indigo-600 truncate">
                                        {link.label}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{link.desc}</p>
                                </div>
                                <ArrowUpRight
                                    size={15}
                                    className="text-gray-300 group-hover:text-indigo-600 flex-shrink-0 mt-0.5 transition-colors"
                                />
                            </button>
                        ))}
                    </div>
                </div>
            ) : null}
        </Card>
    );
}
