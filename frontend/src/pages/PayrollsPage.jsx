import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Banknote, BriefcaseBusiness, ChartNoAxesCombined, CircleDollarSign,
    ClipboardList, Landmark, Play, ShieldCheck, Wallet,
} from 'lucide-react';
import {
    Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import EmptyState from '../components/ui/EmptyState';
import { useAuthStore } from '../store/authStore';
import { useEmployees, useEmployeePayrollSummary, usePayrolls, useProcessPayroll } from '../features/hr/useHr';
import AdvancePaymentsPage from './AdvancePaymentsPage';

const months = [
    { value: 1, label: 'January' }, { value: 2, label: 'February' }, { value: 3, label: 'March' },
    { value: 4, label: 'April' }, { value: 5, label: 'May' }, { value: 6, label: 'June' },
    { value: 7, label: 'July' }, { value: 8, label: 'August' }, { value: 9, label: 'September' },
    { value: 10, label: 'October' }, { value: 11, label: 'November' }, { value: 12, label: 'December' },
];

const statusVariant = {
    draft: 'default', processed: 'warning', approved: 'info', paid: 'success', closed: 'default',
};

const money = (amount) => new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
}).format(Number(amount) || 0);

const periodLabel = (period) => `${months[period.periodMonth - 1]?.label || ''} ${period.periodYear}`;

function MetricCard({ icon, label, value, note, tone = 'indigo' }) {
    const tones = {
        indigo: 'bg-indigo-50 text-indigo-700',
        emerald: 'bg-emerald-50 text-emerald-700',
        amber: 'bg-amber-50 text-amber-700',
        sky: 'bg-sky-50 text-sky-700',
        violet: 'bg-violet-50 text-violet-700',
        rose: 'bg-rose-50 text-rose-700',
    };

    return (
        <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-sm font-medium text-gray-500">{label}</p>
                    <p className="mt-2 text-xl font-bold tracking-tight text-gray-900">{value}</p>
                    {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
                </div>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
                    {icon}
                </span>
            </div>
        </Card>
    );
}

function ContributionChart({ periods }) {
    const chartData = [...periods].slice(0, 12).reverse().map((period) => ({
        month: `${months[period.periodMonth - 1]?.label.slice(0, 3)} '${String(period.periodYear).slice(-2)}`,
        employeeEpf: period.epfEmployeeContribution,
        employerEpf: period.epfEmployerContribution,
        etf: period.etfContribution,
    }));

    if (!chartData.length) {
        return (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-gray-200 text-sm text-gray-500">
                Contribution history will appear after payroll has been processed.
            </div>
        );
    }

    return (
        <div className="h-72 w-full" role="img" aria-label="Monthly EPF and ETF contribution chart">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} />
                    <YAxis tickLine={false} axisLine={false} tickFormatter={(value) => `${Math.round(value / 1000)}k`} />
                    <Tooltip formatter={(value) => money(value)} />
                    <Legend />
                    <Bar dataKey="employeeEpf" name="EPF · Employee" stackId="statutory" fill="#4f46e5" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="employerEpf" name="EPF · Employer" stackId="statutory" fill="#0ea5e9" />
                    <Bar dataKey="etf" name="ETF · Employer" stackId="statutory" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

export default function PayrollsPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canManageAdvances = ['admin', 'manager', 'accountant'].includes(user?.role);
    const [activeSection, setActiveSection] = useState('overview');
    const [employeeId, setEmployeeId] = useState('');
    const [summaryYear, setSummaryYear] = useState(String(new Date().getFullYear()));
    const [year, setYear] = useState(new Date().getFullYear());
    const { data: employeeData, isLoading: employeesLoading, isError: employeesError } = useEmployees({ limit: 500 });
    const employees = employeeData?.data || [];
    const selectedEmployee = employees.find((employee) => employee._id === employeeId);
    const summaryQuery = useEmployeePayrollSummary(
        employeeId,
        summaryYear === 'all' ? undefined : Number(summaryYear),
    );
    const summary = summaryQuery.data?.data;
    const totals = summary?.totals || {};
    const advances = summary?.advances || {};
    const periods = summary?.periods || [];

    const { data: payrollData, isLoading: payrollsLoading } = usePayrolls({ year });
    const payrollM = useProcessPayroll();
    const payrolls = payrollData?.data || [];

    const [isProcessOpen, setIsProcessOpen] = useState(false);
    const [processMonth, setProcessMonth] = useState(new Date().getMonth() + 1);
    const [processYear, setProcessYear] = useState(new Date().getFullYear());
    const [overtimeRate, setOvertimeRate] = useState(0);

    const submitProcess = () => {
        payrollM.mutate({
            periodMonth: +processMonth,
            periodYear: +processYear,
            overtimeRatePerHour: +overtimeRate || 0,
        }, {
            onSuccess: (result) => {
                setIsProcessOpen(false);
                navigate(`/payroll/${result.data._id}`);
            },
        });
    };

    const sections = [
        { id: 'overview', label: 'Overview', icon: <ChartNoAxesCombined size={16} /> },
        { id: 'statutory', label: 'EPF & ETF', icon: <ShieldCheck size={16} /> },
        ...(canManageAdvances ? [{ id: 'advances', label: 'Advance Payments', icon: <Wallet size={16} /> }] : []),
        { id: 'payrolls', label: 'Payroll Runs', icon: <ClipboardList size={16} /> },
    ];

    const payrollColumns = [
        { key: 'payrollNumber', label: 'Reference', render: (item) => <span className="font-mono text-xs">{item.payrollNumber}</span> },
        { key: 'period', label: 'Period', render: periodLabel },
        { key: 'employees', label: 'Employees', render: (item) => item.totalEmployees },
        { key: 'gross', label: 'Gross', render: (item) => money(item.totalGrossEarnings) },
        { key: 'deductions', label: 'Deductions', render: (item) => money(item.totalDeductions) },
        { key: 'net', label: 'Net pay', render: (item) => <span className="font-semibold">{money(item.totalNetPay)}</span> },
        { key: 'status', label: 'Status', render: (item) => <Badge variant={statusVariant[item.status]}>{item.status}</Badge> },
        {
            key: 'actions', label: '', width: '50px', render: (item) => (
                <button onClick={() => navigate(`/payroll/${item._id}`)} className="rounded p-1.5 hover:bg-gray-100" aria-label={`View ${item.payrollNumber}`}>
                    <BriefcaseBusiness size={16} />
                </button>
            ),
        },
    ];

    const periodColumns = [
        { key: 'period', label: 'Payroll period', render: periodLabel },
        { key: 'gross', label: 'Gross earnings', render: (item) => money(item.grossEarnings) },
        { key: 'performanceBonus', label: 'Performance bonus', render: (item) => item.performanceBonus > 0 ? money(item.performanceBonus) : '—' },
        { key: 'employeeEpf', label: 'EPF · Employee', render: (item) => money(item.epfEmployeeContribution) },
        { key: 'employerEpf', label: 'EPF · Employer', render: (item) => money(item.epfEmployerContribution) },
        { key: 'etf', label: 'ETF · Employer', render: (item) => money(item.etfContribution) },
        { key: 'apit', label: 'APIT', render: (item) => money(item.apitAmount) },
        { key: 'net', label: 'Net pay', render: (item) => <span className="font-semibold">{money(item.netPay)}</span> },
        { key: 'status', label: 'Status', render: (item) => <Badge variant={statusVariant[item.status]}>{item.status}</Badge> },
    ];

    const employeeControl = (
        <>
            {employeesError && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">Could not load employees. Please refresh and try again.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
                <Select
                    label="Employee"
                    placeholder={employeesLoading ? 'Loading employees...' : 'Choose an employee'}
                    value={employeeId}
                    onChange={(event) => setEmployeeId(event.target.value)}
                    options={employees.map((employee) => ({
                        value: employee._id,
                        label: `${employee.displayName || `${employee.firstName} ${employee.lastName}`} · ${employee.employeeCode}`,
                    }))}
                />
                <Select
                    label="Reporting period"
                    value={summaryYear}
                    onChange={(event) => setSummaryYear(event.target.value)}
                    options={[
                        ...Array.from({ length: 6 }, (_, index) => {
                            const optionYear = new Date().getFullYear() - index;
                            return { value: String(optionYear), label: String(optionYear) };
                        }),
                        { value: 'all', label: 'All time' },
                    ]}
                />
            </div>
        </>
    );

    return (
        <div className="space-y-6">
            <PageHeader
                title="Payroll Management"
                description="Employee payroll, statutory contributions, and advance payments"
                actions={<Button variant="primary" onClick={() => setIsProcessOpen(true)}>
                    <Play size={16} className="mr-1.5" /> Process Payroll
                </Button>}
            />

            <div role="tablist" aria-label="Payroll sections" className="flex gap-2 overflow-x-auto rounded-xl border border-gray-200 bg-white p-2 shadow-sm">
                {sections.map(({ id, label, icon }) => (
                    <button
                        key={id}
                        type="button"
                        role="tab"
                        id={`payroll-tab-${id}`}
                        aria-selected={activeSection === id}
                        onClick={() => setActiveSection(id)}
                        className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
                            activeSection === id
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                        }`}
                    >
                        {icon}{label}
                    </button>
                ))}
            </div>

            {activeSection === 'overview' && (
                <div id="payroll-panel-overview" className="space-y-5" role="tabpanel" aria-labelledby="payroll-tab-overview">
                    <Card className="p-5">
                        <div className="mb-4">
                            <h2 className="text-base font-semibold text-gray-900">Employee payroll snapshot</h2>
                            <p className="mt-1 text-sm text-gray-500">Choose an employee to review their advances, take-home pay, and statutory contributions.</p>
                        </div>
                        {employeeControl}
                    </Card>
                    {summaryQuery.isError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">Could not load this employee&apos;s payroll summary. Please try again.</p>}
                    {!employeeId ? (
                        <EmptyState icon={BriefcaseBusiness} title="Select an employee" description="Your payroll overview and contribution history will appear here." />
                    ) : summaryQuery.isLoading ? (
                        <Card className="p-12 text-center text-sm text-gray-500">Loading employee payroll summary...</Card>
                    ) : summary && (
                        <>
                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                <MetricCard icon={<CircleDollarSign size={19} />} label="Advances issued" value={money(advances.totalIssued)} note={`${advances.count || 0} advance(s), all time`} tone="amber" />
                                <MetricCard icon={<Wallet size={19} />} label="Advance balance" value={money(advances.outstandingBalance)} note={`${money(advances.totalRepaid)} repaid to date`} tone="emerald" />
                                <MetricCard icon={<Landmark size={19} />} label="EPF · Employee (8%)" value={money(totals.epfEmployeeContribution)} note={`${summaryYear === 'all' ? 'All time' : summaryYear} payrolls`} tone="indigo" />
                                <MetricCard icon={<Landmark size={19} />} label="EPF · Employer (12%)" value={money(totals.epfEmployerContribution)} note="Employer contribution" tone="sky" />
                                <MetricCard icon={<ShieldCheck size={19} />} label="ETF · Employer (3%)" value={money(totals.etfContribution)} note="Employer contribution" tone="violet" />
                                <MetricCard icon={<ShieldCheck size={19} />} label="APIT withheld" value={money(totals.apitAmount)} note="Income tax from payroll" tone="rose" />
                                <MetricCard icon={<Banknote size={19} />} label="Gross earnings" value={money(totals.grossEarnings)} note={`${periods.length} processed payroll period(s)`} tone="sky" />
                                <MetricCard icon={<CircleDollarSign size={19} />} label="Performance bonuses" value={money(totals.performanceBonus)} note="Earned target bonuses" tone="emerald" />
                                <MetricCard icon={<Banknote size={19} />} label="Net pay" value={money(totals.netPay)} note={`${periods.length} processed payroll period(s)`} tone="rose" />
                            </div>

                            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.8fr)]">
                                <Card className="p-5">
                                    <div className="mb-3">
                                        <h2 className="font-semibold text-gray-900">Contribution trend</h2>
                                        <p className="mt-1 text-sm text-gray-500">Monthly EPF and ETF amounts from processed payslips.</p>
                                    </div>
                                    <ContributionChart periods={periods} />
                                </Card>
                                <Card className="p-5">
                                    <div className="flex items-center gap-2">
                                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-700"><Wallet size={18} /></span>
                                        <div>
                                            <h2 className="font-semibold text-gray-900">Advance snapshot</h2>
                                            <p className="text-xs text-gray-500">All recorded employee advances</p>
                                        </div>
                                    </div>
                                    <div className="mt-5 space-y-4">
                                        <div className="flex justify-between gap-3 text-sm"><span className="text-gray-500">Total taken</span><strong>{money(advances.totalIssued)}</strong></div>
                                        <div className="flex justify-between gap-3 text-sm"><span className="text-gray-500">Repaid</span><strong className="text-emerald-700">{money(advances.totalRepaid)}</strong></div>
                                        <div className="flex justify-between gap-3 text-sm"><span className="text-gray-500">Outstanding</span><strong className="text-amber-700">{money(advances.outstandingBalance)}</strong></div>
                                        <div className="border-t pt-4 text-xs leading-5 text-gray-500">
                                            {advances.activeCount || 0} active advance(s). Planned installments are tracking targets and are not deducted automatically.
                                        </div>
                                    </div>
                                </Card>
                            </div>

                            <Card>
                                <div className="border-b px-5 py-4">
                                    <h2 className="font-semibold text-gray-900">Recent payroll periods</h2>
                                    <p className="mt-1 text-sm text-gray-500">A clear record of gross pay, deductions, and employee take-home pay.</p>
                                </div>
                                {periods.length
                                    ? <Table columns={periodColumns} data={periods.slice(0, 6)} />
                                    : <p className="p-8 text-center text-sm text-gray-500">No payroll has been processed for this employee in the selected period.</p>}
                            </Card>
                        </>
                    )}
                </div>
            )}

            {activeSection === 'statutory' && (
                <div id="payroll-panel-statutory" className="space-y-5" role="tabpanel" aria-labelledby="payroll-tab-statutory">
                    <Card className="p-5">
                        <div className="mb-4">
                            <h2 className="text-base font-semibold text-gray-900">EPF & ETF contributions</h2>
                            <p className="mt-1 text-sm text-gray-500">Review employee and employer obligations by employee and reporting period.</p>
                        </div>
                        {employeeControl}
                    </Card>
                    {summaryQuery.isError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">Could not load statutory contribution details. Please try again.</p>}
                    {!employeeId ? (
                        <EmptyState icon={ShieldCheck} title="Select an employee" description="EPF and ETF contribution details will appear here." />
                    ) : summaryQuery.isLoading ? (
                        <Card className="p-12 text-center text-sm text-gray-500">Loading statutory contributions...</Card>
                    ) : summary && (
                        <>
                            <div className="grid gap-4 lg:grid-cols-3">
                                <MetricCard icon={<Landmark size={19} />} label="Employee EPF · 8%" value={money(totals.epfEmployeeContribution)} note="Withheld from employee pay" tone="indigo" />
                                <MetricCard icon={<Landmark size={19} />} label="Employer EPF · 12%" value={money(totals.epfEmployerContribution)} note="Additional employer contribution" tone="sky" />
                                <MetricCard icon={<ShieldCheck size={19} />} label="Employer ETF · 3%" value={money(totals.etfContribution)} note="Employer-funded contribution" tone="emerald" />
                            </div>
                            <Card className="p-5">
                                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <h2 className="font-semibold text-gray-900">Monthly contribution breakdown</h2>
                                        <p className="mt-1 text-sm text-gray-500">Amounts are sourced from finalized payroll payslips.</p>
                                    </div>
                                    {selectedEmployee && <Badge variant="info">{selectedEmployee.employeeCode}</Badge>}
                                </div>
                                <ContributionChart periods={periods} />
                            </Card>
                            <Card>
                                <div className="border-b px-5 py-4">
                                    <h2 className="font-semibold text-gray-900">Contribution register</h2>
                                    <p className="mt-1 text-sm text-gray-500">EPF employee deductions, employer EPF, ETF, and APIT by payroll period.</p>
                                </div>
                                {periods.length
                                    ? <Table columns={periodColumns} data={periods} />
                                    : <p className="p-8 text-center text-sm text-gray-500">No statutory contribution records are available for this period.</p>}
                            </Card>
                        </>
                    )}
                </div>
            )}

            {activeSection === 'advances' && canManageAdvances && (
                <div id="payroll-panel-advances" role="tabpanel" aria-labelledby="payroll-tab-advances">
                    <AdvancePaymentsPage embedded />
                </div>
            )}

            {activeSection === 'payrolls' && (
                <div id="payroll-panel-payrolls" role="tabpanel" aria-labelledby="payroll-tab-payrolls">
                    <Card>
                        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-end">
                            <div className="w-full sm:w-36">
                                <Input label="Payroll year" type="number" value={year} onChange={(event) => setYear(event.target.value)} />
                            </div>
                            <p className="pb-2 text-sm text-gray-500">Browse monthly payroll batches and their processing status.</p>
                        </div>
                        {payrollsLoading ? <p className="p-12 text-center text-sm text-gray-500">Loading payroll runs...</p>
                            : payrolls.length
                                ? <Table columns={payrollColumns} data={payrolls} onRowClick={(item) => navigate(`/payroll/${item._id}`)} />
                                : <EmptyState icon={CircleDollarSign} title={`No payroll for ${year}`} description="Process a monthly payroll to generate payslips." action={<Button variant="primary" onClick={() => setIsProcessOpen(true)}><Play size={16} className="mr-1.5" />Process Payroll</Button>} />}
                    </Card>
                </div>
            )}

            <Modal isOpen={isProcessOpen} onClose={() => setIsProcessOpen(false)} title="Process Monthly Payroll" size="md">
                <div className="space-y-4 p-6">
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                        <strong>Before processing:</strong> confirm attendance is marked and leave requests are approved.
                        EPF 8% employee + 12% employer, ETF 3%, and APIT are calculated automatically.
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <Select label="Month" required options={months}
                            value={processMonth} onChange={(event) => setProcessMonth(event.target.value)} />
                        <Input label="Year" required type="number" value={processYear}
                            onChange={(event) => setProcessYear(event.target.value)} />
                    </div>
                    <Input label="Overtime rate (LKR per hour)" type="number" step="0.01" min="0"
                        value={overtimeRate} onChange={(event) => setOvertimeRate(event.target.value)}
                        placeholder="0 = no overtime calculation" />
                    <p className="text-xs leading-5 text-gray-500">
                        Set the overtime rate for this payroll period. Advance installments remain manual and are not automatically deducted.
                    </p>
                </div>
                <div className="flex justify-end gap-2 border-t bg-gray-50 px-6 py-4">
                    <Button variant="outline" onClick={() => setIsProcessOpen(false)}>Cancel</Button>
                    <Button variant="primary" onClick={submitProcess} loading={payrollM.isPending}>Process Payroll</Button>
                </div>
            </Modal>
        </div>
    );
}
