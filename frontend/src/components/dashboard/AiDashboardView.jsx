import { useNavigate } from 'react-router-dom';
import {
    Sparkles, TrendingUp, TrendingDown, AlertTriangle,
    ShieldCheck, Activity, ArrowRight, CheckCircle2, Target,
} from 'lucide-react';
import {
    ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';
import Card from '../ui/Card';
import Badge from '../ui/Badge';
import Button from '../ui/Button';

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 0,
    }).format(Number(n) || 0);

const fmtShort = (n) => {
    const val = Number(n) || 0;
    const sign = val < 0 ? '-' : '';
    const abs = Math.abs(val);
    if (abs >= 1_000_000) return `${sign}LKR ${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}LKR ${(abs / 1_000).toFixed(0)}k`;
    return fmt(val);
};

export default function AiDashboardView({ kpis, comparison, isLoadingComparison, branchLabel }) {
    const navigate = useNavigate();

    if (isLoadingComparison) {
        return (
            <Card className="p-10 text-center text-sm text-gray-500 mb-6">
                Analyzing two-month performance and generating AI insights...
            </Card>
        );
    }

    const prev = comparison?.prevMonth || {};
    const twoAgo = comparison?.twoMonthsAgo || {};
    const deltas = comparison?.deltas || {};
    const hasData = comparison?.hasData !== false && (comparison?.healthScore ?? 0) > 0;
    const healthScore = hasData ? (comparison?.healthScore ?? 0) : 0;
    const healthBreakdown = comparison?.healthBreakdown || [];
    const targets = comparison?.targets || null;

    const healthStatus = !hasData
        ? { label: 'No Data Yet', badge: 'default', bar: 'bg-gray-300', text: 'text-gray-400' }
        : healthScore >= 80
            ? { label: 'Strong', badge: 'success', bar: 'bg-emerald-500', text: 'text-emerald-700' }
            : healthScore >= 60
                ? { label: 'Moderate', badge: 'warning', bar: 'bg-amber-500', text: 'text-amber-700' }
                : { label: 'Needs Attention', badge: 'danger', bar: 'bg-red-500', text: 'text-red-700' };

    const chartData = [
        {
            metric: 'Revenue',
            [twoAgo.label || '2 Months Ago']: twoAgo.revenue || 0,
            [prev.label || 'Previous Month']: prev.revenue || 0,
        },
        {
            metric: 'Expenses',
            [twoAgo.label || '2 Months Ago']: twoAgo.totalExpenses || 0,
            [prev.label || 'Previous Month']: prev.totalExpenses || 0,
        },
        {
            metric: 'Gross Profit',
            [twoAgo.label || '2 Months Ago']: twoAgo.grossProfit || 0,
            [prev.label || 'Previous Month']: prev.grossProfit || 0,
        },
        {
            metric: 'Net Cash Flow',
            [twoAgo.label || '2 Months Ago']: twoAgo.cashFlow || 0,
            [prev.label || 'Previous Month']: prev.cashFlow || 0,
        },
    ];

    const momCards = [
        {
            label: 'Revenue MoM',
            prevVal: fmtShort(prev.revenue),
            twoAgoVal: fmtShort(twoAgo.revenue),
            delta: deltas.revenuePct ?? 0,
            goodWhenPositive: true,
        },
        {
            label: 'Expenses MoM',
            prevVal: fmtShort(prev.totalExpenses),
            twoAgoVal: fmtShort(twoAgo.totalExpenses),
            delta: deltas.expensesPct ?? 0,
            goodWhenPositive: false,
        },
        {
            label: 'Gross Profit MoM',
            prevVal: fmtShort(prev.grossProfit),
            twoAgoVal: fmtShort(twoAgo.grossProfit),
            delta: deltas.grossProfitPct ?? 0,
            goodWhenPositive: true,
        },
        {
            label: 'Orders Volume MoM',
            prevVal: `${prev.ordersCount ?? 0} orders`,
            twoAgoVal: `${twoAgo.ordersCount ?? 0} orders`,
            delta: deltas.ordersPct ?? 0,
            goodWhenPositive: true,
        },
    ];

    const signals = [
        {
            title: 'Overdue Receivables',
            status: (kpis?.receivables?.overdueCount || 0) > 0 ? 'risk' : 'ok',
            value: `${kpis?.receivables?.overdueCount || 0} overdue (${fmtShort(kpis?.receivables?.overdue)})`,
            path: '/invoices',
            action: 'Open Invoices',
        },
        {
            title: 'Inventory Reorder Risk',
            status: (kpis?.stock?.lowStockCount || 0) > 0 ? 'risk' : 'ok',
            value: `${kpis?.stock?.lowStockCount || 0} SKUs at/below reorder level`,
            path: '/reports/inventory/low-stock',
            action: 'Low Stock Report',
        },
        {
            title: 'Customers on Credit Hold',
            status: (kpis?.customers?.onHold || 0) > 0 ? 'warn' : 'ok',
            value: `${kpis?.customers?.onHold || 0} account(s) currently on hold`,
            path: '/customers',
            action: 'Review Customers',
        },
        {
            title: 'Selected Period Gross Margin',
            status: (kpis?.grossProfit?.marginPct ?? 0) >= 15 ? 'ok' : 'warn',
            value: `${kpis?.grossProfit?.marginPct ?? 0}% margin on ${fmtShort(kpis?.revenue?.thisMonth)} revenue`,
            path: '/reports/financial',
            action: 'Financial Snapshot',
        },
    ];

    return (
        <div className="space-y-6 mb-6">
            {/* AI Executive Banner + Health Score */}
            <Card className="p-6 bg-gradient-to-r from-indigo-50/80 via-white to-purple-50/70 border border-indigo-100">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-600 text-white text-xs font-semibold">
                                <Sparkles size={13} />
                                Rule-Based Intelligence Engine
                            </span>
                            <Badge variant={healthStatus.badge}>Health: {healthStatus.label}</Badge>
                            <span className="text-xs text-gray-500">Scope: {branchLabel}</span>
                        </div>
                        <h2 className="text-lg md:text-xl font-bold text-gray-900">
                            {twoAgo.label || 'Two Months Ago'} vs. {prev.label || 'Previous Month'} Performance Brief
                        </h2>
                        <p className="text-sm text-gray-600 mt-1">
                            Deterministic ERP rules analyzing your last two closed months to set targets and actions for{' '}
                            <span className="font-semibold text-gray-900">
                                {comparison?.currentMonthLabel || 'this month'}
                            </span>
                            .
                        </p>
                    </div>

                    <div className="bg-white border border-indigo-100 rounded-2xl p-4 min-w-[210px] shadow-sm">
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                                Business Health
                            </span>
                            <Activity size={16} className="text-indigo-600" />
                        </div>
                        <div className="flex items-baseline gap-1.5">
                            <span className={`text-3xl font-extrabold ${healthStatus.text}`}>{healthScore}</span>
                            <span className="text-xs text-gray-400 font-semibold">/ 100</span>
                        </div>
                        <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden mt-2">
                            <div
                                className={`h-full rounded-full transition-all duration-500 ${healthStatus.bar}`}
                                style={{ width: `${healthScore}%` }}
                            />
                        </div>
                    </div>
                </div>

                {/* 4-Pillar Health Breakdown & Current-Month Rule Targets */}
                {(healthBreakdown.length > 0 || targets) && (
                    <div className="mt-5 pt-5 border-t border-indigo-100/80 grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {healthBreakdown.length > 0 && (
                            <div className="bg-white/90 rounded-xl p-4 border border-indigo-100/70">
                                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                                    Health Score Breakdown (4 Pillars)
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {healthBreakdown.map((pillar) => {
                                        const pct = Math.round((pillar.score / pillar.max) * 100);
                                        const barColor =
                                            pct >= 80 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-500' : 'bg-red-500';
                                        return (
                                            <div key={pillar.id}>
                                                <div className="flex items-center justify-between text-xs mb-1">
                                                    <span className="font-semibold text-gray-700">{pillar.label}</span>
                                                    <span className="font-bold text-gray-900 tabular-nums">
                                                        {pillar.score}/{pillar.max}
                                                    </span>
                                                </div>
                                                <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full ${barColor}`}
                                                        style={{ width: `${pct}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {targets && (
                            <div className="bg-white/90 rounded-xl p-4 border border-indigo-100/70">
                                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                    <Target size={13} className="text-indigo-600" />
                                    {comparison?.currentMonthLabel || 'Current Month'} Rule-Based Targets
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div className="p-2.5 rounded-lg bg-indigo-50/60 border border-indigo-100">
                                        <p className="text-[10px] font-semibold text-indigo-700 uppercase">Revenue Target</p>
                                        <p className="text-sm font-bold text-gray-900 tabular-nums mt-0.5">
                                            {fmt(targets.revenueTarget)}
                                        </p>
                                        <p className="text-[10px] text-gray-500">+5% over peak month</p>
                                    </div>
                                    <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-100">
                                        <p className="text-[10px] font-semibold text-amber-700 uppercase">Expense Ceiling</p>
                                        <p className="text-sm font-bold text-gray-900 tabular-nums mt-0.5">
                                            {fmt(targets.maxExpenseBudget)}
                                        </p>
                                        <p className="text-[10px] text-gray-500">-3% cost efficiency</p>
                                    </div>
                                    <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-100">
                                        <p className="text-[10px] font-semibold text-emerald-700 uppercase">Target Margin</p>
                                        <p className="text-sm font-bold text-gray-900 tabular-nums mt-0.5">
                                            {targets.targetMarginPct}%
                                        </p>
                                        <p className="text-[10px] text-gray-500">Gross margin goal</p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </Card>

            {/* Month-over-Month Delta Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {momCards.map((item) => {
                    const isPositive = item.delta >= 0;
                    const isGood = item.goodWhenPositive ? isPositive : !isPositive;
                    return (
                        <Card key={item.label} className="p-4">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                                    {item.label}
                                </span>
                                <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                        isGood ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                                    }`}
                                >
                                    {isPositive ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                                    {isPositive ? '+' : ''}
                                    {item.delta}%
                                </span>
                            </div>
                            <p className="text-xl font-bold text-gray-900">{item.prevVal}</p>
                            <p className="text-xs text-gray-500 mt-1">
                                vs {item.twoAgoVal} ({twoAgo.label || 'M-2'})
                            </p>
                        </Card>
                    );
                })}
            </div>

            {/* Chart + Risk & Opportunity Radar */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 p-6">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h3 className="text-sm font-bold text-gray-800">
                                Two-Month Financial Comparison
                            </h3>
                            <p className="text-xs text-gray-500">
                                {twoAgo.label} vs. {prev.label}
                            </p>
                        </div>
                    </div>
                    <ResponsiveContainer width="100%" height={290}>
                        <BarChart data={chartData} barGap={8}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                            <XAxis dataKey="metric" tick={{ fontSize: 12 }} />
                            <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                            <Tooltip formatter={(v) => fmt(v)} />
                            <Legend />
                            <Bar
                                dataKey={twoAgo.label || '2 Months Ago'}
                                fill="#94a3b8"
                                radius={[6, 6, 0, 0]}
                            />
                            <Bar
                                dataKey={prev.label || 'Previous Month'}
                                fill="#6366f1"
                                radius={[6, 6, 0, 0]}
                            />
                        </BarChart>
                    </ResponsiveContainer>
                </Card>

                <Card className="p-6">
                    <h3 className="text-sm font-bold text-gray-800 mb-1 flex items-center gap-2">
                        <ShieldCheck size={16} className="text-indigo-600" />
                        Risk &amp; Opportunity Radar
                    </h3>
                    <p className="text-xs text-gray-500 mb-4">
                        Live operational anomalies detected for {branchLabel}
                    </p>
                    <div className="space-y-3">
                        {signals.map((s) => (
                            <div
                                key={s.title}
                                className={`p-3 rounded-xl border ${
                                    s.status === 'risk'
                                        ? 'bg-red-50/70 border-red-100'
                                        : s.status === 'warn'
                                            ? 'bg-amber-50/70 border-amber-100'
                                            : 'bg-emerald-50/60 border-emerald-100'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2">
                                        {s.status === 'ok' ? (
                                            <CheckCircle2 size={15} className="text-emerald-600 mt-0.5 flex-shrink-0" />
                                        ) : (
                                            <AlertTriangle
                                                size={15}
                                                className={`${s.status === 'risk' ? 'text-red-600' : 'text-amber-600'} mt-0.5 flex-shrink-0`}
                                            />
                                        )}
                                        <div>
                                            <p className="text-xs font-bold text-gray-900">{s.title}</p>
                                            <p className="text-xs text-gray-600 mt-0.5">{s.value}</p>
                                        </div>
                                    </div>
                                </div>
                                <div className="mt-2 flex justify-end">
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => navigate(s.path)}
                                        className="text-xs py-1 px-2.5 h-auto"
                                    >
                                        {s.action} <ArrowRight size={11} className="ml-1" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>
        </div>
    );
}
