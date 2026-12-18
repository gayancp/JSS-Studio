import { useState } from 'react';
import { Ban, CheckCircle, Clock3, FileText, Plane, X, XCircle } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import HrManagementNav from '../components/hr/HrManagementNav';
import { useLeaves, useLeaveActions } from '../features/hr/useHr';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    pending: 'warning', approved: 'success', rejected: 'danger', cancelled: 'default',
};

const formatDate = (date) => date
    ? new Date(date).toLocaleDateString('en-LK', { day: 'numeric', month: 'long', year: 'numeric' })
    : '—';

const fullName = (employee, fallback) => employee
    ? `${employee.firstName || ''} ${employee.lastName || ''}`.trim()
    : fallback || 'Employee';

export default function LeaveRequestsPage() {
    const { user } = useAuthStore();
    const canApprove = ['admin', 'manager'].includes(user?.role);
    const [filters, setFilters] = useState({ status: '', page: 1, limit: 20 });
    const [selectedLeave, setSelectedLeave] = useState(null);
    const [actionModal, setActionModal] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    const [form, setForm] = useState({
        employeeId: '', leaveType: 'annual', fromDate: '', toDate: '',
        isHalfDay: false, durationHours: '', attachmentUrl: '', reason: '',
    });

    const { data } = useLeaves(filters);
    const actions = useLeaveActions();

    const leaves = data?.data || [];
    const empOptions = (empData?.data || []).map((e) => ({ value: e._id, label: `${e.firstName} ${e.lastName} (${e.employeeCode})` }));

    const computeDays = () => {
        if (!form.fromDate || !form.toDate) return 0;
        if (form.leaveType === 'short_leave') return Number(form.durationHours) || 0;
        if (form.isHalfDay) return 0.5;
        const from = new Date(form.fromDate); const to = new Date(form.toDate);
        return Math.floor((to - from) / (1000 * 60 * 60 * 24)) + 1;
    };

    const submitLeave = async () => {
        if (!form.employeeId || !form.fromDate || !form.toDate || !form.reason) {
            toast.error('All fields required'); return;
        }
        try {
            await createM.mutateAsync(form);
            setIsFormOpen(false);
            setForm({
                employeeId: '', leaveType: 'annual', fromDate: '', toDate: '',
                isHalfDay: false, durationHours: '', attachmentUrl: '', reason: '',
            });
        } catch { }
    };

    const handleAction = async () => {
        const { type, leave } = actionModal;
        const onSuccess = () => {
            setActionModal(null);
            setRejectReason('');
            setSelectedLeave(null);
        };
        if (type === 'approve') actions.approve.mutate(leave._id, { onSuccess });
        else if (type === 'reject') actions.reject.mutate({ id: leave._id, reason: rejectReason }, { onSuccess });
        else if (type === 'cancel') actions.cancel.mutate(leave._id, { onSuccess });
    };

    const balance = selectedLeave?.balanceSummary;
    const employee = selectedLeave?.employeeId;

    return (
        <div>
            <PageHeader title="Leave Management" description="Review and manage employee leave applications" />
            <HrManagementNav />

            <Card>
                <div className="border-b p-4">
                    <div className="w-48">
                        <Select placeholder="All Statuses"
                            options={[
                                { value: 'pending', label: 'Pending' },
                                { value: 'approved', label: 'Approved' },
                                { value: 'rejected', label: 'Rejected' },
                                { value: 'cancelled', label: 'Cancelled' },
                            ]}
                            value={filters.status}
                            onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value, page: 1 }))} />
                    </div>
                </div>
                {!leaves.length
                    ? <EmptyState icon={Plane} title="No leave requests" description="Employee applications will appear here when submitted." />
                    : <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">
                        {leaves.map((leave) => {
                            const employeeName = fullName(leave.employeeId, leave.employeeName);
                            return (
                                <div key={leave._id} role="button" tabIndex={0}
                                    onClick={() => setSelectedLeave(leave)}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter' || event.key === ' ') {
                                            event.preventDefault();
                                            setSelectedLeave(leave);
                                        }
                                    }}
                                    className="cursor-pointer rounded-xl border border-gray-200 p-4 text-left transition hover:border-indigo-300 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h3 className="font-semibold text-gray-900">{employeeName}</h3>
                                            <p className="mt-0.5 text-xs text-gray-500">{leave.employeeCode || leave.employeeId?.employeeCode || '—'}</p>
                                        </div>
                                        <Badge variant={statusVariant[leave.status]}>{leave.status}</Badge>
                                    </div>
                                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                                        <div>
                                            <p className="text-xs text-gray-500">Job position</p>
                                            <p className="font-medium">{leave.employeeId?.designationId?.name || '—'}</p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-gray-500">Department</p>
                                            <p className="font-medium">{leave.employeeId?.departmentId?.name || '—'}</p>
                                        </div>
                                    </div>
                                    <div className="mt-3 border-t pt-3">
                                        <p className="text-xs text-gray-500">Leave dates</p>
                                        <p className="mt-1 text-sm font-medium">
                                            {formatDate(leave.fromDate)}{leave.fromDate !== leave.toDate ? ` – ${formatDate(leave.toDate)}` : ''}
                                        </p>
                                    </div>
                                    <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
                                        <span className="capitalize">{leave.leaveType?.replace(/_/g, ' ')} · {leave.numberOfDays} day(s)</span>
                                        <span>{leave.leaveNumber}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>}
                {!!leaves.length && (
                    <Pagination page={filters.page} totalPages={data?.totalPages || 1} total={data?.total || 0}
                        onPageChange={(page) => setFilters((current) => ({ ...current, page }))} />
                )}
            </Card>

            <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} title="New Leave Request" size="md">
                <div className="p-6 space-y-4">
                    <Select label="Employee" required placeholder="Select..."
                        options={empOptions} value={form.employeeId}
                        onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))} />
                    <div className="grid grid-cols-2 gap-4">
                        <Select label="Leave Type"
                            options={[
                                { value: 'annual', label: 'Annual' },
                                { value: 'sick', label: 'Sick' },
                                { value: 'half_day', label: 'Half Day' },
                                { value: 'short_leave', label: 'Short Leave (hours)' },
                                { value: 'casual', label: 'Casual' },
                                { value: 'maternity', label: 'Maternity' },
                                { value: 'paternity', label: 'Paternity' },
                                { value: 'unpaid', label: 'Unpaid' },
                                { value: 'bereavement', label: 'Bereavement' },
                            ]}
                            value={form.leaveType} onChange={(e) => setForm((f) => ({
                                ...f, leaveType: e.target.value,
                                isHalfDay: e.target.value === 'short_leave' ? false
                                    : e.target.value === 'half_day' ? true : f.isHalfDay,
                            }))} />
                        <div className="flex items-end pb-2">
                            <label className="flex items-center gap-2 text-sm">
                                <input type="checkbox" checked={form.isHalfDay && form.leaveType !== 'short_leave'}
                                    disabled={['short_leave', 'half_day'].includes(form.leaveType)}
                                    onChange={(e) => setForm((f) => ({ ...f, isHalfDay: e.target.checked }))} />
                                Half day
                            </label>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <Input label="From Date" required type="date" value={form.fromDate}
                            onChange={(e) => setForm((f) => ({ ...f, fromDate: e.target.value }))} />
                        <Input label="To Date" required type="date" value={form.toDate}
                            onChange={(e) => setForm((f) => ({ ...f, toDate: e.target.value }))} />
                    </div>
                    <p className="text-sm">
                        {form.leaveType === 'short_leave' ? 'Duration (hours)' : 'Total days'}:
                        {' '}<strong>{computeDays()}</strong>
                    </p>
                    {form.leaveType === 'short_leave' && (
                        <Input label="Short Leave Duration (hours)" required type="number" min="0.1" step="0.1"
                            value={form.durationHours}
                            onChange={(e) => setForm((f) => ({ ...f, durationHours: e.target.value }))} />
                    )}
                    <Textarea label="Reason" required rows={3} value={form.reason}
                        onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} />
                    <Input label="Supporting Document URL" type="url" placeholder="https://..."
                        value={form.attachmentUrl}
                        onChange={(e) => setForm((f) => ({ ...f, attachmentUrl: e.target.value }))} />
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => setIsFormOpen(false)}>Cancel</Button>
                    <Button variant="primary" onClick={submitLeave} loading={createM.isPending}>Submit</Button>
                </div>
            )}

            <Modal isOpen={!!actionModal} onClose={() => { setActionModal(null); setRejectReason(''); }}
                title={actionModal?.type === 'approve' ? 'Approve Leave' : actionModal?.type === 'reject' ? 'Reject Leave' : 'Cancel Leave'} size="md">
                <div className="space-y-4 p-6">
                    {actionModal?.type === 'reject' ? (
                        <Textarea label="Rejection Reason" required rows={3} value={rejectReason}
                            onChange={(event) => setRejectReason(event.target.value)} />
                    ) : (
                        <p>{actionModal?.type === 'approve'
                            ? `Approve ${actionModal?.leave?.numberOfDays} day(s) of ${actionModal?.leave?.leaveType} leave for ${actionModal?.leave?.employeeName}?`
                            : 'Cancel this leave request?'}</p>
                    )}
                </div>
                <div className="flex justify-end gap-2 border-t bg-gray-50 px-6 py-4">
                    <Button variant="outline" onClick={() => { setActionModal(null); setRejectReason(''); }}>Close</Button>
                    <Button variant={actionModal?.type === 'reject' ? 'danger' : 'primary'} onClick={handleAction}
                        loading={actions.approve.isPending || actions.reject.isPending || actions.cancel.isPending}>
                        Confirm
                    </Button>
                </div>
            </Modal>
        </div>
    );
}
