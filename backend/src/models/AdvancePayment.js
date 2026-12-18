import mongoose from 'mongoose';
import { getNextSequence } from './Counter.js';

const repaymentSchema = new mongoose.Schema({
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: Date, required: true, default: Date.now },
    paymentMethod: { type: String, enum: ['cash', 'bank_transfer', 'cheque'], required: true },
    reference: { type: String, trim: true },
    notes: { type: String, trim: true },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

const advancePaymentSchema = new mongoose.Schema({
    advanceNumber: { type: String, unique: true, trim: true, uppercase: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    employeeCode: { type: String, required: true },
    employeeName: { type: String, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    repaidAmount: { type: Number, default: 0, min: 0 },
    outstandingBalance: { type: Number, required: true, min: 0 },
    issueDate: { type: Date, required: true, default: Date.now },
    monthlyInstallment: { type: Number, default: 0, min: 0 },
    paymentMethod: { type: String, enum: ['cash', 'bank_transfer', 'cheque'], required: true },
    bankAccountNumber: { type: String, trim: true, maxlength: 100 },
    reference: { type: String, trim: true },
    notes: { type: String, trim: true },
    status: { type: String, enum: ['active', 'settled'], default: 'active' },
    repayments: [repaymentSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    settledAt: Date,
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

advancePaymentSchema.index({ employeeId: 1, issueDate: -1 });
advancePaymentSchema.index({ status: 1, issueDate: -1 });

advancePaymentSchema.pre('save', async function () {
    if (this.isNew && !this.advanceNumber) {
        const sequence = await getNextSequence('employee_advance');
        this.advanceNumber = `ADV-${sequence}`;
    }
});

advancePaymentSchema.pre(/^find/, function (next) {
    if (!this.getOptions || !this.getOptions().includeDeleted) this.where({ deletedAt: null });
    if (typeof next === 'function') next();
});

const AdvancePayment = mongoose.model('AdvancePayment', advancePaymentSchema);
export default AdvancePayment;
