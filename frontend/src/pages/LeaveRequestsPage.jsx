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
    const { data } = useLeaves(filters);
    const actions = useLeaveActions();

    const leaves = data?.data || [];

    const handleAction = () => {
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

            {selectedLeave && (
                <div className="fixed inset-0 z-40 flex justify-end bg-gray-900/40" onClick={() => setSelectedLeave(null)}>
                    <aside className="h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl"
                        onClick={(event) => event.stopPropagation()} aria-label="Leave request details">
                        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-6 py-4">
                            <div>
                                <p className="text-xs font-medium uppercase tracking-wide text-indigo-600">Leave request</p>
                                <h2 className="mt-1 text-lg font-semibold">{selectedLeave.leaveNumber}</h2>
                            </div>
                            <button onClick={() => setSelectedLeave(null)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Close details">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="space-y-6 p-6">
                            <section>
                                <div className="flex items-center justify-between gap-3">
                                    <h3 className="text-xl font-semibold">{fullName(employee, selectedLeave.employeeName)}</h3>
                                    <Badge variant={statusVariant[selectedLeave.status]}>{selectedLeave.status}</Badge>
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                                    <div><p className="text-gray-500">Job position</p><p className="mt-1 font-medium">{employee?.designationId?.name || '—'}</p></div>
                                    <div><p className="text-gray-500">Department</p><p className="mt-1 font-medium">{employee?.departmentId?.name || '—'}</p></div>
                                    <div><p className="text-gray-500">Employee ID</p><p className="mt-1 font-medium">{employee?.employeeCode || selectedLeave.employeeCode || '—'}</p></div>
                                    <div><p className="text-gray-500">Applied policy</p><p className="mt-1 font-medium">{selectedLeave.leavePolicy?.name || 'No policy assigned'}</p></div>
                                </div>
                            </section>

                            <section className="rounded-xl border border-gray-200 p-4">
                                <div className="flex items-center gap-2 text-sm font-semibold"><Clock3 size={16} /> Leave dates</div>
                                <p className="mt-3 text-sm">{formatDate(selectedLeave.fromDate)}{selectedLeave.fromDate !== selectedLeave.toDate ? ` – ${formatDate(selectedLeave.toDate)}` : ''}</p>
                                <p className="mt-1 text-sm text-gray-500">{selectedLeave.numberOfDays} day(s) · {selectedLeave.leaveType?.replace(/_/g, ' ')}</p>
                            </section>

                            <section>
                                <h3 className="text-sm font-semibold">Leave allowance · {balance ? `${balance.month + 1}/${balance.year}` : 'Policy limits unavailable'}</h3>
                                {balance ? (
                                    <div className="mt-3 grid grid-cols-2 gap-3">
                                        <div className="rounded-xl bg-indigo-50 p-4">
                                            <p className="text-xs font-medium text-indigo-700">This month</p>
                                            <p className="mt-2 text-sm">Allowed <strong>{balance.monthlyAllowed}</strong> days</p>
                                            <p className="mt-1 text-sm">Used / reserved <strong>{balance.monthlyUsed}</strong></p>
                                            <p className="mt-1 text-sm">Remaining <strong>{balance.monthlyRemaining}</strong></p>
                                        </div>
                                        <div className="rounded-xl bg-emerald-50 p-4">
                                            <p className="text-xs font-medium text-emerald-700">This year</p>
                                            <p className="mt-2 text-sm">Allowed <strong>{balance.yearlyAllowed}</strong> days</p>
                                            <p className="mt-1 text-sm">Used / reserved <strong>{balance.yearlyUsed}</strong></p>
                                            <p className="mt-1 text-sm">Remaining <strong>{balance.yearlyRemaining}</strong></p>
                                        </div>
                                    </div>
                                ) : <p className="mt-2 text-sm text-amber-700">Assign this employee a leave policy with a matching leave type to calculate the allowance.</p>}
                            </section>

                            <section>
                                <h3 className="text-sm font-semibold">Description</h3>
                                <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{selectedLeave.reason || 'No description provided.'}</p>
                            </section>

                            <section>
                                <h3 className="text-sm font-semibold">Attached documents</h3>
                                {selectedLeave.attachmentUrl ? (
                                    <a href={selectedLeave.attachmentUrl} target="_blank" rel="noreferrer"
                                        className="mt-2 inline-flex items-center gap-2 text-sm text-indigo-600 hover:underline">
                                        <FileText size={16} /> View attached document
                                    </a>
                                ) : <p className="mt-2 text-sm text-gray-500">No documents attached.</p>}
                            </section>
                        </div>
                        <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-white px-6 py-4">
                            {selectedLeave.status === 'pending' && canApprove && (
                                <>
                                    <Button variant="danger" onClick={() => setActionModal({ type: 'reject', leave: selectedLeave })}>
                                        <XCircle size={16} className="mr-1.5" />Reject
                                    </Button>
                                    <Button variant="primary" onClick={() => setActionModal({ type: 'approve', leave: selectedLeave })}>
                                        <CheckCircle size={16} className="mr-1.5" />Approve
                                    </Button>
                                </>
                            )}
                            {['pending', 'approved'].includes(selectedLeave.status) && (
                                <Button variant="outline" onClick={() => setActionModal({ type: 'cancel', leave: selectedLeave })}>
                                    <Ban size={16} className="mr-1.5" />Cancel request
                                </Button>
                            )}
                        </div>
                    </aside>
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
