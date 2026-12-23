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
import { colomboDateKey, resolvePolicy } from '../services/policyCalculations.js';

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
        const safeSearch = escapeRegex(String(search).trim().slice(0, 100));
        filter.$or = [
            { firstName: { $regex: safeSearch, $options: 'i' } },
            { lastName: { $regex: safeSearch, $options: 'i' } },
            { fullName: { $regex: safeSearch, $options: 'i' } },
            { employeeCode: { $regex: safeSearch, $options: 'i' } },
            { email: { $regex: safeSearch, $options: 'i' } },
        ];
    }
    if (departmentId) filter.departmentId = departmentId;
    if (designationId) filter.designationId = designationId;
    if (status) filter.status = status;
    if (employmentType) filter.employmentType = employmentType;

    const pageNumber = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(500, Math.max(1, Number(limit) || 20));
    const skip = (pageNumber - 1) * pageSize;
    const sortObj = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [employees, total] = await Promise.all([
        Employee.find(filter)
            .populate('departmentId', 'name code')
            .populate('designationId', 'name code')
            .populate('reportsToId', 'firstName lastName employeeCode')
            .populate('userId', 'firstName lastName email role additionalRoles accessMode allowedModules isActive')
            .sort(sortObj).skip(skip).limit(pageSize),
        Employee.countDocuments(filter),
    ]);

    res.json({
        success: true, count: employees.length, total,
        page: pageNumber, totalPages: Math.ceil(total / pageSize),
        data: employees,
    });
});

export const getEmployeeById = asyncHandler(async (req, res) => {
    const emp = await Employee.findById(req.params.id)
        .populate('departmentId', 'name code')
        .populate('designationId', 'name code')
        .populate('reportsToId', 'firstName lastName employeeCode')
        .populate('userId', 'firstName lastName email role additionalRoles accessMode allowedModules isActive')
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

const parseColomboDateTime = (value) => {
    if (typeof value !== 'string' || /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return value;
    const match = value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2}))?$/);
    return match ? new Date(`${match[1]}:${match[2] || '00'}+05:30`) : value;
};

const parseAttendanceDate = (value) => {
    const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? new Date(`${value}T00:00:00`)
        : new Date(value);
    if (!Number.isFinite(date.getTime())) {
        throw Object.assign(new Error('A valid attendance date is required'), { status: 400 });
    }
    date.setHours(0, 0, 0, 0);
    return date;
};

const calculateWorkedMinutes = async (attendance) => {
    if (!attendance.checkInTime || !attendance.checkOutTime) {
        attendance.totalWorkedMinutes = 0;
        attendance.breakDeducted = true;
        return;
    }
    const elapsed = Math.floor(
        (new Date(attendance.checkOutTime) - new Date(attendance.checkInTime)) / 60000
    );
    if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed > 1440) {
        throw Object.assign(new Error('Check-out must be after check-in within the same shift'), { status: 400 });
    }
    let shift = attendance.shiftId;
    if (shift && !shift.breakMinutes) shift = await Shift.findById(shift).select('breakMinutes');
    const breakMinutes = Number(shift?.breakMinutes) || 0;
    attendance.totalWorkedMinutes = Math.max(0, elapsed - breakMinutes);
    attendance.breakDeducted = true;
};

const parseOvertimeMinutes = (value) => {
    if (value === undefined) return undefined;
    const minutes = Number(value);
    if (!Number.isFinite(minutes) || minutes < 0) {
        throw Object.assign(new Error('Overtime minutes must be a non-negative number'), { status: 400 });
    }
    return minutes;
};

/**
 * Mark attendance for one employee (manual entry)
 */
export const markAttendance = asyncHandler(async (req, res) => {
    const {
        employeeId, date, checkInTime, checkOutTime,
        status, shiftId, notes, lateMinutes, overtimeMinutes,
    } = req.body;
    const overtimeValue = parseOvertimeMinutes(overtimeMinutes);

    const emp = await Employee.findById(employeeId);
    if (!emp) { res.status(404); throw new Error('Employee not found'); }
    if (!['admin', 'manager'].includes(req.user.role)
        && String(emp.userId || '') !== String(req.user._id)) {
        res.status(403); throw new Error('You can only submit attendance for your own employee record');
    }

    const attendanceDate = parseAttendanceDate(date);

    // Try to find existing record
    let att = await Attendance.findOne({ employeeId, date: attendanceDate });

    if (att) {
        // Update
        if (checkInTime !== undefined) att.checkInTime = parseColomboDateTime(checkInTime);
        if (checkOutTime !== undefined) att.checkOutTime = parseColomboDateTime(checkOutTime);
        if (status) att.status = status;
        if (shiftId) att.shiftId = shiftId;
        if (notes !== undefined) att.notes = notes;
        if (lateMinutes !== undefined) att.lateMinutes = lateMinutes;
        if (overtimeValue !== undefined && overtimeValue !== att.overtimeMinutes) {
            att.overtimeMinutes = overtimeValue;
            att.overtimeApproved = false;
            att.overtimeApprovedBy = null;
            att.overtimeApprovedAt = null;
        }
    } else {
        att = new Attendance({
            employeeId: emp._id,
            employeeCode: emp.employeeCode,
            employeeName: emp.fullName,
            date: attendanceDate,
            checkInTime: parseColomboDateTime(checkInTime),
            checkOutTime: parseColomboDateTime(checkOutTime),
            status: status || 'present', shiftId: shiftId || emp.workShift,
            lateMinutes: lateMinutes || 0, overtimeMinutes: overtimeValue || 0,
            notes,
            markedBy: req.user._id,
        });
    }

    await calculateWorkedMinutes(att);
    await att.save();
    res.status(201).json({ success: true, data: att });
});

export const approveAttendanceOvertime = asyncHandler(async (req, res) => {
    const attendance = await Attendance.findById(req.params.id);
    if (!attendance) { res.status(404); throw new Error('Attendance record not found'); }
    if (!attendance.overtimeMinutes || attendance.overtimeMinutes <= 0) {
        res.status(400); throw new Error('No overtime hours are recorded for approval');
    }
    attendance.overtimeApproved = true;
    attendance.overtimeApprovedBy = req.user._id;
    attendance.overtimeApprovedAt = new Date();
    await attendance.save();
    res.json({ success: true, data: attendance });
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
        const d = parseAttendanceDate(date);
        const next = new Date(d); next.setDate(next.getDate() + 1);
        filter.date = { $gte: d, $lt: next };
    } else if (startDate || endDate) {
        filter.date = {};
        if (startDate) filter.date.$gte = parseAttendanceDate(startDate);
        if (endDate) {
            const end = parseAttendanceDate(endDate);
            end.setDate(end.getDate() + 1);
            filter.date.$lt = end;
        }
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

    const attendanceDate = parseAttendanceDate(date);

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
        att.checkInTime = parseColomboDateTime(r.checkInTime);
        att.checkOutTime = parseColomboDateTime(r.checkOutTime);
        att.lateMinutes = r.lateMinutes || 0;
        const overtimeValue = parseOvertimeMinutes(r.overtimeMinutes);
        if (overtimeValue !== undefined) {
            if (overtimeValue !== att.overtimeMinutes) {
                att.overtimeApproved = false;
                att.overtimeApprovedBy = null;
                att.overtimeApprovedAt = null;
            }
            att.overtimeMinutes = overtimeValue;
        }
        att.shiftId = r.shiftId || emp.workShift || att.shiftId;
        att.notes = r.notes;

        await calculateWorkedMinutes(att);
        await att.save();
        results.push(att);
    }

    res.json({ success: true, count: results.length, data: results });
});

// ============================================================
// LEAVE REQUESTS
// ============================================================

const withEmployeeLeaveLock = async (employeeId, task) => {
    const token = new mongoose.Types.ObjectId();
    const expiresAt = new Date(Date.now() + 60000);
    const locked = await Employee.findOneAndUpdate(
        {
            _id: employeeId,
            $or: [{ leaveRequestLock: null }, { leaveRequestLockUntil: { $lt: new Date() } }],
        },
        { $set: { leaveRequestLock: token, leaveRequestLockUntil: expiresAt } },
        { new: true, select: '_id' }
    );
    if (!locked) throw Object.assign(new Error('Another leave request is being processed. Try again shortly.'), { status: 409 });
    try {
        return await task();
    } finally {
        await Employee.updateOne({ _id: employeeId, leaveRequestLock: token }, {
            $set: { leaveRequestLock: null, leaveRequestLockUntil: null },
        });
    }
};

const leaveMonthBounds = (date) => {
    const key = colomboDateKey(date);
    const [year, month] = key.split('-').map(Number);
    const nextMonth = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    return {
        start: new Date(`${key.slice(0, 7)}-01T00:00:00+05:30`),
        end: new Date(`${nextMonth}T00:00:00+05:30`),
    };
};

const validateLeavePolicyRules = async (employee, leave, excludeId) => {
    const [leavePolicy, attendancePolicy] = await Promise.all([
        resolvePolicy(LeavePolicy, employee, leave.fromDate),
        resolvePolicy(AttendancePolicy, employee, leave.fromDate),
    ]);
    const quotaType = leave.leaveType === 'medical' ? 'sick' : leave.leaveType;
    const quota = (leavePolicy?.quotas || []).find((item) => item.type === quotaType);
    if (quota?.needsDocument && !String(leave.attachmentUrl || '').trim()) {
        throw Object.assign(new Error('A supporting document is required for this leave type'), { status: 400 });
    }
    if (quota?.needsReason && !String(leave.reason || '').trim()) {
        throw Object.assign(new Error('A reason is required for this leave type'), { status: 400 });
    }

    const scheduledHoursPerDay = Number(attendancePolicy?.workingHours?.hoursPerDay) || 8;
    if (leave.leaveType === 'short_leave' && attendancePolicy) {
        const hours = Number(leave.durationHours);
        const maximum = Number(attendancePolicy.rules?.shortLeaveDurationHours) || 0;
        const maximumSessions = Number(attendancePolicy.rules?.shortLeaveLimitPerMonth) || 0;
        if (!Number.isFinite(hours) || hours <= 0 || hours > maximum) {
            throw Object.assign(new Error(`Short leave must be between 0 and ${maximum} hours`), { status: 400 });
        }
        const { start, end } = leaveMonthBounds(leave.fromDate);
        const sessions = await LeaveRequest.countDocuments({
            employeeId: employee._id,
            leaveType: 'short_leave',
            status: { $in: ['pending', 'approved'] },
            fromDate: { $gte: start, $lt: end },
            ...(excludeId ? { _id: { $ne: excludeId } } : {}),
        });
        if (sessions >= maximumSessions) {
            throw Object.assign(new Error(`Short leave is limited to ${maximumSessions} sessions per month`), { status: 400 });
        }
    }
    return { scheduledHoursPerDay, attendancePolicy };
};

const assertNoOverlappingLeave = async ({
    employeeId, fromDate, toDate, excludeId, isHalfDay, halfDayPeriod,
}) => {
    const overlaps = await LeaveRequest.find({
        employeeId,
        status: { $in: ['pending', 'approved'] },
        fromDate: { $lte: toDate },
        toDate: { $gte: fromDate },
        ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    }).select('fromDate toDate isHalfDay halfDayPeriod');
    const sameDayDifferentSessions = (existing) => isHalfDay && existing.isHalfDay
        && halfDayPeriod && existing.halfDayPeriod && halfDayPeriod !== existing.halfDayPeriod
        && colomboDateKey(fromDate) === colomboDateKey(toDate)
        && colomboDateKey(existing.fromDate) === colomboDateKey(existing.toDate)
        && colomboDateKey(fromDate) === colomboDateKey(existing.fromDate);
    if (overlaps.some((existing) => !sameDayDifferentSessions(existing))) {
        throw Object.assign(new Error('This leave overlaps another pending or approved request'), { status: 409 });
    }
};

const countPolicyLeaveDays = async (from, to, policy) => {
    const fromKey = colomboDateKey(from);
    const toKey = colomboDateKey(to);
    const holidays = policy ? await Holiday.find({
        isActive: true, date: { $gte: from, $lte: to },
    }).select('date') : [];
    const holidayKeys = new Set(holidays.map(({ date }) => colomboDateKey(date)));
    let count = 0;
    for (let cursor = new Date(`${fromKey}T00:00:00.000Z`);
        cursor <= new Date(`${toKey}T00:00:00.000Z`);
        cursor.setUTCDate(cursor.getUTCDate() + 1)) {
        const key = cursor.toISOString().slice(0, 10);
        const isWorkday = policy
            ? policy.workingHours.workDays.includes(cursor.getUTCDay())
            : true;
        if (isWorkday && !holidayKeys.has(key)) count += 1;
    }
    return count;
};

const updateEmployeeLeaveBalance = async (employeeId, leave, direction, amount) => {
    const path = `leaveBalances.${leave.leaveType}`;
    if (!Employee.schema.path(path) || amount <= 0) return 0;
    const result = await Employee.updateOne({ _id: employeeId }, { $inc: { [path]: direction * amount } });
    if (!result.matchedCount) {
        throw Object.assign(new Error('Employee not found while updating leave balance'), { status: 404 });
    }
    return amount;
};

export const createLeaveRequest = asyncHandler(async (req, res) => {
    const {
        employeeId, leaveType, fromDate, toDate, isHalfDay: requestedHalfDay = false, halfDayPeriod,
        durationHours: requestedDurationHours, reason, attachmentUrl, contactDuringLeave,
    } = req.body;

    if (!employeeId || typeof requestedHalfDay !== 'boolean') {
        res.status(400); throw new Error('Employee and valid half-day selection are required');
    }
    const emp = await Employee.findById(employeeId);
    if (!emp) { res.status(404); throw new Error('Employee not found'); }

    const from = new Date(fromDate);
    const to = new Date(toDate);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || to < from) {
        res.status(400); throw new Error('A valid leave date range is required');
    }
    const isHalfDay = requestedHalfDay || leaveType === 'half_day';
    const durationHours = requestedDurationHours === undefined || requestedDurationHours === ''
        ? undefined
        : Number(requestedDurationHours);
    if ((isHalfDay || leaveType === 'short_leave') && colomboDateKey(from) !== colomboDateKey(to)) {
        res.status(400); throw new Error('Half-day and short leave requests must cover one date');
    }
    if (!String(reason || '').trim()) { res.status(400); throw new Error('A leave reason is required'); }

    const result = await withEmployeeLeaveLock(emp._id, async () => {
        const leaveDraft = {
            employeeId: emp._id, leaveType, fromDate: from, toDate: to, isHalfDay,
            halfDayPeriod, reason: String(reason).trim(),
            attachmentUrl, contactDuringLeave, durationHours,
        };
        const { scheduledHoursPerDay, attendancePolicy } = await validateLeavePolicyRules(emp, leaveDraft);
        await assertNoOverlappingLeave({
            employeeId: emp._id, fromDate: from, toDate: to,
            isHalfDay, halfDayPeriod,
        });
        const days = leaveType === 'short_leave'
            ? durationHours / scheduledHoursPerDay
            : isHalfDay ? 0.5 : await countPolicyLeaveDays(from, to, attendancePolicy);
        if (!Number.isFinite(days) || days <= 0) {
            res.status(400); throw new Error('The request does not include scheduled workdays');
        }
        const balance = emp.leaveBalances?.[leaveType];
        const leave = new LeaveRequest({
            ...leaveDraft,
            employeeCode: emp.employeeCode,
            employeeName: emp.fullName,
            scheduledHoursPerDay,
            numberOfDays: days,
            createdBy: req.user._id,
        });
        await leave.save();
        return {
            leave,
            warning: Number.isFinite(balance) && days > balance
                ? `Requested ${days} days exceeds balance of ${balance}` : undefined,
        };
    });
    res.status(201).json({ success: true, data: result.leave, warning: result.warning });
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
    if (!['admin', 'manager'].includes(req.user.role)) {
        const employee = await Employee.findOne({ userId: req.user._id }).select('_id');
        filter.employeeId = employee?._id || { $exists: false };
    }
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
                select: 'firstName lastName employeeCode departmentId designationId userId employmentType workLocation',
                populate: [
                    { path: 'departmentId', select: 'name' },
                    { path: 'designationId', select: 'name' },
                ],
            })
            .populate('approvedBy', 'firstName lastName')
            .sort({ fromDate: -1 }).skip(skip).limit(Number(limit)),
        LeaveRequest.countDocuments(filter),
    ]);

    const data = await Promise.all(leaves.map(async (leave) => {
        const policy = leave.employeeId
            ? await resolvePolicy(LeavePolicy, leave.employeeId, new Date(leave.fromDate))
            : null;
        return {
            ...leave.toObject(),
            leavePolicy: policy ? {
                _id: policy._id,
                name: policy.name,
                durationMonths: policy.durationMonths,
                quotas: policy.quotas,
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
    const approved = await withEmployeeLeaveLock(leave.employeeId, async () => {
        const pending = await LeaveRequest.findOne({ _id: leave._id, status: 'pending' });
        if (!pending) {
            res.status(409);
            throw new Error('This leave request has already been actioned');
        }
        const employee = await Employee.findById(pending.employeeId);
        if (!employee) { res.status(404); throw new Error('Employee not found'); }
        await validateLeavePolicyRules(employee, pending, pending._id);
        await assertNoOverlappingLeave({
            employeeId: pending.employeeId,
            fromDate: pending.fromDate,
            toDate: pending.toDate,
            excludeId: pending._id,
            isHalfDay: pending.isHalfDay,
            halfDayPeriod: pending.halfDayPeriod,
        });
        const result = await LeaveRequest.findOneAndUpdate(
            { _id: pending._id, status: 'pending' },
            { $set: { status: 'approved', approvedBy: req.user._id, approvedAt: new Date() } },
            { new: true, runValidators: true }
        );
        if (!result) {
            res.status(409);
            throw new Error('This leave request has already been actioned');
        }
        const balancePath = `leaveBalances.${result.leaveType}`;
        const balance = Number(employee.leaveBalances?.[result.leaveType]) || 0;
        const deducted = Employee.schema.path(balancePath)
            ? Math.min(balance, Number(result.numberOfDays) || 0) : 0;
        let balanceUpdated = false;
        try {
            if (deducted > 0) {
                await updateEmployeeLeaveBalance(employee._id, result, -1, deducted);
                balanceUpdated = true;
            }
            const finalized = await LeaveRequest.findOneAndUpdate(
                { _id: result._id, status: 'approved', approvedBy: req.user._id },
                { $set: { balanceDeducted: deducted } },
                { new: true, runValidators: true }
            );
            if (!finalized) throw Object.assign(new Error('Leave approval could not be finalized'), { status: 409 });
            return finalized;
        } catch (error) {
            if (balanceUpdated) await updateEmployeeLeaveBalance(employee._id, result, 1, deducted);
            await LeaveRequest.updateOne(
                { _id: result._id, status: 'approved', approvedBy: req.user._id },
                { $set: { status: 'pending', approvedBy: null, approvedAt: null } }
            );
            throw error;
        }
    });
    res.json({ success: true, data: approved });
});

export const rejectLeaveRequest = asyncHandler(async (req, res) => {
    const { reason } = req.body;
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) { res.status(404); throw new Error('Leave not found'); }
    const rejected = await withEmployeeLeaveLock(leave.employeeId, async () => {
        const result = await LeaveRequest.findOneAndUpdate(
            { _id: leave._id, status: 'pending' },
            {
                $set: {
                    status: 'rejected',
                    rejectedBy: req.user._id,
                    rejectedAt: new Date(),
                    rejectionReason: reason,
                },
            },
            { new: true, runValidators: true }
        );
        if (!result) {
            res.status(409);
            throw new Error('This leave request has already been actioned');
        }
        return result;
    });
    res.json({ success: true, data: rejected });
});

export const cancelLeaveRequest = asyncHandler(async (req, res) => {
    const existing = await LeaveRequest.findById(req.params.id);
    if (!existing) { res.status(404); throw new Error('Leave not found'); }
    if (!['admin', 'manager'].includes(req.user.role)) {
        const employee = await Employee.findById(existing.employeeId).select('userId');
        if (String(employee?.userId || '') !== String(req.user._id)) {
            res.status(403); throw new Error('You can only cancel your own leave request');
        }
    }
    const leave = await withEmployeeLeaveLock(existing.employeeId, async () => {
        const cancelled = await LeaveRequest.findOneAndUpdate(
            { _id: existing._id, status: { $in: ['pending', 'approved'] } },
            { $set: { status: 'cancelled' } },
            { new: false }
        );
        if (!cancelled) {
            res.status(400);
            throw new Error('This leave request cannot be cancelled');
        }
        if (cancelled.status === 'approved') {
            const restore = Number.isFinite(cancelled.balanceDeducted)
                ? cancelled.balanceDeducted : cancelled.numberOfDays;
            try {
                await updateEmployeeLeaveBalance(cancelled.employeeId, cancelled, 1, restore);
            } catch (error) {
                await LeaveRequest.updateOne(
                    { _id: cancelled._id, status: 'cancelled' },
                    { $set: { status: 'approved' } }
                );
                throw error;
            }
        }
        cancelled.status = 'cancelled';
        return cancelled;
    });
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