import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import Department from '../models/Department.js';
import Designation from '../models/Designation.js';
import Employee from '../models/Employee.js';
import Shift from '../models/Shift.js';
import Attendance from '../models/Attendance.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Holiday from '../models/Holiday.js';
import SalaryStructure from '../models/SalaryStructure.js';
import AttendancePolicy from '../models/AttendancePolicy.js';
import LeavePolicy from '../models/LeavePolicy.js';

const leaveTypes = ['annual', 'sick', 'casual', 'maternity', 'paternity', 'unpaid', 'compensatory', 'bereavement'];

const leaveDaysInRange = (leave, start, end) => {
    const from = new Date(Math.max(new Date(leave.fromDate).getTime(), start.getTime()));
    const to = new Date(Math.min(new Date(leave.toDate).getTime(), end.getTime() - 1));
    if (from > to) return 0;
    if (leave.isHalfDay) return 0.5;
    return Math.floor((Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate())
        - Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) / 86400000) + 1;
};

const getPolicyUsage = async (employeeId, leaveType, fromDate) => {
    const year = fromDate.getUTCFullYear();
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year + 1, 0, 1));
    const monthStart = new Date(Date.UTC(year, fromDate.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(year, fromDate.getUTCMonth() + 1, 1));
    const requests = await LeaveRequest.find({
        employeeId,
        leaveType,
        status: { $in: ['pending', 'approved'] },
        fromDate: { $lt: yearEnd },
        toDate: { $gte: yearStart },
    }).select('fromDate toDate numberOfDays isHalfDay');

    const yearlyUsed = requests.reduce((sum, leave) => sum + leaveDaysInRange(leave, yearStart, yearEnd), 0);
    const monthlyUsed = requests.reduce((sum, leave) => sum + leaveDaysInRange(leave, monthStart, monthEnd), 0);
    return { yearlyUsed, monthlyUsed, month: fromDate.getUTCMonth(), year };
};

const getLeaveEntitlement = (policy, leaveType) => (
    policy?.entitlements?.find((entitlement) => entitlement.leaveType === leaveType)
);

const leaveAllocationFor = (from, to, isHalfDay) => {
    const allocations = new Map();
    if (isHalfDay) {
        allocations.set(`${from.getUTCFullYear()}-${from.getUTCMonth()}`, 0.5);
        return allocations;
    }
    for (const date = new Date(from); date <= to; date.setUTCDate(date.getUTCDate() + 1)) {
        const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
        allocations.set(key, (allocations.get(key) || 0) + 1);
    }
    return allocations;
};

const exceedsLeavePolicy = async (employeeId, leaveType, from, to, isHalfDay, entitlement, includeRequest) => {
    const allocations = leaveAllocationFor(from, to, isHalfDay);
    for (const [period, requested] of allocations) {
        const [year, month] = period.split('-').map(Number);
        const periodStart = new Date(Date.UTC(year, month, 1));
        const { monthlyUsed, yearlyUsed } = await getPolicyUsage(employeeId, leaveType, periodStart);
        const yearlyRequested = [...allocations.entries()]
            .filter(([key]) => Number(key.split('-')[0]) === year)
            .reduce((sum, [, count]) => sum + count, 0);
        const pendingMonthly = includeRequest ? 0 : requested;
        const pendingYearly = includeRequest ? 0 : yearlyRequested;
        if (monthlyUsed + pendingMonthly > entitlement.monthlyLimit
            || yearlyUsed + pendingYearly > entitlement.yearlyLimit) return true;
    }
    return false;
};

// ============================================================
// DEPARTMENTS
// ============================================================

export const createDepartment = asyncHandler(async (req, res) => {
    const dept = await Department.create(req.body);
    res.status(201).json({ success: true, data: dept });
});

export const getDepartments = asyncHandler(async (req, res) => {
    const { isActive } = req.query;
    const filter = {};
    if (isActive !== undefined) filter.isActive = isActive === 'true';

    const depts = await Department.find(filter)
        .populate('managerId', 'firstName lastName employeeCode')
        .populate('parentDepartmentId', 'name code')
        .sort({ name: 1 });

    res.json({ success: true, count: depts.length, data: depts });
});

export const updateDepartment = asyncHandler(async (req, res) => {
    const dept = await Department.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!dept) { res.status(404); throw new Error('Department not found'); }
    res.json({ success: true, data: dept });
});

export const deleteDepartment = asyncHandler(async (req, res) => {
    const dept = await Department.findById(req.params.id);
    if (!dept) { res.status(404); throw new Error('Department not found'); }
    dept.deletedAt = new Date();
    dept.isActive = false;
    await dept.save();
    res.json({ success: true });
});

// ============================================================
// DESIGNATIONS
// ============================================================

export const createDesignation = asyncHandler(async (req, res) => {
    const des = await Designation.create(req.body);
    res.status(201).json({ success: true, data: des });
});

export const getDesignations = asyncHandler(async (req, res) => {
    const { departmentId, isActive } = req.query;
    const filter = {};
    if (departmentId) filter.departmentId = departmentId;
    if (isActive !== undefined) filter.isActive = isActive === 'true';

    const list = await Designation.find(filter)
        .populate('departmentId', 'name code')
        .sort({ level: 1, name: 1 });

    res.json({ success: true, count: list.length, data: list });
});

export const updateDesignation = asyncHandler(async (req, res) => {
    const d = await Designation.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!d) { res.status(404); throw new Error('Designation not found'); }
    res.json({ success: true, data: d });
});

export const deleteDesignation = asyncHandler(async (req, res) => {
    const d = await Designation.findById(req.params.id);
    if (!d) { res.status(404); throw new Error('Designation not found'); }
    d.deletedAt = new Date(); d.isActive = false; await d.save();
    res.json({ success: true });
});

// ============================================================
// EMPLOYEES
// ============================================================

export const createEmployee = asyncHandler(async (req, res) => {
    const emp = new Employee({ ...req.body, createdBy: req.user._id });
    await emp.save();

    const populated = await Employee.findById(emp._id)
        .populate('departmentId', 'name code')
        .populate('designationId', 'name code')
        .populate('reportsToId', 'firstName lastName employeeCode');

    res.status(201).json({ success: true, data: populated });
});

export const getEmployees = asyncHandler(async (req, res) => {
    const {
        search, departmentId, designationId, status, employmentType,
        page = 1, limit = 20,
        sortBy = 'createdAt', sortOrder = 'desc',
    } = req.query;

    const filter = {};
    if (search) {
        filter.$or = [
            { firstName: { $regex: search, $options: 'i' } },
            { lastName: { $regex: search, $options: 'i' } },
            { employeeCode: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } },
            { phone: { $regex: search, $options: 'i' } },
        ];
    }
    if (departmentId) filter.departmentId = departmentId;
    if (designationId) filter.designationId = designationId;
    if (status) filter.status = status;
    if (employmentType) filter.employmentType = employmentType;

    const skip = (Number(page) - 1) * Number(limit);
    const sortObj = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [employees, total] = await Promise.all([
        Employee.find(filter)
            .populate('departmentId', 'name code')
            .populate('designationId', 'name code')
            .populate('reportsToId', 'firstName lastName employeeCode')
            .sort(sortObj).skip(skip).limit(Number(limit)),
        Employee.countDocuments(filter),
    ]);

    res.json({
        success: true, count: employees.length, total,
        page: Number(page), totalPages: Math.ceil(total / Number(limit)),
        data: employees,
    });
});

export const getEmployeeById = asyncHandler(async (req, res) => {
    const emp = await Employee.findById(req.params.id)
        .populate('departmentId', 'name code')
        .populate('designationId', 'name code')
        .populate('reportsToId', 'firstName lastName employeeCode')
        .populate('userId', 'email role isActive')
        .populate('workShift', 'name startTime endTime')
        .populate('salaryStructureId', 'name code components');
    if (!emp) { res.status(404); throw new Error('Employee not found'); }
    res.json({ success: true, data: emp });
});

export const updateEmployee = asyncHandler(async (req, res) => {
    const emp = await Employee.findByIdAndUpdate(
        req.params.id,
        { ...req.body, updatedBy: req.user._id },
        { new: true, runValidators: true }
    );
    if (!emp) { res.status(404); throw new Error('Employee not found'); }
    res.json({ success: true, data: emp });
});

export const deleteEmployee = asyncHandler(async (req, res) => {
    const emp = await Employee.findById(req.params.id);
    if (!emp) { res.status(404); throw new Error('Employee not found'); }
    emp.deletedAt = new Date();
    emp.status = 'terminated';
    await emp.save();
    res.json({ success: true });
});

// ============================================================
// SHIFTS
// ============================================================

export const createShift = asyncHandler(async (req, res) => {
    const shift = await Shift.create(req.body);
    res.status(201).json({ success: true, data: shift });
});

export const getShifts = asyncHandler(async (req, res) => {
    const shifts = await Shift.find().sort({ startTime: 1 });
    res.json({ success: true, count: shifts.length, data: shifts });
});

export const updateShift = asyncHandler(async (req, res) => {
    const shift = await Shift.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!shift) { res.status(404); throw new Error('Shift not found'); }
    res.json({ success: true, data: shift });
});

export const deleteShift = asyncHandler(async (req, res) => {
    const shift = await Shift.findById(req.params.id);
    if (!shift) { res.status(404); throw new Error('Shift not found'); }
    shift.deletedAt = new Date(); shift.isActive = false; await shift.save();
    res.json({ success: true });
});

// ============================================================
// LEAVE POLICIES
// ============================================================

const populateLeavePolicy = (query) => query.populate({
    path: 'employees',
    select: 'firstName lastName employeeCode departmentId designationId',
    populate: [
        { path: 'departmentId', select: 'name' },
        { path: 'designationId', select: 'name' },
    ],
});

const validatePolicyEmployees = async (employees) => {
    if (employees.some((id) => !mongoose.isValidObjectId(id))) {
        return false;
    }
    const count = await Employee.countDocuments({ _id: { $in: employees }, status: 'active' });
    return count === employees.length;
};

export const getLeavePolicies = asyncHandler(async (req, res) => {
    const filter = req.query.employeeId ? { employees: req.query.employeeId } : {};
    const policies = await populateLeavePolicy(LeavePolicy.find(filter)).sort({ name: 1 });
    res.json({ success: true, count: policies.length, data: policies });
});

export const createLeavePolicy = asyncHandler(async (req, res) => {
    const { name, employees = [], entitlements = [] } = req.body;
    if (!name?.trim() || !Array.isArray(employees) || !employees.length
        || !Array.isArray(entitlements) || !entitlements.length
        || new Set(employees.map(String)).size !== employees.length) {
        res.status(400); throw new Error('Policy name, employees, and leave entitlements are required');
    }
    if (!await validatePolicyEmployees(employees)) {
        res.status(400); throw new Error('Select existing active employees');
    }
    if (entitlements.some((item) => !leaveTypes.includes(item.leaveType)
        || !Number.isFinite(Number(item.monthlyLimit)) || Number(item.monthlyLimit) < 0
        || !Number.isFinite(Number(item.yearlyLimit)) || Number(item.yearlyLimit) < 0)
        || new Set(entitlements.map((item) => item.leaveType)).size !== entitlements.length) {
        res.status(400); throw new Error('Leave entitlements must contain valid, unique leave types and non-negative limits');
    }
    const assigned = await LeavePolicy.findOne({ employees: { $in: employees } });
    if (assigned) {
        res.status(409); throw new Error('An employee is already assigned to another leave policy');
    }
    const policy = await LeavePolicy.create({ name, employees, entitlements, createdBy: req.user._id });
    res.status(201).json({ success: true, data: await populateLeavePolicy(LeavePolicy.findById(policy._id)) });
});

export const updateLeavePolicy = asyncHandler(async (req, res) => {
    const { name, employees = [], entitlements = [] } = req.body;
    if (!name?.trim() || !Array.isArray(employees) || !employees.length
        || !Array.isArray(entitlements) || !entitlements.length
        || new Set(employees.map(String)).size !== employees.length) {
        res.status(400); throw new Error('Policy name, employees, and leave entitlements are required');
    }
    if (!await validatePolicyEmployees(employees)) {
        res.status(400); throw new Error('Select existing active employees');
    }
    if (entitlements.some((item) => !leaveTypes.includes(item.leaveType)
        || !Number.isFinite(Number(item.monthlyLimit)) || Number(item.monthlyLimit) < 0
        || !Number.isFinite(Number(item.yearlyLimit)) || Number(item.yearlyLimit) < 0)
        || new Set(entitlements.map((item) => item.leaveType)).size !== entitlements.length) {
        res.status(400); throw new Error('Leave entitlements must contain valid, unique leave types and non-negative limits');
    }
    const existing = await LeavePolicy.findById(req.params.id);
    if (!existing) { res.status(404); throw new Error('Leave policy not found'); }
    const assigned = await LeavePolicy.findOne({
        _id: { $ne: existing._id },
        employees: { $in: employees },
    });
    if (assigned) {
        res.status(409); throw new Error('An employee is already assigned to another leave policy');
    }
    existing.name = name;
    existing.employees = employees;
    existing.entitlements = entitlements;
    await existing.save();
    res.json({ success: true, data: await populateLeavePolicy(LeavePolicy.findById(existing._id)) });
});

export const deleteLeavePolicy = asyncHandler(async (req, res) => {
    const policy = await LeavePolicy.findByIdAndDelete(req.params.id);
    if (!policy) { res.status(404); throw new Error('Leave policy not found'); }
    res.json({ success: true });
});

// ============================================================
// ATTENDANCE POLICIES
// ============================================================

export const createAttendancePolicy = asyncHandler(async (req, res) => {
    const policy = await AttendancePolicy.create({ ...req.body, createdBy: req.user._id });
    const populated = await AttendancePolicy.findById(policy._id)
        .populate('employees', 'firstName lastName employeeCode')
        .populate('branchId', 'name warehouseCode');
    res.status(201).json({ success: true, data: populated });
});

export const getAttendancePolicies = asyncHandler(async (req, res) => {
    const policies = await AttendancePolicy.find()
        .populate('employees', 'firstName lastName employeeCode')
        .populate('branchId', 'name warehouseCode')
        .sort({ createdAt: -1 });
    res.json({ success: true, count: policies.length, data: policies });
});

export const updateAttendancePolicy = asyncHandler(async (req, res) => {
    const policy = await AttendancePolicy.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })
        .populate('employees', 'firstName lastName employeeCode')
        .populate('branchId', 'name warehouseCode');
    if (!policy) { res.status(404); throw new Error('Attendance policy not found'); }
    res.json({ success: true, data: policy });
});

export const deleteAttendancePolicy = asyncHandler(async (req, res) => {
    const policy = await AttendancePolicy.findByIdAndDelete(req.params.id);
    if (!policy) { res.status(404); throw new Error('Attendance policy not found'); }
    res.json({ success: true });
});

// ============================================================
// ATTENDANCE
// ============================================================

/**
 * Mark attendance for one employee (manual entry)
 */
export const markAttendance = asyncHandler(async (req, res) => {
    const {
        employeeId, date, checkInTime, checkOutTime,
        status, shiftId, notes, lateMinutes, overtimeMinutes,
    } = req.body;

    const emp = await Employee.findById(employeeId);
    if (!emp) { res.status(404); throw new Error('Employee not found'); }

    const attendanceDate = new Date(date);
    attendanceDate.setHours(0, 0, 0, 0);

    // Try to find existing record
    let att = await Attendance.findOne({ employeeId, date: attendanceDate });

    if (att) {
        // Update
        if (checkInTime !== undefined) att.checkInTime = checkInTime;
        if (checkOutTime !== undefined) att.checkOutTime = checkOutTime;
        if (status) att.status = status;
        if (shiftId) att.shiftId = shiftId;
        if (notes !== undefined) att.notes = notes;
        if (lateMinutes !== undefined) att.lateMinutes = lateMinutes;
        if (overtimeMinutes !== undefined) att.overtimeMinutes = overtimeMinutes;
    } else {
        att = new Attendance({
            employeeId: emp._id,
            employeeCode: emp.employeeCode,
            employeeName: emp.fullName,
            date: attendanceDate,
            checkInTime, checkOutTime, status: status || 'present', shiftId,
            lateMinutes: lateMinutes || 0, overtimeMinutes: overtimeMinutes || 0,
            notes,
            markedBy: req.user._id,
        });
    }

    // Calculate worked minutes
    if (att.checkInTime && att.checkOutTime) {
        const diff = (new Date(att.checkOutTime) - new Date(att.checkInTime)) / 60000;
        att.totalWorkedMinutes = Math.max(0, Math.floor(diff));
    }

    await att.save();
    res.status(201).json({ success: true, data: att });
});

export const getAttendance = asyncHandler(async (req, res) => {
    const {
        employeeId, departmentId, status,
        startDate, endDate, date,
        page = 1, limit = 50,
    } = req.query;

    const filter = {};
    if (employeeId) filter.employeeId = employeeId;
    if (status) filter.status = status;
    if (date) {
        const d = new Date(date); d.setHours(0, 0, 0, 0);
        const next = new Date(d); next.setDate(next.getDate() + 1);
        filter.date = { $gte: d, $lt: next };
    } else if (startDate || endDate) {
        filter.date = {};
        if (startDate) filter.date.$gte = new Date(startDate);
        if (endDate) filter.date.$lte = new Date(endDate);
    }

    // Department filter requires employee lookup
    if (departmentId) {
        const empIds = await Employee.find({ departmentId }).distinct('_id');
        filter.employeeId = { $in: empIds };
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [records, total] = await Promise.all([
        Attendance.find(filter)
            .populate('employeeId', 'firstName lastName employeeCode departmentId')
            .populate('shiftId', 'name startTime endTime')
            .sort({ date: -1 })
            .skip(skip).limit(Number(limit)),
        Attendance.countDocuments(filter),
    ]);

    res.json({
        success: true, count: records.length, total,
        page: Number(page), totalPages: Math.ceil(total / Number(limit)),
        data: records,
    });
});

/**
 * Bulk mark attendance for a day (for supervisors marking the whole team)
 */
export const bulkMarkAttendance = asyncHandler(async (req, res) => {
    const { date, records } = req.body;
    if (!date || !Array.isArray(records)) {
        res.status(400); throw new Error('date and records array required');
    }

    const attendanceDate = new Date(date);
    attendanceDate.setHours(0, 0, 0, 0);

    const results = [];
    for (const r of records) {
        if (!r.employeeId) continue;
        const emp = await Employee.findById(r.employeeId);
        if (!emp) continue;

        let att = await Attendance.findOne({ employeeId: r.employeeId, date: attendanceDate });
        if (!att) {
            att = new Attendance({
                employeeId: emp._id,
                employeeCode: emp.employeeCode,
                employeeName: emp.fullName,
                date: attendanceDate,
                markedBy: req.user._id,
            });
        }
        att.status = r.status || 'present';
        att.checkInTime = r.checkInTime;
        att.checkOutTime = r.checkOutTime;
        att.lateMinutes = r.lateMinutes || 0;
        att.overtimeMinutes = r.overtimeMinutes || 0;
        att.notes = r.notes;

        if (att.checkInTime && att.checkOutTime) {
            const diff = (new Date(att.checkOutTime) - new Date(att.checkInTime)) / 60000;
            att.totalWorkedMinutes = Math.max(0, Math.floor(diff));
        }
        await att.save();
        results.push(att);
    }

    res.json({ success: true, count: results.length, data: results });
});

// ============================================================
// LEAVE REQUESTS
// ============================================================

export const createLeaveRequest = asyncHandler(async (req, res) => {
    const {
        employeeId, leaveType, fromDate, toDate, isHalfDay = false, halfDayPeriod,
        reason, attachmentUrl, contactDuringLeave,
    } = req.body;

    if (!employeeId || typeof isHalfDay !== 'boolean') {
        res.status(400); throw new Error('Employee and valid half-day selection are required');
    }
    const emp = await Employee.findById(employeeId);
    if (!emp) { res.status(404); throw new Error('Employee not found'); }

    const from = new Date(fromDate);
    const to = new Date(toDate);
    if (!leaveTypes.includes(leaveType)) { res.status(400); throw new Error('Invalid leave type'); }
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
        res.status(400); throw new Error('A valid leave date range is required');
    }
    const days = isHalfDay ? 0.5
        : Math.floor((Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate())
            - Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) / 86400000) + 1;
    const policy = await LeavePolicy.findOne({ employees: emp._id });
    const entitlement = getLeaveEntitlement(policy, leaveType);
    if (!policy || !entitlement) {
        res.status(400); throw new Error('The employee needs an assigned leave policy with this leave type before requesting leave');
    }

    if (await exceedsLeavePolicy(emp._id, leaveType, from, to, isHalfDay, entitlement, false)) {
        res.status(400);
        throw new Error(`Leave request exceeds the ${policy.name} monthly or yearly ${leaveType} entitlement`);
    }

    const leave = new LeaveRequest({
        employeeId: emp._id,
        employeeCode: emp.employeeCode,
        employeeName: emp.fullName,
        leaveType, fromDate: from, toDate: to, numberOfDays: days,
        isHalfDay, halfDayPeriod, reason, attachmentUrl, contactDuringLeave,
        createdBy: req.user._id,
    });
    await leave.save();

    res.status(201).json({
        success: true, data: leave,
    });
});

export const getLeaveRequests = asyncHandler(async (req, res) => {
    const {
        employeeId, status, leaveType,
        startDate, endDate,
        page = 1, limit = 20,
    } = req.query;

    const filter = {};
    if (employeeId) filter.employeeId = employeeId;
    if (status) filter.status = status;
    if (leaveType) filter.leaveType = leaveType;
    if (startDate || endDate) {
        filter.fromDate = {};
        if (startDate) filter.fromDate.$gte = new Date(startDate);
        if (endDate) filter.fromDate.$lte = new Date(endDate);
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [leaves, total] = await Promise.all([
        LeaveRequest.find(filter)
            .populate({
                path: 'employeeId',
                select: 'firstName lastName employeeCode departmentId designationId',
                populate: [
                    { path: 'departmentId', select: 'name' },
                    { path: 'designationId', select: 'name' },
                ],
            })
            .populate('approvedBy', 'firstName lastName')
            .sort({ fromDate: -1 }).skip(skip).limit(Number(limit)),
        LeaveRequest.countDocuments(filter),
    ]);

    const employeeIds = [...new Set(leaves.map((leave) => leave.employeeId?._id?.toString()).filter(Boolean))];
    const policies = await LeavePolicy.find({ employees: { $in: employeeIds } }).lean();
    const policyByEmployee = new Map();
    policies.forEach((policy) => policy.employees.forEach((id) => policyByEmployee.set(id.toString(), policy)));

    const data = await Promise.all(leaves.map(async (leave) => {
        const employee = leave.employeeId;
        const policy = employee && policyByEmployee.get(employee._id.toString());
        const entitlement = getLeaveEntitlement(policy, leave.leaveType);
        const summary = employee && entitlement
            ? await getPolicyUsage(employee._id, leave.leaveType, new Date(leave.fromDate))
            : null;
        return {
            ...leave.toObject(),
            leavePolicy: policy ? { _id: policy._id, name: policy.name } : null,
            balanceSummary: entitlement && summary ? {
                month: summary.month,
                year: summary.year,
                monthlyAllowed: entitlement.monthlyLimit,
                monthlyUsed: summary.monthlyUsed,
                monthlyRemaining: Math.max(0, entitlement.monthlyLimit - summary.monthlyUsed),
                yearlyAllowed: entitlement.yearlyLimit,
                yearlyUsed: summary.yearlyUsed,
                yearlyRemaining: Math.max(0, entitlement.yearlyLimit - summary.yearlyUsed),
            } : null,
        };
    }));

    res.json({
        success: true, count: leaves.length, total,
        page: Number(page), totalPages: Math.ceil(total / Number(limit)),
        data,
    });
});

export const approveLeaveRequest = asyncHandler(async (req, res) => {
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) { res.status(404); throw new Error('Leave not found'); }
    if (leave.status !== 'pending') {
        res.status(400); throw new Error(`Cannot approve leave with status '${leave.status}'`);
    }

    const policy = await LeavePolicy.findOne({ employees: leave.employeeId });
    const entitlement = getLeaveEntitlement(policy, leave.leaveType);
    if (!entitlement) {
        res.status(400); throw new Error('The employee needs an assigned leave policy with this leave type before approval');
    }
    if (await exceedsLeavePolicy(
        leave.employeeId, leave.leaveType, leave.fromDate, leave.toDate, leave.isHalfDay, entitlement, true
    )) {
        res.status(400); throw new Error('This request exceeds the employee leave policy limits');
    }

    leave.status = 'approved';
    leave.approvedBy = req.user._id;
    leave.approvedAt = new Date();
    await leave.save();

    res.json({ success: true, data: leave });
});

export const rejectLeaveRequest = asyncHandler(async (req, res) => {
    const { reason } = req.body;
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) { res.status(404); throw new Error('Leave not found'); }
    if (leave.status !== 'pending') {
        res.status(400); throw new Error(`Cannot reject leave with status '${leave.status}'`);
    }
    leave.status = 'rejected';
    leave.rejectedBy = req.user._id;
    leave.rejectedAt = new Date();
    leave.rejectionReason = reason;
    await leave.save();
    res.json({ success: true, data: leave });
});

export const cancelLeaveRequest = asyncHandler(async (req, res) => {
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) { res.status(404); throw new Error('Leave not found'); }

    leave.status = 'cancelled';
    await leave.save();

    res.json({ success: true, data: leave });
});

// ============================================================
// HOLIDAYS
// ============================================================

export const createHoliday = asyncHandler(async (req, res) => {
    const h = await Holiday.create(req.body);
    res.status(201).json({ success: true, data: h });
});

export const getHolidays = asyncHandler(async (req, res) => {
    const { year, type } = req.query;
    const filter = {};
    if (year) {
        const start = new Date(`${year}-01-01`);
        const end = new Date(`${year}-12-31`);
        filter.date = { $gte: start, $lte: end };
    }
    if (type) filter.type = type;

    const holidays = await Holiday.find(filter).sort({ date: 1 });
    res.json({ success: true, count: holidays.length, data: holidays });
});

export const updateHoliday = asyncHandler(async (req, res) => {
    const h = await Holiday.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!h) { res.status(404); throw new Error('Holiday not found'); }
    res.json({ success: true, data: h });
});

export const deleteHoliday = asyncHandler(async (req, res) => {
    const h = await Holiday.findById(req.params.id);
    if (!h) { res.status(404); throw new Error('Holiday not found'); }
    h.deletedAt = new Date(); h.isActive = false; await h.save();
    res.json({ success: true });
});

// ============================================================
// SALARY STRUCTURES
// ============================================================

export const createSalaryStructure = asyncHandler(async (req, res) => {
    const s = await SalaryStructure.create(req.body);
    res.status(201).json({ success: true, data: s });
});

export const getSalaryStructures = asyncHandler(async (req, res) => {
    const { isActive } = req.query;
    const filter = {};
    if (isActive !== undefined) filter.isActive = isActive === 'true';
    const list = await SalaryStructure.find(filter).sort({ name: 1 });
    res.json({ success: true, count: list.length, data: list });
});

export const updateSalaryStructure = asyncHandler(async (req, res) => {
    const s = await SalaryStructure.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!s) { res.status(404); throw new Error('Salary structure not found'); }
    res.json({ success: true, data: s });
});

export const deleteSalaryStructure = asyncHandler(async (req, res) => {
    const s = await SalaryStructure.findById(req.params.id);
    if (!s) { res.status(404); throw new Error('Salary structure not found'); }
    s.deletedAt = new Date(); s.isActive = false; await s.save();
    res.json({ success: true });
});