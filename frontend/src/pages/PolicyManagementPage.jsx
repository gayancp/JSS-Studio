import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    Baby, CalendarDays, Check, ChevronDown, Clock3, Coffee, HeartPulse, Pencil, Plus, Search, Shield, Sun, Timer, Trash2, X,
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
    { type: 'annual', label: 'Annual Leave', qty: 7, unit: 'days', icon: <CalendarDays size={13} aria-hidden="true" />, tone: 'bg-blue-50 text-blue-700' },
    { type: 'sick', label: 'Medical Leave', qty: 4, unit: 'days', icon: <HeartPulse size={13} aria-hidden="true" />, tone: 'bg-rose-50 text-rose-700' },
    { type: 'casual', label: 'Casual Leave', qty: 4, unit: 'days', icon: <Coffee size={13} aria-hidden="true" />, tone: 'bg-emerald-50 text-emerald-700' },
    { type: 'half_day', label: 'Half Day', qty: 3, unit: 'sessions', icon: <Sun size={13} aria-hidden="true" />, tone: 'bg-amber-50 text-amber-700' },
    { type: 'short_leave', label: 'Short Leave', qty: 6, unit: 'hrs', icon: <Timer size={13} aria-hidden="true" />, tone: 'bg-cyan-50 text-cyan-700' },
    { type: 'maternity', label: 'Maternity Leave', qty: 42, unit: 'days', icon: <Baby size={13} aria-hidden="true" />, tone: 'bg-violet-50 text-violet-700' },
    { type: 'paternity', label: 'Paternity Leave', qty: 2, unit: 'days', icon: <Baby size={13} aria-hidden="true" />, tone: 'bg-indigo-50 text-indigo-700' },
];
const money = new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', currencyDisplay: 'code' });
const primaryAction = 'min-h-10 !bg-indigo-700 hover:!bg-indigo-800 focus:!ring-indigo-500';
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
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500"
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
                    className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
    const headingId = useId();
    const columns = ['Type', 'Days/Qty', 'Carry Fwd', 'CF Cap', 'Needs Doc', 'Needs Reason', 'Deduct Excess', 'LKR/Day'];
    const numberClass = 'w-full rounded-md border border-slate-300 px-2 py-1 text-right tabular-nums !min-h-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:border-slate-200 disabled:!bg-slate-100 disabled:text-slate-500';
    const checkboxClass = 'size-4 align-middle accent-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2';
    const updateQuota = (type, key, value) => onChange(quotas.map((quota) =>
        quota.type === type ? { ...quota, [key]: value } : quota
    ));

    return (
        <div className="space-y-3">
            <div>
                <h3 id={headingId} className="text-base font-semibold text-slate-900">Leave Type Quotas</h3>
                <p className="mt-1 text-sm text-slate-600">Review the example quantities against your approved rules.</p>
            </div>
            <div role="region" aria-labelledby={headingId} tabIndex={0}
                className="overflow-x-auto rounded-xl border border-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                <table aria-labelledby={headingId} className="w-full min-w-[820px] text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                        <tr>
                            {columns.map((column, index) => (
                                <th key={column} scope="col"
                                    className={index === 0 ? 'whitespace-nowrap px-3 py-2.5 text-left font-semibold' : 'whitespace-nowrap px-2 py-2.5 text-center font-semibold'}>
                                    {column}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {leaveTypes.map(({ type, label, unit, icon, tone }) => {
                            const quota = quotas.find((item) => item.type === type);
                            const changeNumber = (key) => (event) => updateQuota(type, key,
                                event.target.value === '' ? '' : Number(event.target.value));
                            const checkboxCell = (key, fieldLabel) => (
                                <td className="px-2 py-1.5 text-center">
                                    <input type="checkbox" aria-label={label + ' ' + fieldLabel} className={checkboxClass}
                                        checked={Boolean(quota[key])} onChange={(event) => updateQuota(type, key, event.target.checked)} />
                                </td>
                            );

                            return (
                                <tr key={type} className="focus-within:bg-indigo-50/40 hover:bg-slate-50">
                                    <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-semibold text-slate-900">
                                        <span className="inline-flex items-center gap-2">
                                            <span className={'grid size-6 shrink-0 place-items-center rounded-md ' + tone}>
                                                {icon}
                                            </span>
                                            {type === 'short_leave' ? 'Short Leave (hrs)' : label}
                                        </span>
                                    </th>
                                    <td className="w-[5.5rem] px-2 py-1.5">
                                        <input type="number" aria-label={label + ' quota (' + unit + ')'} className={numberClass}
                                            min="0" step="0.25" value={quota.daysQty} onChange={changeNumber('daysQty')} />
                                    </td>
                                    {checkboxCell('carryForward', 'carry forward')}
                                    <td className="w-[5.5rem] px-2 py-1.5">
                                        <input type="number" aria-label={label + ' carry-forward cap'} className={numberClass}
                                            min="0" step="0.25" value={quota.carryForwardCap ?? ''}
                                            disabled={!quota.carryForward} onChange={changeNumber('carryForwardCap')} />
                                    </td>
                                    {checkboxCell('needsDocument', 'requires document')}
                                    {checkboxCell('needsReason', 'requires reason')}
                                    {checkboxCell('deductExcess', 'deduct excess')}
                                    <td className="w-28 px-2 py-1.5">
                                        <input type="number" aria-label={label + ' deduction rate per day (LKR)'} className={numberClass}
                                            min="0" step="0.01" value={quota.ratePerDay ?? ''}
                                            disabled={!quota.deductExcess} onChange={changeNumber('ratePerDay')} />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function PolicyEditor({ type, policy, departments, branches, onClose, onSave, saving }) {
    const [form, setForm] = useState(() => policyToForm(type, policy));
    const [errors, setErrors] = useState({});
    const [employeeLabel, setEmployeeLabel] = useState(form.employeeLabel || '');
    const dialog = useRef(null);
    const titleId = useId();
    const nameInput = useRef(null);
    useEffect(() => {
        const opener = document.activeElement;
        dialog.current.querySelector('button')?.setAttribute('aria-label', 'Close policy editor');
        nameInput.current?.focus();
        return () => opener?.focus();
    }, []);

    const containTabFocus = (event) => {
        if (event.key !== 'Tab') return;
        const controls = [...dialog.current.querySelectorAll('button, input, textarea, summary')]
            .filter((element) => !element.disabled && element.getAttribute('tabindex') !== '-1' && element.getClientRects().length);
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey ? event.target === first : event.target === last) {
            event.preventDefault();
            (event.shiftKey ? last : first)?.focus();
        }
    };
    const isLeave = type === 'leave';
    const newSectionShadow = policy ? '' : 'shadow-md shadow-slate-900/10';
    const section = `space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 ${newSectionShadow || 'shadow-sm'}`;
    const title = 'text-base font-semibold text-slate-900';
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
        <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={containTabFocus}
            className="[&>div>div]:rounded-2xl [&>div>div]:shadow-lg [&>div>div>div:first-child]:shrink-0 [&>div>div>div:last-child]:flex [&>div>div>div:last-child]:min-h-0 [&>div>div>div:last-child]:overflow-hidden">
            <Modal isOpen onClose={saving ? () => {} : onClose}
                title={<span id={titleId} className="font-bold text-slate-900">{`${policy ? 'Edit' : 'New'} ${isLeave ? 'Leave' : 'Attendance'} Policy`}</span>}
                size={isLeave ? '2xl' : 'lg'}>
                <form onSubmit={submit} noValidate className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-slate-50 p-4 sm:p-6 [&_input:not([type=checkbox])]:min-h-10 [&_input:not([type=checkbox])]:bg-white [&_input:not([type=checkbox])]:text-sm">
                        <section className={section}>
                            <h3 className={title}>Policy Details</h3>
                            <Input ref={nameInput} label="Policy Name" aria-label="Policy Name" aria-required="true" required placeholder={isLeave ? 'e.g. Six-Month Leave Policy' : 'e.g. Main Office Schedule'}
                                value={form.name} error={errors.name}
                                onChange={(event) => setValue('name', event.target.value)} />
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                                <Input label="Effective Date" aria-label="Effective Date" aria-required="true" required type="date" value={form.effectiveFrom}
                                    error={errors.effectiveFrom} onChange={(event) => setValue('effectiveFrom', event.target.value)} />
                            </div>
                            <CheckField checked={form.isDefault} onChange={(value) => setValue('isDefault', value)}>
                                Set as Default Policy
                            </CheckField>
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
                                <section className={`space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5 ${newSectionShadow}`}>
                                    <h3 className="text-sm font-bold text-amber-900">Global Salary Deduction</h3>
                                    <CheckField checked={form.globalSalaryDeduction.enabled}
                                        onChange={(value) => setGroupValue('globalSalaryDeduction', 'enabled', value)}>
                                        Enable Global Salary Deduction
                                    </CheckField>
                                    {form.globalSalaryDeduction.enabled && (
                                        <Input label="Deduction Amount per Extra Day (LKR)" aria-label="Deduction Amount per Extra Day (LKR)" type="number" min="0" step="0.01"
                                            value={form.globalSalaryDeduction.amountPerExtraDay}
                                            onChange={(event) => setNumber('globalSalaryDeduction', 'amountPerExtraDay', event.target.value)} />
                                    )}
                                </section>
                                <section className={`space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 ${newSectionShadow}`}>
                                    <h3 className="text-sm font-bold text-emerald-900">Unused Leave Encashment (Allowance)</h3>
                                    <CheckField checked={form.encashment.enabled}
                                        onChange={(value) => setGroupValue('encashment', 'enabled', value)}>
                                        Enable Unused Leave Encashment
                                    </CheckField>
                                    {form.encashment.enabled && (
                                        <>
                                            <Input label="Allowance Amount per Unused Day (LKR)" aria-label="Allowance Amount per Unused Day (LKR)" type="number" min="0" step="0.01"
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
                                        <Input label="Start Time" aria-label="Start Time" type="time" value={form.workingHours.startTime}
                                            onChange={(event) => setGroupValue('workingHours', 'startTime', event.target.value)} />
                                        <Input label="End Time" aria-label="End Time" type="time" value={form.workingHours.endTime}
                                            onChange={(event) => setGroupValue('workingHours', 'endTime', event.target.value)} />
                                        <Input label="Hours/Day" aria-label="Hours/Day" type="number" min="0.25" max="24" step="0.25"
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
                                        <Input label="Late Grace (min)" aria-label="Late Grace (min)" type="number" min="0" step="1"
                                            value={form.rules.lateGraceMinutes}
                                            onChange={(event) => setNumber('rules', 'lateGraceMinutes', event.target.value)} />
                                        <Input label="Half-Day Below (hrs)" aria-label="Half-Day Below (hrs)" type="number" min="0" step="0.25"
                                            value={form.rules.halfDayBelowHours}
                                            onChange={(event) => setNumber('rules', 'halfDayBelowHours', event.target.value)} />
                                        <Input label="Short Leave/Month" aria-label="Short Leave/Month" type="number" min="0" step="1"
                                            value={form.rules.shortLeaveLimitPerMonth}
                                            onChange={(event) => setNumber('rules', 'shortLeaveLimitPerMonth', event.target.value)} />
                                        <Input label="Short Leave Duration (hrs)" aria-label="Short Leave Duration (hrs)" type="number" min="0" step="0.25"
                                            value={form.rules.shortLeaveDurationHours}
                                            onChange={(event) => setNumber('rules', 'shortLeaveDurationHours', event.target.value)} />
                                    </div>
                                    <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                                        <CheckField checked={form.latePenalty.enabled}
                                            onChange={(value) => setGroupValue('latePenalty', 'enabled', value)}>
                                            Enable Late Penalty Deductions
                                        </CheckField>
                                        {form.latePenalty.enabled && (
                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <Input label="Late Deduction (LKR/day)" aria-label="Late Deduction (LKR/day)" type="number" min="0" step="0.01"
                                                    value={form.latePenalty.lateDeductionPerDay}
                                                    onChange={(event) => setNumber('latePenalty', 'lateDeductionPerDay', event.target.value)} />
                                                <Input label="Absent Deduction (LKR/day)" aria-label="Absent Deduction (LKR/day)" type="number" min="0" step="0.01"
                                                    value={form.latePenalty.absentDeductionPerDay}
                                                    onChange={(event) => setNumber('latePenalty', 'absentDeductionPerDay', event.target.value)} />
                                            </div>
                                        )}
                                    </div>
                                    <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
                                        <CheckField checked={form.overtime.eligible}
                                            onChange={(value) => setGroupValue('overtime', 'eligible', value)}>
                                            Overtime Eligible
                                        </CheckField>
                                        {form.overtime.eligible && (
                                            <Input label="Rate Multiplier (x)" aria-label="Rate Multiplier (x)" type="number" min="0" step="0.1"
                                                value={form.overtime.rateMultiplier}
                                                onChange={(event) => setNumber('overtime', 'rateMultiplier', event.target.value)} />
                                        )}
                                    </div>
                                    {errors.numeric && <p role="alert" className="text-xs text-red-600">{errors.numeric}</p>}
                                </section>
                            </>
                        )}
                        <Textarea label="Optional Notes" aria-label="Optional Notes" rows={3} value={form.notes}
                            placeholder="Add internal guidance for this policy."
                            onChange={(event) => setValue('notes', event.target.value)} />
                    </div>
                    <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
                        <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                        <Button type="submit" className={primaryAction} loading={saving}>{policy ? 'Update Policy' : 'Create Policy'}</Button>
                    </div>
                </form>
            </Modal>
        </div>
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
        <p className="break-words text-xs leading-snug text-slate-600">
            {[
                ...(showLeaveScope ? [policy.departmentId?.name || 'All departments',
                    employmentTypes.find((type) => type.value === policy.employmentType && type.value !== 'all')?.label
                        || 'All employment types'] : []),
                ...(!showLeaveScope && policy.departmentId?.name ? [policy.departmentId.name] : []),
                policy.branch || 'All branches', assigned || 'All employees',
            ].filter(Boolean).join(' · ')}
        </p>
    );
}

function PolicyCardHeader({ policy, icon, isLeave = false }) {
    return (
        <header className="-mx-4 -mt-4 space-y-3 rounded-t-xl border-b border-slate-200 bg-slate-100 px-4 py-3">
            <div className="flex items-start gap-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${isLeave ? 'bg-indigo-50 text-indigo-700' : 'bg-blue-50 text-blue-700'}`}>
                    {icon}
                </span>
                <div className="min-w-0 flex-1">
                    <h3 className="break-words text-base font-bold leading-snug text-slate-900">{policy.name}</h3>
                    <EmployeeScope policy={policy} showLeaveScope={isLeave} />
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-1 [&_span.rounded-full]:!px-1.5 [&_span.rounded-full]:!py-0.5 [&_span.rounded-full]:!text-[10px]">
                <StatusBadge policy={policy} />
                {isLeave && <Badge size="sm">{policy.durationMonths} {policy.durationMonths === 1 ? 'month' : 'months'}</Badge>}
                {policy.isDefault && <Badge variant="info" size="sm">Default</Badge>}
            </div>
        </header>
    );
}

function DetailLine({ label, children, icon: Icon, tone }) {
    return (
        <div className="flex items-center justify-between gap-3 py-1.5 text-[13px] leading-snug">
            <dt className="flex min-w-0 items-center gap-2 text-slate-600">
                {Icon && <span className={`grid size-6 shrink-0 place-items-center rounded-md ${tone}`}><Icon size={13} aria-hidden="true" /></span>}
                <span className="min-w-0 break-words">{label}</span>
            </dt>
            <dd className="min-w-0 max-w-[60%] whitespace-pre-line break-words text-right font-medium tabular-nums text-slate-900">
                {children === undefined || children === null || children === '' ? 'Not applicable' : children}
            </dd>
        </div>
    );
}

function PolicyDetails({ children }) {
    return (
        <details className="group my-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 border-b border-slate-200 bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Show more</span>
                <span className="hidden group-open:inline">Show less</span>
                <ChevronDown size={15} className="shrink-0 group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="space-y-3 p-3">{children}</div>
        </details>
    );
}

function LeavePolicyCard({ policy }) {
    const [detailsOpen, setDetailsOpen] = useState(false);
    const detailsId = useId();
    const { globalSalaryDeduction, encashment } = policy;
    const globalRate = Number(globalSalaryDeduction?.amountPerExtraDay) || 0;
    const eligibleTypes = (encashment?.eligibleTypes || []).map((type) =>
        leaveTypes.find((row) => row.type === type)?.label || type
    );
    const quotaRows = leaveTypes.map(({ type, label, unit, icon, tone }) => {
        const quota = policy.quotas?.find((item) => item.type === type);
        const customRate = Number(quota?.ratePerDay) || 0;
        const effectiveRate = quota?.deductExcess ? customRate : globalSalaryDeduction?.enabled ? globalRate : 0;

        return (
            <div key={type} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 hover:bg-slate-100">
                <dt className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-slate-700">
                    <span className={'grid size-6 shrink-0 place-items-center rounded-md ' + tone}>
                        {icon}
                    </span>
                    <span className="min-w-0 break-words">{label}</span>
                </dt>
                <dd className="whitespace-nowrap text-right text-[13px] font-bold tabular-nums text-slate-900">
                    {(quota?.daysQty ?? 0) + ' ' + unit}
                </dd>
                {quota && (quota.needsDocument || quota.needsReason || effectiveRate > 0 || quota.carryForward || quota.deductExcess) && (
                    <dd className="col-span-2 flex min-w-0 flex-wrap items-start justify-end gap-x-1.5 gap-y-1 text-right [&_span.rounded-full]:!text-[11px]">
                        {quota?.needsDocument && <Badge size="sm" variant="warning"><abbr title="Document required" className="no-underline">Doc</abbr></Badge>}
                        {quota?.needsReason && <Badge size="sm" variant="info">Reason</Badge>}
                        {(effectiveRate > 0 || quota.deductExcess) && (
                            <span className="grid justify-items-end gap-0.5">
                                {effectiveRate > 0 && <Badge size="sm" variant="danger">Deduct</Badge>}
                                {quota.deductExcess && <span className="text-[11px] tabular-nums text-slate-600">Custom {money.format(customRate)}/day</span>}
                            </span>
                        )}
                        {quota.carryForward && (
                            <span className="grid justify-items-end gap-0.5">
                                <Badge size="sm" variant="success">Carry Forward</Badge>
                                <span className="text-[11px] tabular-nums text-slate-600">Cap {quota.carryForwardCap ?? 0} {unit}</span>
                            </span>
                        )}
                    </dd>
                )}
            </div>
        );
    });

    return (
        <>
            <PolicyCardHeader policy={policy} icon={<Shield size={17} aria-hidden="true" />} isLeave />
            <section className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white" aria-labelledby={`${detailsId}-quotas`}>
                <h4 id={`${detailsId}-quotas`} className="border-b border-slate-200 bg-slate-200 px-3 py-2 text-[13px] font-semibold text-slate-900">Leave Type Quotas</h4>
                <div role="group" aria-label="Scrollable leave quotas" tabIndex={0}
                    className="max-h-[280px] overflow-y-auto overflow-x-hidden px-2 py-1 pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400
                        motion-safe:scroll-smooth [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent]">
                    <dl className="space-y-1.5">{quotaRows}</dl>
                </div>
            </section>
            <div className="my-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
                <button type="button" aria-expanded={detailsOpen} aria-controls={detailsId}
                    onClick={() => setDetailsOpen((open) => !open)}
                    className="flex w-full items-center justify-between gap-2 border-b border-slate-200 bg-slate-100 px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                    {detailsOpen ? 'Show Less' : 'Show More'}
                    <ChevronDown size={15} aria-hidden="true"
                        className={`shrink-0 motion-safe:transition-transform ${detailsOpen ? 'rotate-180' : ''}`} />
                </button>
                <div id={detailsId} inert={!detailsOpen}
                    className={`grid motion-safe:transition-[grid-template-rows] motion-safe:duration-200 ${detailsOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <div className="min-h-0 overflow-hidden">
                        <div className="space-y-3 p-3">
                            <dl className="divide-y divide-slate-200/70">
                                <DetailLine label="Effective From">{dateInputValue(policy.effectiveFrom)}</DetailLine>
                                <DetailLine label="Effective To">{policy.effectiveTo ? dateInputValue(policy.effectiveTo) : 'No end date'}</DetailLine>
                                {policy.notes && <DetailLine label="Notes">{policy.notes}</DetailLine>}
                            </dl>
                            <section className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                                <h4 className="flex flex-wrap items-center justify-between gap-x-2 text-[13px] font-semibold text-slate-800">
                                    Global salary deduction
                                    <span className="text-xs font-medium">{globalSalaryDeduction?.enabled ? 'Enabled' : 'Disabled'}</span>
                                </h4>
                                {globalSalaryDeduction?.enabled && (
                                    <dl className="flex flex-wrap justify-between gap-x-2 text-xs text-slate-700">
                                        <dt>Rate per extra day</dt>
                                        <dd className="font-semibold tabular-nums">{money.format(globalRate)}/day</dd>
                                    </dl>
                                )}
                            </section>
                            <section className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                                <h4 className="flex flex-wrap items-center justify-between gap-x-2 text-[13px] font-semibold text-slate-800">
                                    Unused leave encashment
                                    <span className="text-xs font-medium">{encashment?.enabled ? 'Enabled' : 'Disabled'}</span>
                                </h4>
                                {encashment?.enabled && (
                                    <>
                                        <dl className="flex flex-wrap justify-between gap-x-2 text-xs text-slate-700">
                                            <dt>Allowance per unused day</dt>
                                            <dd className="font-semibold tabular-nums">{money.format(encashment.allowancePerUnusedDay ?? 0)}/day</dd>
                                        </dl>
                                        {eligibleTypes.length > 0 ? (
                                            <div className="space-y-1 text-xs text-slate-700">
                                                <p className="font-medium">Eligible leave types</p>
                                                <ul className="flex flex-wrap gap-1">
                                                    {eligibleTypes.map((label) => (
                                                        <li key={label} className="rounded-md bg-white px-1.5 py-0.5">{label}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        ) : (
                                            <p className="rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-950">
                                                No eligible leave types selected.
                                            </p>
                                        )}
                                    </>
                                )}
                            </section>
                        </div>
                    </div>
                </div>
            </div>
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
        return amount == null ? 'Rate not set' : `${money.format(amount)}/day`;
    };
    const timeRange = workingHours?.startTime || workingHours?.endTime
        ? `${workingHours.startTime || '—'} – ${workingHours.endTime || '—'}` : 'Not set';
    const sections = [
        {
            title: 'Schedule totals', tone: 'border-slate-200 bg-slate-100 text-slate-800',
            rows: [
                ['Hours / day', withUnit(workingHours?.hoursPerDay, 'hrs')],
                ['Days / week', withUnit(workingHours?.daysPerWeek ?? workingHours?.workDays?.length, 'days')],
            ],
        },
        {
            title: 'Thresholds & short leave', tone: 'border-slate-200 bg-slate-100 text-slate-800',
            rows: [
                ['Late grace', withUnit(rules?.lateGraceMinutes, 'min')],
                ['Half-day threshold', withUnit(rules?.halfDayBelowHours, 'hrs')],
                ['Short leave / month', withUnit(rules?.shortLeaveLimitPerMonth, 'sessions')],
                ['Short leave duration', withUnit(rules?.shortLeaveDurationHours, 'hrs/session')],
            ],
        },
        {
            title: 'Penalties', tone: 'border-slate-200 bg-slate-100 text-slate-800',
            status: latePenalty?.enabled ? 'Enabled' : 'Disabled',
            rows: [
                ['Late deduction', deduction(latePenalty?.lateDeductionPerDay)],
                ['Absent deduction', deduction(latePenalty?.absentDeductionPerDay)],
            ],
        },
        {
            title: 'Overtime', tone: 'border-slate-200 bg-slate-100 text-slate-800',
            status: overtime?.eligible ? 'Eligible' : 'Ineligible',
            rows: [['Overtime rate', overtime?.eligible ? (overtime?.rateMultiplier == null ? 'Rate not set' : `${overtime.rateMultiplier}× hourly rate`) : 'Disabled']],
        },
    ];
    return (
        <>
            <PolicyCardHeader policy={policy} icon={<Clock3 size={17} aria-hidden="true" />} />
            <dl className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 px-3">
                <DetailLine label="Working hours">{timeRange}</DetailLine>
                <DetailLine label="Workdays">{workDays || 'Not set'}</DetailLine>
            </dl>
            <PolicyDetails>
                {sections.map(({ title, tone, status, rows }) => (
                    <section key={title} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                        <h4 className={`flex flex-wrap items-center justify-between gap-x-2 border-b px-3 py-1.5 text-[13px] font-semibold ${tone}`}>
                            {title}
                            {status && <span className="font-medium">{status}</span>}
                        </h4>
                        <dl className="divide-y divide-slate-100 px-3">
                            {rows.map(([label, value]) => <DetailLine key={label} label={label}>{value}</DetailLine>)}
                        </dl>
                    </section>
                ))}
                <dl className="divide-y divide-slate-200/70">
                    <DetailLine label="Effective from">{dateInputValue(policy.effectiveFrom)}</DetailLine>
                    <DetailLine label="Effective to">{policy.effectiveTo ? dateInputValue(policy.effectiveTo) : 'No end date'}</DetailLine>
                    {policy.notes && <DetailLine label="Notes">{policy.notes}</DetailLine>}
                </dl>
            </PolicyDetails>
        </>
    );
}

function PolicyCard({
    policy, type, canHrApprove, canPayrollApprove, approvalBusy, onEdit, onDelete, onApproveHr, onApprovePayroll,
}) {
    const pending = policy.status === 'pending_approval';
    const hrApproved = Boolean(policy.hrApprovedAt);
    const payrollApproved = Boolean(policy.payrollApprovedAt);
    const hrAction = pending && canHrApprove && !hrApproved;
    const payrollAction = pending && canPayrollApprove && !payrollApproved;
    const approvalStyle = hrApproved && payrollApproved
        ? {
            label: 'Fully Approved',
            section: 'border-emerald-200 border-l-emerald-500 bg-[#ECFDF5] text-emerald-950',
            badge: 'border-emerald-200 text-emerald-800',
        }
        : hrApproved || payrollApproved
            ? {
                label: 'Partially Approved',
                section: 'border-blue-200 border-l-blue-500 bg-[#EFF6FF] text-blue-950',
                badge: 'border-blue-200 text-blue-800',
            }
            : {
                label: 'Pending Approval',
                section: 'border-amber-200 border-l-amber-500 bg-[#FFFBEB] text-amber-950',
                badge: 'border-amber-200 text-amber-800',
            };
    return (
        <Card className="relative flex w-full min-w-0 flex-col !rounded-xl !border-slate-300 border-t-4 !border-t-slate-800 !bg-white !shadow-md !shadow-slate-900/10 p-4
            focus-within:z-10 focus-within:!border-indigo-300 focus-within:!border-t-slate-800 focus-within:!shadow-lg focus-within:!shadow-slate-900/10
            hover:z-20 hover:!border-indigo-300 hover:!border-t-slate-800 hover:!shadow-lg hover:!shadow-slate-900/10
            motion-safe:transition-[transform,box-shadow,border-color] motion-safe:duration-200
            motion-safe:focus-within:-translate-y-1 motion-safe:hover:-translate-y-1">
            {type === 'leave' ? <LeavePolicyCard policy={policy} /> : <AttendancePolicyCard policy={policy} />}
            {(pending || policy.hrApprovedAt || policy.payrollApprovedAt) && (
                <section className={`mb-3 space-y-3 rounded-xl border border-l-4 p-3 ${approvalStyle.section}`}
                    aria-label="Approval status">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-[13px] font-bold">Approval Status</h4>
                        <span className={`rounded-full border bg-white/80 !px-1.5 !py-0.5 !text-[10px] font-semibold ${approvalStyle.badge}`}>
                            {approvalStyle.label}
                        </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 text-sm">
                        <div>
                            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">HR</dt>
                            <dd className="mt-1 flex flex-col items-start gap-2">
                                <span className={`inline-flex items-center gap-1.5 text-[11px] leading-4 font-semibold ${hrApproved ? 'text-emerald-700' : 'text-amber-700'}`}>
                                    {hrApproved ? <Check size={12} aria-hidden="true" /> : <Clock3 size={12} aria-hidden="true" />}
                                    {hrApproved ? 'Approved' : 'Awaiting approval'}
                                </span>
                                {hrAction && <Button size="sm" variant="outline" className="!h-7 !min-h-7 !px-2 !py-1 !text-xs" loading={approvalBusy} onClick={onApproveHr}>Approve as HR</Button>}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Payroll</dt>
                            <dd className="mt-1 flex flex-col items-start gap-2">
                                <span className={`inline-flex items-center gap-1.5 text-[11px] leading-4 font-semibold ${payrollApproved ? 'text-emerald-700' : 'text-amber-700'}`}>
                                    {payrollApproved ? <Check size={12} aria-hidden="true" /> : <Clock3 size={12} aria-hidden="true" />}
                                    {payrollApproved ? 'Approved' : 'Awaiting approval'}
                                </span>
                                {payrollAction && <Button size="sm" variant="outline" className="!h-7 !min-h-7 !px-2 !py-1 !text-xs" loading={approvalBusy} onClick={onApprovePayroll}>Approve for payroll</Button>}
                            </dd>
                        </div>
                    </dl>
                </section>
            )}
            <div className="mt-auto -mx-4 -mb-4 flex flex-wrap items-center justify-end gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-4 py-3">
                <Button size="sm" variant="outline" className="!px-2 !py-1 !text-xs" aria-label={`Edit ${policy.name}`} onClick={onEdit}>
                    <Pencil size={13} className="mr-1" aria-hidden="true" />Edit
                </Button>
                <Button size="sm" variant="ghost" aria-label={`Delete ${policy.name}`} onClick={onDelete}
                    className="!px-2 !py-1 !text-xs !text-red-700 hover:!bg-red-50 focus:!ring-red-400">
                    <Trash2 size={13} className="mr-1" aria-hidden="true" />Delete
                </Button>
            </div>
        </Card>
    );
}

export default function PolicyManagementPage() {
    const user = useAuthStore((state) => state.user);
    const [searchParams] = useSearchParams();
    const [tab, setTab] = useState(() => searchParams.get('tab') === 'attendance' ? 'attendance' : 'leave');
    const [search, setSearch] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [formPolicy, setFormPolicy] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const leaveTab = tab === 'leave';
    const newPolicyLabel = leaveTab ? 'New Leave Policy' : 'New Attendance Policy';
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
        <div className="min-h-full rounded-2xl bg-[#f5f7fa] p-3 [font-family:Poppins,ui-sans-serif,system-ui,sans-serif] sm:p-5 xl:p-6">
            <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" />
            <PageHeader title={<span className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Policy Management</span>}
                description="Manage leave entitlements and attendance rules for your organization."
                actions={<Button className={primaryAction} aria-label={newPolicyLabel} onClick={() => openEditor()}>
                    <Plus size={16} className="mr-1.5" aria-hidden="true" />New
                </Button>} />
            <div className="mb-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 sm:flex" role="tablist" aria-label="Policy types">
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
                            className={`flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-md px-1.5 py-2 text-center text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:gap-2 sm:px-3.5 sm:text-sm ${active
                                ? 'bg-white text-indigo-800 shadow-sm ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'}`}>
                            <Icon size={16} className="shrink-0" aria-hidden="true" />
                            {kind === 'leave' ? 'Leave Policies' : 'Attendance Policies'}
                        </button>;
                    })}
                </div>
                <div className="relative w-full lg:max-w-xs">
                    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                    <input type="text" aria-label="Search policies by name" placeholder="Search by policy name"
                        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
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

            <section id="policy-results" role="tabpanel" aria-labelledby={'policy-tab-' + tab} aria-busy={query.isLoading}
                className="[container-type:inline-size]">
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
                        action={search ? <Button variant="outline" onClick={() => setSearch('')}>Clear search</Button> : <Button className={primaryAction} aria-label={newPolicyLabel} onClick={() => openEditor()}>
                            <Plus size={16} className="mr-1.5" aria-hidden="true" />New
                        </Button>} />
                ) : (
                    <div className="isolate grid w-full grid-cols-1 items-start gap-5 [@container_(min-width:52rem)]:grid-cols-2">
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
