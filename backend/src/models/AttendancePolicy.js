import mongoose from 'mongoose';

const attendancePolicySchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 120 },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    branch: { type: String, trim: true, default: '' },
    workingHours: {
        startTime: { type: String, required: true, default: '09:00' },
        endTime: { type: String, required: true, default: '18:00' },
        hoursPerDay: { type: Number, required: true, min: 0.25, max: 24, default: 8 },
        daysPerWeek: { type: Number, required: true, min: 1, max: 7, default: 5 },
        workDays: { type: [{ type: Number, min: 0, max: 6 }], default: [1, 2, 3, 4, 5] },
    },
    rules: {
        lateGraceMinutes: { type: Number, min: 0, default: 15 },
        halfDayBelowHours: { type: Number, min: 0, max: 24, default: 4 },
        shortLeaveLimitPerMonth: { type: Number, min: 0, default: 2 },
        shortLeaveDurationHours: { type: Number, min: 0, max: 24, default: 2 },
    },
    latePenalty: {
        enabled: { type: Boolean, default: false },
        lateDeductionPerDay: { type: Number, min: 0, default: 0 },
        absentDeductionPerDay: { type: Number, min: 0, default: 0 },
    },
    overtime: {
        eligible: { type: Boolean, default: false },
        rateMultiplier: { type: Number, min: 0, default: 1.5 },
    },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    isDefault: { type: Boolean, default: false },
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date, default: null },
    status: { type: String, enum: ['pending_approval', 'active', 'inactive'], default: 'pending_approval' },
    hrApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    hrApprovedAt: { type: Date, default: null },
    payrollApprovedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    payrollApprovedAt: { type: Date, default: null },
    supersedesPolicyId: { type: mongoose.Schema.Types.ObjectId, ref: 'AttendancePolicy', default: null },
    version: { type: Number, default: 1 },
    history: { type: [mongoose.Schema.Types.Mixed], default: [], select: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

attendancePolicySchema.index({ status: 1, effectiveFrom: 1, effectiveTo: 1 });
attendancePolicySchema.index({ employeeId: 1, departmentId: 1, branch: 1, status: 1 });
attendancePolicySchema.pre(/^find/, function () {
    if (!this.getOptions().includeDeleted) this.where({ deletedAt: null });
});

export default mongoose.model('AttendancePolicy', attendancePolicySchema);
