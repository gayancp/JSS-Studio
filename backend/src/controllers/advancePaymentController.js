import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import AdvancePayment from '../models/AdvancePayment.js';
import Employee from '../models/Employee.js';

const paymentMethods = ['cash', 'bank_transfer', 'cheque'];
const roundMoney = (amount) => Number(Number(amount).toFixed(2));

export const getAdvancePayments = asyncHandler(async (req, res) => {
    const {
        employeeId, status, search, startDate, endDate,
        page = 1, limit = 20,
    } = req.query;
    const filter = {};
    if (employeeId) filter.employeeId = employeeId;
    if (status) filter.status = status;
    if (search?.trim()) {
        const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter.$or = [
            { advanceNumber: { $regex: escapedSearch, $options: 'i' } },
            { employeeName: { $regex: escapedSearch, $options: 'i' } },
            { employeeCode: { $regex: escapedSearch, $options: 'i' } },
        ];
    }
    if (startDate || endDate) {
        filter.issueDate = {};
        if (startDate) filter.issueDate.$gte = new Date(startDate);
        if (endDate) filter.issueDate.$lte = new Date(endDate);
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 20));
    const [advances, total, summaryRows] = await Promise.all([
        AdvancePayment.find(filter)
            .populate({
                path: 'employeeId',
                select: 'firstName lastName employeeCode departmentId designationId',
                populate: [
                    { path: 'departmentId', select: 'name' },
                    { path: 'designationId', select: 'name' },
                ],
            })
            .populate('repayments.recordedBy', 'firstName lastName')
            .sort({ issueDate: -1, createdAt: -1 })
            .skip((currentPage - 1) * pageSize)
            .limit(pageSize),
        AdvancePayment.countDocuments(filter),
        AdvancePayment.aggregate([
            { $match: { deletedAt: null } },
            {
                $group: {
                    _id: null,
                    totalAdvanced: { $sum: '$amount' },
                    totalRepaid: { $sum: '$repaidAmount' },
                    outstandingBalance: { $sum: '$outstandingBalance' },
                    activeCount: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
                },
            },
        ]),
    ]);

    res.json({
        success: true,
        count: advances.length,
        total,
        page: currentPage,
        totalPages: Math.ceil(total / pageSize),
        summary: summaryRows[0] || { totalAdvanced: 0, totalRepaid: 0, outstandingBalance: 0, activeCount: 0 },
        data: advances,
    });
});

export const createAdvancePayment = asyncHandler(async (req, res) => {
    const {
        employeeId, amount, issueDate, monthlyInstallment = 0,
        paymentMethod, bankAccountNumber, reference, notes,
    } = req.body;
    const advanceAmount = roundMoney(amount);
    const installment = roundMoney(monthlyInstallment || 0);
    const date = new Date(issueDate);

    if (!mongoose.isValidObjectId(employeeId)) {
        res.status(400); throw new Error('Select a valid employee');
    }
    if (!Number.isFinite(advanceAmount) || advanceAmount <= 0) {
        res.status(400); throw new Error('Advance amount must be greater than zero');
    }
    if (!Number.isFinite(installment) || installment < 0 || installment > advanceAmount) {
        res.status(400); throw new Error('Monthly installment must be between zero and the advance amount');
    }
    if (Number.isNaN(date.getTime())) {
        res.status(400); throw new Error('Enter a valid issue date');
    }
    if (!paymentMethods.includes(paymentMethod)) {
        res.status(400); throw new Error('Select a valid payment method');
    }
    if (paymentMethod === 'bank_transfer' && !bankAccountNumber?.trim()) {
        res.status(400); throw new Error('Enter the recipient bank account number for a bank transfer');
    }

    const employee = await Employee.findOne({ _id: employeeId, status: 'active' });
    if (!employee) {
        res.status(404); throw new Error('Active employee not found');
    }

    const advance = await AdvancePayment.create({
        employeeId: employee._id,
        employeeCode: employee.employeeCode,
        employeeName: employee.fullName,
        amount: advanceAmount,
        repaidAmount: 0,
        outstandingBalance: advanceAmount,
        issueDate: date,
        monthlyInstallment: installment,
        paymentMethod,
        bankAccountNumber: paymentMethod === 'bank_transfer' ? bankAccountNumber.trim() : undefined,
        reference,
        notes,
        createdBy: req.user._id,
    });

    res.status(201).json({ success: true, data: advance });
});

export const recordAdvanceRepayment = asyncHandler(async (req, res) => {
    const { amount, date, paymentMethod, reference, notes } = req.body;
    const repaymentAmount = roundMoney(amount);
    const repaymentDate = new Date(date);
    if (!Number.isFinite(repaymentAmount) || repaymentAmount <= 0) {
        res.status(400); throw new Error('Repayment amount must be greater than zero');
    }
    if (Number.isNaN(repaymentDate.getTime())) {
        res.status(400); throw new Error('Enter a valid repayment date');
    }
    if (!paymentMethods.includes(paymentMethod)) {
        res.status(400); throw new Error('Select a valid payment method');
    }

    const existing = await AdvancePayment.findById(req.params.id);
    if (!existing) { res.status(404); throw new Error('Advance payment not found'); }
    if (repaymentDate < existing.issueDate) {
        res.status(400); throw new Error('Repayment date cannot be before the advance issue date');
    }

    const advance = await AdvancePayment.findOneAndUpdate(
        {
            _id: req.params.id,
            status: 'active',
            outstandingBalance: { $gte: repaymentAmount },
        },
        {
            $inc: { repaidAmount: repaymentAmount, outstandingBalance: -repaymentAmount },
            $push: {
                repayments: {
                    amount: repaymentAmount,
                    date: repaymentDate,
                    paymentMethod,
                    reference,
                    notes,
                    recordedBy: req.user._id,
                },
            },
        },
        { new: true, runValidators: true },
    );
    if (!advance) {
        res.status(400); throw new Error('Repayment exceeds the outstanding balance or this advance is already settled');
    }

    const roundedBalance = roundMoney(advance.outstandingBalance);
    if (roundedBalance !== advance.outstandingBalance) {
        await AdvancePayment.updateOne(
            { _id: advance._id, outstandingBalance: advance.outstandingBalance },
            { $set: { outstandingBalance: roundedBalance } },
        );
    }
    if (roundedBalance === 0) {
        await AdvancePayment.updateOne(
            { _id: advance._id, outstandingBalance: 0, status: 'active' },
            { $set: { status: 'settled', settledAt: new Date() } },
        );
    }

    const updated = await AdvancePayment.findById(advance._id)
        .populate({
            path: 'employeeId',
            select: 'firstName lastName employeeCode departmentId designationId',
            populate: [
                { path: 'departmentId', select: 'name' },
                { path: 'designationId', select: 'name' },
            ],
        })
        .populate('repayments.recordedBy', 'firstName lastName');
    res.json({ success: true, data: updated });
});
