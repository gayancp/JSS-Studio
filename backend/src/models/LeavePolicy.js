import mongoose from 'mongoose';

const leavePolicySchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 100 },
    employees: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Employee' }],
        required: true,
        validate: { validator: (employees) => employees.length > 0, message: 'Select at least one employee' },
    },
    entitlements: [{
        leaveType: {
            type: String,
            enum: ['annual', 'sick', 'casual', 'maternity', 'paternity', 'unpaid', 'compensatory', 'bereavement'],
            required: true,
        },
        monthlyLimit: { type: Number, required: true, min: 0 },
        yearlyLimit: { type: Number, required: true, min: 0 },
    }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

leavePolicySchema.index({ employees: 1 }, { unique: true });

const LeavePolicy = mongoose.model('LeavePolicy', leavePolicySchema);
export default LeavePolicy;
