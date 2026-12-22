import { useMemo, useState } from 'react';
import {
    ArrowUpRight, BadgePercent, BriefcaseBusiness, Check, ChevronDown, CircleDollarSign,
    Clock3, Gauge, Layers3, Search, Sparkles, Target, Trash2, UserRound, UsersRound,
} from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useDesignations, useEmployees } from '../features/hr/useHr';
import {
    useCreatePerformanceTarget, useDeletePerformanceTarget, usePerformanceTargets,
} from '../features/hr/useHr';

const periods = [
    { value: 'monthly', label: 'Monthly', caption: 'Resets every month' },
    { value: 'quarterly', label: 'Quarterly', caption: 'Resets each quarter' },
    { value: 'annually', label: 'Annually', caption: 'Year-long target' },
];

const currency = new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    maximumFractionDigits: 2,
});
const number = new Intl.NumberFormat('en-LK', { maximumFractionDigits: 2 });
const displayName = (employee) => employee.displayName || employee.fullName
    || `${employee.firstName || ''} ${employee.lastName || ''}`.trim();

function ChoiceCard({ active, icon, title, description, onClick }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                active ? 'border-indigo-300 bg-indigo-50 ring-2 ring-indigo-100' : 'border-gray-200 bg-white hover:border-gray-300'
            }`}
        >
            <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                active ? 'bg-white text-indigo-600' : 'bg-gray-50 text-gray-500'
            }`}>{icon}</span>
            <span className="min-w-0">
                <span className="block text-sm font-semibold text-gray-900">{title}</span>
                <span className="mt-0.5 block text-xs text-gray-500">{description}</span>
            </span>
            {active && <Check size={16} className="ml-auto mt-1 shrink-0 text-indigo-600" />}
        </button>
    );
}

export default function PerformanceTargetsPage() {
    const [targetKind, setTargetKind] = useState('employee');
    const [assigneeId, setAssigneeId] = useState('');
    const [search, setSearch] = useState('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [periodType, setPeriodType] = useState('monthly');
    const [year, setYear] = useState(String(new Date().getFullYear()));
    const [targetMetric, setTargetMetric] = useState('revenue');
    const [targetValue, setTargetValue] = useState('');
    const [bonusType, setBonusType] = useState('fixed');
    const [bonusValue, setBonusValue] = useState('');
    const [targetToDelete, setTargetToDelete] = useState(null);

    const employeesQuery = useEmployees({ status: 'active', limit: 500 });
    const designationsQuery = useDesignations({});
    const targetsQuery = usePerformanceTargets();
    const createTarget = useCreatePerformanceTarget();
    const deleteTarget = useDeletePerformanceTarget();

    const employees = employeesQuery.data?.data || [];
    const designations = (designationsQuery.data?.data || []).filter((item) => item.isActive !== false);
    const targets = targetsQuery.data?.data || [];
    const assignees = targetKind === 'employee' ? employees : designations;
    const filteredAssignees = useMemo(() => {
        const query = search.trim().toLowerCase();
        return assignees.filter((item) => {
            const primary = targetKind === 'employee'
                ? `${displayName(item)} ${item.employeeCode || ''} ${item.designationId?.name || ''}`
                : `${item.name || ''} ${item.code || ''}`;
            return !query || primary.toLowerCase().includes(query);
        }).slice(0, 60);
    }, [assignees, search, targetKind]);
    const selectedAssignee = assignees.find((item) => item._id === assigneeId);
    const currentYearTargets = targets.filter((item) => Number(item.year) === Number(year));

    const changeTargetKind = (kind) => {
        setTargetKind(kind);
        setAssigneeId('');
        setSearch('');
        setIsDropdownOpen(false);
    };

    const submitTarget = (event) => {
        event.preventDefault();
        if (!assigneeId) return;
        const assignment = targetKind === 'employee' ? { employeeId: assigneeId } : { designationId: assigneeId };
        createTarget.mutate({
            ...assignment,
            periodType,
            year: Number(year),
            targetMetric,
            targetValue: Number(targetValue),
            bonusType,
            bonusValue: Number(bonusValue),
        }, {
            onSuccess: () => {
                setAssigneeId('');
                setTargetValue('');
                setBonusValue('');
                setSearch('');
            },
        });
    };

    const describeAssignee = (target) => {
        if (target.employeeId) {
            const employee = target.employeeId;
            return {
                name: displayName(employee),
                detail: [employee.employeeCode, employee.designationId?.name].filter(Boolean).join(' · '),
                icon: <UserRound size={17} />,
            };
        }
        return {
            name: target.designationId?.name || 'Removed designation',
            detail: target.designationId?.code || 'Role target',
            icon: <BriefcaseBusiness size={17} />,
        };
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Performance Targets"
                description="Set measurable goals for employees and roles, and reward results through payroll."
            />

            <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-800 p-6 text-white shadow-lg sm:p-8">
                <div className="absolute -right-10 -top-20 h-64 w-64 rounded-full border border-white/10" />
                <div className="absolute -right-2 -top-12 h-48 w-48 rounded-full border border-white/10" />
                <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
                    <div className="max-w-2xl">
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-100">
                            <Sparkles size={14} /> Performance incentives
                        </div>
                        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Turn great work into great rewards.</h2>
                        <p className="mt-3 max-w-xl text-sm leading-6 text-indigo-100/80">
                            Track revenue or unit goals by person or role. Earned bonuses are added to the employee&apos;s payslip when the target period closes.
                        </p>
                    </div>
                    <div className="grid min-w-56 grid-cols-2 gap-3">
                        <div className="rounded-xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                            <p className="text-xs text-indigo-100/75">Active targets</p>
                            <p className="mt-2 text-2xl font-bold">{targets.length}</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/10 p-4 backdrop-blur">
                            <p className="text-xs text-indigo-100/75">This year</p>
                            <p className="mt-2 text-2xl font-bold">{currentYearTargets.length}</p>
                        </div>
                    </div>
                </div>
            </section>

            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)]">
                <Card className="overflow-visible">
                    <div className="border-b border-gray-100 px-5 py-5 sm:px-6">
                        <div className="flex items-start gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                                <Target size={20} />
                            </span>
                            <div>
                                <h2 className="font-semibold text-gray-900">Create a new target</h2>
                                <p className="mt-1 text-sm text-gray-500">Choose who owns the goal, then define the target and reward.</p>
                            </div>
                        </div>
                    </div>
                    <form onSubmit={submitTarget} className="space-y-6 p-5 sm:p-6">
                        <div>
                            <div className="mb-2 flex items-center justify-between gap-3">
                                <label className="text-sm font-medium text-gray-700">Assign target to <span className="text-red-500">*</span></label>
                                <div className="inline-flex rounded-lg bg-gray-100 p-1">
                                    <button type="button" onClick={() => changeTargetKind('employee')}
                                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${targetKind === 'employee' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>
                                        Employee
                                    </button>
                                    <button type="button" onClick={() => changeTargetKind('designation')}
                                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${targetKind === 'designation' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>
                                        Role
                                    </button>
                                </div>
                            </div>
                            <div className="relative">
                                <button type="button" onClick={() => setIsDropdownOpen((open) => !open)}
                                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition ${
                                        isDropdownOpen ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-gray-300 hover:border-gray-400'
                                    }`}>
                                    <span className="flex min-w-0 items-center gap-3">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-gray-500">
                                            {selectedAssignee ? (targetKind === 'employee' ? <UserRound size={17} /> : <BriefcaseBusiness size={17} />) : <UsersRound size={17} />}
                                        </span>
                                        <span className="min-w-0">
                                            <span className={`block truncate text-sm font-medium ${selectedAssignee ? 'text-gray-900' : 'text-gray-500'}`}>
                                                {selectedAssignee
                                                    ? (targetKind === 'employee' ? displayName(selectedAssignee) : selectedAssignee.name)
                                                    : `Choose an ${targetKind === 'employee' ? 'employee' : 'role'}`}
                                            </span>
                                            {selectedAssignee && <span className="mt-0.5 block truncate text-xs text-gray-500">
                                                {targetKind === 'employee' ? selectedAssignee.employeeCode : selectedAssignee.code}
                                            </span>}
                                        </span>
                                    </span>
                                    <ChevronDown size={17} className={`shrink-0 text-gray-400 transition ${isDropdownOpen ? 'rotate-180' : ''}`} />
                                </button>
                                {isDropdownOpen && (
                                    <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
                                        <div className="border-b border-gray-100 p-3">
                                            <div className="relative">
                                                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                                <input autoFocus value={search} onChange={(event) => setSearch(event.target.value)}
                                                    placeholder={`Search ${targetKind === 'employee' ? 'name, code, or role' : 'role name or code'}...`}
                                                    className="w-full rounded-lg border border-gray-200 bg-gray-50 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-indigo-300 focus:bg-white focus:ring-2 focus:ring-indigo-100" />
                                            </div>
                                        </div>
                                        <div className="max-h-60 overflow-y-auto p-1.5">
                                            {filteredAssignees.map((item) => (
                                                <button type="button" key={item._id} onClick={() => {
                                                    setAssigneeId(item._id);
                                                    setIsDropdownOpen(false);
                                                    setSearch('');
                                                }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-indigo-50">
                                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500">
                                                        {targetKind === 'employee' ? <UserRound size={15} /> : <BriefcaseBusiness size={15} />}
                                                    </span>
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-medium text-gray-800">
                                                            {targetKind === 'employee' ? displayName(item) : item.name}
                                                        </span>
                                                        <span className="block truncate text-xs text-gray-500">
                                                            {targetKind === 'employee'
                                                                ? [item.employeeCode, item.designationId?.name].filter(Boolean).join(' · ')
                                                                : item.code || 'Role'}
                                                        </span>
                                                    </span>
                                                </button>
                                            ))}
                                            {!filteredAssignees.length && <p className="px-3 py-8 text-center text-sm text-gray-500">No matching {targetKind === 'employee' ? 'employees' : 'roles'} found.</p>}
                                        </div>
                                    </div>
                                )}
                            </div>
                            {((targetKind === 'employee' && employeesQuery.isError) || (targetKind === 'designation' && designationsQuery.isError))
                                && <p role="alert" className="mt-2 text-xs text-red-600">Could not load {targetKind === 'employee' ? 'employees' : 'roles'}. Please refresh and try again.</p>}
                        </div>

                        <div>
                            <label className="mb-2 block text-sm font-medium text-gray-700">Target period</label>
                            <div className="grid gap-2 sm:grid-cols-3">
                                {periods.map((period) => (
                                    <ChoiceCard key={period.value} active={periodType === period.value}
                                        icon={<Clock3 size={17} />} title={period.label} description={period.caption}
                                        onClick={() => setPeriodType(period.value)} />
                                ))}
                            </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input label="Target year" type="number" min="2000" max="9999" required value={year}
                                onChange={(event) => setYear(event.target.value)} />
                            <div>
                                <label htmlFor="performance-target-value" className="mb-1 block text-sm font-medium text-gray-700">Target value <span className="text-red-500">*</span></label>
                                <div className="flex">
                                    <span className="inline-flex items-center rounded-l-lg border border-r-0 border-gray-300 bg-gray-50 px-3 text-sm font-medium text-gray-500">
                                        {targetMetric === 'revenue' ? 'LKR' : '#'}
                                    </span>
                                    <input id="performance-target-value" type="number" min="0.01" step="0.01" required value={targetValue}
                                        onChange={(event) => setTargetValue(event.target.value)}
                                        placeholder={targetMetric === 'revenue' ? 'e.g. 500,000' : 'e.g. 120'}
                                        className="min-w-0 flex-1 rounded-r-lg border border-gray-300 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" />
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="mb-2 block text-sm font-medium text-gray-700">Measure success by</label>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <ChoiceCard active={targetMetric === 'revenue'} icon={<CircleDollarSign size={17} />}
                                    title="Sales revenue" description="Invoiced / completed sales value"
                                    onClick={() => setTargetMetric('revenue')} />
                                <ChoiceCard active={targetMetric === 'units'} icon={<Layers3 size={17} />}
                                    title="Units sold" description="Total quantity across sales"
                                    onClick={() => setTargetMetric('units')} />
                            </div>
                        </div>

                        <div className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50/80 to-white p-4 sm:p-5">
                            <div className="mb-4 flex items-start gap-3">
                                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700"><BadgePercent size={18} /></span>
                                <div>
                                    <h3 className="text-sm font-semibold text-gray-900">Reward for reaching the goal</h3>
                                    <p className="mt-0.5 text-xs text-gray-500">The bonus is only paid when actual performance meets the target.</p>
                                </div>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <ChoiceCard active={bonusType === 'fixed'} icon={<CircleDollarSign size={17} />}
                                    title="Fixed amount" description="A set LKR bonus per employee"
                                    onClick={() => setBonusType('fixed')} />
                                <ChoiceCard active={bonusType === 'percentage'} icon={<BadgePercent size={17} />}
                                    title="Percentage" description="Based on monthly basic salary"
                                    onClick={() => setBonusType('percentage')} />
                            </div>
                            <div className="mt-4">
                                <label htmlFor="performance-bonus-value" className="mb-1 block text-sm font-medium text-gray-700">
                                    {bonusType === 'fixed' ? 'Bonus amount (LKR)' : 'Bonus rate (% of monthly basic salary)'} <span className="text-red-500">*</span>
                                </label>
                                <div className="flex">
                                    <span className="inline-flex items-center rounded-l-lg border border-r-0 border-gray-300 bg-white px-3 text-sm font-medium text-gray-500">
                                        {bonusType === 'fixed' ? 'LKR' : '%'}
                                    </span>
                                    <input id="performance-bonus-value" type="number" min="0.01" max={bonusType === 'percentage' ? '100' : undefined}
                                        step="0.01" required value={bonusValue} onChange={(event) => setBonusValue(event.target.value)}
                                        placeholder={bonusType === 'fixed' ? 'e.g. 10,000' : 'e.g. 5'}
                                        className="min-w-0 flex-1 rounded-r-lg border border-gray-300 px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
                                </div>
                            </div>
                        </div>

                        {createTarget.isError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                            {createTarget.error?.response?.data?.message || 'Could not create target. Please review the details and try again.'}
                        </p>}
                        <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-xs leading-5 text-gray-500">Quarterly bonuses pay at quarter end. Annual bonuses pay in December.</p>
                            <Button type="submit" variant="primary" loading={createTarget.isPending} disabled={!assigneeId}>
                                <Target size={16} className="mr-1.5" /> Create target
                            </Button>
                        </div>
                    </form>
                </Card>

                <div className="space-y-5">
                    <div className="flex items-end justify-between gap-3">
                        <div>
                            <h2 className="text-lg font-semibold text-gray-900">Assigned targets</h2>
                            <p className="mt-1 text-sm text-gray-500">Active goals and their payroll rewards.</p>
                        </div>
                        <Badge variant="info">{targets.length} total</Badge>
                    </div>
                    {targetsQuery.isError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                        Could not load performance targets. Please refresh and try again.
                    </p>}
                    {targetsQuery.isLoading ? (
                        <Card className="p-10 text-center text-sm text-gray-500">Loading assigned targets...</Card>
                    ) : targets.length ? (
                        <div className="space-y-3">
                            {targets.map((target) => {
                                const assignee = describeAssignee(target);
                                const amount = target.bonusType === 'fixed'
                                    ? currency.format(target.bonusValue)
                                    : `${number.format(target.bonusValue)}% of salary`;
                                return (
                                    <Card key={target._id} className="group p-4 transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex min-w-0 items-center gap-3">
                                                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                                    target.employeeId ? 'bg-sky-50 text-sky-700' : 'bg-violet-50 text-violet-700'
                                                }`}>{assignee.icon}</span>
                                                <div className="min-w-0">
                                                    <h3 className="truncate text-sm font-semibold text-gray-900">{assignee.name}</h3>
                                                    <p className="mt-0.5 truncate text-xs text-gray-500">{assignee.detail || (target.employeeId ? 'Employee target' : 'Role target')}</p>
                                                </div>
                                            </div>
                                            <button type="button" onClick={() => setTargetToDelete(target)}
                                                className="rounded-lg p-2 text-gray-400 opacity-70 transition hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100"
                                                aria-label={`Remove target for ${assignee.name}`}>
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                        <div className="mt-4 grid grid-cols-2 gap-3">
                                            <div className="rounded-xl bg-gray-50 p-3">
                                                <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Goal</p>
                                                <p className="mt-1 text-sm font-semibold text-gray-900">
                                                    {target.targetMetric === 'revenue' ? currency.format(target.targetValue) : `${number.format(target.targetValue)} units`}
                                                </p>
                                            </div>
                                            <div className="rounded-xl bg-emerald-50/70 p-3">
                                                <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700/70">Reward</p>
                                                <p className="mt-1 text-sm font-semibold text-emerald-800">{amount}</p>
                                            </div>
                                        </div>
                                        <div className="mt-4 flex flex-wrap items-center gap-2">
                                            <Badge variant="info">{target.periodType}</Badge>
                                            <Badge variant="default">{target.year}</Badge>
                                            <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-gray-500">
                                                <Gauge size={14} /> Paid on goal met
                                            </span>
                                        </div>
                                    </Card>
                                );
                            })}
                        </div>
                    ) : (
                        <Card className="border-dashed p-8 text-center">
                            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><Target size={22} /></span>
                            <h3 className="mt-4 font-semibold text-gray-900">No targets assigned yet</h3>
                            <p className="mx-auto mt-1 max-w-xs text-sm leading-5 text-gray-500">Create the first goal to start rewarding measurable performance.</p>
                        </Card>
                    )}
                    <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
                        <div className="flex gap-3">
                            <ArrowUpRight size={17} className="mt-0.5 shrink-0 text-indigo-600" />
                            <p className="text-xs leading-5 text-indigo-900/80">
                                Performance is measured from invoiced and completed sales. Role targets combine the assigned employees&apos; results; each eligible employee receives the configured bonus when the shared goal is met.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <ConfirmDialog
                isOpen={!!targetToDelete}
                onClose={() => setTargetToDelete(null)}
                onConfirm={() => {
                    if (targetToDelete) deleteTarget.mutate(targetToDelete._id, { onSuccess: () => setTargetToDelete(null) });
                }}
                title="Remove performance target"
                message="This target will no longer be considered for future payrolls. Existing processed payslips will not change."
                loading={deleteTarget.isPending}
            />
        </div>
    );
}
