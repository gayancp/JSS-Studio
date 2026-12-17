import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
    Baby, CalendarDays, ChevronDown, Clock3, Coffee, HeartPulse, Pencil, Plus, Search, Shield, Sun, Timer, Trash2, X,
} from 'lucide-react';

import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import PageHeader from '../components/ui/PageHeader';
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

function PolicySelect({
    label, value, options, onChange, placeholder = 'Select…', searchPlaceholder = 'Search options…',
    search, onSearch, results, children,
}) {
    const id = useId();
    const trigger = useRef(null);
    const focusSearch = useCallback((input) => input?.focus({ preventScroll: true }), []);
    const [open, setOpen] = useState(false);
    const [placement, setPlacement] = useState({ above: false, maxHeight: 300 });
    const [filter, setFilter] = useState('');
    const [activeIndex, setActiveIndex] = useState(-1);
    const query = search ?? filter;
    const updateQuery = onSearch || setFilter;
    const choices = [{ value: '', label: placeholder }, ...(results ?? options)];
    const matches = choices.filter((option) => {
        if (results && option.value !== '') return true;
        return option.label.toLowerCase().includes(query.trim().toLowerCase());
    });
    const selected = options.find((option) => String(option.value) === String(value));

    const toggle = () => {
        if (open) {
            close();
            return;
        }
        const bounds = trigger.current.getBoundingClientRect();
        const scrollArea = trigger.current.closest('.overflow-y-auto')?.getBoundingClientRect();
        const spaceBelow = Math.min(scrollArea?.bottom ?? window.innerHeight, window.innerHeight) - bounds.bottom;
        const spaceAbove = bounds.top - Math.max(scrollArea?.top ?? 0, 0);
        const above = spaceBelow < 300 && spaceAbove > spaceBelow;
        setPlacement({ above, maxHeight: Math.min(300, Math.max(0, (above ? spaceAbove : spaceBelow) - 8)) });
        setOpen(true);
    };

    const close = () => {
        setOpen(false);
        setActiveIndex(-1);
        updateQuery('');
    };
    const choose = (option) => {
        onChange(option.value);
        trigger.current?.focus();
        close();
    };
    const handleSearchKey = (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            if (matches[activeIndex]) choose(matches[activeIndex]);
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        if (matches.length === 0) return;
        const next = event.key === 'ArrowDown'
            ? (activeIndex + 1) % matches.length
            : (activeIndex <= 0 ? matches.length - 1 : activeIndex - 1);
        setActiveIndex(next);
        document.getElementById(`${id}-option-${next}`)?.scrollIntoView({ block: 'nearest' });
    };

    return (
        <div className="min-w-0 self-start" onBlur={(event) => {
            if (open && !event.currentTarget.contains(event.relatedTarget)) close();
        }} onKeyDown={(event) => {
            if (!open || event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            trigger.current?.focus();
            close();
        }}>
            <label id={`${id}-label`} htmlFor={id} className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
            <div className="relative">
                <button ref={trigger} id={id} type="button" aria-expanded={open} aria-controls={open ? `${id}-panel` : undefined}
                    aria-labelledby={`${id}-label ${id}-value`}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-left focus:outline-none focus:ring-2 focus:ring-primary-500"
                    onClick={toggle}>
                    <span id={`${id}-value`} className="min-w-0 break-words">{selected?.label || placeholder}</span>
                    <ChevronDown size={16} className="shrink-0 text-gray-500" aria-hidden="true" />
                </button>
                {open && (
                    <div id={`${id}-panel`} style={{ maxHeight: placement.maxHeight }}
                        className={`absolute inset-x-0 z-30 space-y-2 overflow-y-auto overscroll-contain rounded-lg border border-gray-200 bg-white p-2 shadow-lg ${placement.above ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
                        <input
                            ref={focusSearch}
                            type="text" role="combobox" aria-label={`Search ${label}`}
                            aria-expanded="true" aria-autocomplete="list" aria-controls={`${id}-options`}
                            aria-activedescendant={matches[activeIndex] ? `${id}-option-${activeIndex}` : undefined}
                            value={query} placeholder={searchPlaceholder}
                            className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                            onChange={(event) => { setActiveIndex(-1); updateQuery(event.target.value); }}
                            onKeyDown={handleSearchKey}
                        />
                        <ul id={`${id}-options`} role="listbox" aria-labelledby={`${id}-label`} className="max-h-40 overflow-y-auto">
                            {matches.map((option, index) => (
                                <li key={option.value} id={`${id}-option-${index}`} role="option"
                                    aria-selected={String(option.value) === String(value)}
                                    className={`cursor-pointer break-words rounded-md px-2 py-1.5 text-sm hover:bg-primary-50 ${index === activeIndex ? 'bg-primary-100' : ''}`}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => choose(option)}>
                                    {option.label}
                                </li>
                            ))}
                        </ul>
                        {!matches.length && !children && <p role="status" className="px-2 text-sm text-gray-500">No matching options.</p>}
                        {children}
                    </div>
                )}
            </div>
        </div>
    );
}

function EmployeePicker({ value, label, onChange }) {
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [page, setPage] = useState(1);
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
        return () => clearTimeout(timer);
    }, [search]);
    const query = useEmployees({ search: debouncedSearch || undefined, page, limit: 10 });
    const employees = query.data?.data || [];
    const searching = search.trim() !== debouncedSearch || query.isFetching;
    const employeeOptions = employees.map((employee) => ({
        value: employee._id,
        label: [employee.fullName || `${employee.firstName || ''} ${employee.lastName || ''}`.trim(),
            employee.employeeCode || employee.email].filter(Boolean).join(' · '),
    }));
    const updateSearch = (next) => {
        setSearch(next);
        if (!next) setDebouncedSearch('');
        setPage(1);
    };
    return (
        <PolicySelect label="Specific Employee (optional)" value={value || ''}
            placeholder="All Employees" searchPlaceholder="Search name, employee code or email"
            options={[
                ...employeeOptions,
                ...(value ? [{ value, label: label || 'Selected employee' }] : []),
            ]}
            search={search} onSearch={updateSearch}
            results={searching || query.isError ? [] : employeeOptions}
            onChange={(id) => {
                if (!id) {
                    onChange('', '');
                    return;
                }
                const employee = employees.find((item) => item._id === id);
                if (employee) onChange(id, employee.fullName
                    || `${employee.firstName || ''} ${employee.lastName || ''}`.trim());
            }}>
            {searching && <p role="status" className="text-xs text-gray-500">Searching employees…</p>}
            {query.isError && <p role="alert" className="text-xs text-red-600">Employee search failed.</p>}
            {!searching && query.isSuccess && employees.length === 0
                && <p role="status" className="text-xs text-gray-500">No matching employees.</p>}
            {(page > 1 || query.data?.totalPages > 1) && (
                <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" disabled={page === 1 || query.isFetching}
                        onClick={() => setPage((current) => current - 1)}>Previous</Button>
                    <span className="text-xs text-gray-600">Page {page}</span>
                    <Button size="sm" variant="outline" disabled={page >= query.data?.totalPages || query.isFetching}
                        onClick={() => setPage((current) => current + 1)}>Next</Button>
                </div>
            )}
        </PolicySelect>
    );
}

function QuotaEditor({ quotas, onChange }) {
    const updateQuota = (type, key, value) => onChange(quotas.map((quota) =>
        quota.type === type ? { ...quota, [key]: value } : quota
    ));
    return (
        <section className="space-y-3">
            <div>
                <h3 className="text-sm font-bold text-gray-900">Leave Type Quotas</h3>
                <p className="text-xs text-gray-500">Six-month example quantities only; review these against your approved rules.</p>
            </div>
            <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-[900px] w-full text-left text-xs">
                    <thead className="bg-gray-50 text-gray-600 [&_th]:font-bold">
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
                                    <th scope="row" className="whitespace-nowrap p-2 font-bold text-gray-800">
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
    const title = 'text-sm font-bold text-gray-900';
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
            title={<span className="font-bold">{`${policy ? 'Edit' : 'New'} ${isLeave ? 'Leave' : 'Attendance'} Policy`}</span>}
            size={isLeave && policy ? '2xl' : 'lg'}>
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
                                    <PolicySelect label="Employment Type" value={form.employmentType}
                                        options={employmentTypes}
                                        onChange={(value) => setValue('employmentType', value)} />
                                    <PolicySelect label="Department (optional)" value={form.departmentId}
                                        placeholder="All Departments" options={departmentOptions}
                                        onChange={(value) => setValue('departmentId', value)} />
                                </>
                            )}
                            {!isLeave && (
                                <EmployeePicker value={form.employeeId} label={employeeLabel}
                                    onChange={(id, label) => { setValue('employeeId', id); setEmployeeLabel(label); }} />
                            )}
                            <PolicySelect label="Branch (optional)" value={form.branch} placeholder="All Branches"
                                options={branchOptions} onChange={(value) => setValue('branch', value)} />
                            {isLeave && (
                                <PolicySelect label="Duration" value={form.durationMonths}
                                    options={[1, 3, 6, 12].map((months) => ({ value: months, label: `${months} months` }))}
                                    onChange={(value) => setValue('durationMonths', Number(value))} />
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
                                <h3 className="text-sm font-bold text-orange-900">Global Salary Deduction</h3>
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
                                <h3 className="text-sm font-bold text-green-900">Unused Leave Encashment (Allowance)</h3>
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
    const status = { active: 'Active', pending_approval: 'Pending approval', draft: 'Draft', inactive: 'Inactive' };
    return <Badge variant={variant} size="sm">{status[policy.status] || 'Inactive'}</Badge>;
}

function EmployeeScope({ policy, showLeaveScope = false }) {
    const employee = policy.employeeId;
    const assigned = employee?.fullName
        || [employee?.firstName, employee?.lastName].filter(Boolean).join(' ')
        || (employee ? employee.employeeCode : null);
    return (
        <p className="break-words text-sm text-gray-500">
            {[
                ...(showLeaveScope ? [policy.departmentId?.name || 'All departments',
                    employmentTypes.find((type) => type.value === policy.employmentType && type.value !== 'all')?.label
                        || 'All employment types'] : []),
                policy.branch || 'All branches', assigned || (!showLeaveScope && 'All employees'),
            ].filter(Boolean).join(' · ')}
        </p>
    );
}

function PolicyCardHeader({ policy, icon: Icon, isLeave = false }) {
    return (
        <header className="space-y-2 border-b border-gray-100 pb-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-700">
                        <Icon size={18} aria-hidden="true" />
                    </span>
                    <h3 className="min-w-0 break-words text-lg font-bold text-gray-900">{policy.name}</h3>
                </div>
                <StatusBadge policy={policy} />
            </div>
            <EmployeeScope policy={policy} showLeaveScope={isLeave} />
            {(isLeave || policy.isDefault) && (
                <div className="flex flex-wrap gap-1.5">
                    {isLeave && (
                        <Badge size="sm">
                            {policy.durationMonths} {policy.durationMonths === 1 ? 'MONTH' : 'MONTHS'}
                        </Badge>
                    )}
                    {policy.isDefault && <Badge variant="info" size="sm">Default</Badge>}
                </div>
            )}
        </header>
    );
}

function DetailLine({ label, children, icon: Icon }) {
    return (
        <div className="flex items-baseline justify-between gap-3 py-2 text-sm">
            <dt className="flex min-w-0 items-center gap-2 text-gray-600">
                {Icon && <Icon size={13} className="shrink-0 text-gray-500" aria-hidden="true" />}
                <span>{label}</span>
            </dt>
            <dd className="min-w-0 max-w-[60%] break-words text-right font-medium tabular-nums text-gray-900">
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
            <PolicyCardHeader policy={policy} icon={Shield} isLeave />
            <dl className="mt-1 divide-y divide-gray-100">
                {quotas.map(({ type, label, unit, icon, quota }) => (
                    <DetailLine key={type} label={type === 'short_leave' ? 'Short Leave (hrs)' : label} icon={icon}>
                        <span className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1">
                            <span className="whitespace-nowrap">
                                {quota && Number(quota.daysQty) > 0 ? `${quota.daysQty} ${unit}` : 'Disabled'}
                            </span>
                            {quota?.needsDocument && <Badge size="sm" variant="warning">Doc</Badge>}
                            {quota && (quota.deductExcess || policy.globalSalaryDeduction?.enabled)
                                && <Badge size="sm" variant="danger">Deduct</Badge>}
                        </span>
                    </DetailLine>
                ))}
            </dl>
            <details className="my-3 rounded-lg bg-gray-50 px-4 py-2.5">
                <summary className="cursor-pointer rounded text-sm font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500">
                    Details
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
                                (policy.encashment.eligibleTypes || []).map((type) =>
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
    const { workingHours, rules, latePenalty, overtime } = policy;
    const workDays = (workingHours?.workDays || [])
        .map((day) => weekDays.find((item) => item.key === day)?.label).filter(Boolean).join(', ');
    const withUnit = (value, unit) => value == null ? 'Not set' : `${value} ${unit}`;
    const deduction = (amount) => {
        if (!latePenalty?.enabled) return 'Disabled';
        return Number(amount) > 0 ? `LKR ${Number(amount).toFixed(2)}/day` : 'Rate not set';
    };
    const rows = [
        ['Working hours', workingHours?.startTime || workingHours?.endTime
            ? `${workingHours.startTime || '—'} – ${workingHours.endTime || '—'}` : 'Not set'],
        ['Hours / day', withUnit(workingHours?.hoursPerDay, 'hrs')],
        ['Days / week', workingHours?.daysPerWeek ?? workingHours?.workDays?.length ?? 'Not set'],
        ['Workdays', workDays || 'Not set'],
        ['Late grace', withUnit(rules?.lateGraceMinutes, 'min')],
        ['Half-day threshold', withUnit(rules?.halfDayBelowHours, 'hrs')],
        ['Short leave / month', withUnit(rules?.shortLeaveLimitPerMonth, 'sessions')],
        ['Short leave duration', withUnit(rules?.shortLeaveDurationHours, 'hrs/session')],
        ['Late deduction', deduction(latePenalty?.lateDeductionPerDay)],
        ['Absent deduction', deduction(latePenalty?.absentDeductionPerDay)],
        ['Overtime rate', overtime?.eligible
            ? (overtime.rateMultiplier == null ? 'Rate not set' : `${overtime.rateMultiplier}× hourly rate`)
            : 'Disabled'],
    ];
    return (
        <>
            <PolicyCardHeader policy={policy} icon={Clock3} />
            <dl className="mt-1 divide-y divide-gray-100">
                {rows.map(([label, value]) => (
                    <DetailLine key={label} label={label}>{value}</DetailLine>
                ))}
            </dl>
            <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge variant={latePenalty?.enabled ? 'warning' : 'default'} size="sm">
                    Penalties {latePenalty?.enabled ? 'enabled' : 'disabled'}
                </Badge>
                <Badge variant={overtime?.eligible ? 'success' : 'default'} size="sm">
                    Overtime {overtime?.eligible ? 'enabled' : 'disabled'}
                </Badge>
            </div>
            <details className="my-3 rounded-lg bg-gray-50 px-4 py-2.5">
                <summary className="cursor-pointer rounded text-sm font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500">
                    Details
                </summary>
                <dl className="mt-2 space-y-1.5">
                    <DetailLine label="Effective from">{dateInputValue(policy.effectiveFrom)}</DetailLine>
                    <DetailLine label="Effective to">{policy.effectiveTo ? dateInputValue(policy.effectiveTo) : 'No end date'}</DetailLine>
                    {policy.notes && <DetailLine label="Notes">{policy.notes}</DetailLine>}
                </dl>
            </details>
        </>
    );
}

function PolicyCard({
    policy, type, canHrApprove, canPayrollApprove, approvalBusy, onEdit, onDelete, onApproveHr, onApprovePayroll,
}) {
    const pending = policy.status === 'pending_approval';
    const hrAction = pending && canHrApprove && !policy.hrApprovedAt;
    const payrollAction = pending && canPayrollApprove && !policy.payrollApprovedAt;
    return (
        <Card className="relative flex w-full min-w-0 max-w-[30rem] flex-col rounded-xl p-4 !shadow-md
            focus-within:z-10 focus-within:border-primary-500/60 focus-within:!shadow-lg
            hover:z-20 hover:border-primary-500/60 hover:!shadow-xl
            motion-safe:transition-[border-color,box-shadow,transform] motion-safe:hover:-translate-y-1 motion-safe:hover:scale-[1.02] sm:p-5">
            {type === 'leave' ? <LeavePolicyCard policy={policy} /> : <AttendancePolicyCard policy={policy} />}
            {(pending || policy.hrApprovedAt || policy.payrollApprovedAt) && (
                <div className="mb-3 space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-2.5">
                    <p className="text-sm font-bold text-gray-800">Approval status</p>
                    <dl className="grid grid-cols-2 gap-2 text-sm">
                        <div><dt className="text-gray-600">HR</dt>
                            <dd className="font-medium text-gray-800">{policy.hrApprovedAt ? 'Approved' : 'Awaiting approval'}</dd></div>
                        <div><dt className="text-gray-600">Payroll</dt>
                            <dd className="font-medium text-gray-800">{policy.payrollApprovedAt ? 'Approved' : 'Awaiting approval'}</dd></div>
                    </dl>
                    {(hrAction || payrollAction) && <div className="flex flex-wrap gap-2">
                        {hrAction && <Button size="sm" variant="outline" loading={approvalBusy} onClick={onApproveHr}>Approve as HR</Button>}
                        {payrollAction && <Button size="sm" variant="outline" loading={approvalBusy} onClick={onApprovePayroll}>Approve for payroll</Button>}
                    </div>}
                </div>
            )}
            <div className="mt-auto grid grid-cols-[1fr_auto_1fr] items-center border-t border-gray-100 pt-2">
                <span />
                <Button size="sm" variant="outline" onClick={onEdit}>
                    <Pencil size={13} className="mr-1.5" />Edit
                </Button>
                <button type="button" aria-label={`Delete ${policy.name}`} title="Delete policy"
                    onClick={onDelete}
                    className="justify-self-end rounded-md p-2 text-red-600 hover:bg-red-50 hover:text-red-700 focus:outline-none focus:ring-2 focus:ring-red-300">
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
                    <Plus size={16} className="mr-1.5" aria-hidden="true" />Create Policy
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
                            className={`flex items-center justify-center gap-2 rounded-md px-2.5 py-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 sm:px-3.5 ${active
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
                {query.isSuccess && policies.length > 0 && (
                    <p role="status" className="mb-3 text-sm text-gray-600">
                        {policies.length} {policies.length === 1 ? 'policy' : 'policies'}{search.trim() ? ' found' : ''}
                    </p>
                )}
                {query.isLoading ? (
                    <div role="status" className="py-12 text-center text-sm text-gray-500">Loading policies…</div>
                ) : query.isError ? (
                    <Card className="p-6 text-center">
                        <p className="font-bold text-red-700">Policies could not be loaded.</p>
                        <p className="mt-1 text-sm text-gray-600">{errorMessage}</p>
                        <Button variant="outline" className="mt-3" onClick={() => query.refetch()}>Try again</Button>
                    </Card>
                ) : policies.length === 0 ? (
                    <EmptyState title={<span className="font-bold">{search ? 'No matching policies' : `No ${leaveTab ? 'leave' : 'attendance'} policies yet`}</span>}
                        description={search ? 'Try another policy name.' : 'Create a policy to define rules and employee assignments.'}
                        action={search ? <Button variant="outline" onClick={() => setSearch('')}>Clear search</Button> : <Button variant="primary" onClick={() => openEditor()}>
                            <Plus size={16} className="mr-1.5" aria-hidden="true" />Create Policy
                        </Button>} />
                ) : (
                    <div className="isolate grid max-w-[93rem] grid-cols-[repeat(auto-fill,minmax(min(100%,22.5rem),1fr))] gap-4 sm:gap-6">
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
                onConfirm={confirmDelete} title={<span className="font-bold">Delete policy</span>}
                message={`Archive "${deleteTarget?.name}"? Its audit history will be retained.`}
                confirmText="Delete policy" loading={deleteMutation.isPending} />
        </div>
    );
}
