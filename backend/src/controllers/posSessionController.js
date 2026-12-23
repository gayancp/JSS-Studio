import asyncHandler from 'express-async-handler';
import PosSession from '../models/PosSession.js';

export const getActiveSession = asyncHandler(async (req, res) => {
    const session = await PosSession.findOne({ userId: req.user._id, status: 'open' });
    res.json({ success: true, data: session });
});

export const openSession = asyncHandler(async (req, res) => {
    const existing = await PosSession.findOne({ userId: req.user._id, status: 'open' });
    if (existing) {
        res.status(400); throw new Error('You already have an open session');
    }

    const session = new PosSession({
        userId: req.user._id,
        openingBalance: req.body.openingBalance || 0,
        notes: req.body.notes,
    });

    await session.save();
    res.status(201).json({ success: true, data: session });
});

export const closeSession = asyncHandler(async (req, res) => {
    const session = await PosSession.findOne({ userId: req.user._id, status: 'open' });
    if (!session) {
        res.status(404); throw new Error('No open session found');
    }

    const actual = Number(req.body.actualClosingBalance) || 0;
    const expected = (session.openingBalance || 0) + (session.cashSales || 0) - (session.cashExpenses || 0);

    session.status = 'closed';
    session.closedAt = new Date();
    session.expectedClosingBalance = +expected.toFixed(2);
    session.actualClosingBalance = +actual.toFixed(2);
    session.discrepancy = +(actual - expected).toFixed(2);
    session.notes = req.body.notes
        ? (session.notes ? `${session.notes}\nClosing Note: ${req.body.notes}` : req.body.notes)
        : session.notes;

    await session.save();
    res.json({ success: true, data: session });
});

export const getSessions = asyncHandler(async (req, res) => {
    const { userId, startDate, endDate, status, page = 1, limit = 50 } = req.query;
    const filter = {};

    if (userId && userId !== 'all') {
        const mongoose = (await import('mongoose')).default;
        filter.userId = mongoose.Types.ObjectId.isValid(userId)
            ? new mongoose.Types.ObjectId(userId)
            : userId;
    }
    if (status) filter.status = status;
    if (startDate || endDate) {
        filter.openedAt = {};
        if (startDate) {
            const start = new Date(startDate);
            start.setHours(0, 0, 0, 0);
            filter.openedAt.$gte = start;
        }
        if (endDate) {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            filter.openedAt.$lte = end;
        }
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [sessions, total, summaryAgg] = await Promise.all([
        PosSession.find(filter)
            .populate('userId', 'firstName lastName email role')
            .sort({ openedAt: -1 })
            .skip(skip)
            .limit(Number(limit)),
        PosSession.countDocuments(filter),
        PosSession.aggregate([
            { $match: filter },
            {
                $group: {
                    _id: null,
                    activeRegisters: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
                    totalCashSales: { $sum: { $ifNull: ['$cashSales', 0] } },
                    totalCashExpenses: { $sum: { $ifNull: ['$cashExpenses', 0] } },
                    totalDiscrepancies: {
                        $sum: {
                            $cond: [
                                { $eq: ['$status', 'closed'] },
                                {
                                    $subtract: [
                                        { $ifNull: ['$actualClosingBalance', 0] },
                                        {
                                            $subtract: [
                                                { $add: [{ $ifNull: ['$openingBalance', 0] }, { $ifNull: ['$cashSales', 0] }] },
                                                { $ifNull: ['$cashExpenses', 0] },
                                            ],
                                        },
                                    ],
                                },
                                0,
                            ],
                        },
                    },
                },
            },
        ]),
    ]);

    res.json({
        success: true,
        count: sessions.length,
        total,
        page: Number(page),
        totalPages: Math.ceil(total / Number(limit)),
        summary: {
            activeRegisters: summaryAgg[0]?.activeRegisters || 0,
            totalCashSales: +(summaryAgg[0]?.totalCashSales || 0).toFixed(2),
            totalCashExpenses: +(summaryAgg[0]?.totalCashExpenses || 0).toFixed(2),
            totalDiscrepancies: +(summaryAgg[0]?.totalDiscrepancies || 0).toFixed(2),
        },
        data: sessions,
    });
});
