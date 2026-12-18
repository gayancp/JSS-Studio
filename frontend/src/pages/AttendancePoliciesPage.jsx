import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Clock3, Edit, Plus, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useEmployees, useAttendancePolicies, useCreateAttendancePolicy, useUpdateAttendancePolicy, useDeleteAttendancePolicy } from '../features/hr/useHr';
import { useWarehouses } from '../features/warehouses/useWarehouses';

const weekDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const emptyForm = () => ({
    name: '',
    employees: [],
    branchId: '',
    isDefault: false,
    startTime: '08:00',
    endTime: '17:00',
    hoursPerDay: '8',
    daysPerWeek: '5',
    workDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    lateGraceMinutes: '15',
    halfDayBelowHours: '4',
    shortLeavesPerMonth: '2',
    shortLeaveDurationHours: '2',
    latePenalty: { enabled: false, lateDeductionPerHour: '', absentDeductionPerDay: '' },
    overtime: { enabled: false, ratePerHour: '' },
});

const employeeId = (employee) => typeof employee === 'string' ? employee : employee?._id;
const employeeName = (employee) => employee?.displayName || `${employee?.firstName || ''} ${employee?.lastName || ''}`.trim();

export default function AttendancePoliciesPage() {
    const { data: policiesData, isLoading } = useAttendancePolicies();
    const { data: employeeData } = useEmployees({ status: 'active', limit: 500 });
    const { data: warehouseData } = useWarehouses({ isActive: true });
    const createMutation = useCreateAttendancePolicy();
    const updateMutation = useUpdateAttendancePolicy();
    const deleteMutation = useDeleteAttendancePolicy();

    const [isOpen, setIsOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [employeeSearch, setEmployeeSearch] = useState('');
    const [form, setForm] = useState(emptyForm);

    const policies = policiesData?.data || [];
    const warehouses = warehouseData?.data || [];
    const matchingEmployees = useMemo(() => {
        const search = employeeSearch.trim().toLowerCase();
        return (employeeData?.data || []).filter((employee) => {
            const name = employeeName(employee).toLowerCase();
            return !search || name.includes(search) || employee.employeeCode?.toLowerCase().includes(search);
        });
    }, [employeeData?.data, employeeSearch]);

    const openNew = () => {
        setEditing(null);
        setForm(emptyForm());
        setEmployeeSearch('');
        setIsOpen(true);
    };

    const openEdit = (policy) => {
        setEditing(policy);
        setForm({
            ...emptyForm(),
            ...policy,
            employees: (policy.employees || []).map(employeeId).filter(Boolean),
            branchId: policy.branchId?._id || policy.branchId || '',
            latePenalty: { ...emptyForm().latePenalty, ...policy.latePenalty },
            overtime: { ...emptyForm().overtime, ...policy.overtime },
            workDays: policy.workDays || [],
        });
        setEmployeeSearch('');
        setIsOpen(true);
    };

    const toggleEmployee = (id) => {
        setForm((current) => ({
            ...current,
            employees: current.employees.includes(id)
                ? current.employees.filter((employee) => employee !== id)
                : [...current.employees, id],
        }));
    };

    const toggleWorkDay = (day) => {
        setForm((current) => ({
            ...current,
            workDays: current.workDays.includes(day)
                ? current.workDays.filter((workDay) => workDay !== day)
                : [...current.workDays, day],
        }));
    };

    const submit = async () => {
        const requiredValues = [
            form.name.trim(), form.branchId, form.startTime, form.endTime,
            form.hoursPerDay, form.daysPerWeek, form.lateGraceMinutes,
            form.halfDayBelowHours, form.shortLeavesPerMonth, form.shortLeaveDurationHours,
        ];
        if (requiredValues.some((value) => value === '' || value === null || value === undefined)
            || form.employees.length === 0 || form.workDays.length === 0) {
            toast.error('Complete all required fields and select employees and working days');
            return;
        }
        if (form.latePenalty.enabled
            && (form.latePenalty.lateDeductionPerHour === '' || form.latePenalty.absentDeductionPerDay === '')) {
            toast.error('Enter both late-penalty deduction amounts');
            return;
        }
        if (form.overtime.enabled && form.overtime.ratePerHour === '') {
            toast.error('Enter the overtime rate per hour');
            return;
        }

        const payload = {
            ...form,
            name: form.name.trim(),
            hoursPerDay: Number(form.hoursPerDay),
            daysPerWeek: Number(form.daysPerWeek),
            lateGraceMinutes: Number(form.lateGraceMinutes),
            halfDayBelowHours: Number(form.halfDayBelowHours),
            shortLeavesPerMonth: Number(form.shortLeavesPerMonth),
            shortLeaveDurationHours: Number(form.shortLeaveDurationHours),
            latePenalty: {
                enabled: form.latePenalty.enabled,
                ...(form.latePenalty.enabled && {
                    lateDeductionPerHour: Number(form.latePenalty.lateDeductionPerHour),
                    absentDeductionPerDay: Number(form.latePenalty.absentDeductionPerDay),
                }),
            },
            overtime: {
                enabled: form.overtime.enabled,
                ...(form.overtime.enabled && { ratePerHour: Number(form.overtime.ratePerHour) }),
            },
        };
        try {
            if (editing) await updateMutation.mutateAsync({ id: editing._id, data: payload });
            else await createMutation.mutateAsync(payload);
            setIsOpen(false);
        } catch (error) {
            if (!error.response) toast.error(error.message || 'Unable to save attendance policy');
        }
    };

    const columns = [
        { key: 'name', label: 'Policy', render: (row) => <span className="font-medium">{row.name}</span> },
        { key: 'branch', label: 'Branch', render: (row) => row.branchId?.name || '—' },
        { key: 'employees', label: 'Employees', render: (row) => row.employees?.length || 0 },
        { key: 'hours', label: 'Working hours', render: (row) => `${row.startTime}–${row.endTime} · ${row.hoursPerDay} hrs/day` },
        { key: 'default', label: 'Default', render: (row) => row.isDefault ? <Badge variant="success">Default</Badge> : '—' },
        {
            key: 'actions', label: 'Actions', width: '100px', render: (row) => (
                <div className="flex gap-1">
                    <button type="button" onClick={() => openEdit(row)} className="rounded p-1.5 hover:bg-gray-100" title="Edit policy">
                        <Edit size={16} />
                    </button>
                    <button type="button" onClick={() => setDeleting(row)} className="rounded p-1.5 text-red-600 hover:bg-red-50" title="Delete policy">
                        <Trash2 size={16} />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div>
            <PageHeader
                title="Attendance Policies"
                description="Define employee work schedules, thresholds, and attendance pay rules"
                actions={
                    <div className="flex gap-2">
                        <Link to="/policy-management"><Button variant="outline"><ArrowLeft size={16} className="mr-1.5" />Policies</Button></Link>
                        <Button variant="primary" onClick={openNew}><Plus size={16} className="mr-1.5" />Create New Attendance Policy</Button>
                    </div>
                }
            />
            <Card>
                {isLoading ? <div className="py-16 text-center text-gray-500">Loading policies...</div>
                    : policies.length === 0 ? <EmptyState icon={Clock3} title="No attendance policies" description="Create an attendance policy to define work schedules and rules" action={<Button variant="primary" onClick={openNew}>Create New Attendance Policy</Button>} />
                        : <Table columns={columns} data={policies} />}
            </Card>

            <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title={editing ? 'Edit Attendance Policy' : 'Create Attendance Policy'} size="xl">
                <div className="max-h-[70vh] space-y-6 overflow-y-auto p-6">
                    <section className="space-y-4">
                        <h3 className="text-sm font-semibold text-gray-900">Policy details</h3>
                        <div className="grid gap-4 md:grid-cols-2">
                            <Input label="Policy name" required value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
                            <Select
                                label="Branch"
                                required
                                placeholder="Select branch"
                                options={warehouses.map((warehouse) => ({ value: warehouse._id, label: `${warehouse.name}${warehouse.type ? ` (${warehouse.type})` : ''}` }))}
                                value={form.branchId}
                                onChange={(event) => setForm((current) => ({ ...current, branchId: event.target.value }))}
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">Applying employees <span className="text-red-500">*</span></label>
                            <div className="rounded-lg border border-gray-300">
                                <div className="flex items-center gap-2 border-b px-3">
                                    <Search size={16} className="text-gray-400" />
                                    <input
                                        type="search"
                                        aria-label="Search employees"
                                        placeholder="Search employees by name or employee code"
                                        value={employeeSearch}
                                        onChange={(event) => setEmployeeSearch(event.target.value)}
                                        className="w-full py-2.5 text-sm outline-none"
                                    />
                                </div>
                                <div className="max-h-40 overflow-y-auto p-2">
                                    {matchingEmployees.length === 0
                                        ? <p className="px-2 py-3 text-sm text-gray-500">No employees found.</p>
                                        : matchingEmployees.map((employee) => (
                                            <label key={employee._id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm hover:bg-gray-50">
                                                <input type="checkbox" checked={form.employees.includes(employee._id)} onChange={() => toggleEmployee(employee._id)} />
                                                <span>{employeeName(employee)} <span className="text-xs text-gray-500">{employee.employeeCode ? `· ${employee.employeeCode}` : ''}</span></span>
                                            </label>
                                        ))}
                                </div>
                            </div>
                            <p className="mt-1 text-xs text-gray-500">{form.employees.length} employee{form.employees.length === 1 ? '' : 's'} selected</p>
                        </div>
                        <label className="flex items-center gap-2 text-sm text-gray-700">
                            <input type="checkbox" checked={form.isDefault} onChange={(event) => setForm((current) => ({ ...current, isDefault: event.target.checked }))} />
                            Set as default attendance policy
                        </label>
                    </section>

                    <section className="space-y-4 border-t pt-5">
                        <h3 className="text-sm font-semibold text-gray-900">Work schedule</h3>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Input label="Start time" required type="time" value={form.startTime} onChange={(event) => setForm((current) => ({ ...current, startTime: event.target.value }))} />
                            <Input label="End time" required type="time" value={form.endTime} onChange={(event) => setForm((current) => ({ ...current, endTime: event.target.value }))} />
                            <Input label="Hours / day" required type="number" min="0.01" step="0.25" value={form.hoursPerDay} onChange={(event) => setForm((current) => ({ ...current, hoursPerDay: event.target.value }))} />
                            <Input label="Days / week" required type="number" min="1" max="7" value={form.daysPerWeek} onChange={(event) => setForm((current) => ({ ...current, daysPerWeek: event.target.value }))} />
                        </div>
                        <div>
                            <p className="mb-2 text-sm font-medium text-gray-700">Working days <span className="text-red-500">*</span></p>
                            <div className="flex flex-wrap gap-x-5 gap-y-2">
                                {weekDays.map((day) => (
                                    <label key={day} className="flex items-center gap-2 text-sm text-gray-700">
                                        <input type="checkbox" checked={form.workDays.includes(day)} onChange={() => toggleWorkDay(day)} />
                                        {day}
                                    </label>
                                ))}
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4 border-t pt-5">
                        <h3 className="text-sm font-semibold text-gray-900">Rules and thresholds</h3>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Input label="Late grace (minutes)" required type="number" min="0" value={form.lateGraceMinutes} onChange={(event) => setForm((current) => ({ ...current, lateGraceMinutes: event.target.value }))} />
                            <Input label="Half day below (hours)" required type="number" min="0" step="0.25" value={form.halfDayBelowHours} onChange={(event) => setForm((current) => ({ ...current, halfDayBelowHours: event.target.value }))} />
                            <Input label="Short leaves / month" required type="number" min="0" value={form.shortLeavesPerMonth} onChange={(event) => setForm((current) => ({ ...current, shortLeavesPerMonth: event.target.value }))} />
                            <Input label="Short leave duration (hours)" required type="number" min="0" step="0.25" value={form.shortLeaveDurationHours} onChange={(event) => setForm((current) => ({ ...current, shortLeaveDurationHours: event.target.value }))} />
                        </div>
                    </section>

                    <section className="space-y-4 border-t pt-5">
                        <h3 className="text-sm font-semibold text-gray-900">Late penalty deduction</h3>
                        <label className="flex items-center gap-2 text-sm text-gray-700">
                            <input type="checkbox" checked={form.latePenalty.enabled} onChange={(event) => setForm((current) => ({ ...current, latePenalty: { ...current.latePenalty, enabled: event.target.checked } }))} />
                            Enable late penalty deduction
                        </label>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input label="Late deduction (LKR / hour)" required={form.latePenalty.enabled} disabled={!form.latePenalty.enabled} type="number" min="0" step="0.01" value={form.latePenalty.lateDeductionPerHour} onChange={(event) => setForm((current) => ({ ...current, latePenalty: { ...current.latePenalty, lateDeductionPerHour: event.target.value } }))} />
                            <Input label="Absent deduction (LKR / day)" required={form.latePenalty.enabled} disabled={!form.latePenalty.enabled} type="number" min="0" step="0.01" value={form.latePenalty.absentDeductionPerDay} onChange={(event) => setForm((current) => ({ ...current, latePenalty: { ...current.latePenalty, absentDeductionPerDay: event.target.value } }))} />
                        </div>
                    </section>

                    <section className="space-y-4 border-t pt-5">
                        <h3 className="text-sm font-semibold text-gray-900">Overtime addition</h3>
                        <label className="flex items-center gap-2 text-sm text-gray-700">
                            <input type="checkbox" checked={form.overtime.enabled} onChange={(event) => setForm((current) => ({ ...current, overtime: { ...current.overtime, enabled: event.target.checked } }))} />
                            Enable overtime addition
                        </label>
                        <div className="max-w-sm">
                            <Input label="Rate per hour (LKR / hour)" required={form.overtime.enabled} disabled={!form.overtime.enabled} type="number" min="0" step="0.01" value={form.overtime.ratePerHour} onChange={(event) => setForm((current) => ({ ...current, overtime: { ...current.overtime, ratePerHour: event.target.value } }))} />
                        </div>
                    </section>
                </div>
                <div className="flex justify-end gap-2 border-t bg-gray-50 px-6 py-4">
                    <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
                    <Button variant="primary" onClick={submit} loading={createMutation.isPending || updateMutation.isPending}>
                        {editing ? 'Save Changes' : 'Create Policy'}
                    </Button>
                </div>
            </Modal>

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={async () => {
                    try {
                        await deleteMutation.mutateAsync(deleting._id);
                        setDeleting(null);
                    } catch (error) {
                        if (!error.response) toast.error(error.message || 'Unable to delete attendance policy');
                    }
                }}
                title="Delete Attendance Policy"
                message={`Delete "${deleting?.name}"?`}
                variant="danger"
                loading={deleteMutation.isPending}
            />
        </div>
    );
}
