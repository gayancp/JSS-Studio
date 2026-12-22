import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import Payroll from '../models/Payroll.js';
import Employee from '../models/Employee.js';
import AdvancePayment from '../models/AdvancePayment.js';
import Attendance from '../models/Attendance.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Holiday from '../models/Holiday.js';
import { calculatePayslip } from '../services/payrollCalculator.js';
import SalesOrder from '../models/SalesOrder.js';
import Expense from '../models/Expense.js';
import AttendancePolicy from '../models/AttendancePolicy.js';
import LeavePolicy from '../models/LeavePolicy.js';
import PerformanceTarget from '../models/PerformanceTarget.js';
import {
    calculateAttendancePolicyAmounts,
    calculateLeavePolicyAmounts,
    colomboDateKey,
    resolvePolicy,
} from '../services/policyCalculations.js';

/**
 * Get total sales commission for employee in a month
 */
const getEmployeeCommission = async (userId, year, month, rate = 0) => {
    if (!userId || rate <= 0) return 0;

    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0, 23, 59, 59);

    // Only count invoiced/completed orders for commission
    const orders = await SalesOrder.find({
        salesRepId: userId,
        status: { $in: ['invoiced', 'completed'] },
        orderDate: { $gte: start, $lte: end },
    });

    const totalSales = orders.reduce((sum, order) => sum + (order.grandTotal || 0), 0);
    return +(totalSales * (rate / 100)).toFixed(2);
};

const getPerformanceBonuses = async (payrollEmployees, year, month) => {
    const targets = await PerformanceTarget.find({ year, isActive: true });
    const payableTargets = targets.filter((target) => (
        target.periodType === 'monthly'
        || (target.periodType === 'quarterly' && month % 3 === 0)
        || (target.periodType === 'annually' && month === 12)
    ));
    const bonusesByEmployee = new Map();
    const designationMembers = new Map();

    for (const target of payableTargets) {
        let periodStart;
        let periodEnd;
        if (target.periodType === 'monthly') {
            periodStart = new Date(year, month - 1, 1);
            periodEnd = new Date(year, month, 1);
        } else if (target.periodType === 'quarterly') {
            periodStart = new Date(year, month - 3, 1);
            periodEnd = new Date(year, month, 1);
        } else {
            periodStart = new Date(year, 0, 1);
            periodEnd = new Date(year + 1, 0, 1);
        }

        let assignedEmployees;
        if (target.employeeId) {
            const employee = await Employee.findById(target.employeeId).select('_id userId');
            assignedEmployees = employee ? [employee] : [];
        } else {
            const designationId = target.designationId.toString();
            if (!designationMembers.has(designationId)) {
                designationMembers.set(designationId, await Employee.find({
                    designationId: target.designationId,
                    status: { $in: ['active', 'on_leave', 'probation'] },
                }).select('_id userId'));
            }
            assignedEmployees = designationMembers.get(designationId);
        }

        const salesRepIds = assignedEmployees.map((employee) => employee.userId).filter(Boolean);
        if (!salesRepIds.length) continue;

        const orders = await SalesOrder.find({
            salesRepId: { $in: salesRepIds },
            status: { $in: ['invoiced', 'completed'] },
            orderDate: { $gte: periodStart, $lt: periodEnd },
        }).select('grandTotal items.orderedQuantity');
        const achieved = orders.reduce((total, order) => (
            total + (target.targetMetric === 'revenue'
                ? (order.grandTotal || 0)
                : order.items.reduce((units, item) => units + (item.orderedQuantity || 0), 0))
        ), 0);
        if (achieved < target.targetValue) continue;

        for (const employee of payrollEmployees) {
            const assigned = target.employeeId
                ? employee._id.toString() === target.employeeId.toString()
                : employee.designationId?.toString() === target.designationId.toString();
            if (!assigned) continue;

            const amount = target.bonusType === 'fixed'
                ? target.bonusValue
                : (employee.basicSalary || 0) * target.bonusValue / 100;
            if (amount <= 0) continue;
            const employeeKey = employee._id.toString();
            const earnings = bonusesByEmployee.get(employeeKey) || [];
            earnings.push({
                name: `Performance bonus · ${target.periodType} ${target.targetMetric} target`,
                amount: +amount.toFixed(2),
                type: 'bonus',
                isTaxable: true,
                isEpfable: false,
                source: 'performance_target',
            });
            bonusesByEmployee.set(employeeKey, earnings);
        }
    }
    return bonusesByEmployee;
};

/**
 * Helper: count working days in a month (excluding Sundays and holidays)
 */
const countWorkingDays = async (year, month) => {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0);

    const holidays = await Holiday.find({
        date: { $gte: start, $lte: end },
        type: { $in: ['public', 'national', 'poya', 'religious'] },
    }).select('date');

    const holidayDates = new Set(holidays.map((h) => new Date(h.date).toDateString()));

    let count = 0;
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const dayOfWeek = d.getDay();
        if (dayOfWeek === 0) continue; // Skip Sundays
        if (holidayDates.has(d.toDateString())) continue;
        count++;
    }
    return count;
};

/**
 * Get attendance summary for employee in a month
 */
const getEmployeeMonthAttendance = async (employeeId, year, month) => {
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 0, 23, 59, 59);

    const records = await Attendance.find({
        employeeId,
        date: { $gte: start, $lte: end },
    }).populate('shiftId', 'breakMinutes');

    let daysPresent = 0;
    let daysAbsent = 0;
    let halfDays = 0;
    let overtimeMinutes = 0;

    records.forEach((r) => {
        if (r.status === 'present' || r.status === 'late') daysPresent++;
        else if (r.status === 'half_day') halfDays++;
        else if (r.status === 'absent') daysAbsent++;
        overtimeMinutes += r.overtimeMinutes || 0;
    });

    // Get approved leaves in this period
    const approvedLeaves = await LeaveRequest.find({
        employeeId, status: 'approved',
        fromDate: { $lte: end },
        toDate: { $gte: start },
    });

    let leaveDays = 0;
    let unpaidLeaveDays = 0;
    approvedLeaves.forEach((l) => {
        // Calculate overlap
        const lFrom = new Date(Math.max(l.fromDate, start));
        const lTo = new Date(Math.min(l.toDate, end));
        const overlapDays = Math.max(0, Math.floor((lTo - lFrom) / (1000 * 60 * 60 * 24)) + 1);
        const actualDays = l.isHalfDay ? Math.min(0.5, overlapDays) : overlapDays;
        leaveDays += actualDays;
        if (l.leaveType === 'unpaid') unpaidLeaveDays += actualDays;
    });

    return {
        daysPresent: daysPresent + halfDays * 0.5,
        daysAbsent,
        leaveDays,
        unpaidLeaveDays,
        overtimeHours: +(overtimeMinutes / 60).toFixed(2),
        attendanceRecords: records,
        approvedLeaves,
    };
};

const getPolicyAdjustments = async (employee, attendance, year, month) => {
    const periodStart = new Date(Date.UTC(year, month - 1, 1));
    const periodEnd = new Date(Date.UTC(year, month, 0));
    const [attendancePolicy, leavePolicy] = await Promise.all([
        resolvePolicy(AttendancePolicy, employee, periodEnd),
        resolvePolicy(LeavePolicy, employee, periodEnd),
    ]);

    let attendanceAmounts = null;
    if (attendancePolicy) {
        const holidays = await Holiday.find({
            isActive: true, date: { $gte: periodStart, $lte: periodEnd },
        }).select('date');
        const approvedLeaveDates = [];
        for (const leave of attendance.approvedLeaves) {
            for (let cursor = new Date(`${colomboDateKey(leave.fromDate)}T00:00:00.000Z`);
                cursor <= new Date(`${colomboDateKey(leave.toDate)}T00:00:00.000Z`);
                cursor.setUTCDate(cursor.getUTCDate() + 1)) {
                approvedLeaveDates.push(cursor.toISOString().slice(0, 10));
            }
        }
        attendanceAmounts = calculateAttendancePolicyAmounts({
            policy: attendancePolicy,
            attendance: attendance.attendanceRecords.map((record) => ({
                date: record.date,
                status: record.status,
                leaveId: record.leaveId,
                checkInTime: record.checkInTime,
                lateMinutes: record.lateMinutes,
                overtimeMinutes: record.overtimeMinutes,
                overtimeApproved: record.overtimeApproved,
                totalWorkedMinutes: record.totalWorkedMinutes,
                breakDeducted: record.breakDeducted,
                breakMinutes: record.shiftId?.breakMinutes,
            })),
            approvedLeaveDates,
            holidays: holidays.map((holiday) => holiday.date),
            periodStart,
            periodEnd,
            basicSalary: employee.basicSalary,
        });
    }

    let leaveAmounts = null;
    if (leavePolicy) {
        const leaves = await LeaveRequest.find({
            employeeId: employee._id,
            status: 'approved',
            fromDate: { $lte: periodEnd },
            toDate: { $gte: leavePolicy.effectiveFrom },
        });
        const shortLeave = leaves.find((leave) => leave.leaveType === 'short_leave');
        leaveAmounts = calculateLeavePolicyAmounts({
            policy: leavePolicy,
            leaves,
            periodStart,
            periodEnd,
            scheduledHoursPerDay: attendancePolicy?.workingHours?.hoursPerDay
                || shortLeave?.scheduledHoursPerDay || 8,
        });
    }
    return { attendanceAmounts, leaveAmounts };
};

const calculateEmployeePayslip = ({
    employee, attendance, commission, policyAdjustments, workingDays, overtimeRatePerHour,
    performanceBonuses = [],
}) => {
    const earnings = [];
    if (employee.salaryStructureId?.components) {
        employee.salaryStructureId.components
            .filter((component) => component.type === 'earning')
            .forEach((component) => {
                const amount = component.calculationType === 'fixed'
                    ? component.amount || 0
                    : component.calculationType === 'percentage_of_basic'
                        ? employee.basicSalary * (component.percentage || 0) / 100 : 0;
                earnings.push({
                    name: component.name,
                    amount,
                    type: 'allowance',
                    isTaxable: component.isTaxable !== false,
                    isEpfable: true,
                });
            });
    }
    if (commission > 0) {
        earnings.push({ name: 'Sales Commission', amount: commission, type: 'bonus', isTaxable: true, isEpfable: false });
    }
    earnings.push(...performanceBonuses);

    const deductions = [];
    const attendanceAmounts = policyAdjustments.attendanceAmounts;
    const leaveAmounts = policyAdjustments.leaveAmounts;
    if (attendanceAmounts?.overtimeAmount > 0) {
        earnings.push({
            name: 'Overtime',
            amount: attendanceAmounts.overtimeAmount,
            type: 'overtime',
            isTaxable: true,
            isEpfable: false,
        });
    }
    if (leaveAmounts?.encashment > 0) {
        earnings.push({
            name: 'Unused Leave Encashment',
            amount: leaveAmounts.encashment,
            type: 'allowance',
            isTaxable: true,
            isEpfable: false,
        });
    }
    if (attendanceAmounts?.lateDeduction > 0) {
        deductions.push({ name: 'Late Deductions', amount: attendanceAmounts.lateDeduction, type: 'late_deduction' });
    }
    if (attendanceAmounts?.absenceDeduction > 0) {
        deductions.push({ name: 'Absence Deductions', amount: attendanceAmounts.absenceDeduction, type: 'absence_deduction' });
    }
    if (leaveAmounts?.excessDeduction > 0) {
        deductions.push({ name: 'Excess Leave Deductions', amount: leaveAmounts.excessDeduction, type: 'excess_leave' });
    }

    const policyOvertime = Boolean(attendanceAmounts);
    const overtimeHours = policyOvertime ? attendanceAmounts.overtimeHours : attendance.overtimeHours;
    const result = calculatePayslip({
        basicSalary: employee.basicSalary,
        earnings,
        otherDeductions: deductions,
        attendance: {
            workingDays: attendanceAmounts?.scheduledDays ?? workingDays,
            daysPresent: attendance.daysPresent,
            unpaidLeaveDays: attendance.unpaidLeaveDays,
            overtimeHours: policyOvertime ? 0 : overtimeHours,
        },
        overtimeRate: policyOvertime ? 0 : overtimeRatePerHour,
    });
    return {
        calculation: result,
        workingDays: attendanceAmounts?.scheduledDays ?? workingDays,
        overtimeHours,
        daysPresent: attendanceAmounts?.daysPresent ?? attendance.daysPresent,
    };
};

/**
 * POST /api/payroll/process
 * Process monthly payroll — generate payslips for all active employees
 */
export const processPayroll = asyncHandler(async (req, res) => {
    const { periodMonth, periodYear, includeEmployeeIds, overtimeRatePerHour = 0 } = req.body;

    if (!Number.isInteger(Number(periodMonth)) || Number(periodMonth) < 1 || Number(periodMonth) > 12
        || !Number.isInteger(Number(periodYear)) || Number(periodYear) < 2000) {
        res.status(400); throw new Error('A valid payroll month and year are required');
    }
    if (!Number.isFinite(Number(overtimeRatePerHour)) || Number(overtimeRatePerHour) < 0) {
        res.status(400); throw new Error('overtimeRatePerHour must be a non-negative number');
    }

    // Check if payroll for this period already exists
    const existing = await Payroll.findOne({ periodMonth, periodYear, deletedAt: null });
    if (existing && existing.status !== 'draft') {
        res.status(400); throw new Error(`Payroll for ${periodMonth}/${periodYear} already ${existing.status}`);
    }

    // Delete old draft if exists
    if (existing) await Payroll.deleteOne({ _id: existing._id });

    // Get active employees
    const filter = { status: { $in: ['active', 'on_leave', 'probation'] } };
    if (includeEmployeeIds?.length) filter._id = { $in: includeEmployeeIds };

    const employees = await Employee.find(filter).populate('salaryStructureId');
    if (employees.length === 0) {
        res.status(400); throw new Error('No active employees found for payroll');
    }

    const workingDays = await countWorkingDays(periodYear, periodMonth);
    const performanceBonuses = await getPerformanceBonuses(employees, Number(periodYear), Number(periodMonth));

    const payslips = [];

    for (const emp of employees) {
        if (!emp.basicSalary || emp.basicSalary <= 0) continue; // skip if no basic salary set

        const [attendance, commission] = await Promise.all([
            getEmployeeMonthAttendance(emp._id, periodYear, periodMonth),
            getEmployeeCommission(emp.userId, periodYear, periodMonth, emp.commissionRate || 0),
        ]);
        const policyAdjustments = await getPolicyAdjustments(emp, attendance, periodYear, periodMonth);
        const result = calculateEmployeePayslip({
            employee: emp, attendance, commission, policyAdjustments, workingDays, overtimeRatePerHour,
            performanceBonuses: performanceBonuses.get(emp._id.toString()) || [],
        });
        const calc = result.calculation;

        payslips.push({
            employeeId: emp._id,
            employeeCode: emp.employeeCode,
            employeeName: emp.fullName,
            workingDays: result.workingDays,
            daysPresent: result.daysPresent,
            daysAbsent: attendance.daysAbsent,
            leaveDays: attendance.leaveDays,
            unpaidLeaveDays: attendance.unpaidLeaveDays,
            overtimeHours: result.overtimeHours,
            basicSalary: emp.basicSalary,
            earnings: calc.earnings,
            grossEarnings: calc.grossEarnings,
            deductions: calc.deductions,
            totalDeductions: calc.totalDeductions,
            epfEmployeeContribution: calc.epfEmployeeContribution,
            epfEmployerContribution: calc.epfEmployerContribution,
            etfContribution: calc.etfContribution,
            apitAmount: calc.apitAmount,
            netPay: calc.netPay,
            paymentStatus: calc.reviewFlags.length ? 'on_hold' : 'pending',
            reviewFlags: calc.reviewFlags,
        });
    }

    const periodStartDate = new Date(periodYear, periodMonth - 1, 1);
    const periodEndDate = new Date(periodYear, periodMonth, 0);

    const payroll = new Payroll({
        periodMonth, periodYear, periodStartDate, periodEndDate,
        payslips,
        status: 'processed',
        processedAt: new Date(),
        processedBy: req.user._id,
        createdBy: req.user._id,
    });
    await payroll.save();

    res.status(201).json({ success: true, data: payroll });
});

export const getPayrolls = asyncHandler(async (req, res) => {
    const { year, status, page = 1, limit = 12 } = req.query;
    const filter = {};
    if (year) filter.periodYear = Number(year);
    if (status) filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);

    const [list, total] = await Promise.all([
        Payroll.find(filter)
            .select('-payslips') // exclude payslips for list view
            .sort({ periodYear: -1, periodMonth: -1 })
            .skip(skip).limit(Number(limit)),
        Payroll.countDocuments(filter),
    ]);

    res.json({
        success: true, count: list.length, total,
        page: Number(page), totalPages: Math.ceil(total / Number(limit)),
        data: list,
    });
});

export const getEmployeePayrollSummary = asyncHandler(async (req, res) => {
    const { employeeId } = req.params;
    const year = req.query.year === undefined || req.query.year === 'all'
        ? null
        : Number(req.query.year);

    if (!mongoose.isValidObjectId(employeeId)) {
        res.status(400); throw new Error('Select a valid employee');
    }
    if (year !== null && (!Number.isInteger(year) || year < 1900 || year > 9999)) {
        res.status(400); throw new Error('Enter a valid payroll year');
    }

    const employee = await Employee.findById(employeeId).select('_id');
    if (!employee) { res.status(404); throw new Error('Employee not found'); }

    const payrollFilter = { 'payslips.employeeId': employee._id };
    if (year !== null) payrollFilter.periodYear = year;

    const [payrolls, advanceRows] = await Promise.all([
        Payroll.find(payrollFilter)
            .select('payrollNumber periodMonth periodYear status payslips')
            .sort({ periodYear: -1, periodMonth: -1 }),
        AdvancePayment.aggregate([
            { $match: { employeeId: employee._id, deletedAt: null } },
            {
                $group: {
                    _id: null,
                    totalIssued: { $sum: '$amount' },
                    totalRepaid: { $sum: '$repaidAmount' },
                    outstandingBalance: { $sum: '$outstandingBalance' },
                    activeCount: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
                    count: { $sum: 1 },
                },
            },
        ]),
    ]);

    const periods = payrolls.map((payroll) => {
        const payslip = payroll.payslips.find((item) => item.employeeId.toString() === employeeId);
        return {
            payrollId: payroll._id,
            payrollNumber: payroll.payrollNumber,
            periodMonth: payroll.periodMonth,
            periodYear: payroll.periodYear,
            status: payroll.status,
            grossEarnings: payslip.grossEarnings || 0,
            performanceBonus: (payslip.earnings || [])
                .filter((earning) => earning.source === 'performance_target')
                .reduce((sum, earning) => sum + (earning.amount || 0), 0),
            totalDeductions: payslip.totalDeductions || 0,
            epfEmployeeContribution: payslip.epfEmployeeContribution || 0,
            epfEmployerContribution: payslip.epfEmployerContribution || 0,
            etfContribution: payslip.etfContribution || 0,
            apitAmount: payslip.apitAmount || 0,
            advanceDeducted: payslip.advanceDeducted || 0,
            netPay: payslip.netPay || 0,
        };
    });

    const totals = periods.reduce((result, period) => {
        result.grossEarnings += period.grossEarnings;
        result.performanceBonus += period.performanceBonus;
        result.totalDeductions += period.totalDeductions;
        result.epfEmployeeContribution += period.epfEmployeeContribution;
        result.epfEmployerContribution += period.epfEmployerContribution;
        result.etfContribution += period.etfContribution;
        result.apitAmount += period.apitAmount;
        result.advanceDeducted += period.advanceDeducted;
        result.netPay += period.netPay;
        return result;
    }, {
        grossEarnings: 0,
        performanceBonus: 0,
        totalDeductions: 0,
        epfEmployeeContribution: 0,
        epfEmployerContribution: 0,
        etfContribution: 0,
        apitAmount: 0,
        advanceDeducted: 0,
        netPay: 0,
    });

    Object.keys(totals).forEach((key) => { totals[key] = +totals[key].toFixed(2); });
    const advances = advanceRows[0] || {
        totalIssued: 0, totalRepaid: 0, outstandingBalance: 0, activeCount: 0, count: 0,
    };

    res.json({
        success: true,
        data: { year: year ?? 'all', totals, advances, periods },
    });
});

export const getPayrollById = asyncHandler(async (req, res) => {
    const p = await Payroll.findById(req.params.id)
        .populate('processedBy', 'firstName lastName')
        .populate('approvedBy', 'firstName lastName');
    if (!p) { res.status(404); throw new Error('Payroll not found'); }
    res.json({ success: true, data: p });
});

export const approvePayroll = asyncHandler(async (req, res) => {
    const p = await Payroll.findById(req.params.id);
    if (!p) { res.status(404); throw new Error('Payroll not found'); }
    if (p.status !== 'processed') {
        res.status(400); throw new Error(`Cannot approve payroll with status '${p.status}'`);
    }
    p.status = 'approved';
    p.approvedBy = req.user._id;
    p.approvedAt = new Date();
    await p.save();
    res.json({ success: true, data: p });
});

export const markPayrollPaid = asyncHandler(async (req, res) => {
    const p = await Payroll.findById(req.params.id);
    if (!p) { res.status(404); throw new Error('Payroll not found'); }
    if (p.status !== 'approved') {
        res.status(400); throw new Error('Payroll must be approved before marking paid');
    }
    p.status = 'paid';
    p.paidAt = new Date();
    p.payslips.forEach((ps) => {
        ps.paymentStatus = 'paid';
        ps.paidAt = new Date();
    });
    await p.save();

    // Auto-create Expense record for salary payout
    try {
        const totalNetPay = p.payslips.reduce((sum, ps) => sum + (ps.netPay || 0), 0);
        if (totalNetPay > 0) {
            await Expense.create({
                date: p.paidAt || new Date(),
                category: 'Salary',
                amount: +totalNetPay.toFixed(2),
                paymentMethod: 'bank_transfer',
                reference: p.payrollNumber,
                description: `Payroll ${p.payrollNumber} — ${p.periodMonth}/${p.periodYear} (${p.payslips.length} employees)`,
                status: 'paid',
                createdBy: req.user._id,
            });
        }
    } catch (expErr) {
        console.warn('Could not auto-create salary expense:', expErr.message);
    }

    res.json({ success: true, data: p });
});


export const getEmployeePayslip = asyncHandler(async (req, res) => {
    const { payrollId, employeeId } = req.params;
    const p = await Payroll.findById(payrollId);
    if (!p) { res.status(404); throw new Error('Payroll not found'); }

    const payslip = p.payslips.find((ps) => ps.employeeId.toString() === employeeId);
    if (!payslip) { res.status(404); throw new Error('Payslip not found for this employee'); }

    const employee = await Employee.findById(employeeId).populate('departmentId designationId');

    res.json({
        success: true,
        data: {
            payslip,
            payroll: {
                payrollNumber: p.payrollNumber,
                periodMonth: p.periodMonth,
                periodYear: p.periodYear,
                periodStartDate: p.periodStartDate,
                periodEndDate: p.periodEndDate,
            },
            employee: {
                firstName: employee?.firstName,
                lastName: employee?.lastName,
                employeeCode: employee?.employeeCode,
                department: employee?.departmentId?.name,
                designation: employee?.designationId?.name,
                epfNumber: employee?.epfNumber,
                bankDetails: employee?.bankDetails,
            },
        },
    });
});

/**
 * Preview calculation for a single employee (doesn't save)
 */
export const previewPayslip = asyncHandler(async (req, res) => {
    const { employeeId, periodMonth, periodYear, overtimeRatePerHour = 0 } = req.body;

    if (!employeeId || !Number.isInteger(Number(periodMonth)) || Number(periodMonth) < 1
        || Number(periodMonth) > 12 || !Number.isInteger(Number(periodYear)) || Number(periodYear) < 2000
        || !Number.isFinite(Number(overtimeRatePerHour)) || Number(overtimeRatePerHour) < 0) {
        res.status(400);
        throw new Error('Provide an employee, valid payroll month/year and a non-negative overtime rate');
    }
    const emp = await Employee.findById(employeeId).populate('salaryStructureId');
    if (!emp) { res.status(404); throw new Error('Employee not found'); }

    const workingDays = await countWorkingDays(periodYear, periodMonth);
    const [attendance, commission] = await Promise.all([
        getEmployeeMonthAttendance(emp._id, periodYear, periodMonth),
        getEmployeeCommission(emp.userId, periodYear, periodMonth, emp.commissionRate || 0),
    ]);
    const performanceBonuses = await getPerformanceBonuses([emp], Number(periodYear), Number(periodMonth));
    const policyAdjustments = await getPolicyAdjustments(emp, attendance, periodYear, periodMonth);
    const result = calculateEmployeePayslip({
        employee: emp, attendance, commission, policyAdjustments, workingDays, overtimeRatePerHour,
        performanceBonuses: performanceBonuses.get(emp._id.toString()) || [],
    });

    res.json({
        success: true,
        data: {
            employee: emp,
            workingDays: result.workingDays,
            overtimeHours: result.overtimeHours,
            attendance: { ...attendance, daysPresent: result.daysPresent },
            calculation: result.calculation,
        },
    });
});