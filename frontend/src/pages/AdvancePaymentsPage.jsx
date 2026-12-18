import { useEffect, useRef, useState } from 'react';
import {
    ArrowDownLeft, Briefcase, Building2, Check, ChevronDown, CircleDollarSign, Landmark,
    Plus, Receipt, Search, ShieldCheck, UserRound, Wallet, X,
} from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Select from '../components/ui/Select';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import {
    useAdvancePayments, useCreateAdvancePayment, useRecordAdvanceRepayment, useEmployees,
} from '../features/hr/useHr';

const paymentMethods = [
    { value: 'bank_transfer', label: 'Bank transfer', icon: <Landmark size={17} />, description: 'Direct to employee account' },
    { value: 'cash', label: 'Cash', icon: <Wallet size={17} />, description: 'Cash disbursement' },
    { value: 'cheque', label: 'Cheque', icon: <Receipt size={17} />, description: 'Issue a cheque' },
];

const localDateInput = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const emptyAdvanceForm = () => ({
    employeeId: '',
    amount: '',
    issueDate: localDateInput(),
    monthlyInstallment: '',
    paymentMethod: 'bank_transfer',
    bankAccountNumber: '',
    reference: '',
    notes: '',
});

const emptyRepaymentForm = () => ({
    amount: '',
    date: localDateInput(),
    paymentMethod: 'cash',
    reference: '',
    notes: '',
});

const paymentMethodLabel = (method) => paymentMethods.find(({ value }) => value === method)?.label || method;
const employeeName = (advance) => advance.employeeId
    ? `${advance.employeeId.firstName || ''} ${advance.employeeId.lastName || ''}`.trim()
    : advance.employeeName || 'Employee';

export default function AdvancePaymentsPage({ embedded = false }) {
    const [filters, setFilters] = useState({ search: '', status: '', page: 1, limit: 20 });
    const [isAdvanceOpen, setIsAdvanceOpen] = useState(false);
    const [advanceForm, setAdvanceForm] = useState(emptyAdvanceForm);
    const [employeeSearch, setEmployeeSearch] = useState('');
    const [isEmployeePickerOpen, setIsEmployeePickerOpen] = useState(false);
    const [selectedAdvance, setSelectedAdvance] = useState(null);
    const [repaymentTarget, setRepaymentTarget] = useState(null);
    const [repaymentForm, setRepaymentForm] = useState(emptyRepaymentForm);
    const employeePickerRef = useRef(null);

    const { data: advanceData, isLoading } = useAdvancePayments({
        search: filters.search || undefined,
        status: filters.status || undefined,
        page: filters.page,
        limit: filters.limit,
    });
    const { data: employeeData } = useEmployees({ status: 'active', limit: 500 });
    const createAdvance = useCreateAdvancePayment();
    const recordRepayment = useRecordAdvanceRepayment();

    const advances = advanceData?.data || [];
    const summary = advanceData?.summary || {};
    const employees = employeeData?.data || [];
    const selectedEmployee = employees.find((employee) => employee._id === advanceForm.employeeId);
    const employeeQuery = employeeSearch.trim().toLowerCase();
    const matchingEmployees = employees.filter((employee) => {
        const searchable = [
            employee.displayName,
            employee.firstName,
            employee.lastName,
            employee.employeeCode,
            employee.departmentId?.name,
            employee.designationId?.name,
        ].filter(Boolean).join(' ').toLowerCase();
        return !employeeQuery || searchable.includes(employeeQuery);
    }).slice(0, 8);

    const formatMoney = (amount) => new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(Number(amount) || 0);
    const formatDate = (date) => date
        ? new Date(date).toLocaleDateString('en-LK', { day: 'numeric', month: 'short', year: 'numeric' })
        : '—';

    useEffect(() => {
        if (!isEmployeePickerOpen) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!employeePickerRef.current?.contains(event.target)) {
                setIsEmployeePickerOpen(false);
                setEmployeeSearch('');
            }
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeOnOutsideClick);
    }, [isEmployeePickerOpen]);

    const openAdvanceForm = () => {
        setAdvanceForm(emptyAdvanceForm());
        setEmployeeSearch('');
        setIsEmployeePickerOpen(false);
        setIsAdvanceOpen(true);
    };

    const submitAdvance = () => {
        if (!advanceForm.employeeId || !advanceForm.amount || Number(advanceForm.amount) <= 0) {
            toast.error('Select an employee and enter an advance amount');
            return;
        }
        if (Number(advanceForm.monthlyInstallment) > Number(advanceForm.amount)) {
            toast.error('Planned monthly repayment cannot exceed the advance amount');
            return;
        }
        if (advanceForm.paymentMethod === 'bank_transfer' && !advanceForm.bankAccountNumber.trim()) {
            toast.error('Enter the recipient bank account number for a bank transfer');
            return;
        }
        const data = {
            ...advanceForm,
            amount: Number(advanceForm.amount),
            monthlyInstallment: Number(advanceForm.monthlyInstallment) || 0,
            bankAccountNumber: advanceForm.paymentMethod === 'bank_transfer'
                ? advanceForm.bankAccountNumber.trim()
                : undefined,
        };
        createAdvance.mutate(data, { onSuccess: () => setIsAdvanceOpen(false) });
    };

    const selectEmployee = (employee) => {
        setAdvanceForm((current) => ({
            ...current,
            employeeId: employee._id,
            bankAccountNumber: employee.bankDetails?.accountNumber || '',
        }));
        setEmployeeSearch('');
        setIsEmployeePickerOpen(false);
    };

    const handlePaymentMethodChange = (paymentMethod) => {
        setAdvanceForm((current) => ({
            ...current,
            paymentMethod,
            bankAccountNumber: paymentMethod === 'bank_transfer'
                ? current.bankAccountNumber || selectedEmployee?.bankDetails?.accountNumber || ''
                : '',
        }));
    };

    const openRepaymentForm = (advance) => {
        setRepaymentTarget(advance);
        setRepaymentForm({ ...emptyRepaymentForm(), amount: String(advance.outstandingBalance) });
    };

    const submitRepayment = () => {
        if (!repaymentForm.amount || Number(repaymentForm.amount) <= 0) {
            toast.error('Enter a repayment amount greater than zero');
            return;
        }
        recordRepayment.mutate({
            id: repaymentTarget._id,
            data: { ...repaymentForm, amount: Number(repaymentForm.amount) },
        }, {
            onSuccess: (response) => {
                setSelectedAdvance(response.data);
                setRepaymentTarget(null);
            },
        });
    };

    const columns = [
        {
            key: 'advanceNumber',
            label: 'Advance',
            render: (advance) => (
                <div>
                    <p className="font-mono text-xs font-semibold">{advance.advanceNumber}</p>
                    <p className="mt-1 text-xs text-gray-500">{formatDate(advance.issueDate)}</p>
                </div>
            ),
        },
        {
            key: 'employee',
            label: 'Employee',
            render: (advance) => (
                <div>
                    <p className="font-medium">{employeeName(advance)}</p>
                    <p className="text-xs text-gray-500">{advance.employeeCode}</p>
                </div>
            ),
        },
        { key: 'amount', label: 'Issued', render: (advance) => formatMoney(advance.amount) },
        { key: 'repaid', label: 'Repaid', render: (advance) => formatMoney(advance.repaidAmount) },
        {
            key: 'outstanding',
            label: 'Outstanding',
            render: (advance) => (
                <div className="min-w-32">
                    <p className="font-semibold text-gray-900">{formatMoney(advance.outstandingBalance)}</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
                        <div className="h-full rounded-full bg-indigo-500"
                            style={{ width: `${advance.amount ? Math.min(100, (advance.repaidAmount / advance.amount) * 100) : 0}%` }} />
                    </div>
                </div>
            ),
        },
        { key: 'status', label: 'Status', render: (advance) => <Badge variant={advance.status === 'settled' ? 'success' : 'warning'}>{advance.status}</Badge> },
        {
            key: 'actions',
            label: 'Actions',
            width: '150px',
            render: (advance) => (
                <div className="flex items-center gap-1">
                    {advance.status === 'active' && (
                        <button onClick={(event) => { event.stopPropagation(); openRepaymentForm(advance); }}
                            className="rounded-lg px-2 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50">
                            Record repayment
                        </button>
                    )}
                </div>
            ),
        },
    ];

    return (
        <div>
            {embedded
                ? <div className="mb-4 flex justify-end">
                    <Button variant="primary" onClick={openAdvanceForm}><Plus size={16} className="mr-1.5" />New Advance Payment</Button>
                </div>
                : <PageHeader
                    title="Advance Payments"
                    description="Issue and track employee advances, repayments, and outstanding balances"
                    actions={<Button variant="primary" onClick={openAdvanceForm}><Plus size={16} className="mr-1.5" />New Advance Payment</Button>}
                />}

            <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Card className="flex items-center gap-4 p-5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Wallet size={21} /></span>
                    <div><p className="text-sm text-gray-500">Outstanding balance</p><p className="mt-1 text-xl font-bold">{formatMoney(summary.outstandingBalance)}</p></div>
                </Card>
                <Card className="flex items-center gap-4 p-5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><CircleDollarSign size={21} /></span>
                    <div><p className="text-sm text-gray-500">Total issued</p><p className="mt-1 text-xl font-bold">{formatMoney(summary.totalAdvanced)}</p></div>
                </Card>
                <Card className="flex items-center gap-4 p-5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><ArrowDownLeft size={21} /></span>
                    <div><p className="text-sm text-gray-500">Total repaid</p><p className="mt-1 text-xl font-bold">{formatMoney(summary.totalRepaid)}</p></div>
                </Card>
                <Card className="flex items-center gap-4 p-5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><Receipt size={21} /></span>
                    <div><p className="text-sm text-gray-500">Active advances</p><p className="mt-1 text-xl font-bold">{summary.activeCount || 0}</p></div>
                </Card>
            </div>

            <Card>
                <div className="flex flex-col gap-3 border-b p-4 sm:flex-row">
                    <div className="relative flex-1">
                        <Search size={16} className="absolute left-3 top-3 text-gray-400" />
                        <input value={filters.search} onChange={(event) => setFilters((current) => ({
                            ...current, search: event.target.value, page: 1,
                        }))}
                        placeholder="Search employee or advance number"
                        className="w-full rounded-lg border border-gray-300 py-2.5 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100" />
                    </div>
                    <div className="w-full sm:w-48">
                        <Select placeholder="All advances"
                            options={[{ value: 'active', label: 'Active' }, { value: 'settled', label: 'Settled' }]}
                            value={filters.status}
                            onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value, page: 1 }))} />
                    </div>
                </div>
                {isLoading ? <p className="p-12 text-center text-sm text-gray-500">Loading advances...</p>
                    : advances.length ? (
                        <Table columns={columns} data={advances} onRowClick={setSelectedAdvance} />
                    ) : (
                        <EmptyState icon={Wallet} title="No advance payments"
                            description="Create an employee advance to begin tracking repayments and balances."
                            action={<Button variant="primary" onClick={openAdvanceForm}><Plus size={16} className="mr-1.5" />New Advance Payment</Button>} />
                    )}
                {!!advances.length && (
                    <Pagination page={filters.page} totalPages={advanceData?.totalPages || 1} total={advanceData?.total || 0}
                        onPageChange={(page) => setFilters((current) => ({ ...current, page }))} />
                )}
            </Card>

            <Modal isOpen={isAdvanceOpen} onClose={() => setIsAdvanceOpen(false)} title="Create employee advance" size="xl">
                <div className="space-y-6 p-6">
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 p-5 text-white">
                        <div className="absolute -right-7 -top-8 h-32 w-32 rounded-full bg-white/10" />
                        <div className="relative flex items-start gap-4">
                            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                                <Wallet size={23} />
                            </span>
                            <div>
                                <p className="text-lg font-semibold">Issue an employee advance</p>
                                <p className="mt-1 max-w-xl text-sm text-indigo-100">
                                    Select the recipient, confirm the disbursement details, and start tracking the balance.
                                </p>
                            </div>
                        </div>
                    </div>

                    <section className="space-y-3">
                        <div>
                            <h3 className="text-sm font-semibold text-gray-900">01 · Select employee</h3>
                            <p className="mt-1 text-xs text-gray-500">Search by name, employee ID, position, or department.</p>
                        </div>
                        <div ref={employeePickerRef} className="relative">
                            <label htmlFor="advance-employee-search" className="mb-1.5 block text-sm font-medium text-gray-700">
                                Employee <span className="text-red-500">*</span>
                            </label>
                            <div className={`flex items-center gap-3 rounded-xl border bg-white px-3 py-2.5 transition ${
                                isEmployeePickerOpen ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-gray-300'
                            }`}>
                                <Search size={18} className="shrink-0 text-gray-400" />
                                <input
                                    id="advance-employee-search"
                                    role="combobox"
                                    aria-expanded={isEmployeePickerOpen}
                                    aria-controls="advance-employee-options"
                                    aria-autocomplete="list"
                                    autoComplete="off"
                                    value={isEmployeePickerOpen
                                        ? employeeSearch
                                        : selectedEmployee
                                            ? `${selectedEmployee.displayName || `${selectedEmployee.firstName} ${selectedEmployee.lastName}`} · ${selectedEmployee.employeeCode}`
                                            : employeeSearch}
                                    onFocus={() => setIsEmployeePickerOpen(true)}
                                    onChange={(event) => {
                                        setEmployeeSearch(event.target.value);
                                        setIsEmployeePickerOpen(true);
                                        if (advanceForm.employeeId) {
                                            setAdvanceForm((current) => ({ ...current, employeeId: '', bankAccountNumber: '' }));
                                        }
                                    }}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Escape') {
                                            setIsEmployeePickerOpen(false);
                                            setEmployeeSearch('');
                                        }
                                        if (event.key === 'Enter' && matchingEmployees.length === 1) {
                                            event.preventDefault();
                                            selectEmployee(matchingEmployees[0]);
                                        }
                                    }}
                                    placeholder="Start typing an employee name..."
                                    className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
                                />
                                {selectedEmployee && !isEmployeePickerOpen
                                    ? <button type="button" onClick={() => {
                                        setAdvanceForm((current) => ({ ...current, employeeId: '', bankAccountNumber: '' }));
                                        setEmployeeSearch('');
                                        setIsEmployeePickerOpen(true);
                                    }} className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Clear selected employee">
                                        <X size={16} />
                                    </button>
                                    : <ChevronDown size={17} className={`text-gray-400 transition ${isEmployeePickerOpen ? 'rotate-180' : ''}`} />}
                            </div>
                            {isEmployeePickerOpen && (
                                <div id="advance-employee-options" role="listbox"
                                    className="absolute z-30 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl shadow-gray-900/10">
                                    {matchingEmployees.map((employee) => (
                                        <button key={employee._id} type="button" role="option"
                                            aria-selected={advanceForm.employeeId === employee._id}
                                            onClick={() => selectEmployee(employee)}
                                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-indigo-50">
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
                                                {(employee.firstName?.[0] || 'E').toUpperCase()}{(employee.lastName?.[0] || '').toUpperCase()}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-medium text-gray-900">
                                                    {employee.displayName || `${employee.firstName} ${employee.lastName}`}
                                                </span>
                                                <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-gray-500">
                                                    <span>{employee.employeeCode}</span>
                                                    {employee.designationId?.name && <span>{employee.designationId.name}</span>}
                                                    {employee.departmentId?.name && <span>{employee.departmentId.name}</span>}
                                                </span>
                                            </span>
                                            {advanceForm.employeeId === employee._id && <Check size={17} className="text-indigo-600" />}
                                        </button>
                                    ))}
                                    {!matchingEmployees.length && (
                                        <p className="px-3 py-6 text-center text-sm text-gray-500">
                                            {employeeData ? 'No matching active employees.' : 'Loading employees...'}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                        {selectedEmployee && (
                            <div className="flex items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3">
                                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-indigo-700 shadow-sm">
                                    <UserRound size={18} />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-gray-900">
                                        {selectedEmployee.displayName || `${selectedEmployee.firstName} ${selectedEmployee.lastName}`}
                                    </p>
                                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-gray-600">
                                        <span className="inline-flex items-center gap-1"><Building2 size={12} />{selectedEmployee.departmentId?.name || 'No department'}</span>
                                        <span className="inline-flex items-center gap-1"><Briefcase size={12} />{selectedEmployee.designationId?.name || 'No position'}</span>
                                    </p>
                                </div>
                                {selectedEmployee.bankDetails?.accountNumber && (
                                    <span className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-xs text-gray-600">
                                        Account •••• {selectedEmployee.bankDetails.accountNumber.slice(-4)}
                                    </span>
                                )}
                            </div>
                        )}
                    </section>

                    <section className="space-y-3">
                        <div>
                            <h3 className="text-sm font-semibold text-gray-900">02 · Advance details</h3>
                            <p className="mt-1 text-xs text-gray-500">Set the amount, issue date, and an optional repayment target.</p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input label="Advance amount (LKR)" required type="number" min="0.01" step="0.01"
                                className="rounded-xl bg-gray-50 p-3"
                                value={advanceForm.amount}
                                onChange={(event) => setAdvanceForm((current) => ({ ...current, amount: event.target.value }))} />
                            <Input label="Issue date" required type="date" value={advanceForm.issueDate}
                                onChange={(event) => setAdvanceForm((current) => ({ ...current, issueDate: event.target.value }))} />
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div>
                            <h3 className="text-sm font-semibold text-gray-900">03 · Choose disbursement method</h3>
                            <p className="mt-1 text-xs text-gray-500">The recipient account field is required for bank transfers.</p>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                            {paymentMethods.map((method) => (
                                <button key={method.value} type="button" aria-pressed={advanceForm.paymentMethod === method.value}
                                    onClick={() => handlePaymentMethodChange(method.value)}
                                    className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                                        advanceForm.paymentMethod === method.value
                                            ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-100'
                                            : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                                    }`}>
                                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                        advanceForm.paymentMethod === method.value ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-600'
                                    }`}>{method.icon}</span>
                                    <span>
                                        <span className="block text-sm font-medium text-gray-900">{method.label}</span>
                                        <span className="mt-0.5 block text-xs text-gray-500">{method.description}</span>
                                    </span>
                                </button>
                            ))}
                        </div>
                        {advanceForm.paymentMethod === 'bank_transfer' && (
                            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                                <div className="mb-3 flex items-center gap-2 text-sm font-medium text-gray-800">
                                    <Landmark size={17} className="text-indigo-600" />
                                    Recipient bank details
                                </div>
                                <Input label="Bank account number" required type="text" inputMode="numeric"
                                    autoComplete="off" maxLength={100}
                                    placeholder="Enter the account receiving the advance"
                                    value={advanceForm.bankAccountNumber}
                                    onChange={(event) => setAdvanceForm((current) => ({
                                        ...current, bankAccountNumber: event.target.value,
                                    }))} />
                                <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500">
                                    <ShieldCheck size={13} /> Check the account details before recording the transfer.
                                </p>
                            </div>
                        )}
                    </section>

                    <section className="grid gap-4 sm:grid-cols-2">
                        <Input label="Planned monthly repayment (LKR)" type="number" min="0" step="0.01"
                            value={advanceForm.monthlyInstallment}
                            onChange={(event) => setAdvanceForm((current) => ({ ...current, monthlyInstallment: event.target.value }))} />
                        <Input label="Payment reference" placeholder="Transaction or cheque reference"
                            value={advanceForm.reference}
                            onChange={(event) => setAdvanceForm((current) => ({ ...current, reference: event.target.value }))} />
                    </section>
                    <Input label="Notes" placeholder="Optional context for this advance"
                        value={advanceForm.notes}
                        onChange={(event) => setAdvanceForm((current) => ({ ...current, notes: event.target.value }))} />

                    <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                        <ShieldCheck size={15} className="mt-0.5 shrink-0" />
                        <p>Planned installments are for tracking only. Record repayments when received; payroll is not automatically deducted.</p>
                    </div>
                </div>
                <div className="flex justify-end gap-2 border-t bg-gray-50 px-6 py-4">
                    <Button variant="outline" onClick={() => setIsAdvanceOpen(false)}>Cancel</Button>
                    <Button variant="primary" onClick={submitAdvance} loading={createAdvance.isPending}>Record Advance</Button>
                </div>
            </Modal>

            <Modal isOpen={!!repaymentTarget} onClose={() => setRepaymentTarget(null)} title="Record Repayment" size="md">
                <div className="space-y-4 p-6">
                    <div className="rounded-lg bg-gray-50 p-3 text-sm">
                        <p className="font-medium">{repaymentTarget?.advanceNumber} · {employeeName(repaymentTarget || {})}</p>
                        <p className="mt-1 text-gray-600">Outstanding: {formatMoney(repaymentTarget?.outstandingBalance)}</p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Input label="Repayment amount (LKR)" required type="number" min="0.01" step="0.01"
                            max={repaymentTarget?.outstandingBalance} value={repaymentForm.amount}
                            onChange={(event) => setRepaymentForm((current) => ({ ...current, amount: event.target.value }))} />
                        <Input label="Received date" required type="date" value={repaymentForm.date}
                            onChange={(event) => setRepaymentForm((current) => ({ ...current, date: event.target.value }))} />
                    </div>
                    <Select label="Payment method" required options={paymentMethods} value={repaymentForm.paymentMethod}
                        onChange={(event) => setRepaymentForm((current) => ({ ...current, paymentMethod: event.target.value }))} />
                    <Input label="Receipt / transaction reference" value={repaymentForm.reference}
                        onChange={(event) => setRepaymentForm((current) => ({ ...current, reference: event.target.value }))} />
                    <Input label="Notes" value={repaymentForm.notes}
                        onChange={(event) => setRepaymentForm((current) => ({ ...current, notes: event.target.value }))} />
                </div>
                <div className="flex justify-end gap-2 border-t bg-gray-50 px-6 py-4">
                    <Button variant="outline" onClick={() => setRepaymentTarget(null)}>Cancel</Button>
                    <Button variant="primary" onClick={submitRepayment} loading={recordRepayment.isPending}>Save Repayment</Button>
                </div>
            </Modal>

            {selectedAdvance && (
                <div className="fixed inset-0 z-40 flex justify-end bg-gray-900/40" onClick={() => setSelectedAdvance(null)}>
                    <aside className="h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl"
                        onClick={(event) => event.stopPropagation()} aria-label="Advance payment details">
                        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-6 py-4">
                            <div>
                                <p className="text-xs font-medium uppercase tracking-wide text-indigo-600">Advance payment</p>
                                <h2 className="mt-1 text-lg font-semibold">{selectedAdvance.advanceNumber}</h2>
                            </div>
                            <button onClick={() => setSelectedAdvance(null)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Close details">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="space-y-6 p-6">
                            <section>
                                <div className="flex items-center justify-between gap-3">
                                    <h3 className="text-xl font-semibold">{employeeName(selectedAdvance)}</h3>
                                    <Badge variant={selectedAdvance.status === 'settled' ? 'success' : 'warning'}>{selectedAdvance.status}</Badge>
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                                    <div><p className="text-gray-500">Employee ID</p><p className="mt-1 font-medium">{selectedAdvance.employeeId?.employeeCode || selectedAdvance.employeeCode}</p></div>
                                    <div><p className="text-gray-500">Department</p><p className="mt-1 font-medium">{selectedAdvance.employeeId?.departmentId?.name || '—'}</p></div>
                                    <div><p className="text-gray-500">Position</p><p className="mt-1 font-medium">{selectedAdvance.employeeId?.designationId?.name || '—'}</p></div>
                                    <div><p className="text-gray-500">Issue date</p><p className="mt-1 font-medium">{formatDate(selectedAdvance.issueDate)}</p></div>
                                </div>
                            </section>

                            <section className="grid grid-cols-2 gap-3">
                                <div className="rounded-xl bg-gray-50 p-4"><p className="text-xs text-gray-500">Original advance</p><p className="mt-2 text-lg font-semibold">{formatMoney(selectedAdvance.amount)}</p></div>
                                <div className="rounded-xl bg-amber-50 p-4"><p className="text-xs text-amber-700">Outstanding balance</p><p className="mt-2 text-lg font-semibold">{formatMoney(selectedAdvance.outstandingBalance)}</p></div>
                                <div className="rounded-xl bg-emerald-50 p-4"><p className="text-xs text-emerald-700">Repaid to date</p><p className="mt-2 text-lg font-semibold">{formatMoney(selectedAdvance.repaidAmount)}</p></div>
                                <div className="rounded-xl bg-indigo-50 p-4"><p className="text-xs text-indigo-700">Planned monthly installment</p><p className="mt-2 text-lg font-semibold">{formatMoney(selectedAdvance.monthlyInstallment)}</p></div>
                            </section>

                            <section className="space-y-2 text-sm">
                                <p><span className="text-gray-500">Disbursement method:</span> {paymentMethodLabel(selectedAdvance.paymentMethod)}</p>
                                {selectedAdvance.paymentMethod === 'bank_transfer' && selectedAdvance.bankAccountNumber && (
                                    <p><span className="text-gray-500">Recipient account:</span> •••• {selectedAdvance.bankAccountNumber.slice(-4)}</p>
                                )}
                                {selectedAdvance.reference && <p><span className="text-gray-500">Reference:</span> {selectedAdvance.reference}</p>}
                                {selectedAdvance.notes && <p className="whitespace-pre-wrap"><span className="text-gray-500">Notes:</span> {selectedAdvance.notes}</p>}
                            </section>

                            <section>
                                <div className="mb-3 flex items-center justify-between">
                                    <h3 className="text-sm font-semibold">Repayment history</h3>
                                    <span className="text-xs text-gray-500">{selectedAdvance.repayments?.length || 0} payment(s)</span>
                                </div>
                                {selectedAdvance.repayments?.length ? (
                                    <div className="space-y-2">
                                        {[...selectedAdvance.repayments].reverse().map((repayment) => (
                                            <div key={repayment._id} className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 p-3">
                                                <div>
                                                    <p className="font-medium">{formatMoney(repayment.amount)}</p>
                                                    <p className="mt-1 text-xs text-gray-500">{formatDate(repayment.date)} · {paymentMethodLabel(repayment.paymentMethod)}</p>
                                                    {(repayment.reference || repayment.notes) && (
                                                        <p className="mt-1 text-xs text-gray-500">{repayment.reference || repayment.notes}</p>
                                                    )}
                                                </div>
                                                <span className="text-right text-xs text-gray-500">
                                                    {repayment.recordedBy?.firstName
                                                        ? `By ${repayment.recordedBy.firstName} ${repayment.recordedBy.lastName || ''}`
                                                        : ''}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                ) : <p className="text-sm text-gray-500">No repayments have been recorded.</p>}
                            </section>
                        </div>
                        <div className="sticky bottom-0 flex justify-end border-t bg-white px-6 py-4">
                            {selectedAdvance.status === 'active' && (
                                <Button variant="primary" onClick={() => openRepaymentForm(selectedAdvance)}>
                                    <Plus size={16} className="mr-1.5" />Record repayment
                                </Button>
                            )}
                        </div>
                    </aside>
                </div>
            )}
        </div>
    );
}
