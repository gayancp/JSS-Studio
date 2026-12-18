import { useState } from 'react';
import { Ban, CheckCircle, FileText, Plane, Plus, X, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import HrManagementNav from '../components/hr/HrManagementNav';
import { useCreateLeave, useEmployees, useLeaves, useLeaveActions } from '../features/hr/useHr';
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
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [selectedLeave, setSelectedLeave] = useState(null);
    const [actionModal, setActionModal] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    const [form, setForm] = useState({
        employeeId: '', leaveType: 'annual', fromDate: '', toDate: '',
        isHalfDay: false, durationHours: '', attachmentUrl: '', reason: '',
    });

    const { data } = useLeaves(filters);
    const { data: empData } = useEmployees({ status: 'active', limit: 500 });
    const createM = useCreateLeave();
    const actions = useLeaveActions();

    const leaves = data?.data || [];
    const employeeOptions = (empData?.data || []).filter((employee) => (
        canApprove || String(employee.userId || '') === String(user?._id || '')
    ));
    const empOptions = employeeOptions.map((employee) => ({
        value: employee._id,
        label: `${employee.firstName} ${employee.lastName} (${employee.employeeCode})`,
    }));

    const computeDays = () => {
        if (!form.fromDate || !form.toDate) return 0;
        if (form.leaveType === 'short_leave') return Number(form.durationHours) || 0;
        if (form.isHalfDay) return 0.5;
        const from = new Date(form.fromDate); const to = new Date(form.toDate);
        return Math.floor((to - from) / (1000 * 60 * 60 * 24)) + 1;
    };

    const submitLeave = async () => {
        if (!form.employeeId || !form.fromDate || !form.toDate || !form.reason) {
            toast.error('Select an employee, leave dates, and a reason');
            return;
        }
        if (form.toDate < form.fromDate) {
            toast.error('The end date must be on or after the start date');
            return;
        }
        if (form.leaveType === 'short_leave' && Number(form.durationHours) <= 0) {
            toast.error('Enter a short-leave duration greater than zero');
            return;
        }
        createM.mutate({
            ...form,
            durationHours: form.leaveType === 'short_leave' ? Number(form.durationHours) : undefined,
        }, {
            onSuccess: () => {
                setIsFormOpen(false);
                setForm({
                    employeeId: '', leaveType: 'annual', fromDate: '', toDate: '',
                    isHalfDay: false, durationHours: '', attachmentUrl: '', reason: '',
                });
            },
        });
    };

    const handleAction = () => {
        if (!actionModal) return;
        const { type, leave } = actionModal;
        const onSuccess = () => {
            setActionModal(null);
            setRejectReason('');
            setSelectedLeave(null);
        };
        if (type === 'approve') actions.approve.mutate(leave._id, { onSuccess });
        else if (type === 'reject') {
            if (!rejectReason.trim()) {
                toast.error('Enter a reason for rejecting this request');
                return;
            }
            actions.reject.mutate({ id: leave._id, reason: rejectReason.trim() }, { onSuccess });
        }
        else if (type === 'cancel') actions.cancel.mutate(leave._id, { onSuccess });
    };

    const canCancelSelected = canApprove
        || String(selectedLeave?.employeeId?.userId || '') === String(user?._id || '');

    return (
        <div>
            <PageHeader
                title="Leave Management"
                description="Review applications, track decisions, and submit leave requests"
                actions={<Button variant="primary" disabled={!employeeOptions.length} onClick={() => setIsFormOpen(true)}>
                    <Plus size={16} className="mr-1.5" />New Leave Request
                </Button>}
            />
            <HrManagementNav />
            {!canApprove && !employeeOptions.length && (
                <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    Your account is not linked to an employee profile, so you cannot submit a leave request yet.
                </p>
            )}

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

            <Modal isOpen={!!selectedLeave} onClose={() => setSelectedLeave(null)} title="Leave request details" size="md">
                {selectedLeave && (
                    <>
                        <div className="space-y-4 p-6">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <h3 className="font-semibold text-gray-900">
                                        {fullName(selectedLeave.employeeId, selectedLeave.employeeName)}
                                    </h3>
                                    <p className="mt-1 text-xs text-gray-500">
                                        {selectedLeave.employeeCode || selectedLeave.employeeId?.employeeCode || '—'}
                                        {selectedLeave.leaveNumber ? ` · ${selectedLeave.leaveNumber}` : ''}
                                    </p>
                                </div>
                                <Badge variant={statusVariant[selectedLeave.status]}>{selectedLeave.status}</Badge>
                            </div>
                            <dl className="grid grid-cols-2 gap-4 rounded-xl bg-gray-50 p-4 text-sm">
                                <div>
                                    <dt className="text-gray-500">Leave type</dt>
                                    <dd className="mt-1 font-medium capitalize">{selectedLeave.leaveType?.replace(/_/g, ' ')}</dd>
                                </div>
                                <div>
                                    <dt className="text-gray-500">Duration</dt>
                                    <dd className="mt-1 font-medium">
                                        {selectedLeave.leaveType === 'short_leave'
                                            ? `${selectedLeave.durationHours || 0} hour(s)`
                                            : `${selectedLeave.numberOfDays || 0} day(s)`}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-gray-500">From</dt>
                                    <dd className="mt-1 font-medium">{formatDate(selectedLeave.fromDate)}</dd>
                                </div>
                                <div>
                                    <dt className="text-gray-500">To</dt>
                                    <dd className="mt-1 font-medium">{formatDate(selectedLeave.toDate)}</dd>
                                </div>
                            </dl>
                            <div>
                                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Reason</p>
                                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{selectedLeave.reason || '—'}</p>
                            </div>
                            {selectedLeave.attachmentUrl && (
                                <a href={selectedLeave.attachmentUrl} target="_blank" rel="noreferrer"
                                    className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-900">
                                    <FileText size={16} /> View supporting document
                                </a>
                            )}
                            {selectedLeave.leavePolicy && (
                                <p className="border-t pt-3 text-xs text-gray-500">
                                    Applied policy: <span className="font-medium text-gray-700">{selectedLeave.leavePolicy.name}</span>
                                </p>
                            )}
                        </div>
                        <div className="flex flex-wrap justify-end gap-2 border-t bg-gray-50 px-6 py-4">
                            {canApprove && selectedLeave.status === 'pending' && (
                                <>
                                    <Button variant="outline" onClick={() => setActionModal({ type: 'reject', leave: selectedLeave })}>
                                        <XCircle size={16} className="mr-1.5" />Reject
                                    </Button>
                                    <Button variant="primary" onClick={() => setActionModal({ type: 'approve', leave: selectedLeave })}>
                                        <CheckCircle size={16} className="mr-1.5" />Approve
                                    </Button>
                                </>
                            )}
                            {canCancelSelected && ['pending', 'approved'].includes(selectedLeave.status) && (
                                <Button variant="outline" onClick={() => setActionModal({ type: 'cancel', leave: selectedLeave })}>
                                    <Ban size={16} className="mr-1.5" />Cancel request
                                </Button>
                            )}
                            <Button variant="outline" onClick={() => setSelectedLeave(null)}>
                                <X size={16} className="mr-1.5" />Close
                            </Button>
                        </div>
                    </>
                )}
            </Modal>

            <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} title="New Leave Request" size="md">
                <div className="p-6 space-y-4">
                    {!canApprove && !employeeOptions.length && (
                        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                            No employee profile is linked to your account. Ask an administrator to link your profile before submitting leave.
                        </p>
                    )}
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
            </Modal>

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
