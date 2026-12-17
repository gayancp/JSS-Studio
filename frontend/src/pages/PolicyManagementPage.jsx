import { useEffect, useState } from 'react';
import {
    Baby, CalendarDays, Clock3, Coffee, HeartPulse, Pencil, Plus, Search, Shield, Sun, Timer, Trash2, X,
} from 'lucide-react';

import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import PageHeader from '../components/ui/PageHeader';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import {
    useApproveHrAttendancePolicy, useApproveHrLeavePolicy,
    useApprovePayrollAttendancePolicy, useApprovePayrollLeavePolicy,
    useAttendancePolicies, useDeleteAttendancePolicy, useDeleteLeavePolicy,
    useDepartments, useEmployees, useLeavePolicies, usePolicyBranches,
    useSaveAttendancePolicy, useSaveLeavePolicy,
} from '../features/hr/useHr';
import { useAuthStore } from '../store/authStore';

const weekDays = [
    { key: 1, label: 'Mon' }, { key: 2, label: 'Tue' }, { key: 3, label: 'Wed' },
    { key: 4, label: 'Thu' }, { key: 5, label: 'Fri' }, { key: 6, label: 'Sat' },
    { key: 0, label: 'Sun' },
];
const leaveTypes = [
    { type: 'annual', label: 'Annual Leave', qty: 7, unit: 'days', icon: CalendarDays },
    { type: 'sick', label: 'Medical Leave', qty: 4, unit: 'days', icon: HeartPulse },
    { type: 'casual', label: 'Casual Leave', qty: 4, unit: 'days', icon: Coffee },
    { type: 'half_day', label: 'Half Day', qty: 3, unit: 'sessions', icon: Sun },
    { type: 'short_leave', label: 'Short Leave', qty: 6, unit: 'hrs', icon: Timer },
    { type: 'maternity', label: 'Maternity Leave', qty: 42, unit: 'days', icon: Baby },
    { type: 'paternity', label: 'Paternity Leave', qty: 2, unit: 'days', icon: Baby },
];
const employmentTypes = [
    { value: 'all', label: 'All' }, { value: 'permanent', label: 'Permanent' },
    { value: 'contract', label: 'Contract' }, { value: 'probation', label: 'Probation' },
    { value: 'intern', label: 'Intern' }, { value: 'part_time', label: 'Part Time' },
    { value: 'consultant', label: 'Consultant' },
];
const today = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
};
const dateInputValue = (value) => value ? new Date(value).toISOString().slice(0, 10) : today();
const emptyQuota = (row) => ({
    type: row.type, daysQty: row.qty, carryForward: false, carryForwardCap: 0,
    needsDocument: false, needsReason: false, deductExcess: false, ratePerDay: 0,
});

function makeDefaultForm(type) {
    const common = {
        name: '', employeeId: '', branch: '', isDefault: false, effectiveFrom: today(), notes: '',
    };
    if (type === 'attendance') {
        return {
            ...common,
            workingHours: { startTime: '09:00', endTime: '18:00', hoursPerDay: 8, workDays: [1, 2, 3, 4, 5] },
            rules: { lateGraceMinutes: 15, halfDayBelowHours: 4, shortLeaveLimitPerMonth: 2, shortLeaveDurationHours: 2 },
            latePenalty: { enabled: false, lateDeductionPerDay: 0, absentDeductionPerDay: 0 },
            overtime: { eligible: false, rateMultiplier: 1.5 },
        };
    }
    return {
        ...common,
        employmentType: 'all',
        departmentId: '',
        durationMonths: 6,
        quotas: leaveTypes.map(emptyQuota),
        globalSalaryDeduction: { enabled: false, amountPerExtraDay: 0 },
        encashment: { enabled: false, allowancePerUnusedDay: 0, eligibleTypes: [] },
    };
}

function policyToForm(type, policy) {
    if (!policy) return makeDefaultForm(type);
    const defaults = makeDefaultForm(type);
    const shared = {
        ...defaults,
        name: policy.name || '',
        employeeId: policy.employeeId?._id || policy.employeeId || '',
        employeeLabel: policy.employeeId?.fullName
            || [policy.employeeId?.firstName, policy.employeeId?.lastName].filter(Boolean).join(' ')
            || '',
        branch: policy.branch || '',
        isDefault: Boolean(policy.isDefault),
        effectiveFrom: dateInputValue(policy.effectiveFrom),
        notes: policy.notes || '',
    };
    if (type === 'attendance') {
        return {
            ...shared,
            workingHours: { ...defaults.workingHours, ...policy.workingHours },
            rules: { ...defaults.rules, ...policy.rules },
            latePenalty: { ...defaults.latePenalty, ...policy.latePenalty },
            overtime: { ...defaults.overtime, ...policy.overtime },
        };
    }
    return {
        ...shared,
        employmentType: policy.employmentType || 'all',
        departmentId: policy.departmentId?._id || policy.departmentId || '',
        durationMonths: Number(policy.durationMonths) || 6,
        quotas: leaveTypes.map((row) => ({
            ...emptyQuota(row),
            ...(policy.quotas || []).find((quota) => quota.type === row.type),
        })),
        globalSalaryDeduction: { ...defaults.globalSalaryDeduction, ...policy.globalSalaryDeduction },
        encashment: { ...defaults.encashment, ...policy.encashment },
    };
}

function CheckField({ checked, onChange, children, className = '' }) {
    return (
        <label className={`flex items-start gap-2 text-sm font-medium text-gray-700 ${className}`}>
            <input type="checkbox" className="mt-0.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} />
            <span>{children}</span>
        </label>
    );
}

function EmployeePicker({ value, label, onChange }) {
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [page, setPage] = useState(1);
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [search]);
    const query = useEmployees({ search: debouncedSearch || undefined, page, limit: 10 });
    const employees = query.data?.data || [];
    const selectEmployee = (employee) => {
        onChange(employee?._id || '', employee ? employee.fullName
            || `${employee.firstName || ''} ${employee.lastName || ''}`.trim() : '');
        setSearch('');
        setDebouncedSearch('');
        setPage(1);
    };
    return (
        <div className="space-y-2">
            <Input label="Search employees" type="search" value={search}
                placeholder="Search name, employee code or email"
                onChange={(event) => setSearch(event.target.value)} />
            <Select label="Specific Employee (optional)" value={value || ''}
                placeholder="All Employees"
                options={[
                    ...(value && !employees.some((employee) => employee._id === value)
                        ? [{ value, label: label || 'Selected employee' }] : []),
                    ...employees.map((employee) => ({
                        value: employee._id,
                        label: `${employee.fullName || `${employee.firstName} ${employee.lastName}`} · ${employee.employeeCode || employee.email || ''}`,
                    })),
                ]}
                onChange={(event) => {
                    const employee = employees.find((item) => item._id === event.target.value);
                    selectEmployee(employee);
                }} />
            {query.isFetching && <p role="status" className="text-xs text-gray-500">Searching employees…</p>}
            {query.isError && <p role="alert" className="text-xs text-red-600">Employee search failed.</p>}
            {debouncedSearch && query.isSuccess && employees.length === 0
                && <p className="text-xs text-gray-500">No matching employees.</p>}
            {(page > 1 || query.data?.totalPages > 1) && (
                <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" disabled={page === 1 || query.isFetching}
                        onClick={() => setPage((current) => current - 1)}>Previous</Button>
                    <span className="text-xs text-gray-600">Page {page}</span>
                    <Button size="sm" variant="outline" disabled={page >= query.data?.totalPages || query.isFetching}
                        onClick={() => setPage((current) => current + 1)}>Next</Button>
                </div>
            )}
        </div>
    );
}

function QuotaEditor({ quotas, onChange }) {
    const updateQuota = (type, key, value) => onChange(quotas.map((quota) =>
        quota.type === type ? { ...quota, [key]: value } : quota
    ));
    return (
        <section className="space-y-3">
            <div>
                <h3 className="text-sm font-semibold text-gray-900">Leave Type Quotas</h3>
                <p className="text-xs text-gray-500">Six-month example quantities only; review these against your approved rules.</p>
            </div>
            <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-[900px] w-full text-left text-xs">
                    <thead className="bg-gray-50 text-gray-600">
                        <tr>
                            <th className="p-2">Type</th><th className="p-2">Days/Qty</th>
                            <th className="p-2">Carry Forward</th><th className="p-2">CF Cap</th>
                            <th className="p-2">Needs Document</th><th className="p-2">Needs Reason</th>
                            <th className="p-2">Deduct Excess</th><th className="p-2">LKR/Day</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {leaveTypes.map(({ type, label, unit }) => {
                            const quota = quotas.find((item) => item.type === type);
                            return (
                                <tr key={type}>
                                    <th scope="row" className="whitespace-nowrap p-2 font-medium text-gray-800">
                                        {label}{type === 'short_leave' && <span className="block font-normal text-gray-500">Measured in hours</span>}
                                    </th>
                                    <td className="p-2">
                                        <input aria-label={`${label} quota (${unit})`} type="number" min="0" step="0.25"
                                            className="w-20 rounded border border-gray-300 px-2 py-1"
                                            value={quota.daysQty} onChange={(event) => updateQuota(type, 'daysQty',
                                                event.target.value === '' ? '' : Number(event.target.value))} />
                                    </td>
                                    {[
                                        ['carryForward', 'carry forward'],
                                        ['needsDocument', 'document'],
                                        ['needsReason', 'reason'],
                                        ['deductExcess', 'deduct excess'],
                                    ].slice(0, 1).map(([key, text]) => (
                                        <td key={key} className="p-2 text-center">
                                            <input aria-label={`${label} ${text}`} type="checkbox"
                                                checked={quota[key]} onChange={(event) => updateQuota(type, key, event.target.checked)} />
                                        </td>
                                    ))}
                                    <td className="p-2">
                                        {quota.carryForward ? (
                                            <input aria-label={`${label} carry-forward cap`} type="number" min="0" step="0.25"
                                                className="w-20 rounded border border-gray-300 px-2 py-1"
                                                value={quota.carryForwardCap}
                                                onChange={(event) => updateQuota(type, 'carryForwardCap',
                                                    event.target.value === '' ? '' : Number(event.target.value))} />
                                        ) : <span className="text-gray-400">—</span>}
                                    </td>
                                    {[
                                        ['needsDocument', 'document'],
                                        ['needsReason', 'reason'],
                                        ['deductExcess', 'deduct excess'],
                                    ].map(([key, text]) => (
                                        <td key={key} className="p-2 text-center">
                                            <input aria-label={`${label} ${text}`} type="checkbox"
                                                checked={quota[key]} onChange={(event) => updateQuota(type, key, event.target.checked)} />
                                        </td>
                                    ))}
                                    <td className="p-2">
                                        {quota.deductExcess ? (
                                            <input aria-label={`${label} deduction rate per day`} type="number" min="0" step="0.01"
                                                className="w-24 rounded border border-gray-300 px-2 py-1"
                                                value={quota.ratePerDay}
                                                onChange={(event) => updateQuota(type, 'ratePerDay',
                                                    event.target.value === '' ? '' : Number(event.target.value))} />
                                        ) : <span className="text-gray-400">—</span>}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

function PolicyEditor({ type, policy, departments, branches, onClose, onSave, saving }) {
    const [form, setForm] = useState(() => policyToForm(type, policy));
    const [errors, setErrors] = useState({});
    const [employeeLabel, setEmployeeLabel] = useState(form.employeeLabel || '');
    const isLeave = type === 'leave';
    const section = 'space-y-4 rounded-xl border border-gray-200 p-4 sm:p-5';
    const title = 'text-sm font-semibold text-gray-900';
    const departmentOptions = [
        ...(form.departmentId && !departments.some((department) => department._id === form.departmentId)
            ? [{ value: form.departmentId, label: policy?.departmentId?.name || 'Previously selected department' }] : []),
        ...departments.map((department) => ({ value: department._id, label: department.name })),
    ];
    const branchOptions = [
        ...(form.branch && !branches.includes(form.branch) ? [{ value: form.branch, label: form.branch }] : []),
        ...branches.map((branch) => ({ value: branch, label: branch })),
    ];
    const setValue = (key, value) => setForm((current) => ({ ...current, [key]: value }));
    const setGroupValue = (group, key, value) => setForm((current) => ({
        ...current, [group]: { ...current[group], [key]: value },
    }));
    const setNumber = (group, key, value) => setGroupValue(group, key, value === '' ? '' : Number(value));

    const submit = async (event) => {
        event.preventDefault();
        const nextErrors = {};
        if (!form.name.trim()) nextErrors.name = 'Policy name is required.';
        if (!form.effectiveFrom) nextErrors.effectiveFrom = 'Effective date is required.';
        if (!isLeave && !form.workingHours.workDays.length) nextErrors.workDays = 'Select at least one workday.';
        const numbers = isLeave
            ? [
                ...form.quotas.flatMap((quota) => [
                    quota.daysQty,
                    ...(quota.carryForward ? [quota.carryForwardCap] : []),
                    ...(quota.deductExcess ? [quota.ratePerDay] : []),
                ]),
                ...(form.globalSalaryDeduction.enabled ? [form.globalSalaryDeduction.amountPerExtraDay] : []),
                ...(form.encashment.enabled ? [form.encashment.allowancePerUnusedDay] : []),
            ]
            : [
                form.workingHours.hoursPerDay,
                ...Object.values(form.rules),
                ...(form.latePenalty.enabled
                    ? [form.latePenalty.lateDeductionPerDay, form.latePenalty.absentDeductionPerDay] : []),
                ...(form.overtime.eligible ? [form.overtime.rateMultiplier] : []),
            ];
        if (numbers.some((value) => value === '' || !Number.isFinite(Number(value)) || Number(value) < 0)) {
            nextErrors.numeric = 'Enter valid non-negative amounts and quantities.';
        }
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length) return;

        const common = {
            name: form.name.trim(), employeeId: form.employeeId || null, branch: form.branch || '',
            isDefault: Boolean(form.isDefault), effectiveFrom: form.effectiveFrom, notes: form.notes || '',
        };
        const data = isLeave ? {
            ...common,
            employmentType: form.employmentType,
            departmentId: form.departmentId || null,
            durationMonths: Number(form.durationMonths),
            quotas: form.quotas.map((quota) => ({
                ...quota,
                daysQty: Number(quota.daysQty),
                carryForwardCap: quota.carryForward ? Number(quota.carryForwardCap) || 0 : 0,
                ratePerDay: quota.deductExcess ? Number(quota.ratePerDay) || 0 : 0,
            })),
            globalSalaryDeduction: {
                enabled: form.globalSalaryDeduction.enabled,
                amountPerExtraDay: Number(form.globalSalaryDeduction.amountPerExtraDay) || 0,
            },
            encashment: {
                enabled: form.encashment.enabled,
                allowancePerUnusedDay: Number(form.encashment.allowancePerUnusedDay) || 0,
                eligibleTypes: form.encashment.eligibleTypes,
            },
        } : {
            ...common,
            workingHours: { ...form.workingHours, daysPerWeek: form.workingHours.workDays.length },
            rules: form.rules,
            latePenalty: form.latePenalty,
            overtime: form.overtime,
        };
        try {
            await onSave(policy?._id, data);
            onClose();
        } catch {
            // Mutation hooks display server validation errors.
        }
    };

    return (
        <Modal isOpen onClose={saving ? () => {} : onClose}
            title={`${policy ? 'Edit' : 'New'} ${isLeave ? 'Leave' : 'Attendance'} Policy`}
            size={isLeave ? '2xl' : 'lg'}>
            <form onSubmit={submit} noValidate>
                <div className="space-y-5 p-4 sm:p-6">
                    <section className={section}>
                        <h3 className={title}>Policy Details</h3>
                        <Input label="Policy Name" required placeholder={isLeave ? 'e.g. Six-Month Leave Policy' : 'e.g. Main Office Schedule'}
                            value={form.name} error={errors.name}
                            onChange={(event) => setValue('name', event.target.value)} />
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            {isLeave && (
                                <>
                                    <Select label="Employment Type" value={form.employmentType}
                                        options={employmentTypes}
                                        onChange={(event) => setValue('employmentType', event.target.value)} />
                                    <Select label="Department (optional)" value={form.departmentId}
                                        placeholder="All Departments" options={departmentOptions}
                                        onChange={(event) => setValue('departmentId', event.target.value)} />
                                </>
                            )}
                            {!isLeave && (
                                <EmployeePicker value={form.employeeId} label={employeeLabel}
                                    onChange={(id, label) => { setValue('employeeId', id); setEmployeeLabel(label); }} />
                            )}
                            <Select label="Branch (optional)" value={form.branch} placeholder="All Branches"
                                options={branchOptions} onChange={(event) => setValue('branch', event.target.value)} />
                            {isLeave && (
                                <Select label="Duration" value={form.durationMonths}
                                    options={[1, 3, 6, 12].map((months) => ({ value: months, label: `${months} months` }))}
                                    onChange={(event) => setValue('durationMonths', Number(event.target.value))} />
                            )}
                            {isLeave && (
                                <EmployeePicker value={form.employeeId} label={employeeLabel}
                                    onChange={(id, label) => { setValue('employeeId', id); setEmployeeLabel(label); }} />
                            )}
                            {isLeave && (
                                <Input label="Effective Date" required type="date" value={form.effectiveFrom}
                                    error={errors.effectiveFrom} onChange={(event) => setValue('effectiveFrom', event.target.value)} />
                            )}
                        </div>
                        <CheckField checked={form.isDefault} onChange={(value) => setValue('isDefault', value)}>
                            Set as Default Policy
                        </CheckField>
                        {!isLeave && (
                            <Input label="Effective Date" required type="date" value={form.effectiveFrom}
                                error={errors.effectiveFrom} onChange={(event) => setValue('effectiveFrom', event.target.value)} />
                        )}
                        {policy?.status === 'active' && (
                            <p className="text-xs text-amber-700">Saving an active policy creates a new version. Use a later effective date.</p>
                        )}
                    </section>

                    {isLeave ? (
                        <>
                            <section className={section}>
                                <QuotaEditor quotas={form.quotas} onChange={(quotas) => setValue('quotas', quotas)} />
                                {errors.numeric && <p role="alert" className="text-xs text-red-600">{errors.numeric}</p>}
                            </section>
                            <section className="space-y-3 rounded-xl border border-orange-200 bg-orange-50 p-4 sm:p-5">
                                <h3 className="text-sm font-semibold text-orange-900">Global Salary Deduction</h3>
                                <CheckField checked={form.globalSalaryDeduction.enabled}
                                    onChange={(value) => setGroupValue('globalSalaryDeduction', 'enabled', value)}>
                                    Enable Global Salary Deduction
                                </CheckField>
                                {form.globalSalaryDeduction.enabled && (
                                    <Input label="Deduction Amount per Extra Day (LKR)" type="number" min="0" step="0.01"
                                        value={form.globalSalaryDeduction.amountPerExtraDay}
                                        onChange={(event) => setNumber('globalSalaryDeduction', 'amountPerExtraDay', event.target.value)} />
                                )}
                            </section>
                            <section className="space-y-3 rounded-xl border border-green-200 bg-green-50 p-4 sm:p-5">
                                <h3 className="text-sm font-semibold text-green-900">Unused Leave Encashment (Allowance)</h3>
                                <CheckField checked={form.encashment.enabled}
                                    onChange={(value) => setGroupValue('encashment', 'enabled', value)}>
                                    Enable Unused Leave Encashment
                                </CheckField>
                                {form.encashment.enabled && (
                                    <>
                                        <Input label="Allowance Amount per Unused Day (LKR)" type="number" min="0" step="0.01"
                                            value={form.encashment.allowancePerUnusedDay}
                                            onChange={(event) => setNumber('encashment', 'allowancePerUnusedDay', event.target.value)} />
                                        <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                            <legend className="mb-2 text-sm font-medium text-gray-700">Eligible leave types</legend>
                                            {leaveTypes.map((row) => (
                                                <CheckField key={row.type}
                                                    checked={form.encashment.eligibleTypes.includes(row.type)}
                                                    onChange={(checked) => setGroupValue('encashment', 'eligibleTypes',
                                                        checked
                                                            ? [...form.encashment.eligibleTypes, row.type]
                                                            : form.encashment.eligibleTypes.filter((type) => type !== row.type))}>
                                                    {row.label}
                                                </CheckField>
                                            ))}
                                        </fieldset>
                                    </>
                                )}
                            </section>
                        </>
                    ) : (
                        <>
                            <section className={section}>
                                <h3 className={title}>Working Hours</h3>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Input label="Start Time" type="time" value={form.workingHours.startTime}
                                        onChange={(event) => setGroupValue('workingHours', 'startTime', event.target.value)} />
                                    <Input label="End Time" type="time" value={form.workingHours.endTime}
                                        onChange={(event) => setGroupValue('workingHours', 'endTime', event.target.value)} />
                                    <Input label="Hours/Day" type="number" min="0.25" max="24" step="0.25"
                                        value={form.workingHours.hoursPerDay}
                                        onChange={(event) => setNumber('workingHours', 'hoursPerDay', event.target.value)} />
                                    <div>
                                        <span className="mb-1 block text-sm font-medium text-gray-700">Days/Week</span>
                                        <output className="block rounded-lg border border-gray-300 px-3 py-2 text-sm">{form.workingHours.workDays.length}</output>
                                    </div>
                                </div>
                                <fieldset>
                                    <legend className="mb-2 text-sm font-medium text-gray-700">Workdays</legend>
                                    <div className="flex flex-wrap gap-2">
                                        {weekDays.map(({ key, label }) => {
                                            const selected = form.workingHours.workDays.includes(key);
                                            return (
                                                <button key={key} type="button" aria-pressed={selected}
                                                    onClick={() => setGroupValue('workingHours', 'workDays', selected
                                                        ? form.workingHours.workDays.filter((day) => day !== key)
                                                        : [...form.workingHours.workDays, key])}
                                                    className={`rounded-lg border px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${selected
                                                        ? 'border-primary-600 bg-primary-600 text-white'
                                                        : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>
                                                    {label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {errors.workDays && <p role="alert" className="mt-1 text-xs text-red-600">{errors.workDays}</p>}
                                </fieldset>
                            </section>
                            <section className={section}>
                                <h3 className={title}>Rules &amp; Thresholds</h3>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <Input label="Late Grace (min)" type="number" min="0" step="1"
                                        value={form.rules.lateGraceMinutes}
                                        onChange={(event) => setNumber('rules', 'lateGraceMinutes', event.target.value)} />
                                    <Input label="Half-Day Below (hrs)" type="number" min="0" step="0.25"
                                        value={form.rules.halfDayBelowHours}
                                        onChange={(event) => setNumber('rules', 'halfDayBelowHours', event.target.value)} />
                                    <Input label="Short Leave/Month" type="number" min="0" step="1"
                                        value={form.rules.shortLeaveLimitPerMonth}
                                        onChange={(event) => setNumber('rules', 'shortLeaveLimitPerMonth', event.target.value)} />
                                    <Input label="Short Leave Duration (hrs)" type="number" min="0" step="0.25"
                                        value={form.rules.shortLeaveDurationHours}
                                        onChange={(event) => setNumber('rules', 'shortLeaveDurationHours', event.target.value)} />
                                </div>
                                <div className="space-y-3 rounded-lg border border-orange-200 bg-orange-50 p-4">
                                    <CheckField checked={form.latePenalty.enabled}
                                        onChange={(value) => setGroupValue('latePenalty', 'enabled', value)}>
                                        Enable Late Penalty Deductions
                                    </CheckField>
                                    {form.latePenalty.enabled && (
                                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                            <Input label="Late Deduction (LKR/day)" type="number" min="0" step="0.01"
                                                value={form.latePenalty.lateDeductionPerDay}
                                                onChange={(event) => setNumber('latePenalty', 'lateDeductionPerDay', event.target.value)} />
                                            <Input label="Absent Deduction (LKR/day)" type="number" min="0" step="0.01"
                                                value={form.latePenalty.absentDeductionPerDay}
                                                onChange={(event) => setNumber('latePenalty', 'absentDeductionPerDay', event.target.value)} />
                                        </div>
                                    )}
                                </div>
                                <CheckField checked={form.overtime.eligible}
                                    onChange={(value) => setGroupValue('overtime', 'eligible', value)}>
                                    Overtime Eligible
                                </CheckField>
                                {form.overtime.eligible && (
                                    <Input label="Rate Multiplier (x)" type="number" min="0" step="0.1"
                                        value={form.overtime.rateMultiplier}
                                        onChange={(event) => setNumber('overtime', 'rateMultiplier', event.target.value)} />
                                )}
                                {errors.numeric && <p role="alert" className="text-xs text-red-600">{errors.numeric}</p>}
                            </section>
                        </>
                    )}
                    <Textarea label="Optional Notes" rows={3} value={form.notes}
                        placeholder="Add internal guidance for this policy."
                        onChange={(event) => setValue('notes', event.target.value)} />
                </div>
                <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-gray-50 px-4 py-3 sm:px-6">
                    <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button type="submit" loading={saving}>{policy ? 'Update Policy' : 'Create Policy'}</Button>
                </div>
            </form>
        </Modal>
    );
}

function StatusBadge({ policy }) {
    const variant = policy.status === 'active' ? 'success'
        : policy.status === 'pending_approval' ? 'warning' : 'default';
    return <Badge variant={variant} size="sm">{policy.status?.replace(/_/g, ' ') || 'inactive'}</Badge>;
}

function EmployeeScope({ policy, showLeaveScope = false }) {
    const employee = policy.employeeId;
    const assigned = employee?.fullName
        || [employee?.firstName, employee?.lastName].filter(Boolean).join(' ')
        || (employee ? employee.employeeCode : null);
    return (
        <p className="line-clamp-2 text-xs text-gray-500">
            {[
                ...(showLeaveScope ? [policy.departmentId?.name || 'All departments',
                    employmentTypes.find((type) => type.value === (policy.employmentType || 'all'))?.label || 'All'] : []),
                policy.branch || 'All branches', assigned || 'All employees',
            ].filter(Boolean).join(' · ')}
        </p>
    );
}

function DetailLine({ label, children }) {
    return (
        <div className="flex items-start justify-between gap-3 text-xs">
            <dt className="shrink-0 text-gray-500">{label}</dt>
            <dd className="break-words text-right font-medium text-gray-800">
                {children === undefined || children === null || children === '' ? 'Not applicable' : children}
            </dd>
        </div>
    );
}

function LeavePolicyCard({ policy }) {
    const quotas = leaveTypes.map((row) => ({
        ...row, quota: policy.quotas?.find((quota) => quota.type === row.type),
    }));
    return (
        <>
            <div className="mb-2 flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700">
                    <Shield size={18} aria-hidden="true" />
                </span>
                <h3 className="min-w-0 flex-1 break-words text-base font-semibold leading-tight text-gray-900">{policy.name}</h3>
            </div>
            <EmployeeScope policy={policy} showLeaveScope />
            <div className="my-2 flex flex-wrap gap-1.5">
                <Badge variant="default" size="sm">{policy.durationMonths} MONTHS</Badge>
                {policy.isDefault && <Badge variant="info" size="sm">Default</Badge>}
            </div>
            <div className="space-y-1">
                {quotas.map(({ type, label, unit, icon, quota }) => {
                    const Icon = icon;
                    return (
                    <div key={type} className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1 border-b border-gray-100 py-1 text-xs">
                        <Icon size={13} className="shrink-0 text-gray-400" aria-hidden="true" />
                        <span className="min-w-20 flex-1 text-gray-700">{label}</span>
                        <span className="shrink-0 font-medium text-gray-800">
                            {quota && Number(quota.daysQty) > 0 ? `${quota.daysQty} ${unit}` : 'Disabled'}
                        </span>
                        {quota?.needsDocument && <Badge size="sm" variant="warning">Doc</Badge>}
                        {(quota?.deductExcess || policy.globalSalaryDeduction?.enabled)
                            && <Badge size="sm" variant="danger">Deduct</Badge>}
                        {quota?.needsReason && <span className="text-amber-700" title="Reason required">Reason</span>}
                        {quota?.carryForward && <span className="text-blue-700" title={`Carry-forward cap: ${quota.carryForwardCap}`}>CF</span>}
                    </div>
                    );
                })}
            </div>
            <details className="my-2 rounded-lg bg-gray-50 px-3 py-2">
                <summary className="cursor-pointer rounded text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-300">
                    Effective dates, caps &amp; payroll rules
                </summary>
                <dl className="mt-2 space-y-1.5">
                    <DetailLine label="Effective from">{dateInputValue(policy.effectiveFrom)}</DetailLine>
                    <DetailLine label="Effective to">{policy.effectiveTo ? dateInputValue(policy.effectiveTo) : 'No end date'}</DetailLine>
                    {quotas.filter(({ quota }) => quota).map(({ type, label, quota }) => (
                        <DetailLine key={type} label={`${label} carry-forward / excess`}>
                            {quota.carryForward ? `Cap ${quota.carryForwardCap}` : 'Carry-forward disabled'}
                            {' · '}
                            {quota.deductExcess
                                ? Number(quota.ratePerDay) > 0 ? `LKR ${Number(quota.ratePerDay).toFixed(2)}/day` : 'Rate not set'
                                : policy.globalSalaryDeduction?.enabled ? 'Global rate applies' : 'Deduction disabled'}
                            {' · '}
                            {quota.needsReason ? 'Reason required' : 'Reason not required'}
                        </DetailLine>
                    ))}
                    <DetailLine label="Global salary deduction">
                        {policy.globalSalaryDeduction?.enabled
                            ? Number(policy.globalSalaryDeduction.amountPerExtraDay) > 0
                                ? `Enabled · LKR ${Number(policy.globalSalaryDeduction.amountPerExtraDay).toFixed(2)}/extra day`
                                : 'Enabled · amount not set'
                            : 'Disabled'}
                    </DetailLine>
                    <DetailLine label="Unused leave encashment">
                        {policy.encashment?.enabled
                            ? `Enabled · LKR ${Number(policy.encashment.allowancePerUnusedDay || 0).toFixed(2)}/day · ${
                                policy.encashment.eligibleTypes.map((type) =>
                                    leaveTypes.find((row) => row.type === type)?.label || type).join(', ') || 'No eligible types'}`
                            : 'Disabled'}
                    </DetailLine>
                    {policy.notes && <DetailLine label="Notes">{policy.notes}</DetailLine>}
                </dl>
            </details>
        </>
    );
}

function AttendancePolicyCard({ policy }) {
    const workDays = (policy.workingHours?.workDays || [])
        .map((day) => weekDays.find((item) => item.key === day)?.label).filter(Boolean).join(', ');
    const rows = [
        ['Start / end', `${policy.workingHours?.startTime || 'Not set'} – ${policy.workingHours?.endTime || 'Not set'}`],
        ['Hours / day', `${policy.workingHours?.hoursPerDay ?? 'Not set'} hrs`],
        ['Days / week', policy.workingHours?.daysPerWeek ?? policy.workingHours?.workDays?.length ?? 'Not set'],
        ['Workdays', workDays || 'Not set'],
        ['Late grace', `${policy.rules?.lateGraceMinutes ?? 'Not set'} min`],
        ['Half-day below', `${policy.rules?.halfDayBelowHours ?? 'Not set'} hrs`],
        ['Short leave', policy.rules?.shortLeaveLimitPerMonth
            ? `${policy.rules.shortLeaveLimitPerMonth} sessions/month · ${policy.rules.shortLeaveDurationHours} hrs/session`
            : 'Disabled'],
    ];
    return (
        <>
            <div className="mb-2 flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700">
                    <Clock3 size={18} aria-hidden="true" />
                </span>
                <h3 className="min-w-0 flex-1 break-words text-base font-semibold leading-tight text-gray-900">{policy.name}</h3>
            </div>
            <EmployeeScope policy={policy} />
            <div className="my-2 flex flex-wrap gap-1.5">
                {policy.isDefault && <Badge variant="info" size="sm">Default</Badge>}
            </div>
            <dl className="space-y-1">
                {rows.map(([label, value]) => (
                    <DetailLine key={label} label={label}>{value}</DetailLine>
                ))}
            </dl>
            <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge variant={policy.latePenalty?.enabled ? 'warning' : 'default'} size="sm">
                    Penalties {policy.latePenalty?.enabled ? 'enabled' : 'disabled'}
                </Badge>
                <Badge variant={policy.overtime?.eligible ? 'success' : 'default'} size="sm">
                    OT {policy.overtime?.eligible ? `${policy.overtime.rateMultiplier}×` : 'ineligible'}
                </Badge>
            </div>
            <details className="my-2 rounded-lg bg-gray-50 px-3 py-2">
                <summary className="cursor-pointer rounded text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-300">
                    Effective dates, deductions &amp; notes
                </summary>
                <dl className="mt-2 space-y-1.5">
                    <DetailLine label="Effective from">{dateInputValue(policy.effectiveFrom)}</DetailLine>
                    <DetailLine label="Effective to">{policy.effectiveTo ? dateInputValue(policy.effectiveTo) : 'No end date'}</DetailLine>
                    <DetailLine label="Late deduction">
                        {policy.latePenalty?.enabled
                            ? Number(policy.latePenalty.lateDeductionPerDay) > 0
                                ? `LKR ${Number(policy.latePenalty.lateDeductionPerDay).toFixed(2)}/day` : 'Rate not set'
                            : 'Disabled'}
                    </DetailLine>
                    <DetailLine label="Absence deduction">
                        {policy.latePenalty?.enabled
                            ? Number(policy.latePenalty.absentDeductionPerDay) > 0
                                ? `LKR ${Number(policy.latePenalty.absentDeductionPerDay).toFixed(2)}/day` : 'Rate not set'
                            : 'Disabled'}
                    </DetailLine>
                    <DetailLine label="Overtime">{policy.overtime?.eligible
                        ? `${policy.overtime.rateMultiplier}× approved hourly rate` : 'Not eligible'}</DetailLine>
                    {policy.notes && <DetailLine label="Notes">{policy.notes}</DetailLine>}
                </dl>
            </details>
        </>
    );
}

function PolicyCard({
    policy, type, canHrApprove, canPayrollApprove, approvalBusy, onEdit, onDelete, onApproveHr, onApprovePayroll,
}) {
    return (
        <Card className="flex h-full min-w-0 flex-col rounded-xl p-4 shadow-sm">
            {type === 'leave' ? <LeavePolicyCard policy={policy} /> : <AttendancePolicyCard policy={policy} />}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge policy={policy} />
                    {policy.hrApprovedAt && <span className="text-[10px] text-green-700">HR ✓</span>}
                    {policy.payrollApprovedAt && <span className="text-[10px] text-green-700">Payroll ✓</span>}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                    {policy.status === 'pending_approval' && canHrApprove && !policy.hrApprovedAt && (
                        <Button size="sm" variant="secondary" loading={approvalBusy} onClick={onApproveHr}>HR approve</Button>
                    )}
                    {policy.status === 'pending_approval' && canPayrollApprove && !policy.payrollApprovedAt && (
                        <Button size="sm" variant="secondary" loading={approvalBusy} onClick={onApprovePayroll}>Payroll approve</Button>
                    )}
                </div>
            </div>
            <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center">
                <span />
                <Button size="sm" variant="outline" onClick={onEdit}>
                    <Pencil size={13} className="mr-1.5" />Edit
                </Button>
                <button type="button" aria-label={`Delete ${policy.name}`} title="Delete policy"
                    onClick={onDelete}
                    className="justify-self-end rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-300">
                    <Trash2 size={16} />
                </button>
            </div>
        </Card>
    );
}

export default function PolicyManagementPage() {
    const user = useAuthStore((state) => state.user);
    const [tab, setTab] = useState('leave');
    const [search, setSearch] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [formPolicy, setFormPolicy] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const leaveTab = tab === 'leave';
    const leaveQuery = useLeavePolicies(leaveTab ? search : '');
    const attendanceQuery = useAttendancePolicies(leaveTab ? '' : search);
    const query = leaveTab ? leaveQuery : attendanceQuery;
    const departmentsQuery = useDepartments({ isActive: true });
    const branchesQuery = usePolicyBranches();
    const departments = departmentsQuery.data?.data || [];
    const branches = branchesQuery.data?.data || [];
    const saveAttendance = useSaveAttendancePolicy();
    const saveLeave = useSaveLeavePolicy();
    const deleteAttendance = useDeleteAttendancePolicy();
    const deleteLeave = useDeleteLeavePolicy();
    const approveAttendanceHr = useApproveHrAttendancePolicy();
    const approveLeaveHr = useApproveHrLeavePolicy();
    const approveAttendancePayroll = useApprovePayrollAttendancePolicy();
    const approveLeavePayroll = useApprovePayrollLeavePolicy();
    const saveMutation = leaveTab ? saveLeave : saveAttendance;
    const deleteMutation = leaveTab ? deleteLeave : deleteAttendance;
    const policies = query.data?.data || [];
    const approvalBusy = approveAttendanceHr.isPending || approveLeaveHr.isPending
        || approveAttendancePayroll.isPending || approveLeavePayroll.isPending;
    const canHrApprove = ['admin', 'manager'].includes(user?.role);
    const canPayrollApprove = ['admin', 'accountant'].includes(user?.role);

    const openEditor = (policy = null) => {
        setFormPolicy(policy);
        setFormOpen(true);
    };
    const savePolicy = (id, data) => saveMutation.mutateAsync({ id, data });
    const approvePolicy = async (policy, stage) => {
        const mutation = leaveTab
            ? stage === 'hr' ? approveLeaveHr : approveLeavePayroll
            : stage === 'hr' ? approveAttendanceHr : approveAttendancePayroll;
        try {
            await mutation.mutateAsync({ id: policy._id });
        } catch {
            // Mutation hooks display server errors.
        }
    };
    const confirmDelete = async () => {
        try {
            await deleteMutation.mutateAsync({ id: deleteTarget._id });
            setDeleteTarget(null);
        } catch {
            // Mutation hooks display server errors.
        }
    };
    const errorMessage = query.error?.response?.data?.message || query.error?.message || 'Unable to load policies.';

    return (
        <div>
            <PageHeader title="Policy Management"
                description="Manage leave and attendance policies for your organization"
                actions={<Button variant="primary" onClick={() => openEditor()}>
                    <Plus size={16} className="mr-1.5" />{leaveTab ? 'New Leave Policy' : 'New Attendance Policy'}
                </Button>} />
            <div className="mb-5 flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1 sm:w-fit" role="tablist" aria-label="Policy types">
                    {['leave', 'attendance'].map((kind) => {
                        const active = tab === kind;
                        const Icon = kind === 'leave' ? Shield : Clock3;
                        return <button key={kind} type="button" role="tab" id={'policy-tab-' + kind} aria-controls="policy-results"
                            aria-selected={active} tabIndex={active ? 0 : -1} onClick={() => setTab(kind)}
                            onKeyDown={(event) => {
                                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                                event.preventDefault();
                                const next = event.key === 'Home' ? 'leave' : event.key === 'End' ? 'attendance' : kind === 'leave' ? 'attendance' : 'leave';
                                setTab(next);
                                event.currentTarget.parentElement.querySelector('#policy-tab-' + next)?.focus();
                            }}
                            className={`flex items-center justify-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 sm:px-3.5 ${active
                                ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>
                            <Icon size={16} className="shrink-0" aria-hidden="true" />
                            {kind === 'leave' ? 'Leave Policies' : 'Attendance Policies'}
                        </button>;
                    })}
                </div>
                <div className="relative w-full lg:max-w-xs">
                    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                    <input type="text" aria-label="Search policies by name" placeholder="Search by policy name"
                        className="h-10 w-full rounded-lg border border-gray-300 bg-white pl-9 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-primary-300"
                        value={search} onChange={(event) => setSearch(event.target.value)} />
                    {search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}
                        className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-2 text-gray-500 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-primary-400">
                        <X size={14} aria-hidden="true" />
                    </button>}
                </div>
            </div>
            {(departmentsQuery.isError || branchesQuery.isError) && (
                <p role="alert" className="mb-3 text-sm text-red-700">
                    Assignment options could not be loaded. Retry the page before creating a scoped policy.
                </p>
            )}

            <section id="policy-results" role="tabpanel" aria-labelledby={'policy-tab-' + tab} aria-busy={query.isLoading}>
                {query.isLoading ? (
                    <div role="status" className="py-12 text-center text-sm text-gray-500">Loading policies…</div>
                ) : query.isError ? (
                    <Card className="p-6 text-center">
                        <p className="font-medium text-red-700">Policies could not be loaded.</p>
                        <p className="mt-1 text-sm text-gray-600">{errorMessage}</p>
                        <Button variant="outline" className="mt-3" onClick={() => query.refetch()}>Try again</Button>
                    </Card>
                ) : policies.length === 0 ? (
                    <EmptyState title={search ? 'No matching policies' : `No ${leaveTab ? 'leave' : 'attendance'} policies yet`}
                        description={search ? 'Try another policy name.' : 'Create a policy to define rules and employee assignments.'}
                        action={search ? <Button variant="outline" onClick={() => setSearch('')}>Clear search</Button> : <Button variant="primary" onClick={() => openEditor()}>
                            <Plus size={16} className="mr-1.5" />{leaveTab ? 'New Leave Policy' : 'New Attendance Policy'}
                        </Button>} />
                ) : (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] items-start gap-4 [&>div]:max-w-lg">
                        {policies.map((policy) => (
                            <PolicyCard key={policy._id} policy={policy} type={tab}
                                canHrApprove={canHrApprove} canPayrollApprove={canPayrollApprove}
                                approvalBusy={approvalBusy}
                                onEdit={() => openEditor(policy)}
                                onDelete={() => setDeleteTarget(policy)}
                                onApproveHr={() => approvePolicy(policy, 'hr')}
                                onApprovePayroll={() => approvePolicy(policy, 'payroll')} />
                        ))}
                    </div>
                )}
            </section>

            {formOpen && (
                <PolicyEditor key={`${tab}-${formPolicy?._id || 'new'}`}
                    type={tab} policy={formPolicy} departments={departments} branches={branches}
                    onClose={() => setFormOpen(false)} onSave={savePolicy}
                    saving={saveMutation.isPending} />
            )}
            <ConfirmDialog isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDelete} title="Delete policy"
                message={`Archive "${deleteTarget?.name}"? Its audit history will be retained.`}
                confirmText="Delete policy" loading={deleteMutation.isPending} />
        </div>
    );
}
