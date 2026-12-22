import express from 'express';
import {
    processPayroll, getPayrolls, getPayrollById,
    approvePayroll, markPayrollPaid,
    getEmployeePayslip, getEmployeePayrollSummary, previewPayslip,
} from '../controllers/payrollController.js';
import {
    createPerformanceTarget, deletePerformanceTarget, getPerformanceTargets,
} from '../controllers/performanceTargetController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();
router.use(protect);
const hrOnly = authorize('admin', 'manager', 'accountant');

router.route('/performance-targets')
    .get(hrOnly, getPerformanceTargets)
    .post(hrOnly, createPerformanceTarget);
router.delete('/performance-targets/:id', hrOnly, deletePerformanceTarget);
router.post('/process', hrOnly, processPayroll);
router.post('/preview', hrOnly, previewPayslip);
router.get('/', hrOnly, getPayrolls);
router.get('/employee/:employeeId/summary', hrOnly, getEmployeePayrollSummary);
router.get('/:id', hrOnly, getPayrollById);
router.patch('/:id/approve', hrOnly, approvePayroll);
router.patch('/:id/mark-paid', hrOnly, markPayrollPaid);
router.get('/:payrollId/payslip/:employeeId', getEmployeePayslip);

export default router;