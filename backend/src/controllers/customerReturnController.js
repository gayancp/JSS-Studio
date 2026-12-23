import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import CustomerReturn from '../models/CustomerReturn.js';
import CreditNote from '../models/CreditNote.js';
import Customer from '../models/Customer.js';
import SalesOrder from '../models/SalesOrder.js';
import Invoice from '../models/Invoice.js';
import Product from '../models/Product.js';
import DamageRecord from '../models/DamageRecord.js';
import RepairOrder from '../models/RepairOrder.js';
import { increaseStock } from '../services/stockService.js';
import { updateCustomerBalance } from './invoiceController.js';

/**
 * POST /api/customer-returns
 */
export const createReturn = asyncHandler(async (req, res) => {
    const { customerId, items, salesOrderIds = [], invoiceIds = [], ...rest } = req.body;

    const customer = await Customer.findById(customerId);
    if (!customer) { res.status(404); throw new Error('Customer not found'); }

    // Enrich items
    const productIds = items.map((i) => i.productId);
    const products = await Product.find({ _id: { $in: productIds } });
    const pMap = new Map(products.map((p) => [p._id.toString(), p]));

    const enrichedItems = items.map((i) => {
        const p = pMap.get(i.productId);
        if (!p) throw new Error(`Product ${i.productId} not found`);
        return {
            productId: p._id,
            productCode: p.productCode,
            productName: p.name,
            unitOfMeasure: p.unitOfMeasure,
            quantityReturned: i.quantityReturned,
            unitPrice: i.unitPrice,
            reason: i.reason,
            reasonDescription: i.reasonDescription,
            refundable: i.refundable !== false,
            restockingFeePercent: i.restockingFeePercent || 0,
            salesOrderId: i.salesOrderId,
            invoiceId: i.invoiceId,
            salesOrderLineId: i.salesOrderLineId,
        };
    });

    const ret = new CustomerReturn({
        customerId: customer._id,
        customerSnapshot: {
            name: customer.displayName,
            code: customer.customerCode,
            phone: customer.primaryContact?.phone,
        },
        salesOrderIds,
        invoiceIds,
        items: enrichedItems,
        ...rest,
        createdBy: req.user._id,
    });

    await ret.save();

    const populated = await CustomerReturn.findById(ret._id)
        .populate('customerId', 'displayName customerCode')
        .populate('items.productId', 'name productCode');

    res.status(201).json({ success: true, data: populated });
});

/**
 * GET /api/customer-returns
 */
export const getReturns = asyncHandler(async (req, res) => {
    const {
        search, customerId, status, startDate, endDate,
        page = 1, limit = 20,
    } = req.query;

    const filter = {};
    if (search) {
        filter.$or = [
            { rmaNumber: { $regex: search, $options: 'i' } },
            { 'customerSnapshot.name': { $regex: search, $options: 'i' } },
        ];
    }
    if (customerId) filter.customerId = customerId;
    if (status) filter.status = status;
    if (startDate || endDate) {
        filter.requestDate = {};
        if (startDate) filter.requestDate.$gte = new Date(startDate);
        if (endDate) filter.requestDate.$lte = new Date(endDate);
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [returns, total] = await Promise.all([
        CustomerReturn.find(filter)
            .populate('customerId', 'displayName customerCode')
            .sort({ requestDate: -1 }).skip(skip).limit(Number(limit)),
        CustomerReturn.countDocuments(filter),
    ]);

    res.json({
        success: true,
        count: returns.length, total,
        page: Number(page), totalPages: Math.ceil(total / Number(limit)),
        data: returns,
    });
});

/**
 * GET /api/customer-returns/:id
 */
export const getReturnById = asyncHandler(async (req, res) => {
    const ret = await CustomerReturn.findById(req.params.id)
        .populate('customerId', 'displayName customerCode primaryContact')
        .populate('items.productId', 'name productCode unitOfMeasure')
        .populate('items.stockMovementId', 'movementNumber')
        .populate('salesOrderIds', 'orderNumber')
        .populate('invoiceIds', 'invoiceNumber')
        .populate('approvedBy', 'firstName lastName')
        .populate('receivedBy', 'firstName lastName')
        .populate('inspectedBy', 'firstName lastName')
        .populate('creditNoteId', 'creditNoteNumber amount')
        .populate('refundPaymentId', 'paymentNumber amount')
        .populate('createdBy', 'firstName lastName');

    if (!ret) { res.status(404); throw new Error('Return not found'); }
    res.json({ success: true, data: ret });
});

/**
 * PATCH /api/customer-returns/:id/approve
 */
export const approveReturn = asyncHandler(async (req, res) => {
    const ret = await CustomerReturn.findById(req.params.id);
    if (!ret) { res.status(404); throw new Error('Return not found'); }
    if (ret.status !== 'draft') {
        res.status(400); throw new Error(`Cannot approve return with status '${ret.status}'`);
    }

    ret.status = 'approved';
    ret.approvedBy = req.user._id;
    ret.approvedAt = new Date();
    await ret.save();

    res.json({ success: true, data: ret });
});

/**
 * PATCH /api/customer-returns/:id/reject
 */
export const rejectReturn = asyncHandler(async (req, res) => {
    const { reason } = req.body;
    const ret = await CustomerReturn.findById(req.params.id);
    if (!ret) { res.status(404); throw new Error('Return not found'); }

    ret.status = 'rejected';
    ret.rejectedBy = req.user._id;
    ret.rejectedAt = new Date();
    ret.rejectionReason = reason;
    await ret.save();

    res.json({ success: true, data: ret });
});

/**
 * PATCH /api/customer-returns/:id/receive
 * Mark goods as received (physically back in warehouse)
 */
export const receiveReturn = asyncHandler(async (req, res) => {
    const { warehouseId, receivedDate } = req.body;
    const ret = await CustomerReturn.findById(req.params.id);
    if (!ret) { res.status(404); throw new Error('Return not found'); }
    if (ret.status !== 'approved') {
        res.status(400); throw new Error('Return must be approved before receiving goods');
    }

    ret.status = 'received';
    ret.returnToWarehouseId = warehouseId;
    ret.receivedDate = receivedDate ? new Date(receivedDate) : new Date();
    ret.receivedBy = req.user._id;
    await ret.save();

    res.json({ success: true, data: ret });
});

/**
 * PATCH /api/customer-returns/:id/process
 * The big one: inspect items, assign disposition (restock / scrap / repair), update stock atomically
 */
export const processReturn = asyncHandler(async (req, res) => {
    const { items: itemUpdates = [], refundMethod } = req.body;

    const ret = await CustomerReturn.findById(req.params.id);
    if (!ret) { res.status(404); throw new Error('Return not found'); }
    if (!['received', 'inspecting'].includes(ret.status)) {
        res.status(400); throw new Error(`Return status must be 'received' to process, currently '${ret.status}'`);
    }

    const updatesMap = new Map(itemUpdates.map((u) => [u.itemId, u]));

    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            for (const item of ret.items) {
                const update = updatesMap.get(item._id.toString());
                if (!update) continue;

                item.condition = update.condition || item.condition;
                item.disposition = update.disposition || item.disposition;
                item.inspectionNotes = update.inspectionNotes;
                if (update.refundAmount !== undefined) item.refundAmount = +update.refundAmount;
                if (update.refundable !== undefined) item.refundable = update.refundable;

                // DISPOSITION: restock → add stock back
                if (item.disposition === 'restock' && !item.restockedAt) {
                    const product = await Product.findById(item.productId).session(session);
                    const result = await increaseStock({
                        productId: item.productId,
                        warehouseId: ret.returnToWarehouseId,
                        quantity: item.quantityReturned,
                        costPerUnit: product?.costs?.averageCost || product?.costs?.lastPurchaseCost || item.unitPrice,
                        movementType: 'sale_return',
                        sourceDocument: {
                            type: 'customer_return',
                            id: ret._id,
                            number: ret.rmaNumber,
                        },
                        reason: `Restocked from return ${ret.rmaNumber}`,
                        userId: req.user._id,
                        session,
                    });
                    item.stockMovementId = result.movement._id;
                    item.restockedAt = new Date();
                    item.restockedToWarehouseId = ret.returnToWarehouseId;
                }

                // DISPOSITION: scrap → damage register
                if (item.disposition === 'scrap' && !item.damageRecordId) {
                    const damage = new DamageRecord({
                        productId: item.productId,
                        productCode: item.productCode,
                        productName: item.productName,
                        quantity: item.quantityReturned,
                        unitOfMeasure: item.unitOfMeasure,
                        costPerUnit: item.unitPrice,
                        warehouseId: ret.returnToWarehouseId,
                        source: 'customer_return',
                        sourceDocument: {
                            type: 'customer_return',
                            id: ret._id,
                            number: ret.rmaNumber,
                        },
                        description: item.inspectionNotes || `From return ${ret.rmaNumber}`,
                        disposition: 'scrap',
                        reportedBy: req.user._id,
                        approvedBy: req.user._id,
                        approvedAt: new Date(),
                    });
                    await damage.save({ session });
                    item.damageRecordId = damage._id;
                }

                // DISPOSITION: repair → create repair order
                if (item.disposition === 'repair' && !item.repairOrderId) {
                    const repair = new RepairOrder({
                        productId: item.productId,
                        productCode: item.productCode,
                        productName: item.productName,
                        quantity: item.quantityReturned,
                        sourceType: 'customer_return',
                        customerReturnId: ret._id,
                        issueDescription: item.inspectionNotes || item.reasonDescription || 'Returned item needs repair',
                        createdBy: req.user._id,
                    });
                    await repair.save({ session });
                    item.repairOrderId = repair._id;
                }
            }

            ret.status = 'processed';
            ret.inspectedBy = req.user._id;
            if (refundMethod) ret.refundMethod = refundMethod;

            await ret.save({ session });
        });

        const populated = await CustomerReturn.findById(ret._id)
            .populate('customerId', 'displayName customerCode')
            .populate('items.productId', 'name productCode');

        res.json({ success: true, message: 'Return processed. Stock and records updated.', data: populated });
    } catch (err) {
        res.status(400);
        throw new Error(err.message || 'Failed to process return');
    } finally {
        session.endSession();
    }
});

/**
 * PATCH /api/customer-returns/:id/issue-credit-note
 * Issue a credit note for the refund amount
 */
export const issueCreditNote = asyncHandler(async (req, res) => {
    const ret = await CustomerReturn.findById(req.params.id);
    if (!ret) { res.status(404); throw new Error('Return not found'); }
    if (ret.status !== 'processed') {
        res.status(400); throw new Error('Return must be processed first');
    }
    if (ret.creditNoteId) {
        res.status(400); throw new Error('Credit note already issued for this return');
    }

    const customer = await Customer.findById(ret.customerId);

    const creditNote = new CreditNote({
        customerId: customer._id,
        customerSnapshot: {
            name: customer.displayName,
            code: customer.customerCode,
        },
        amount: ret.netRefundAmount,
        reason: 'return',
        description: `Credit note for return ${ret.rmaNumber}`,
        customerReturnId: ret._id,
        createdBy: req.user._id,
    });
    await creditNote.save();

    ret.status = 'completed';
    ret.completedDate = new Date();
    ret.refundMethod = 'credit_note';
    ret.creditNoteId = creditNote._id;
    await ret.save();

    await updateCustomerBalance(customer._id);

    res.json({ success: true, data: { return: ret, creditNote } });
});

/**
 * PATCH /api/customer-returns/:id/complete
 * Mark complete (for cases without credit note, e.g., cash refund handled separately)
 */
export const completeReturn = asyncHandler(async (req, res) => {
    const ret = await CustomerReturn.findById(req.params.id);
    if (!ret) { res.status(404); throw new Error('Return not found'); }
    if (ret.status !== 'processed') {
        res.status(400); throw new Error('Return must be processed first');
    }
    ret.status = 'completed';
    ret.completedDate = new Date();
    await ret.save();

    res.json({ success: true, data: ret });
});

/**
 * GET /api/returns/eligible-orders?customerId=...
 * Returns the customer's orders that are eligible for return
 * (delivered/invoiced/completed AND not fully returned)
 */
export const getEligibleOrders = asyncHandler(async (req, res) => {
    const { customerId } = req.query;
    if (!customerId) {
        res.status(400); throw new Error('customerId required');
    }

    // Get customer's orders that are physically delivered
    const orders = await SalesOrder.find({
        customerId,
        status: { $in: ['delivered', 'invoiced', 'completed'] },
        deletedAt: null,
    })
        .select('orderNumber orderDate items grandTotal')
        .populate('items.productId', 'name productCode')
        .sort({ orderDate: -1 });

    // Get all returns for these orders
    const orderIds = orders.map((o) => o._id);
    const returns = await CustomerReturn.find({
        salesOrderId: { $in: orderIds },
        status: { $nin: ['rejected', 'cancelled'] },
        deletedAt: null,
    }).select('salesOrderId items');

    // Build a map: orderId → { productId → totalReturned }
    const returnedMap = new Map();
    returns.forEach((ret) => {
        const orderId = ret.salesOrderId.toString();
        if (!returnedMap.has(orderId)) returnedMap.set(orderId, new Map());
        const productMap = returnedMap.get(orderId);
        ret.items.forEach((ri) => {
            const pid = ri.productId.toString();
            productMap.set(pid, (productMap.get(pid) || 0) + (ri.quantityReturned || 0));
        });
    });

    // Filter out orders where every item has been fully returned
    const eligibleOrders = orders.filter((order) => {
        const productMap = returnedMap.get(order._id.toString()) || new Map();
        return order.items.some((item) => {
            const returned = productMap.get(item.productId._id.toString()) || 0;
            return returned < item.orderedQuantity;
        });
    });

    // For each eligible order, attach remaining-returnable quantities so the UI knows
    const enriched = eligibleOrders.map((order) => {
        const productMap = returnedMap.get(order._id.toString()) || new Map();
        const items = order.items.map((item) => {
            const returned = productMap.get(item.productId._id.toString()) || 0;
            return {
                ...item.toObject(),
                alreadyReturnedQuantity: returned,
                remainingReturnableQuantity: Math.max(0, item.orderedQuantity - returned),
            };
        });
        return { ...order.toObject(), items };
    });

    res.json({ success: true, count: enriched.length, data: enriched });
});

/**
 * POST /api/returns/pos-return
 * Fast, warehouse-aware POS counter return / exchange restocking.
 */
export const processPosReturn = asyncHandler(async (req, res) => {
    const {
        warehouseId, customerId, salesOrderId, invoiceId, invoiceNumber,
        items, notes, isExchange = false,
    } = req.body;

    if (!warehouseId) {
        res.status(400);
        throw new Error('Warehouse / Branch is required for POS return');
    }
    if (!Array.isArray(items) || items.length === 0) {
        res.status(400);
        throw new Error('At least one return item is required');
    }

    const session = await mongoose.startSession();
    let createdReturn = null;
    let totalCredit = 0;

    try {
        await session.withTransaction(async () => {
            const customer = customerId ? await Customer.findById(customerId).session(session) : null;
            const preparedItems = [];

            for (let idx = 0; idx < items.length; idx++) {
                const it = items[idx];
                const qty = Math.max(0, Number(it.quantity) || 0);
                if (!it.productId || qty <= 0) continue;

                const product = await Product.findById(it.productId).session(session);
                if (!product) {
                    throw new Error(`Product not found for return item #${idx + 1}`);
                }

                const unitPrice = Math.max(0, Number(it.unitPrice ?? product.basePrice ?? 0));
                const refundAmount = +(qty * unitPrice).toFixed(2);
                totalCredit = +(totalCredit + refundAmount).toFixed(2);

                const stockResult = await increaseStock({
                    productId: product._id,
                    warehouseId,
                    quantity: qty,
                    costPerUnit: product.costs?.averageCost || product.costs?.lastPurchaseCost || unitPrice,
                    movementType: 'sale_return',
                    sourceDocument: {
                        type: 'customer_return',
                        id: invoiceId || salesOrderId || product._id,
                        number: invoiceNumber || 'POS-RETURN',
                    },
                    reason: invoiceNumber
                        ? `Return from Invoice ${invoiceNumber}`
                        : 'POS / Order Return',
                    userId: req.user._id,
                    session,
                });

                preparedItems.push({
                    lineNumber: idx + 1,
                    productId: product._id,
                    productCode: product.productCode,
                    productName: product.name,
                    salesOrderId: salesOrderId || undefined,
                    invoiceId: invoiceId || undefined,
                    quantityReturned: qty,
                    unitOfMeasure: product.unitOfMeasure || 'pc',
                    unitPrice,
                    reason: it.reason || 'customer_changed_mind',
                    condition: 'resellable',
                    disposition: 'restock',
                    refundable: true,
                    refundAmount,
                    stockMovementId: stockResult.movement._id,
                    restockedAt: new Date(),
                    restockedToWarehouseId: warehouseId,
                });
            }

            if (preparedItems.length === 0) {
                throw new Error('No valid return items to process');
            }

            if (customer) {
                const ret = new CustomerReturn({
                    customerId: customer._id,
                    customerSnapshot: {
                        name: customer.displayName,
                        code: customer.customerCode,
                        phone: customer.primaryContact?.phone,
                    },
                    salesOrderIds: salesOrderId ? [salesOrderId] : [],
                    invoiceIds: invoiceId ? [invoiceId] : [],
                    requestDate: new Date(),
                    receivedDate: new Date(),
                    completedDate: new Date(),
                    items: preparedItems,
                    totalReturnValue: totalCredit,
                    totalRefundAmount: totalCredit,
                    returnToWarehouseId: warehouseId,
                    status: 'completed',
                    resolution: isExchange ? 'exchange' : 'refund',
                    customerNotes: notes || (invoiceNumber ? `Return for ${invoiceNumber}` : 'POS / Order Return'),
                    createdBy: req.user._id,
                });
                await ret.save({ session });
                createdReturn = ret;
            }

            // Keep linked Invoice balance & Customer outstanding balance synced (for non-exchange returns)
            if (invoiceId && !isExchange) {
                const InvoiceModel = (await import('../models/Invoice.js')).default;
                const { updateCustomerBalance } = await import('./paymentController.js');
                const inv = await InvoiceModel.findById(invoiceId).session(session);
                if (inv) {
                    const currentBalance = Number(inv.balanceDue) || 0;
                    const newBalance = Math.max(0, +(currentBalance - totalCredit).toFixed(2));
                    inv.balanceDue = newBalance;
                    if (newBalance === 0 && inv.paymentStatus !== 'paid') {
                        inv.paymentStatus = 'paid';
                        inv.fullyPaidAt = new Date();
                    }
                    await inv.save({ session });
                }
                if (customer) {
                    await updateCustomerBalance(customer._id, session);
                }
            }
        });
    } finally {
        session.endSession();
    }

    res.status(201).json({
        success: true,
        message: `Returned ${items.length} item(s) and restocked to selected branch`,
        data: {
            returnId: createdReturn?._id || null,
            rmaNumber: createdReturn?.rmaNumber || null,
            totalCredit,
            warehouseId,
        },
    });
});