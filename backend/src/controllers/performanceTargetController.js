import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import Employee from '../models/Employee.js';
import Designation from '../models/Designation.js';
import PerformanceTarget from '../models/PerformanceTarget.js';

const populateTarget = (query) => query
    .populate({
        path: 'employeeId',
        select: 'firstName lastName fullName displayName employeeCode designationId',
        populate: { path: 'designationId', select: 'name code' },
    })
    .populate('designationId', 'name code');

export const getPerformanceTargets = asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.year) filter.year = Number(req.query.year);
    if (req.query.periodType) filter.periodType = req.query.periodType;

    const targets = await populateTarget(PerformanceTarget.find(filter)).sort({ year: -1, periodType: 1, createdAt: -1 });
    res.json({ success: true, count: targets.length, data: targets });
});

export const createPerformanceTarget = asyncHandler(async (req, res) => {
    const {
        employeeId, designationId, periodType, year, targetMetric,
        targetValue, bonusType, bonusValue,
    } = req.body;

    if (Boolean(employeeId) === Boolean(designationId)) {
        res.status(400);
        throw new Error('Choose exactly one employee or designation for this target');
    }
    if (employeeId && !mongoose.isValidObjectId(employeeId)) {
        res.status(400); throw new Error('Select a valid employee');
    }
    if (designationId && !mongoose.isValidObjectId(designationId)) {
        res.status(400); throw new Error('Select a valid designation');
    }
    if (!['monthly', 'quarterly', 'annually'].includes(periodType)) {
        res.status(400); throw new Error('Choose a valid target period');
    }
    if (!Number.isInteger(Number(year)) || Number(year) < 2000 || Number(year) > 9999) {
        res.status(400); throw new Error('Enter a valid target year');
    }
    if (!['revenue', 'units'].includes(targetMetric)
        || !Number.isFinite(Number(targetValue)) || Number(targetValue) <= 0) {
        res.status(400); throw new Error('Enter a valid target value and metric');
    }
    if (!['fixed', 'percentage'].includes(bonusType)
        || !Number.isFinite(Number(bonusValue)) || Number(bonusValue) <= 0
        || (bonusType === 'percentage' && Number(bonusValue) > 100)) {
        res.status(400); throw new Error('Enter a valid bonus (percentage must be 100% or less)');
    }

    if (employeeId) {
        const employee = await Employee.findById(employeeId);
        if (!employee) { res.status(404); throw new Error('Employee not found'); }
    } else {
        const designation = await Designation.findById(designationId);
        if (!designation || !designation.isActive) {
            res.status(404); throw new Error('Active designation not found');
        }
    }

    const target = await PerformanceTarget.create({
        employeeId: employeeId || undefined,
        designationId: designationId || undefined,
        periodType,
        year: Number(year),
        targetMetric,
        targetValue: Number(targetValue),
        bonusType,
        bonusValue: Number(bonusValue),
        createdBy: req.user._id,
    });

    res.status(201).json({
        success: true,
        data: await populateTarget(PerformanceTarget.findById(target._id)),
    });
});

export const deletePerformanceTarget = asyncHandler(async (req, res) => {
    const target = await PerformanceTarget.findById(req.params.id);
    if (!target) { res.status(404); throw new Error('Performance target not found'); }
    target.isActive = false;
    target.deletedAt = new Date();
    await target.save();
    res.json({ success: true });
});
