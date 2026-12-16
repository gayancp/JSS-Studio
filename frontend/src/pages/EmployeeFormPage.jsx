import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, Minus, Plus, Save } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import {
    useEmployee, useCreateEmployee, useUpdateEmployee,
    useDepartments, useCreateDepartment, useDesignations, useCreateDesignation,
    useDeleteDepartment, useDeleteDesignation, useShifts, useCreateShift,
    useDeleteShift, useSalaryStructures,
} from '../features/hr/useHr';

function ManageableSelect({ label, placeholder, options, value, onChange, onAdd, onDelete }) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef(null);
    const selectedOption = options.find((option) => option.value === value);

    useEffect(() => {
        const closeOnOutsideClick = (event) => {
            if (!containerRef.current?.contains(event.target)) setIsOpen(false);
        };
        document.addEventListener('pointerdown', closeOnOutsideClick);
        return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
    }, []);

    return (
        <div className="relative w-full" ref={containerRef}>
            <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
            <button type="button" aria-haspopup="listbox" aria-expanded={isOpen}
                onClick={() => setIsOpen((open) => !open)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-left flex items-center justify-between focus:outline-none focus:ring-2 focus:border-primary-500 focus:ring-primary-200">
                <span className={selectedOption ? 'text-gray-900' : 'text-gray-500'}>
                    {selectedOption?.label || placeholder}
                </span>
                <ChevronDown size={16} className="text-gray-500" />
            </button>
            {isOpen && (
                <div role="listbox" className="absolute z-20 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg">
                    <div className="max-h-56 overflow-y-auto py-1">
                        {options.length ? options.map((option) => (
                            <div key={option.value} className="flex items-center px-2 hover:bg-gray-50">
                                <button type="button" role="option" aria-selected={value === option.value}
                                    onClick={() => { onChange(option.value); setIsOpen(false); }}
                                    className="min-w-0 flex-1 truncate py-2 text-left text-sm text-gray-700">
                                    {option.label}
                                </button>
                                <button type="button" aria-label={`Delete ${option.label}`}
                                    title={`Delete ${option.label}`}
                                    onClick={() => onDelete(option)}
                                    className="ml-2 rounded p-1.5 text-red-600 hover:bg-red-50">
                                    <Minus size={16} />
                                </button>
                            </div>
                        )) : (
                            <p className="px-3 py-2 text-sm text-gray-500">No items yet</p>
                        )}
                    </div>
                    <button type="button" onClick={() => { setIsOpen(false); onAdd(); }}
                        className="flex w-full items-center border-t border-gray-200 px-3 py-2 text-left text-sm font-medium text-primary-700 hover:bg-primary-50">
                        <Plus size={15} className="mr-2" /> Add {label}
                    </button>
                </div>
            )}
        </div>
    );
}

const tabs = [
    { id: 'basic', label: 'Basic Info' },
    { id: 'contact', label: 'Contact' },
    { id: 'employment', label: 'Employment' },
    { id: 'statutory', label: 'Statutory & Bank' },
    { id: 'compensation', label: 'Compensation' },
];

export default function EmployeeFormPage() {
    const { id } = useParams();
    const isEdit = !!id;
    const navigate = useNavigate();
    const [tab, setTab] = useState('basic');

    const createMutation = useCreateEmployee();
    const updateMutation = useUpdateEmployee();
    const createDepartment = useCreateDepartment();
    const createDesignation = useCreateDesignation();
    const createShift = useCreateShift();
    const deleteDepartment = useDeleteDepartment();
    const deleteDesignation = useDeleteDesignation();
    const deleteShift = useDeleteShift();
    const { data: existingData } = useEmployee(id);
    const { data: deptsData } = useDepartments();
    const { data: designationsData } = useDesignations();
    const { data: shiftsData } = useShifts();
    const { data: structuresData } = useSalaryStructures({ isActive: 'true' });
    const [quickAddType, setQuickAddType] = useState(null);
    const [quickAddForm, setQuickAddForm] = useState({});
    const [deletingOption, setDeletingOption] = useState(null);

    const [form, setForm] = useState({
        firstName: '', lastName: '', gender: '', dateOfBirth: '', nationalIdNumber: '',
        maritalStatus: '', nationality: 'Sri Lankan', bloodGroup: '',
        email: '', phone: '', mobile: '',
        permanentAddress: { line1: '', city: '', postalCode: '' },
        currentAddress: { line1: '', city: '', postalCode: '' },
        emergencyContact: { name: '', relationship: '', phone: '' },
        departmentId: '', designationId: '', reportsToId: '',
        employmentType: 'permanent', dateOfJoining: '', probationEndDate: '',
        workLocation: '', workShift: '',
        epfNumber: '', etfNumber: '', taxRegistrationNumber: '',
        bankDetails: { bankName: '', branchName: '', accountNumber: '', accountName: '' },
        salaryStructureId: '', basicSalary: 0, commissionRate: 0,
        status: 'active',
        notes: '',
    });

    useEffect(() => {
        if (isEdit && existingData?.data) {
            const e = existingData.data;
            setForm({
                ...form,
                firstName: e.firstName || '', lastName: e.lastName || '',
                gender: e.gender || '', dateOfBirth: e.dateOfBirth ? e.dateOfBirth.slice(0, 10) : '',
                nationalIdNumber: e.nationalIdNumber || '',
                maritalStatus: e.maritalStatus || '', nationality: e.nationality || 'Sri Lankan',
                bloodGroup: e.bloodGroup || '',
                email: e.email || '', phone: e.phone || '', mobile: e.mobile || '',
                permanentAddress: e.permanentAddress || { line1: '', city: '', postalCode: '' },
                currentAddress: e.currentAddress || { line1: '', city: '', postalCode: '' },
                emergencyContact: e.emergencyContact || { name: '', relationship: '', phone: '' },
                departmentId: e.departmentId?._id || '', designationId: e.designationId?._id || '',
                reportsToId: e.reportsToId?._id || '',
                employmentType: e.employmentType || 'permanent',
                dateOfJoining: e.dateOfJoining ? e.dateOfJoining.slice(0, 10) : '',
                probationEndDate: e.probationEndDate ? e.probationEndDate.slice(0, 10) : '',
                workLocation: e.workLocation || '', workShift: e.workShift?._id || '',
                epfNumber: e.epfNumber || '', etfNumber: e.etfNumber || '',
                taxRegistrationNumber: e.taxRegistrationNumber || '',
                bankDetails: e.bankDetails || { bankName: '', branchName: '', accountNumber: '', accountName: '' },
                salaryStructureId: e.salaryStructureId?._id || '',
                basicSalary: e.basicSalary || 0,
                commissionRate: e.commissionRate || 0,
                status: e.status || 'active',
                notes: e.notes || '',
            });
        }
    }, [isEdit, existingData]);

    const update = (path, value) => {
        setForm((prev) => {
            const copy = { ...prev };
            const parts = path.split('.');
            if (parts.length === 1) copy[parts[0]] = value;
            else {
                copy[parts[0]] = { ...copy[parts[0]], [parts[1]]: value };
            }
            return copy;
        });
    };

    const submit = () => {
        if (!form.firstName || !form.lastName || !form.dateOfJoining) {
            toast.error('First name, last name and date of joining are required');
            setTab('basic');
            return;
        }
        const payload = {
            ...form,
            basicSalary: +form.basicSalary || 0,
            commissionRate: +form.commissionRate || 0,
            departmentId: form.departmentId || undefined,
            designationId: form.designationId || undefined,
            reportsToId: form.reportsToId || undefined,
            workShift: form.workShift || undefined,
            salaryStructureId: form.salaryStructureId || undefined,
            probationEndDate: form.employmentType === 'permanent'
                ? undefined
                : form.probationEndDate || undefined,
        };
        if (isEdit) {
            updateMutation.mutate({ id, data: payload }, {
                onSuccess: () => navigate(`/employees/${id}`),
            });
        } else {
            createMutation.mutate(payload, {
                onSuccess: (result) => navigate(`/employees/${result.data._id}`),
            });
        }
    };

    const openQuickAdd = (type) => {
        setQuickAddType(type);
        if (type === 'department') setQuickAddForm({ code: '', name: '' });
        if (type === 'designation') {
            setQuickAddForm({ code: '', name: '', departmentId: form.departmentId, level: 1 });
        }
        if (type === 'shift') {
            setQuickAddForm({
                name: '', code: '', startTime: '08:00', endTime: '17:00',
                breakMinutes: 60, graceMinutes: 15,
            });
        }
    };

    const saveQuickAdd = () => {
        if (quickAddType === 'department') {
            if (!quickAddForm.code || !quickAddForm.name) {
                toast.error('Department code and name are required');
                return;
            }
            createDepartment.mutate(quickAddForm, {
                onSuccess: (result) => {
                    update('departmentId', result.data._id);
                    setQuickAddType(null);
                },
            });
        } else if (quickAddType === 'designation') {
            if (!quickAddForm.code || !quickAddForm.name) {
                toast.error('Designation code and name are required');
                return;
            }
            createDesignation.mutate({
                ...quickAddForm,
                departmentId: quickAddForm.departmentId || undefined,
                level: +quickAddForm.level || 1,
            }, {
                onSuccess: (result) => {
                    update('designationId', result.data._id);
                    setQuickAddType(null);
                },
            });
        } else if (quickAddType === 'shift') {
            if (!quickAddForm.name || !quickAddForm.startTime || !quickAddForm.endTime) {
                toast.error('Shift name and times are required');
                return;
            }
            createShift.mutate({
                ...quickAddForm,
                breakMinutes: +quickAddForm.breakMinutes || 0,
                graceMinutes: +quickAddForm.graceMinutes || 0,
            }, {
                onSuccess: (result) => {
                    update('workShift', result.data._id);
                    setQuickAddType(null);
                },
            });
        }
    };

    const deptOptions = (deptsData?.data || []).map((d) => ({ value: d._id, label: d.name }));
    const designationOptions = (designationsData?.data || []).map((d) => ({ value: d._id, label: d.name }));
    const shiftOptions = (shiftsData?.data || []).map((s) => ({ value: s._id, label: s.name }));
    const structureOptions = (structuresData?.data || []).map((s) => ({ value: s._id, label: s.name }));
    const quickAddTitles = {
        department: 'Add Department',
        designation: 'Add Designation',
        shift: 'Add Shift',
    };
    const quickAddPending = createDepartment.isPending || createDesignation.isPending || createShift.isPending;
    const deletePending = deleteDepartment.isPending || deleteDesignation.isPending || deleteShift.isPending;

    const confirmDeleteOption = () => {
        if (!deletingOption) return;
        const { type, option } = deletingOption;
        const mutation = type === 'department'
            ? deleteDepartment
            : type === 'designation' ? deleteDesignation : deleteShift;
        const field = type === 'department' ? 'departmentId'
            : type === 'designation' ? 'designationId' : 'workShift';
        mutation.mutate(option.value, {
            onSuccess: () => {
                if (form[field] === option.value) update(field, '');
                setDeletingOption(null);
            },
        });
    };

    return (
        <div>
            <PageHeader
                title={isEdit ? 'Edit Employee' : 'New Employee'}
                actions={<Button variant="outline" onClick={() => navigate('/employees')}>
                    <ArrowLeft size={16} className="mr-1.5" /> Back
                </Button>} />

            <Card>
                <div className="border-b flex gap-1 px-4">
                    {tabs.map((t) => (
                        <button key={t.id} onClick={() => setTab(t.id)}
                            className={`px-4 py-3 text-sm font-medium border-b-2 ${tab === t.id ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-600 hover:text-gray-900'
                                }`}>
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="p-6 space-y-4">
                    {tab === 'basic' && (
                        <>
                            <div className="grid grid-cols-2 gap-4">
                                <Input label="First Name" required value={form.firstName} onChange={(e) => update('firstName', e.target.value)} />
                                <Input label="Last Name" required value={form.lastName} onChange={(e) => update('lastName', e.target.value)} />
                            </div>
                            <div className="grid grid-cols-3 gap-4">
                                <Select label="Gender" placeholder="Select..."
                                    options={[
                                        { value: 'male', label: 'Male' }, { value: 'female', label: 'Female' },
                                        { value: 'other', label: 'Other' }, { value: 'prefer_not_to_say', label: 'Prefer not to say' },
                                    ]}
                                    value={form.gender} onChange={(e) => update('gender', e.target.value)} />
                                <Input label="Date of Birth" type="date" value={form.dateOfBirth}
                                    onChange={(e) => update('dateOfBirth', e.target.value)} />
                                <Input label="NIC Number" value={form.nationalIdNumber}
                                    onChange={(e) => update('nationalIdNumber', e.target.value)} />
                            </div>
                            <div className="grid grid-cols-3 gap-4">
                                <Select label="Marital Status" placeholder="Select..."
                                    options={[
                                        { value: 'single', label: 'Single' }, { value: 'married', label: 'Married' },
                                        { value: 'divorced', label: 'Divorced' }, { value: 'widowed', label: 'Widowed' },
                                        { value: 'separated', label: 'Separated' },
                                    ]}
                                    value={form.maritalStatus} onChange={(e) => update('maritalStatus', e.target.value)} />
                                <Input label="Nationality" value={form.nationality} onChange={(e) => update('nationality', e.target.value)} />
                                <Input label="Blood Group" value={form.bloodGroup} onChange={(e) => update('bloodGroup', e.target.value)} />
                            </div>
                        </>
                    )}

                    {tab === 'contact' && (
                        <>
                            <div className="grid grid-cols-3 gap-4">
                                <Input label="Email" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} />
                                <Input label="Phone" value={form.phone} onChange={(e) => update('phone', e.target.value)} />
                                <Input label="Mobile" value={form.mobile} onChange={(e) => update('mobile', e.target.value)} />
                            </div>
                            <div>
                                <p className="text-sm font-semibold mb-2">Permanent Address</p>
                                <Input label="Line 1" value={form.permanentAddress.line1}
                                    onChange={(e) => update('permanentAddress.line1', e.target.value)} />
                                <div className="grid grid-cols-2 gap-4 mt-2">
                                    <Input label="City" value={form.permanentAddress.city}
                                        onChange={(e) => update('permanentAddress.city', e.target.value)} />
                                    <Input label="Postal Code" value={form.permanentAddress.postalCode}
                                        onChange={(e) => update('permanentAddress.postalCode', e.target.value)} />
                                </div>
                            </div>
                            <div>
                                <p className="text-sm font-semibold mb-2">Emergency Contact</p>
                                <div className="grid grid-cols-3 gap-4">
                                    <Input label="Name" value={form.emergencyContact.name}
                                        onChange={(e) => update('emergencyContact.name', e.target.value)} />
                                    <Input label="Relationship" value={form.emergencyContact.relationship}
                                        onChange={(e) => update('emergencyContact.relationship', e.target.value)} />
                                    <Input label="Phone" value={form.emergencyContact.phone}
                                        onChange={(e) => update('emergencyContact.phone', e.target.value)} />
                                </div>
                            </div>
                        </>
                    )}

                    {tab === 'employment' && (
                        <>
                            <div className="grid grid-cols-2 gap-4">
                                <ManageableSelect label="Department" placeholder="Select..."
                                    options={deptOptions} value={form.departmentId}
                                    onChange={(value) => update('departmentId', value)}
                                    onAdd={() => openQuickAdd('department')}
                                    onDelete={(option) => setDeletingOption({ type: 'department', option })} />
                                <ManageableSelect label="Designation" placeholder="Select..."
                                    options={designationOptions} value={form.designationId}
                                    onChange={(value) => update('designationId', value)}
                                    onAdd={() => openQuickAdd('designation')}
                                    onDelete={(option) => setDeletingOption({ type: 'designation', option })} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <Select label="Employment Type"
                                    options={[
                                        { value: 'permanent', label: 'Permanent' },
                                        { value: 'contract', label: 'Contract' },
                                        { value: 'probation', label: 'Probation' },
                                        { value: 'intern', label: 'Intern' },
                                        { value: 'part_time', label: 'Part-time' },
                                        { value: 'consultant', label: 'Consultant' },
                                    ]}
                                    value={form.employmentType} onChange={(e) => {
                                        update('employmentType', e.target.value);
                                        if (e.target.value === 'permanent') update('probationEndDate', '');
                                    }} />
                                <Input label="Date of Joining" required type="date" value={form.dateOfJoining}
                                    onChange={(e) => update('dateOfJoining', e.target.value)} />
                            </div>
                            <div className={`grid ${form.employmentType === 'permanent' ? 'grid-cols-2' : 'grid-cols-3'} gap-4`}>
                                {form.employmentType !== 'permanent' && (
                                    <Input label="Probation End Date" type="date" value={form.probationEndDate}
                                        onChange={(e) => update('probationEndDate', e.target.value)} />
                                )}
                                <Input label="Work Location" value={form.workLocation}
                                    onChange={(e) => update('workLocation', e.target.value)} />
                                <ManageableSelect label="Work Shift" placeholder="Select..."
                                    options={shiftOptions} value={form.workShift}
                                    onChange={(value) => update('workShift', value)}
                                    onAdd={() => openQuickAdd('shift')}
                                    onDelete={(option) => setDeletingOption({ type: 'shift', option })} />
                            </div>
                            <Select label="Status"
                                options={[
                                    { value: 'active', label: 'Active' },
                                    { value: 'probation', label: 'Probation' },
                                    { value: 'on_leave', label: 'On Leave' },
                                    { value: 'suspended', label: 'Suspended' },
                                    { value: 'terminated', label: 'Terminated' },
                                    { value: 'resigned', label: 'Resigned' },
                                    { value: 'retired', label: 'Retired' },
                                ]}
                                value={form.status} onChange={(e) => update('status', e.target.value)} />
                        </>
                    )}

                    {tab === 'statutory' && (
                        <>
                            <div className="grid grid-cols-3 gap-4">
                                <Input label="EPF Number" value={form.epfNumber} onChange={(e) => update('epfNumber', e.target.value)} />
                                <Input label="ETF Number" value={form.etfNumber} onChange={(e) => update('etfNumber', e.target.value)} />
                                <Input label="Tax Registration (TIN)" value={form.taxRegistrationNumber}
                                    onChange={(e) => update('taxRegistrationNumber', e.target.value)} />
                            </div>
                            <p className="text-sm font-semibold mt-4 mb-2">Bank Details (for salary disbursement)</p>
                            <div className="grid grid-cols-2 gap-4">
                                <Input label="Bank Name" value={form.bankDetails.bankName}
                                    onChange={(e) => update('bankDetails.bankName', e.target.value)} />
                                <Input label="Branch Name" value={form.bankDetails.branchName}
                                    onChange={(e) => update('bankDetails.branchName', e.target.value)} />
                                <Input label="Account Number" value={form.bankDetails.accountNumber}
                                    onChange={(e) => update('bankDetails.accountNumber', e.target.value)} />
                                <Input label="Account Name" value={form.bankDetails.accountName}
                                    onChange={(e) => update('bankDetails.accountName', e.target.value)} />
                            </div>
                        </>
                    )}

                    {tab === 'compensation' && (
                        <>
                            <Select label="Salary Structure" placeholder="None (use basic only)" options={structureOptions}
                                value={form.salaryStructureId} onChange={(e) => update('salaryStructureId', e.target.value)} />
                            <div className="grid grid-cols-2 gap-4">
                                <Input label="Basic Salary (LKR/month)" type="number" step="0.01" min="0"
                                    value={form.basicSalary} onChange={(e) => update('basicSalary', e.target.value)} />
                                <Input label="Sales Commission (%)" type="number" step="0.01" min="0" max="100"
                                    value={form.commissionRate} onChange={(e) => update('commissionRate', e.target.value)} />
                            </div>
                            <div className="bg-blue-50 border border-blue-200 rounded p-3 text-sm text-blue-900 mt-2">
                                <strong>Payroll tip:</strong> Allowances from the salary structure will be added on top of basic when payroll runs. EPF (8% employee + 12% employer) and ETF (3%) auto-calculate. APIT income tax applies if gross exceeds LKR 150,000/month.
                            </div>
                            <Textarea label="Notes" rows={3} value={form.notes} onChange={(e) => update('notes', e.target.value)} />
                        </>
                    )}
                </div>

                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => navigate('/employees')}>Cancel</Button>
                    <Button variant="primary" onClick={submit}
                        loading={createMutation.isPending || updateMutation.isPending}>
                        <Save size={16} className="mr-1.5" /> {isEdit ? 'Update' : 'Create Employee'}
                    </Button>
                </div>
            </Card>

            <Modal isOpen={!!quickAddType} onClose={() => setQuickAddType(null)}
                title={quickAddTitles[quickAddType]} size="md">
                <div className="p-6 space-y-4">
                    {quickAddType === 'department' && (
                        <div className="grid grid-cols-2 gap-4">
                            <Input label="Code" required value={quickAddForm.code || ''}
                                onChange={(e) => setQuickAddForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} />
                            <Input label="Name" required value={quickAddForm.name || ''}
                                onChange={(e) => setQuickAddForm((f) => ({ ...f, name: e.target.value }))} />
                        </div>
                    )}
                    {quickAddType === 'designation' && (
                        <>
                            <div className="grid grid-cols-2 gap-4">
                                <Input label="Code" required value={quickAddForm.code || ''}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} />
                                <Input label="Name" required value={quickAddForm.name || ''}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, name: e.target.value }))} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <Select label="Department" placeholder="None" options={deptOptions}
                                    value={quickAddForm.departmentId || ''}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, departmentId: e.target.value }))} />
                                <Input label="Level" type="number" min="1" max="10" value={quickAddForm.level || 1}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, level: e.target.value }))} />
                            </div>
                        </>
                    )}
                    {quickAddType === 'shift' && (
                        <>
                            <div className="grid grid-cols-2 gap-4">
                                <Input label="Name" required value={quickAddForm.name || ''}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, name: e.target.value }))} />
                                <Input label="Code" value={quickAddForm.code || ''}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <Input label="Start Time" required type="time" value={quickAddForm.startTime || ''}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, startTime: e.target.value }))} />
                                <Input label="End Time" required type="time" value={quickAddForm.endTime || ''}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, endTime: e.target.value }))} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <Input label="Break (minutes)" type="number" min="0" value={quickAddForm.breakMinutes ?? 60}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, breakMinutes: e.target.value }))} />
                                <Input label="Grace (minutes)" type="number" min="0" value={quickAddForm.graceMinutes ?? 15}
                                    onChange={(e) => setQuickAddForm((f) => ({ ...f, graceMinutes: e.target.value }))} />
                            </div>
                        </>
                    )}
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => setQuickAddType(null)}>Cancel</Button>
                    <Button variant="primary" onClick={saveQuickAdd} loading={quickAddPending}>Create</Button>
                </div>
            </Modal>

            <ConfirmDialog isOpen={!!deletingOption} onClose={() => setDeletingOption(null)}
                onConfirm={confirmDeleteOption} loading={deletePending}
                title={`Delete ${deletingOption?.type || 'item'}`}
                message={`Delete "${deletingOption?.option.label}"? This item will no longer be available for employees.`}
                confirmText="Delete" />
        </div>
    );
}