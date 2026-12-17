import { useState } from 'react';
import { Edit, Plus, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import { useAuthStore } from '../store/authStore';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import HrManagementNav from '../components/hr/HrManagementNav';
import {
    useEmployees, useLeavePolicies, useCreateLeavePolicy, useUpdateLeavePolicy, useDeleteLeavePolicy,
} from '../features/hr/useHr';

const leaveTypes = [
    { value: 'annual', label: 'Annual' },
    { value: 'sick', label: 'Sick' },
    { value: 'casual', label: 'Casual' },
    { value: 'maternity', label: 'Maternity' },
    { value: 'paternity', label: 'Paternity' },
    { value: 'unpaid', label: 'Unpaid' },
    { value: 'compensatory', label: 'Compensatory' },
    { value: 'bereavement', label: 'Bereavement' },
];

const emptyForm = () => ({
    name: '',
    employees: [],
    entitlements: Object.fromEntries(leaveTypes.map(({ value }) => [value, { monthlyLimit: '', yearlyLimit: '' }])),
});

const idOf = (employee) => typeof employee === 'string' ? employee : employee?._id;
const nameOf = (employee) => employee?.displayName || `${employee?.firstName || ''} ${employee?.lastName || ''}`.trim();

export default function LeavePoliciesPage() {
    const { user } = useAuthStore();
    const canManagePolicies = ['admin', 'manager'].includes(user?.role);
    const { data: policyData, isLoading } = useLeavePolicies();
    const { data: employeeData } = useEmployees({ status: 'active', limit: 500 });
    const createPolicy = useCreateLeavePolicy();
    const updatePolicy = useUpdateLeavePolicy();
    const deletePolicy = useDeleteLeavePolicy();
    const [isOpen, setIsOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [search, setSearch] = useState('');
    const [form, setForm] = useState(emptyForm);

    const policies = policyData?.data || [];
    const assignedToOtherPolicy = new Set(
        policies.flatMap((policy) => policy._id === editing?._id ? [] : (policy.employees || []).map(idOf))
    );
    const availableEmployees = (employeeData?.data || []).filter((employee) => (
        !assignedToOtherPolicy.has(employee._id)
        || form.employees.includes(employee._id)
    ));
    const visibleEmployees = availableEmployees.filter((employee) => {
        const query = search.trim().toLowerCase();
        return !query || nameOf(employee).toLowerCase().includes(query)
            || employee.employeeCode?.toLowerCase().includes(query);
    });

    const openNew = () => {
        setEditing(null);
        setForm(emptyForm());
        setSearch('');
        setIsOpen(true);
    };

    const openEdit = (policy) => {
        const next = emptyForm();
        next.name = policy.name;
        next.employees = (policy.employees || []).map(idOf).filter(Boolean);
        (policy.entitlements || []).forEach((entitlement) => {
            next.entitlements[entitlement.leaveType] = {
                monthlyLimit: String(entitlement.monthlyLimit),
                yearlyLimit: String(entitlement.yearlyLimit),
            };
        });
        setEditing(policy);
        setForm(next);
        setSearch('');
        setIsOpen(true);
    };

    const toggleEmployee = (employeeId) => {
        setForm((current) => ({
            ...current,
            employees: current.employees.includes(employeeId)
                ? current.employees.filter((id) => id !== employeeId)
                : [...current.employees, employeeId],
        }));
    };

    const submit = () => {
        if (!form.name.trim() || !form.employees.length) {
            toast.error('Enter a policy name and assign at least one employee');
            return;
        }
        const entitlements = leaveTypes.map(({ value }) => {
            const limits = form.entitlements[value];
            return {
                leaveType: value,
                monthlyLimit: Number(limits.monthlyLimit),
                yearlyLimit: Number(limits.yearlyLimit),
            };
        });
        if (entitlements.some(({ monthlyLimit, yearlyLimit }) => (
            !Number.isFinite(monthlyLimit) || !Number.isFinite(yearlyLimit)
            || monthlyLimit < 0 || yearlyLimit < 0
        ))) {
            toast.error('Enter a valid monthly and yearly limit for every leave type');
            return;
        }
        const data = { name: form.name.trim(), employees: form.employees, entitlements };
        const onSuccess = () => setIsOpen(false);
        if (editing) updatePolicy.mutate({ id: editing._id, data }, { onSuccess });
        else createPolicy.mutate(data, { onSuccess });
    };

    const columns = [
        { key: 'name', label: 'Policy', render: (policy) => <span className="font-medium">{policy.name}</span> },
        { key: 'employees', label: 'Employees', render: (policy) => (policy.employees || []).length },
        {
            key: 'limits',
            label: 'Monthly / yearly limits',
            render: (policy) => (
                <div className="flex flex-wrap gap-1">
                    {(policy.entitlements || []).map((item) => (
                        <span key={item.leaveType} className="rounded bg-gray-100 px-2 py-1 text-xs capitalize">
                            {item.leaveType}: {item.monthlyLimit} / {item.yearlyLimit}
                        </span>
                    ))}
                </div>
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            width: '100px',
            render: (policy) => canManagePolicies ? (
                <div className="flex gap-1">
                    <button onClick={() => openEdit(policy)} className="rounded p-1.5 hover:bg-gray-100" title="Edit policy">
                        <Edit size={16} />
                    </button>
                    <button onClick={() => setDeleting(policy)} className="rounded p-1.5 text-red-600 hover:bg-red-50" title="Delete policy">
                        <Trash2 size={16} />
                    </button>
                </div>
            ) : '—',
        },
    ];

    return (
        <div>
            <PageHeader
                title="Leave Policies"
                description="Set monthly and yearly leave limits and assign them to employees"
                actions={canManagePolicies && <Button variant="primary" onClick={openNew}><Plus size={16} className="mr-1.5" />New Policy</Button>}
            />
            <HrManagementNav />
            <Card>
                {isLoading ? <p className="p-8 text-center text-gray-500">Loading leave policies...</p>
                    : policies.length ? <Table columns={columns} data={policies} />
                        : <EmptyState title="No leave policies" description="Create a policy and assign it to employees to enable leave requests." />}
            </Card>

            <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title={editing ? 'Edit Leave Policy' : 'New Leave Policy'} size="xl">
                <div className="space-y-6 p-6">
                    <Input label="Policy name" required value={form.name}
                        onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
                    <section>
                        <h3 className="mb-2 text-sm font-semibold">Employees</h3>
                        <div className="relative mb-2">
                            <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
                            <input value={search} onChange={(event) => setSearch(event.target.value)}
                                placeholder="Search employees" className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm" />
                        </div>
                        <div className="max-h-44 overflow-y-auto rounded-lg border border-gray-200 p-2">
                            {visibleEmployees.map((employee) => (
                                <label key={employee._id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-gray-50">
                                    <input type="checkbox" checked={form.employees.includes(employee._id)}
                                        onChange={() => toggleEmployee(employee._id)} />
                                    <span>{nameOf(employee)} <span className="text-gray-500">({employee.employeeCode})</span></span>
                                </label>
                            ))}
                            {!visibleEmployees.length && <p className="p-2 text-sm text-gray-500">No unassigned employees found.</p>}
                        </div>
                        <p className="mt-1 text-xs text-gray-500">{form.employees.length} employee(s) selected</p>
                    </section>
                    <section>
                        <h3 className="mb-2 text-sm font-semibold">Leave entitlements (days)</h3>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[420px] text-sm">
                                <thead><tr className="border-b text-left text-xs uppercase text-gray-500">
                                    <th className="py-2">Leave type</th><th className="py-2">Monthly limit</th><th className="py-2">Yearly limit</th>
                                </tr></thead>
                                <tbody className="divide-y">
                                    {leaveTypes.map(({ value, label }) => (
                                        <tr key={value}>
                                            <td className="py-2">{label}</td>
                                            {['monthlyLimit', 'yearlyLimit'].map((limit) => (
                                                <td key={limit} className="py-2">
                                                    <input type="number" min="0" step="0.5"
                                                        aria-label={`${label} ${limit}`}
                                                        value={form.entitlements[value][limit]}
                                                        onChange={(event) => setForm((current) => ({
                                                            ...current,
                                                            entitlements: {
                                                                ...current.entitlements,
                                                                [value]: { ...current.entitlements[value], [limit]: event.target.value },
                                                            },
                                                        }))}
                                                        className="w-32 rounded-lg border border-gray-300 px-3 py-2" />
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
                <div className="flex justify-end gap-2 border-t bg-gray-50 px-6 py-4">
                    <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
                    <Button variant="primary" onClick={submit} loading={createPolicy.isPending || updatePolicy.isPending}>
                        {editing ? 'Save Policy' : 'Create Policy'}
                    </Button>
                </div>
            </Modal>

            <ConfirmDialog isOpen={!!deleting} onClose={() => setDeleting(null)}
                onConfirm={async () => { await deletePolicy.mutateAsync(deleting._id); setDeleting(null); }}
                title="Delete Leave Policy" message={`Delete "${deleting?.name}"? Employees assigned to it will need a new policy before requesting leave.`}
                variant="danger" />
        </div>
    );
}
