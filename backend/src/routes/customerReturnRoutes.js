import express from 'express';
import {
    createReturn, getReturns, getReturnById,
    approveReturn, rejectReturn, receiveReturn,
    processReturn, issueCreditNote, completeReturn,
    getEligibleOrders, processPosReturn,
} from '../controllers/customerReturnController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();
router.use(protect);

router.post('/pos-return', authorize('admin', 'manager', 'sales_manager', 'sales_rep', 'warehouse_staff', 'staff', 'accountant'), processPosReturn);
router.get('/eligible-orders', getEligibleOrders);

router.route('/')
    .get(getReturns)
    .post(authorize('admin', 'manager', 'sales_manager', 'sales_rep', 'accountant'), createReturn);

router.route('/:id').get(getReturnById);

router.patch('/:id/approve', authorize('admin', 'manager', 'sales_manager'), approveReturn);
router.patch('/:id/reject', authorize('admin', 'manager', 'sales_manager'), rejectReturn);
router.patch('/:id/receive', authorize('admin', 'manager', 'warehouse_staff'), receiveReturn);
router.patch('/:id/process', authorize('admin', 'manager', 'warehouse_staff'), processReturn);
router.patch('/:id/issue-credit-note', authorize('admin', 'manager', 'accountant'), issueCreditNote);
router.patch('/:id/complete', authorize('admin', 'manager', 'accountant'), completeReturn);

export default router;