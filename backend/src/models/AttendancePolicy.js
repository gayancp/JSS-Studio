import mongoose from 'mongoose';

const attendancePolicySchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 100 },
    employees: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Employee' }],
        required: true,
        validate: { validator: (employees) => employees.length > 0, message: 'Select at least one employee' },
    },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
    isDefault: { type: Boolean, default: false },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    hoursPerDay: { type: Number, required: true, min: 0.01 },
    daysPerWeek: { type: Number, required: true, min: 1, max: 7 },
    workDays: {
        type: [{ type: String, enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] }],
        required: true,
        validate: { validator: (days) => days.length > 0, message: 'Select at least one working day' },
    },
    lateGraceMinutes: { type: Number, required: true, min: 0 },
    halfDayBelowHours: { type: Number, required: true, min: 0 },
    shortLeavesPerMonth: { type: Number, required: true, min: 0 },
    shortLeaveDurationHours: { type: Number, required: true, min: 0 },
    latePenalty: {
        enabled: { type: Boolean, default: false },
        lateDeductionPerHour: { type: Number, min: 0, required: function () { return this.latePenalty?.enabled; } },
        absentDeductionPerDay: { type: Number, min: 0, required: function () { return this.latePenalty?.enabled; } },
    },
    overtime: {
        enabled: { type: Boolean, default: false },
        ratePerHour: { type: Number, min: 0, required: function () { return this.overtime?.enabled; } },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

attendancePolicySchema.index({ name: 1 });
attendancePolicySchema.index({ branchId: 1, isDefault: 1 });

const AttendancePolicy = mongoose.model('AttendancePolicy', attendancePolicySchema);
export default AttendancePolicy;
