import mongoose from 'mongoose';

const performanceTargetSchema = new mongoose.Schema({
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
    designationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Designation' },
    periodType: { type: String, enum: ['monthly', 'quarterly', 'annually'], required: true },
    year: { type: Number, required: true, min: 2000, max: 9999 },
    targetMetric: { type: String, enum: ['revenue', 'units'], required: true },
    targetValue: { type: Number, required: true, min: 0.01 },
    bonusType: { type: String, enum: ['fixed', 'percentage'], required: true },
    bonusValue: { type: Number, required: true, min: 0.01 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

performanceTargetSchema.index({ year: 1, periodType: 1, isActive: 1 });
performanceTargetSchema.index({ employeeId: 1, year: 1 });
performanceTargetSchema.index({ designationId: 1, year: 1 });

performanceTargetSchema.pre(/^find/, function (next) {
    if (!this.getOptions || !this.getOptions().includeDeleted) this.where({ deletedAt: null });
    if (typeof next === 'function') next();
});

const PerformanceTarget = mongoose.model('PerformanceTarget', performanceTargetSchema);
export default PerformanceTarget;
