import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import AttendancePolicy from '../models/AttendancePolicy.js';
import LeavePolicy from '../models/LeavePolicy.js';
import Employee from '../models/Employee.js';
import Department from '../models/Department.js';
import { resolvePolicy } from '../services/policyCalculations.js';

const policyFields = {
    attendance: [
        'name', 'employeeId', 'departmentId', 'branch', 'workingHours', 'rules',
        'latePenalty', 'overtime', 'notes', 'isDefault', 'effectiveFrom', 'effectiveTo',
    ],
    leave: [
        'name', 'employmentType', 'departmentId', 'branch', 'durationMonths', 'employeeId',
        'isDefault', 'effectiveFrom', 'effectiveTo', 'quotas', 'globalSalaryDeduction',
        'encashment', 'notes',
    ],
};

const inputFields = (body, type) => Object.fromEntries(
    policyFields[type].filter((key) => Object.prototype.hasOwnProperty.call(body, key))
        .map((key) => [key, body[key]])
);
const badRequest = (message) => Object.assign(new Error(message), { status: 400 });
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const validateReferences = async (input) => {
    if (input.employeeId && (!mongoose.isValidObjectId(input.employeeId)
        || !await Employee.exists({ _id: input.employeeId, status: { $ne: 'terminated' } }))) {
        throw badRequest('Select an active employee');
    }
    if (input.departmentId && (!mongoose.isValidObjectId(input.departmentId)
        || !await Department.exists({ _id: input.departmentId, isActive: true }))) {
        throw badRequest('Select an active department');
    }
    if (input.branch && !await Employee.exists({ workLocation: input.branch, deletedAt: null })) {
        throw badRequest('Select a work location used by an employee');
    }
    if (input.effectiveFrom && input.effectiveTo
        && new Date(input.effectiveTo) < new Date(input.effectiveFrom)) {
        throw badRequest('Effective end date must be on or after the start date');
    }
};

const scopeEquals = (a, b) => String(a.employeeId || '') === String(b.employeeId || '')
    && String(a.departmentId || '') === String(b.departmentId || '')
    && String(a.employmentType || 'all') === String(b.employmentType || 'all')
    && (a.branch || '') === (b.branch || '');
const datesOverlap = (a, b) => {
    const aFrom = new Date(a.effectiveFrom).getTime();
    const aTo = a.effectiveTo ? new Date(a.effectiveTo).getTime() : Infinity;
    const bFrom = new Date(b.effectiveFrom).getTime();
    const bTo = b.effectiveTo ? new Date(b.effectiveTo).getTime() : Infinity;
    return aFrom <= bTo && bFrom <= aTo;
};

const hasDefaultConflict = async (Model, policy) => {
    if (!policy.isDefault) return false;
    const excludedIds = [policy._id, policy.supersedesPolicyId].filter(Boolean);
    const active = await Model.find({ _id: { $nin: excludedIds }, status: 'active', isDefault: true }).lean();
    return active.some((candidate) => scopeEquals(candidate, policy) && datesOverlap(candidate, policy));
};

const populate = (query) => query
    .populate('employeeId', 'firstName lastName fullName employeeCode email')
    .populate('departmentId', 'name code');

const list = (Model) => asyncHandler(async (req, res) => {
    if (req.query.employeeId) {
        if (!mongoose.isValidObjectId(req.query.employeeId)) {
            throw badRequest('Select a valid employee');
        }
        const employee = await Employee.findById(req.query.employeeId);
        if (!employee) { res.status(404); throw new Error('Employee not found'); }
        const policy = await resolvePolicy(Model, employee);
        const matchesSearch = !req.query.search
            || policy?.name.toLowerCase().includes(String(req.query.search).trim().toLowerCase());
        const data = policy && matchesSearch ? [policy] : [];
        res.json({ success: true, count: data.length, data });
        return;
    }

    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const search = String(req.query.search || '').trim().slice(0, 100);
    if (search) filter.name = { $regex: escapeRegex(search), $options: 'i' };
    const policies = await populate(Model.find(filter))
        .sort({ isDefault: -1, effectiveFrom: -1, updatedAt: -1 });
    res.json({ success: true, count: policies.length, data: policies });
});

const create = (Model, type) => asyncHandler(async (req, res) => {
    const input = inputFields(req.body, type);
    await validateReferences(input);
    const policy = await Model.create({
        ...input,
        status: 'pending_approval',
        createdBy: req.user._id,
        updatedBy: req.user._id,
    });
    res.status(201).json({ success: true, data: policy });
});

const update = (Model, type) => asyncHandler(async (req, res) => {
    const policy = await Model.findById(req.params.id).select('+history');
    if (!policy) { res.status(404); throw new Error('Policy not found'); }
    const input = inputFields(req.body, type);
    await validateReferences(input);

    if (policy.status === 'active') {
        if (!input.effectiveFrom || new Date(input.effectiveFrom) <= policy.effectiveFrom) {
            throw badRequest('Set a later effective date to create a new policy version');
        }
        const snapshot = policy.toObject();
        delete snapshot._id;
        delete snapshot.__v;
        delete snapshot.createdAt;
        delete snapshot.updatedAt;
        delete snapshot.createdBy;
        delete snapshot.updatedBy;
        const history = policy.history || [];
        const nextPolicy = await Model.create({
            ...snapshot,
            ...input,
            status: 'pending_approval',
            version: policy.version + 1,
            history: [...history, { version: policy.version, snapshot, savedAt: new Date(), savedBy: req.user._id }],
            supersedesPolicyId: policy._id,
            hrApprovedBy: null,
            hrApprovedAt: null,
            payrollApprovedBy: null,
            payrollApprovedAt: null,
            createdBy: req.user._id,
            updatedBy: req.user._id,
        });
        res.json({ success: true, data: nextPolicy });
        return;
    }

    const snapshot = policy.toObject();
    Object.assign(policy, input);
    policy.history.push({ version: policy.version, snapshot, savedAt: new Date(), savedBy: req.user._id });
    policy.version += 1;
    policy.status = 'pending_approval';
    policy.hrApprovedBy = null;
    policy.hrApprovedAt = null;
    policy.payrollApprovedBy = null;
    policy.payrollApprovedAt = null;
    policy.updatedBy = req.user._id;
    await policy.save();
    res.json({ success: true, data: policy });
});

const remove = (Model) => asyncHandler(async (req, res) => {
    const policy = await Model.findByIdAndUpdate(
        req.params.id,
        {
            $set: {
                status: 'inactive',
                deletedAt: new Date(),
                updatedBy: req.user._id,
            },
        },
        { new: true, runValidators: true }
    );
    if (!policy) { res.status(404); throw new Error('Policy not found'); }
    res.json({ success: true, data: policy });
});

const approve = (Model, role) => asyncHandler(async (req, res) => {
    const policy = await Model.findById(req.params.id);
    if (!policy) { res.status(404); throw new Error('Policy not found'); }
    if (policy.status === 'inactive') throw badRequest('Inactive policies cannot be approved');
    if (policy.status === 'active') throw badRequest('Policy is already active');

    const now = new Date();
    if (role === 'hr') {
        policy.hrApprovedBy = req.user._id;
        policy.hrApprovedAt = now;
    } else {
        policy.payrollApprovedBy = req.user._id;
        policy.payrollApprovedAt = now;
    }
    if (policy.hrApprovedBy && policy.payrollApprovedBy) {
        if (await hasDefaultConflict(Model, policy)) {
            res.status(409);
            throw new Error('A default policy already exists for this assignment and effective period');
        }
        if (policy.supersedesPolicyId) {
            const previous = await Model.findById(policy.supersedesPolicyId);
            if (previous?.status === 'active') {
                previous.effectiveTo = new Date(new Date(policy.effectiveFrom).getTime() - 1);
                previous.updatedBy = req.user._id;
                await previous.save();
            }
        }
        policy.status = 'active';
    }
    policy.updatedBy = req.user._id;
    await policy.save();
    res.json({ success: true, data: policy });
});

export const getPolicyBranches = asyncHandler(async (_req, res) => {
    const branches = await Employee.distinct('workLocation', {
        workLocation: { $nin: ['', null] }, deletedAt: null,
    });
    res.json({ success: true, data: branches.filter(Boolean).sort((a, b) => a.localeCompare(b)) });
});

export const listAttendancePolicies = list(AttendancePolicy);
export const createAttendancePolicy = create(AttendancePolicy, 'attendance');
export const updateAttendancePolicy = update(AttendancePolicy, 'attendance');
export const deleteAttendancePolicy = remove(AttendancePolicy);
export const approveHrAttendancePolicy = approve(AttendancePolicy, 'hr');
export const approvePayrollAttendancePolicy = approve(AttendancePolicy, 'payroll');
export const listLeavePolicies = list(LeavePolicy);
export const createLeavePolicy = create(LeavePolicy, 'leave');
export const updateLeavePolicy = update(LeavePolicy, 'leave');
export const deleteLeavePolicy = remove(LeavePolicy);
export const approveHrLeavePolicy = approve(LeavePolicy, 'hr');
export const approvePayrollLeavePolicy = approve(LeavePolicy, 'payroll');
