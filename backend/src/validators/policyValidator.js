import { z } from 'zod';

const optionalId = z.string().regex(/^[a-f\d]{24}$/i).nullable().optional();
const moneyOrHours = z.number().finite().min(0);
const workHours = z.object({
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    hoursPerDay: z.number().finite().min(0.25).max(24),
    daysPerWeek: z.number().int().min(1).max(7),
    workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7)
        .refine((days) => new Set(days).size === days.length, 'Workdays must be unique'),
}).refine((value) => value.daysPerWeek === value.workDays.length, {
    message: 'Days per week must equal the selected workdays',
    path: ['daysPerWeek'],
});

const attendancePolicy = z.object({
    name: z.string().trim().min(1).max(120),
    employeeId: optionalId,
    departmentId: optionalId,
    branch: z.string().trim().max(120).optional().default(''),
    workingHours: workHours,
    rules: z.object({
        lateGraceMinutes: z.number().int().min(0).max(1440),
        halfDayBelowHours: z.number().finite().min(0).max(24),
        shortLeaveLimitPerMonth: z.number().int().min(0).max(31),
        shortLeaveDurationHours: z.number().finite().min(0).max(24),
    }),
    latePenalty: z.object({
        enabled: z.boolean(),
        lateDeductionPerDay: moneyOrHours,
        absentDeductionPerDay: moneyOrHours,
    }),
    overtime: z.object({ eligible: z.boolean(), rateMultiplier: z.number().finite().min(0).max(100) }),
    notes: z.string().max(2000).optional().default(''),
    isDefault: z.boolean().default(false),
    effectiveFrom: z.coerce.date(),
    effectiveTo: z.coerce.date().nullable().optional(),
}).strict().refine((value) => {
    const start = value.workingHours.startTime.split(':').map(Number);
    const end = value.workingHours.endTime.split(':').map(Number);
    return start[0] * 60 + start[1] !== end[0] * 60 + end[1];
}, { message: 'Start and end time must be different', path: ['workingHours', 'endTime'] });

const quota = z.object({
    type: z.enum(['annual', 'sick', 'casual', 'half_day', 'short_leave', 'maternity', 'paternity']),
    daysQty: moneyOrHours,
    carryForward: z.boolean(),
    carryForwardCap: moneyOrHours,
    needsDocument: z.boolean(),
    needsReason: z.boolean(),
    deductExcess: z.boolean(),
    ratePerDay: moneyOrHours,
});
const leavePolicy = z.object({
    name: z.string().trim().min(1).max(120),
    employmentType: z.enum(['all', 'permanent', 'contract', 'probation', 'intern', 'part_time', 'consultant']),
    departmentId: optionalId,
    branch: z.string().trim().max(120).optional().default(''),
    durationMonths: z.union([z.literal(1), z.literal(3), z.literal(6), z.literal(12)]),
    employeeId: optionalId,
    isDefault: z.boolean().default(false),
    effectiveFrom: z.coerce.date(),
    effectiveTo: z.coerce.date().nullable().optional(),
    quotas: z.array(quota).min(1).max(7)
        .refine((rows) => new Set(rows.map((row) => row.type)).size === rows.length
            && rows.length === 7, 'All seven quota types must be included exactly once'),
    globalSalaryDeduction: z.object({ enabled: z.boolean(), amountPerExtraDay: moneyOrHours }),
    encashment: z.object({
        enabled: z.boolean(),
        allowancePerUnusedDay: moneyOrHours,
        eligibleTypes: z.array(quota.shape.type).max(7),
    }),
    notes: z.string().max(2000).optional().default(''),
}).strict();

export const attendancePolicySchema = attendancePolicy;
export const leavePolicySchema = leavePolicy;
