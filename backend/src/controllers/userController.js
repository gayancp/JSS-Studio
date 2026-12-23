import asyncHandler from 'express-async-handler';
import User from '../models/User.js';

export const getUsers = asyncHandler(async (req, res) => {
    const { role, search, isActive, page = 1, limit = 100 } = req.query;
    const filter = {};

    if (role) filter.role = role;
    if (isActive && isActive !== '') {
        filter.isActive = isActive === 'true';
    }
    if (search) {
        filter.$or = [
            { firstName: { $regex: search, $options: 'i' } },
            { lastName: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } },
        ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [users, total] = await Promise.all([
        User.find(filter).sort({ firstName: 1 }).skip(skip).limit(Number(limit)),
        User.countDocuments(filter),
    ]);

    res.json({ success: true, count: users.length, total, data: users });
});

export const getUserById = asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) { res.status(404); throw new Error('User not found'); }
    res.json({ success: true, data: user });
});

export const updateUser = asyncHandler(async (req, res) => {
    const {
        firstName, lastName, phone, role, additionalRoles,
        accessMode, allowedModules, isActive, nic, address,
    } = req.body;

    const updateFields = {};
    if (firstName !== undefined) updateFields.firstName = firstName;
    if (lastName !== undefined) updateFields.lastName = lastName;
    if (phone !== undefined) updateFields.phone = phone;
    if (role !== undefined) updateFields.role = role;
    if (Array.isArray(additionalRoles)) {
        updateFields.additionalRoles = [...new Set(additionalRoles.filter((r) => r && r !== (role || '')))];
    }
    if (accessMode !== undefined && ['role', 'custom'].includes(accessMode)) {
        updateFields.accessMode = accessMode;
    }
    if (Array.isArray(allowedModules)) {
        updateFields.allowedModules = [...new Set(allowedModules.filter(Boolean))];
    }
    if (isActive !== undefined) updateFields.isActive = isActive;
    if (nic !== undefined) updateFields.nic = nic;
    if (address !== undefined) updateFields.address = address;

    const user = await User.findByIdAndUpdate(
        req.params.id,
        updateFields,
        { new: true, runValidators: true }
    );
    if (!user) { res.status(404); throw new Error('User not found'); }
    res.json({ success: true, data: user });
});

export const updateUserAccess = asyncHandler(async (req, res) => {
    const { role, additionalRoles, accessMode, allowedModules } = req.body;
    const existing = await User.findById(req.params.id);
    if (!existing) { res.status(404); throw new Error('User not found'); }

    const nextRole = role || existing.role;
    const nextAdditionalRoles = Array.isArray(additionalRoles)
        ? [...new Set(additionalRoles.filter((r) => r && r !== nextRole))]
        : (existing.additionalRoles || []);
    const nextAccessMode = ['role', 'custom'].includes(accessMode)
        ? accessMode
        : (existing.accessMode || 'role');
    const nextAllowedModules = Array.isArray(allowedModules)
        ? [...new Set(allowedModules.filter(Boolean))]
        : (existing.allowedModules || []);

    existing.role = nextRole;
    existing.additionalRoles = nextAdditionalRoles;
    existing.accessMode = nextAccessMode;
    existing.allowedModules = nextAllowedModules;
    await existing.save();

    res.json({
        success: true,
        message: 'Access permissions updated successfully',
        data: existing,
    });
});

export const deleteUser = asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) { res.status(404); throw new Error('User not found'); }
    if (user._id.toString() === req.user._id.toString()) {
        res.status(400); throw new Error('Cannot delete yourself');
    }

    await User.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'User deleted permanently from database' });
});