import { useNavigate } from 'react-router-dom';
import {
    Lightbulb, TrendingUp, TrendingDown, ArrowRight, Sparkles,
} from 'lucide-react';
import Card from '../ui/Card';
import Badge from '../ui/Badge';
import Button from '../ui/Button';

const fmtShort = (n) => {
    const val = Number(n) || 0;
    const sign = val < 0 ? '-' : '';
    const abs = Math.abs(val);
    if (abs >= 1_000_000) return `${sign}LKR ${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}LKR ${(abs / 1_000).toFixed(0)}k`;
    return `${sign}LKR ${abs.toFixed(0)}`;
};

const priorityConfig = {
    high: { label: 'High Priority', badge: 'danger', border: 'border-l-red-500' },
    medium: { label: 'Recommended', badge: 'warning', border: 'border-l-amber-500' },
    positive: { label: 'Opportunity', badge: 'success', border: 'border-l-emerald-500' },
};

export default function CurrentMonthSuggestions({ comparison, isLoading, branchLabel }) {
    const navigate = useNavigate();

    if (isLoading) {
        return (
            <Card className="p-6 mt-6">
                <p className="text-sm text-gray-500">Generating two-month comparison and current-month suggestions...</p>
            </Card>
        );
    }

    if (!comparison) return null;

    const { currentMonthLabel, prevMonth, twoMonthsAgo, deltas, suggestions = [] } = comparison;

    const summaryMetrics = [
        {
            label: 'Revenue',
            twoAgo: fmtShort(twoMonthsAgo?.revenue),
            prev: fmtShort(prevMonth?.revenue),
            delta: deltas?.revenuePct ?? 0,
            goodPositive: true,
        },
        {
            label: 'Expenses',
            twoAgo: fmtShort(twoMonthsAgo?.totalExpenses),
            prev: fmtShort(prevMonth?.totalExpenses),
            delta: deltas?.expensesPct ?? 0,
            goodPositive: false,
        },
        {
            label: 'Gross Profit',
            twoAgo: fmtShort(twoMonthsAgo?.grossProfit),
            prev: fmtShort(prevMonth?.grossProfit),
            delta: deltas?.grossProfitPct ?? 0,
            goodPositive: true,
        },
        {
            label: 'Net Cash Flow',
            twoAgo: fmtShort(twoMonthsAgo?.cashFlow),
            prev: fmtShort(prevMonth?.cashFlow),
            delta: deltas?.cashFlowPct ?? 0,
            goodPositive: true,
        },
        {
            label: 'Orders',
            twoAgo: twoMonthsAgo?.ordersCount ?? 0,
            prev: prevMonth?.ordersCount ?? 0,
            delta: deltas?.ordersPct ?? 0,
            goodPositive: true,
        },
    ];

    return (
        <Card className="p-6 mt-6 border-t-4 border-t-indigo-600">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
                <div>
                    <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <Lightbulb size={18} className="text-amber-500" />
                        Current Month Suggestions — {currentMonthLabel}
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Actionable plan generated from comparing{' '}
                        <span className="font-semibold text-gray-700">{twoMonthsAgo?.label}</span> vs.{' '}
                        <span className="font-semibold text-gray-700">{prevMonth?.label}</span> ({branchLabel})
                    </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold self-start md:self-auto">
                    <Sparkles size={13} />
                    {suggestions.length} Action{suggestions.length === 1 ? '' : 's'} Recommended
                </span>
            </div>

            {/* Compact Two-Month Comparison Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-5 p-3.5 rounded-xl bg-gray-50 border border-gray-100">
                {summaryMetrics.map((m) => {
                    const isPos = m.delta >= 0;
                    const isGood = m.goodPositive ? isPos : !isPos;
                    return (
                        <div key={m.label} className="bg-white rounded-lg p-3 border border-gray-100">
                            <div className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-semibold text-gray-500">{m.label}</span>
                                <span
                                    className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                        isGood ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                                    }`}
                                >
                                    {isPos ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                                    {isPos ? '+' : ''}
                                    {m.delta}%
                                </span>
                            </div>
                            <p className="text-sm font-bold text-gray-900 mt-1">{m.prev}</p>
                            <p className="text-[10px] text-gray-400 mt-0.5">Prev: {m.twoAgo}</p>
                        </div>
                    );
                })}
            </div>

            {/* Actionable Suggestions Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {suggestions.map((s) => {
                    const cfg = priorityConfig[s.priority] || priorityConfig.medium;
                    return (
                        <div
                            key={s.id}
                            className={`p-4 rounded-xl border border-gray-100 border-l-4 ${cfg.border} bg-white shadow-sm flex flex-col justify-between gap-3`}
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                                        {s.category}
                                    </span>
                                    <Badge variant={cfg.badge}>{cfg.label}</Badge>
                                </div>
                                <h3 className="text-sm font-bold text-gray-900">{s.title}</h3>
                                <p className="text-xs text-gray-600 mt-1 leading-relaxed">{s.detail}</p>
                            </div>
                            {s.actionPath && (
                                <div className="flex justify-end pt-1">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => navigate(s.actionPath)}
                                    >
                                        {s.actionLabel || 'Take Action'}
                                        <ArrowRight size={13} className="ml-1.5" />
                                    </Button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </Card>
    );
}
