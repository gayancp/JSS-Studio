import mongoose from 'mongoose';

const quotaSchema = new mongoose.Schema({
    type: {
        type: String,
        enum: ['annual', 'sick', 'casual', 'half_day', 'short_leave', 'maternity', 'paternity'],
        required: true,
    },
    daysQty: { type: Number, required: true, min: 0 },
    carryForward: { type: Boolean, default: false },
    carryForwardCap: { type: Number, min: 0, default: 0 },
    needsDocument: { type: Boolean, default: false },
    needsReason: { type: Boolean, default: false },
    deductExcess: { type: Boolean, default: false },
    ratePerDay: { type: Number, min: 0, default: 0 },
});

const leavePolicySchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 120 },
    employmentType: {
        type: String,
        enum: ['all', 'permanent', 'contract', 'probation', 'intern', 'part_time', 'consultant'],
        default: 'all',
    },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    branch: { type: String, trim: true, default: '' },
    durationMonths: { type: Number, enum: [1, 3, 6, 12], default: 6 },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    isDefault: { type: Boolean, default: false },
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date, default: null },
    quotas: {
        type: [quotaSchema],
        default: [],
        validate: (items) => new Set(items.map((item) => item.type)).size === items.length,
    },
    globalSalaryDeduction: {
        enabled: { type: Boolean, default: false },
        amountPerExtraDay: { type: Number, min: 0, default: 0 },
    },
    encashment: {
        enabled: { type: Boolean, default: false },
        allowancePerUnusedDay: { type: Number, min: 0, default: 0 },
        eligibleTypes: {
            type: [{ type: String, enum: ['annual', 'sick', 'casual', 'half_day', 'short_leave', 'maternity', 'paternity'] }],
            default: [],
        },
    },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    status: { type: String, enum: ['pending_approval', 'active', 'inactive'], default: 'pending_approval' },
    hrApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    hrApprovedAt: { type: Date, default: null },
    payrollApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    payrollApprovedAt: { type: Date, default: null },
    supersedesPolicyId: { type: mongoose.Schema.Types.ObjectId, ref: 'LeavePolicy', default: null },
    version: { type: Number, default: 1 },
    history: { type: [mongoose.Schema.Types.Mixed], default: [], select: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

leavePolicySchema.index({ status: 1, effectiveFrom: 1, effectiveTo: 1 });
leavePolicySchema.index({ employeeId: 1, employmentType: 1, departmentId: 1, branch: 1, status: 1 });
leavePolicySchema.pre(/^find/, function () {
    if (!this.getOptions().includeDeleted) this.where({ deletedAt: null });
});

export default mongoose.model('LeavePolicy', leavePolicySchema);
