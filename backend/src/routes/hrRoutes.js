import express from 'express';
import {
    createDepartment, getDepartments, updateDepartment, deleteDepartment,
    createDesignation, getDesignations, updateDesignation, deleteDesignation,
    createEmployee, getEmployees, getEmployeeById, updateEmployee, deleteEmployee,
    createShift, getShifts, updateShift, deleteShift,
    createAttendancePolicy, getAttendancePolicies, updateAttendancePolicy, deleteAttendancePolicy,
    createLeavePolicy, getLeavePolicies, updateLeavePolicy, deleteLeavePolicy,
    markAttendance, getAttendance, bulkMarkAttendance,
    createLeaveRequest, getLeaveRequests, approveLeaveRequest, rejectLeaveRequest, cancelLeaveRequest,
    createHoliday, getHolidays, updateHoliday, deleteHoliday,
    createSalaryStructure, getSalaryStructures, updateSalaryStructure, deleteSalaryStructure,
} from '../controllers/hrController.js';
import {
    createAdvancePayment, getAdvancePayments, recordAdvanceRepayment,
} from '../controllers/advancePaymentController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();
router.use(protect);

const hrOnly = authorize('admin', 'manager');
const advanceManagers = authorize('admin', 'manager', 'accountant');

// Departments
router.route('/departments').get(getDepartments).post(hrOnly, createDepartment);
router.route('/departments/:id').put(hrOnly, updateDepartment).delete(hrOnly, deleteDepartment);

// Designations
router.route('/designations').get(getDesignations).post(hrOnly, createDesignation);
router.route('/designations/:id').put(hrOnly, updateDesignation).delete(hrOnly, deleteDesignation);

// Employees
router.route('/employees').get(getEmployees).post(hrOnly, createEmployee);
router.route('/employees/:id').get(getEmployeeById).put(hrOnly, updateEmployee).delete(hrOnly, deleteEmployee);

// Shifts
router.route('/shifts').get(getShifts).post(hrOnly, createShift);
router.route('/shifts/:id').put(hrOnly, updateShift).delete(hrOnly, deleteShift);

// Attendance policies
router.route('/attendance-policies').get(getAttendancePolicies).post(hrOnly, createAttendancePolicy);
router.route('/attendance-policies/:id').put(hrOnly, updateAttendancePolicy).delete(hrOnly, deleteAttendancePolicy);

// Leave policies
router.route('/leave-policies').get(getLeavePolicies).post(hrOnly, createLeavePolicy);
router.route('/leave-policies/:id').put(hrOnly, updateLeavePolicy).delete(hrOnly, deleteLeavePolicy);

// Employee advances
router.route('/advances').get(advanceManagers, getAdvancePayments).post(advanceManagers, createAdvancePayment);
router.patch('/advances/:id/repayments', advanceManagers, recordAdvanceRepayment);

// Attendance
router.route('/attendance').get(getAttendance).post(hrOnly, markAttendance);
router.post('/attendance/bulk', hrOnly, bulkMarkAttendance);

// Leave
router.route('/leaves').get(getLeaveRequests).post(createLeaveRequest);
router.patch('/leaves/:id/approve', hrOnly, approveLeaveRequest);
router.patch('/leaves/:id/reject', hrOnly, rejectLeaveRequest);
router.patch('/leaves/:id/cancel', cancelLeaveRequest);

// Holidays
router.route('/holidays').get(getHolidays).post(hrOnly, createHoliday);
router.route('/holidays/:id').put(hrOnly, updateHoliday).delete(hrOnly, deleteHoliday);

// Salary structures
router.route('/salary-structures').get(getSalaryStructures).post(hrOnly, createSalaryStructure);
router.route('/salary-structures/:id').put(hrOnly, updateSalaryStructure).delete(hrOnly, deleteSalaryStructure);

export default router;