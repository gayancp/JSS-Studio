// Client-side sample dataset for previewing the redesigned dashboard
// without writing any fake records into MongoDB.

export const DEMO_BRANCHES = [
    { _id: 'demo-main', warehouseCode: 'MAIN', name: 'Colombo Main Branch', type: 'main', multiplier: 0.55 },
    { _id: 'demo-kandy', warehouseCode: 'KDY', name: 'Kandy Branch', type: 'branch', multiplier: 0.27 },
    { _id: 'demo-galle', warehouseCode: 'GLE', name: 'Galle Branch', type: 'branch', multiplier: 0.18 },
];

const getDaySpan = (startDate, endDate) => {
    const s = new Date(`${startDate}T00:00:00`);
    const e = new Date(`${endDate}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 30;
    return Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
};

const getBranchFactor = (branchId) => {
    if (!branchId || branchId === 'all') return 1;
    const found = DEMO_BRANCHES.find((b) => b._id === branchId);
    return found ? found.multiplier : 0.45;
};

export function buildDemoDashboardData({ startDate, endDate, branchId = 'all' }) {
    const days = getDaySpan(startDate, endDate);
    const timeFactor = Math.max(0.05, Math.min(4, days / 30));
    const branchFactor = getBranchFactor(branchId);
    const scale = timeFactor * branchFactor;

    const round = (n) => Math.round(n);
    const round2 = (n) => +n.toFixed(2);

    // Selected-period metrics
    const revenue = round2(4_850_000 * scale);
    const prevRevenue = round2(4_320_000 * scale);
    const bills = round2(2_710_000 * scale);
    const generalExpenses = round2(690_000 * scale);
    const totalExpenses = round2(bills + generalExpenses);
    const grossProfit = round2(revenue - totalExpenses);
    const prevGrossProfit = round2(prevRevenue - 3_120_000 * scale);
    const grossMarginPct = revenue > 0 ? +((grossProfit / revenue) * 100).toFixed(1) : 0;

    const collected = round2(4_180_000 * scale);
    const paymentsPaid = round2(2_450_000 * scale);
    const generalExpensesPaid = round2(640_000 * scale);
    const totalPaid = round2(paymentsPaid + generalExpensesPaid);
    const netCashFlow = round2(collected - totalPaid);
    const prevCashFlow = round2(890_000 * scale);
    const cashFlowPct = revenue > 0 ? +((netCashFlow / revenue) * 100).toFixed(1) : 0;
    const collectionRatePct = revenue > 0 ? +((collected / revenue) * 100).toFixed(1) : 0;

    const ordersCount = Math.max(1, round(142 * scale));
    const invoiceCount = Math.max(1, round(128 * scale));
    const avgOrderValue = round2(revenue / ordersCount);

    const receivablesTotal = round2(1_640_000 * branchFactor);
    const overdueTotal = round2(485_000 * branchFactor);
    const overdueCount = Math.max(1, round(6 * branchFactor));
    const payablesTotal = round2(1_120_000 * branchFactor);

    const lowStockItems = [
        { productId: 'demo-p1', productCode: 'HW-CEM-50', productName: 'Portland Cement 50kg Bag', available: Math.max(2, round(18 * branchFactor)), reorderLevel: 50 },
        { productId: 'demo-p2', productCode: 'HW-STL-12', productName: '12mm Ribbed Steel Bar (6m)', available: Math.max(1, round(12 * branchFactor)), reorderLevel: 40 },
        { productId: 'demo-p3', productCode: 'HW-PNT-20', productName: 'WeatherShield Exterior Paint 20L', available: Math.max(1, round(7 * branchFactor)), reorderLevel: 20 },
        { productId: 'demo-p4', productCode: 'HW-PVC-4', productName: 'PVC Pressure Pipe 4" (6m)', available: Math.max(3, round(15 * branchFactor)), reorderLevel: 35 },
        { productId: 'demo-p5', productCode: 'HW-WIR-25', productName: 'Copper Electrical Cable 2.5mm Roll', available: Math.max(1, round(5 * branchFactor)), reorderLevel: 15 },
    ];

    const kpis = {
        period: { startDate, endDate, warehouseId: branchId },
        revenue: {
            thisMonth: revenue,
            lastMonth: prevRevenue,
            growth: prevRevenue > 0 ? +(((revenue - prevRevenue) / prevRevenue) * 100).toFixed(1) : 0,
            invoiceCount,
        },
        grossProfit: {
            thisMonth: grossProfit,
            lastMonth: prevGrossProfit,
            growth: prevGrossProfit !== 0 ? +(((grossProfit - prevGrossProfit) / Math.abs(prevGrossProfit)) * 100).toFixed(1) : 0,
            marginPct: grossMarginPct,
        },
        cashFlow: {
            thisMonth: netCashFlow,
            lastMonth: prevCashFlow,
            growth: prevCashFlow !== 0 ? +(((netCashFlow - prevCashFlow) / Math.abs(prevCashFlow)) * 100).toFixed(1) : 0,
            pctOfRevenue: cashFlowPct,
        },
        calculations: {
            revenue,
            bills,
            generalExpenses,
            totalExpenses,
            grossProfit,
            grossMarginPct,
            collected,
            paymentsPaid,
            generalExpensesPaid,
            totalPaid,
            netCashFlow,
            cashFlowPct,
            collectionRatePct,
            avgOrderValue,
            ordersValue: revenue,
            receivables: receivablesTotal,
            payables: payablesTotal,
            netWorkingCapital: round2(receivablesTotal - payablesTotal),
        },
        orders: {
            today: Math.max(1, round(14 * branchFactor)),
            thisMonth: ordersCount,
            pendingApproval: Math.max(1, round(9 * branchFactor)),
            pendingDispatch: Math.max(1, round(16 * branchFactor)),
            avgOrderValue,
        },
        receivables: {
            total: receivablesTotal,
            overdue: overdueTotal,
            overdueCount,
        },
        payables: { total: payablesTotal },
        stock: {
            lowStockCount: lowStockItems.length,
            lowStockItems,
        },
        production: {
            active: Math.max(1, round(6 * branchFactor)),
            completedThisMonth: Math.max(1, round(19 * scale)),
        },
        returns: { thisMonth: Math.max(0, round(5 * scale)) },
        customers: {
            total: Math.max(10, round(184 * branchFactor)),
            newThisMonth: Math.max(1, round(11 * scale)),
            onHold: Math.max(1, round(3 * branchFactor)),
        },
        modules: {
            sales: {
                ordersInPeriod: ordersCount,
                invoicesInPeriod: invoiceCount,
                returnsInPeriod: Math.max(0, round(5 * scale)),
                pendingDispatch: Math.max(1, round(16 * branchFactor)),
            },
            inventory: {
                totalProducts: 412,
                totalWarehouses: DEMO_BRANCHES.length,
                lowStockCount: lowStockItems.length,
                damagesInPeriod: Math.max(0, round(3 * scale)),
            },
            procurement: {
                openPurchaseOrders: Math.max(1, round(8 * branchFactor)),
                grnsInPeriod: Math.max(1, round(24 * scale)),
                unpaidBills: Math.max(1, round(11 * branchFactor)),
                payablesTotal,
            },
            finance: {
                bankAccounts: 4,
                pendingCheques: Math.max(1, round(7 * branchFactor)),
                expensesInPeriod: generalExpenses,
                netCashFlow,
            },
            manufacturing: {
                activeProduction: Math.max(1, round(6 * branchFactor)),
                completedInPeriod: Math.max(1, round(19 * scale)),
                totalBoms: 28,
            },
            people: {
                totalCustomers: Math.max(10, round(184 * branchFactor)),
                newCustomersInPeriod: Math.max(1, round(11 * scale)),
                totalSuppliers: 36,
                totalUsers: 14,
                customersOnHold: Math.max(1, round(3 * branchFactor)),
            },
            hr: {
                totalEmployees: Math.max(6, round(42 * branchFactor)),
                pendingLeaves: Math.max(1, round(4 * branchFactor)),
            },
        },
    };

    // 6-month revenue trend ending at current month
    const now = new Date();
    const baseTrend = [3_450_000, 3_820_000, 4_110_000, 4_620_000, 4_290_000, 4_850_000];
    const revenueChart = baseTrend.map((val, idx) => {
        const d = new Date(now.getFullYear(), now.getMonth() - 5 + idx, 1);
        return {
            year: d.getFullYear(),
            month: d.getMonth() + 1,
            monthLabel: d.toLocaleDateString('en-LK', { month: 'short', year: '2-digit' }),
            revenue: round2(val * branchFactor),
            invoiceCount: round(95 + idx * 7 * branchFactor),
        };
    });

    const topProducts = [
        { _id: 'dp1', productName: 'Portland Cement 50kg Bag', productCode: 'HW-CEM-50', quantitySold: round(620 * scale), revenue: round2(1_426_000 * scale) },
        { _id: 'dp2', productName: '12mm Ribbed Steel Bar (6m)', productCode: 'HW-STL-12', quantitySold: round(310 * scale), revenue: round2(992_000 * scale) },
        { _id: 'dp3', productName: 'WeatherShield Exterior Paint 20L', productCode: 'HW-PNT-20', quantitySold: round(78 * scale), revenue: round2(741_000 * scale) },
        { _id: 'dp4', productName: 'PVC Pressure Pipe 4" (6m)', productCode: 'HW-PVC-4', quantitySold: round(240 * scale), revenue: round2(528_000 * scale) },
        { _id: 'dp5', productName: 'Ceramic Floor Tile 60x60 Box', productCode: 'HW-TIL-60', quantitySold: round(185 * scale), revenue: round2(462_500 * scale) },
    ];

    const topCustomers = [
        { _id: 'dc1', customerName: 'Lanka Builders & Civil (Pvt) Ltd', customerCode: 'CUST-014', totalInvoiced: round2(1_180_000 * scale), invoiceCount: Math.max(1, round(12 * scale)) },
        { _id: 'dc2', customerName: 'Central Hardware Distributors', customerCode: 'CUST-028', totalInvoiced: round2(865_000 * scale), invoiceCount: Math.max(1, round(9 * scale)) },
        { _id: 'dc3', customerName: 'Southern Constructions PLC', customerCode: 'CUST-041', totalInvoiced: round2(710_000 * scale), invoiceCount: Math.max(1, round(7 * scale)) },
        { _id: 'dc4', customerName: 'Metro Interiors & Traders', customerCode: 'CUST-053', totalInvoiced: round2(540_000 * scale), invoiceCount: Math.max(1, round(6 * scale)) },
        { _id: 'dc5', customerName: 'Kandy Mega Hardware Mart', customerCode: 'CUST-067', totalInvoiced: round2(425_000 * scale), invoiceCount: Math.max(1, round(5 * scale)) },
    ];

    // Two-Month Comparison (M-2 vs M-1) & Current Month Suggestions
    const currentMonthLabel = now.toLocaleDateString('en-LK', { month: 'long', year: 'numeric' });
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const twoAgoDate = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const prevMonthLabel = prevMonthDate.toLocaleDateString('en-LK', { month: 'long', year: 'numeric' });
    const twoMonthsAgoLabel = twoAgoDate.toLocaleDateString('en-LK', { month: 'long', year: 'numeric' });

    const twoAgoRev = round2(4_620_000 * branchFactor);
    const twoAgoExp = round2(3_150_000 * branchFactor);
    const twoAgoGp = round2(twoAgoRev - twoAgoExp);
    const twoAgoCf = round2(1_120_000 * branchFactor);
    const twoAgoOrders = Math.max(1, round(136 * branchFactor));

    const prevRev = round2(4_290_000 * branchFactor);
    const prevExp = round2(3_520_000 * branchFactor);
    const prevGp = round2(prevRev - prevExp);
    const prevCf = round2(780_000 * branchFactor);
    const prevOrders = Math.max(1, round(129 * branchFactor));

    const comparison = {
        currentMonthLabel,
        twoMonthsAgo: {
            label: twoMonthsAgoLabel,
            revenue: twoAgoRev,
            totalExpenses: twoAgoExp,
            grossProfit: twoAgoGp,
            grossMarginPct: +((twoAgoGp / twoAgoRev) * 100).toFixed(1),
            cashFlow: twoAgoCf,
            ordersCount: twoAgoOrders,
            returnsCount: Math.max(1, round(3 * branchFactor)),
        },
        prevMonth: {
            label: prevMonthLabel,
            revenue: prevRev,
            totalExpenses: prevExp,
            grossProfit: prevGp,
            grossMarginPct: +((prevGp / prevRev) * 100).toFixed(1),
            cashFlow: prevCf,
            ordersCount: prevOrders,
            returnsCount: Math.max(1, round(6 * branchFactor)),
        },
        deltas: {
            revenuePct: -7.1,
            expensesPct: 11.7,
            grossProfitPct: -47.6,
            grossMarginDiff: -13.9,
            cashFlowPct: -30.4,
            ordersPct: -5.1,
            returnsPct: 100.0,
        },
        healthScore: branchId === 'demo-kandy' ? 76 : branchId === 'demo-galle' ? 81 : 64,
        engine: 'rule-based',
        hasData: true,
        healthBreakdown: [
            { id: 'revenue', label: 'Revenue Momentum', score: branchId === 'demo-galle' ? 21 : 14, max: 25 },
            { id: 'profitability', label: 'Profitability & Cost', score: branchId === 'demo-kandy' ? 20 : 15, max: 25 },
            { id: 'cashflow', label: 'Cash Flow & A/R', score: branchId === 'demo-galle' ? 21 : 19, max: 25 },
            { id: 'operations', label: 'Inventory & Ops', score: branchId === 'demo-kandy' ? 21 : 16, max: 25 },
        ],
        targets: {
            revenueTarget: round2(twoAgoRev * 1.05),
            maxExpenseBudget: round2(prevExp * 0.97),
            targetMarginPct: 24.0,
        },
        overdue: { total: overdueTotal, count: overdueCount },
        lowStockCount: lowStockItems.length,
        suggestions: [
            {
                id: 'demo-rev-recovery',
                priority: 'high',
                category: 'Revenue Recovery',
                title: `Reverse 7.1% revenue dip from ${prevMonthLabel}`,
                detail: `Invoiced revenue dropped from ${twoMonthsAgoLabel} to ${prevMonthLabel}. Re-engage top wholesale accounts (Lanka Builders, Central Hardware) with early-month bulk restock offers for ${currentMonthLabel}.`,
                actionLabel: 'Review Sales Summary',
                actionPath: '/reports/sales',
            },
            {
                id: 'demo-expense-control',
                priority: 'high',
                category: 'Cost Control',
                title: 'Audit +11.7% expense rise & protect gross margin (-13.9 pts)',
                detail: `Combined supplier bills and operating expenses rose significantly in ${prevMonthLabel}. Renegotiate steel/cement purchase rates and review non-essential overhead in ${currentMonthLabel}.`,
                actionLabel: 'Inspect Expenses',
                actionPath: '/expenses',
            },
            {
                id: 'demo-collections',
                priority: 'high',
                category: 'Cash Flow & A/R',
                title: `Collect ${overdueCount} overdue invoice${overdueCount > 1 ? 's' : ''} (LKR ${overdueTotal.toLocaleString('en-LK')})`,
                detail: `Net cash flow declined 30.4% MoM. Collecting overdue receivables will recover liquidity and lift ${currentMonthLabel} cash flow back above LKR 1.1M.`,
                actionLabel: 'Open Invoices',
                actionPath: '/invoices',
            },
            {
                id: 'demo-restock',
                priority: 'medium',
                category: 'Inventory',
                title: `Replenish ${lowStockItems.length} low-stock fast movers`,
                detail: 'Cement 50kg, 12mm Steel Bars, and Exterior Paint are below reorder thresholds. Raise Purchase Orders early this week to avoid losing high-margin bulk orders.',
                actionLabel: 'View Low Stock',
                actionPath: '/reports/inventory/low-stock',
            },
        ],
    };

    return { kpis, revenueChart, topProducts, topCustomers, comparison };
}
