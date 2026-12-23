import asyncHandler from 'express-async-handler';
import Customer from '../models/Customer.js';

export const createCustomer = asyncHandler(async (req, res) => {
    // Clean up empty string ID fields
    const payload = { ...req.body, createdBy: req.user._id };
    if (!payload.customerGroupId) delete payload.customerGroupId;
    if (!payload.assignedSalesRep) delete payload.assignedSalesRep;
    if (!payload.warehouseId) delete payload.warehouseId;

    const customer = await Customer.create(payload);
    const populated = await Customer.findById(customer._id)
        .populate('customerGroupId', 'name code color')
        .populate('assignedSalesRep', 'firstName lastName')
        .populate('warehouseId', 'name warehouseCode type');
    res.status(201).json({ success: true, data: populated });
});

export const getCustomers = asyncHandler(async (req, res) => {
    const {
        search, customerGroupId, warehouseId, status, assignedSalesRep,
        onCreditHold, isOverdue, minBalance, maxBalance,
        page = 1, limit = 20,
        sortBy = 'createdAt', sortOrder = 'desc',
    } = req.query;

    const filter = {};

    if (search) {
        filter.$or = [
            { displayName: { $regex: search, $options: 'i' } },
            { companyName: { $regex: search, $options: 'i' } },
            { customerCode: { $regex: search, $options: 'i' } },
            { 'primaryContact.name': { $regex: search, $options: 'i' } },
            { 'primaryContact.phone': { $regex: search, $options: 'i' } },
            { 'primaryContact.email': { $regex: search, $options: 'i' } },
        ];
    }
    if (customerGroupId) filter.customerGroupId = customerGroupId;
    if (warehouseId && warehouseId !== 'all') filter.warehouseId = warehouseId;
    if (status) filter.status = status;
    if (assignedSalesRep) filter.assignedSalesRep = assignedSalesRep;
    if (onCreditHold !== undefined) filter['creditStatus.onCreditHold'] = onCreditHold === 'true';
    if (isOverdue !== undefined) filter['creditStatus.isOverdue'] = isOverdue === 'true';

    const hasMin = minBalance !== undefined && minBalance !== '' && !Number.isNaN(Number(minBalance));
    const hasMax = maxBalance !== undefined && maxBalance !== '' && !Number.isNaN(Number(maxBalance));
    if (hasMin || hasMax) {
        filter['creditStatus.currentBalance'] = {};
        if (hasMin) filter['creditStatus.currentBalance'].$gte = Number(minBalance);
        if (hasMax) filter['creditStatus.currentBalance'].$lte = Number(maxBalance);
    }

    const allowedSortFields = ['createdAt', 'displayName', 'creditStatus.currentBalance', 'status', 'analytics.lastOrderDate'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    const skip = (Number(page) - 1) * Number(limit);
    const sortObj = { [safeSortBy]: sortOrder === 'asc' ? 1 : -1, _id: -1 };

    const [customers, total, summaryAgg] = await Promise.all([
        Customer.find(filter)
            .populate('customerGroupId', 'name code color')
            .populate('assignedSalesRep', 'firstName lastName')
            .populate('warehouseId', 'name warehouseCode type')
            .sort(sortObj)
            .skip(skip)
            .limit(Number(limit)),
        Customer.countDocuments(filter),
        Customer.aggregate([
            { $match: { deletedAt: null, ...filter } },
            {
                $group: {
                    _id: null,
                    totalOutstanding: { $sum: { $ifNull: ['$creditStatus.currentBalance', 0] } },
                    overdueCount: { $sum: { $cond: ['$creditStatus.isOverdue', 1, 0] } },
                    onCreditHoldCount: { $sum: { $cond: ['$creditStatus.onCreditHold', 1, 0] } },
                },
            },
        ]),
    ]);

    res.json({
        success: true,
        count: customers.length,
        total,
        page: Number(page),
        totalPages: Math.ceil(total / Number(limit)),
        summary: {
            totalOutstanding: +(summaryAgg[0]?.totalOutstanding || 0).toFixed(2),
            overdueCount: summaryAgg[0]?.overdueCount || 0,
            onCreditHoldCount: summaryAgg[0]?.onCreditHoldCount || 0,
        },
        data: customers,
    });
});

export const getCustomerById = asyncHandler(async (req, res) => {
    const customer = await Customer.findById(req.params.id)
        .populate('customerGroupId', 'name code color defaultDiscountPercent')
        .populate('assignedSalesRep', 'firstName lastName email phone')
        .populate('createdBy', 'firstName lastName')
        .populate('updatedBy', 'firstName lastName');

    if (!customer) { res.status(404); throw new Error('Customer not found'); }
    res.json({ success: true, data: customer });
});

export const updateCustomer = asyncHandler(async (req, res) => {
    const payload = { ...req.body, updatedBy: req.user._id };
    if (payload.customerGroupId === '') payload.customerGroupId = null;
    if (payload.assignedSalesRep === '') payload.assignedSalesRep = null;
    if (payload.warehouseId === '') payload.warehouseId = null;

    const customer = await Customer.findByIdAndUpdate(req.params.id, payload, {
        new: true, runValidators: true,
    })
        .populate('customerGroupId', 'name code color')
        .populate('assignedSalesRep', 'firstName lastName')
        .populate('warehouseId', 'name warehouseCode type');

    if (!customer) { res.status(404); throw new Error('Customer not found'); }
    res.json({ success: true, data: customer });
});

export const deleteCustomer = asyncHandler(async (req, res) => {
    const customer = await Customer.findById(req.params.id);
    if (!customer) { res.status(404); throw new Error('Customer not found'); }
    customer.deletedAt = new Date();
    customer.status = 'inactive';
    await customer.save();
    res.json({ success: true, message: 'Customer deleted' });
});

// Toggle credit hold
export const toggleCreditHold = asyncHandler(async (req, res) => {
    const { reason } = req.body;
    const customer = await Customer.findById(req.params.id);
    if (!customer) { res.status(404); throw new Error('Customer not found'); }

    customer.creditStatus.onCreditHold = !customer.creditStatus.onCreditHold;
    customer.creditStatus.creditHoldReason = customer.creditStatus.onCreditHold ? reason : null;
    await customer.save();

    res.json({
        success: true,
        message: customer.creditStatus.onCreditHold ? 'Customer placed on credit hold' : 'Credit hold removed',
        data: customer,
    });
});