import {
    Calculator, DollarSign, CreditCard, Scale,
} from 'lucide-react';
import Card from '../ui/Card';
import Badge from '../ui/Badge';

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(Number(n) || 0);

export default function CalculationSection({ kpis, periodLabel, branchLabel }) {
    const c = kpis?.calculations || {};

    const revenue = c.revenue ?? kpis?.revenue?.thisMonth ?? 0;
    const bills = c.bills ?? 0;
    const generalExpenses = c.generalExpenses ?? 0;
    const totalExpenses = c.totalExpenses ?? bills + generalExpenses;
    const grossProfit = c.grossProfit ?? kpis?.grossProfit?.thisMonth ?? (revenue - totalExpenses);
    const grossMarginPct = c.grossMarginPct ?? (revenue > 0 ? +((grossProfit / revenue) * 100).toFixed(1) : 0);

    const collected = c.collected ?? 0;
    const paymentsPaid = c.paymentsPaid ?? 0;
    const generalExpensesPaid = c.generalExpensesPaid ?? 0;
    const totalPaid = c.totalPaid ?? (paymentsPaid + generalExpensesPaid);
    const netCashFlow = c.netCashFlow ?? kpis?.cashFlow?.thisMonth ?? (collected - totalPaid);
    const cashFlowPct = c.cashFlowPct ?? (revenue > 0 ? +((netCashFlow / revenue) * 100).toFixed(1) : 0);
    const collectionRatePct = c.collectionRatePct ?? (revenue > 0 ? +((collected / revenue) * 100).toFixed(1) : 0);

    const receivables = c.receivables ?? kpis?.receivables?.total ?? 0;
    const payables = c.payables ?? kpis?.payables?.total ?? 0;
    const netWorkingCapital = c.netWorkingCapital ?? (receivables - payables);
    const avgOrderValue = c.avgOrderValue ?? kpis?.orders?.avgOrderValue ?? 0;

    return (
        <div className="space-y-6 mb-6">
            {/* Header Strip */}
            <Card className="p-5 bg-gradient-to-r from-slate-50 to-indigo-50/40 border border-indigo-100/70">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                            <Calculator size={18} className="text-indigo-600" />
                            Financial &amp; Operational Calculations
                        </h2>
                        <p className="text-xs text-gray-500 mt-0.5">
                            Live formula breakdown for <span className="font-semibold text-gray-700">{periodLabel}</span> · Scope:{' '}
                            <span className="font-semibold text-gray-700">{branchLabel}</span>
                        </p>
                    </div>
                    <Badge variant="info">Live Formulas</Badge>
                </div>
            </Card>

            {/* Core Preserved Calculation Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 1. Gross Profit & Margin Calculation */}
                <Card className="p-6">
                    <div className="flex items-center gap-2.5 mb-4">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <DollarSign size={18} />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-gray-900">Gross Profit &amp; Margin</h3>
                            <p className="text-[11px] text-gray-500">Revenue − (Bills + General Expenses)</p>
                        </div>
                    </div>

                    <div className="space-y-2.5 text-sm">
                        <div className="flex justify-between">
                            <span className="text-gray-600">Invoiced Revenue</span>
                            <span className="font-semibold text-gray-900">{fmt(revenue)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-600">Supplier Bills</span>
                            <span className="text-red-600">− {fmt(bills)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-600">General Expenses</span>
                            <span className="text-red-600">− {fmt(generalExpenses)}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-gray-100">
                            <span className="font-semibold text-gray-700">Total Expenses</span>
                            <span className="font-semibold text-red-700">{fmt(totalExpenses)}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-gray-200 text-base">
                            <span className="font-bold text-gray-900">Gross Profit</span>
                            <span className={`font-bold ${grossProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                                {fmt(grossProfit)}
                            </span>
                        </div>
                        <div className="flex justify-between bg-emerald-50/70 px-3 py-2 rounded-lg text-xs">
                            <span className="font-semibold text-emerald-800">Gross Margin %</span>
                            <span className="font-bold text-emerald-800">{grossMarginPct.toFixed(1)}%</span>
                        </div>
                    </div>
                </Card>

                {/* 2. Net Cash Flow Calculation */}
                <Card className="p-6">
                    <div className="flex items-center gap-2.5 mb-4">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                            <CreditCard size={18} />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-gray-900">Net Cash Flow</h3>
                            <p className="text-[11px] text-gray-500">Collected − (Paid Out + Paid Expenses)</p>
                        </div>
                    </div>

                    <div className="space-y-2.5 text-sm">
                        <div className="flex justify-between">
                            <span className="text-gray-600">Payments Collected</span>
                            <span className="font-semibold text-emerald-700">+ {fmt(collected)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-600">Supplier Payments Paid</span>
                            <span className="text-red-600">− {fmt(paymentsPaid)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-600">Operating Expenses Paid</span>
                            <span className="text-red-600">− {fmt(generalExpensesPaid)}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-gray-100">
                            <span className="font-semibold text-gray-700">Total Cash Outflow</span>
                            <span className="font-semibold text-red-700">{fmt(totalPaid)}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-gray-200 text-base">
                            <span className="font-bold text-gray-900">Net Cash Flow</span>
                            <span className={`font-bold ${netCashFlow >= 0 ? 'text-blue-700' : 'text-red-700'}`}>
                                {fmt(netCashFlow)}
                            </span>
                        </div>
                        <div className="flex justify-between bg-blue-50/70 px-3 py-2 rounded-lg text-xs">
                            <span className="font-semibold text-blue-800">% of Revenue / Collection Rate</span>
                            <span className="font-bold text-blue-800">
                                {cashFlowPct.toFixed(1)}% / {collectionRatePct.toFixed(1)}%
                            </span>
                        </div>
                    </div>
                </Card>

                {/* 3. Working Capital & Order Efficiency */}
                <Card className="p-6">
                    <div className="flex items-center gap-2.5 mb-4">
                        <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                            <Scale size={18} />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-gray-900">Working Capital &amp; Orders</h3>
                            <p className="text-[11px] text-gray-500">Receivables, Payables &amp; Order Value</p>
                        </div>
                    </div>

                    <div className="space-y-2.5 text-sm">
                        <div className="flex justify-between">
                            <span className="text-gray-600">Accounts Receivable (A/R)</span>
                            <span className="font-semibold text-gray-900">{fmt(receivables)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-600">Overdue A/R</span>
                            <span className="text-red-600 font-medium">{fmt(kpis?.receivables?.overdue || 0)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-600">Accounts Payable (A/P)</span>
                            <span className="text-red-600">− {fmt(payables)}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-gray-200 text-base">
                            <span className="font-bold text-gray-900">Net Working Position</span>
                            <span className={`font-bold ${netWorkingCapital >= 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                                {fmt(netWorkingCapital)}
                            </span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-gray-100 text-sm">
                            <span className="text-gray-600">Average Order Value (AOV)</span>
                            <span className="font-bold text-indigo-700">{fmt(avgOrderValue)}</span>
                        </div>
                        <div className="flex justify-between bg-indigo-50/70 px-3 py-2 rounded-lg text-xs">
                            <span className="font-semibold text-indigo-800">Invoices / Orders in Period</span>
                            <span className="font-bold text-indigo-800">
                                {kpis?.revenue?.invoiceCount ?? 0} / {kpis?.orders?.thisMonth ?? 0}
                            </span>
                        </div>
                    </div>
                </Card>
            </div>
        </div>
    );
}
