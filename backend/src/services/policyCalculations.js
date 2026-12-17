const idOf = (value) => String(value?._id || value || '');

export const policyMatchesEmployee = (policy, employee) => {
    if (policy.employeeId && idOf(policy.employeeId) !== idOf(employee._id)) return false;
    if (policy.employmentType && policy.employmentType !== 'all'
        && policy.employmentType !== employee.employmentType) return false;
    if (policy.departmentId && idOf(policy.departmentId) !== idOf(employee.departmentId)) return false;
    if (policy.branch && policy.branch !== employee.workLocation) return false;
    return true;
};

export const resolvePolicy = async (Model, employee, at = new Date()) => {
    const candidates = await Model.find({
        status: 'active',
        deletedAt: null,
        effectiveFrom: { $lte: at },
        $or: [{ effectiveTo: null }, { effectiveTo: { $gte: at } }],
    }).lean();
    return candidates
        .filter((policy) => policyMatchesEmployee(policy, employee))
        .map((policy) => {
            const isEmployee = Boolean(policy.employeeId);
            const scopes = Number(Boolean(policy.employmentType && policy.employmentType !== 'all'))
                + Number(Boolean(policy.departmentId)) + Number(Boolean(policy.branch));
            const isGlobalDefault = !isEmployee && scopes === 0 && policy.isDefault;
            return { policy, priority: isEmployee ? 10000 : scopes ? 1000 + scopes : Number(isGlobalDefault) };
        })
        .filter(({ priority }) => priority > 0)
        .sort((a, b) => b.priority - a.priority
            || new Date(b.policy.effectiveFrom) - new Date(a.policy.effectiveFrom)
            || new Date(b.policy.createdAt || 0) - new Date(a.policy.createdAt || 0))[0]?.policy || null;
};

const colomboParts = (date, options) => Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Colombo', ...options,
    }).formatToParts(new Date(date)).map(({ type, value }) => [type, value])
);

export const colomboDateKey = (date) => {
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    const parts = colomboParts(date, { year: 'numeric', month: '2-digit', day: '2-digit' });
    return `${parts.year}-${parts.month}-${parts.day}`;
};

const weekDay = (key) => new Date(`${key}T00:00:00.000Z`).getUTCDay();
const addDays = (date, count) => {
    const result = new Date(date);
    result.setUTCDate(result.getUTCDate() + count);
    return result;
};
const timeMinutes = (time) => {
    const [hour, minute] = String(time || '').split(':').map(Number);
    return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : 0;
};
const arrivalMinutes = (date) => {
    const parts = colomboParts(date, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return Number(parts.hour) * 60 + Number(parts.minute);
};
const dateRange = (start, end) => {
    const dates = [];
    for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
        dates.push(new Date(date));
    }
    return dates;
};

export const calculateAttendancePolicyAmounts = ({
    policy,
    attendance = [],
    approvedLeaveDates = [],
    holidays = [],
    periodStart,
    periodEnd,
    basicSalary = 0,
}) => {
    const workDays = policy.workingHours?.workDays || [1, 2, 3, 4, 5];
    const holidayKeys = new Set(holidays.map(colomboDateKey));
    const leaveKeys = new Set(approvedLeaveDates.map(colomboDateKey));
    const start = new Date(periodStart);
    const end = new Date(periodEnd);
    let scheduledDays = 0;
    for (const date of dateRange(start, end)) {
        const key = colomboDateKey(date);
        if (workDays.includes(weekDay(key)) && !holidayKeys.has(key)) scheduledDays += 1;
    }

    let lateDays = 0;
    let absentDays = 0;
    let halfDayDays = 0;
    let daysPresent = 0;
    let overtimeMinutes = 0;
    const scheduledStart = timeMinutes(policy.workingHours?.startTime || '09:00');
    const grace = Number(policy.rules?.lateGraceMinutes ?? 15);
    for (const record of attendance) {
        const key = colomboDateKey(record.date);
        if (!workDays.includes(weekDay(key)) || holidayKeys.has(key)) continue;
        const excused = Boolean(record.leaveId) || leaveKeys.has(key);
        if (record.status === 'absent' && !excused) absentDays += 1;
        const isLate = record.checkInTime
            ? arrivalMinutes(record.checkInTime) > scheduledStart + grace
            : Number(record.lateMinutes) > grace;
        if (isLate && !excused) lateDays += 1;

        const workedMinutes = Math.max(0,
            Number(record.totalWorkedMinutes || 0) - (record.breakDeducted ? 0 : Number(record.breakMinutes || 0)));
        const threshold = Number(policy.rules?.halfDayBelowHours ?? 4) * 60;
        const isPresentRecord = ['present', 'late', 'half_day'].includes(record.status);
        const isHalfDay = !excused && isPresentRecord && (record.status === 'half_day'
            || (workedMinutes > 0 && workedMinutes < threshold));
        if (isHalfDay) {
            halfDayDays += 1;
        }
        if (!excused && isPresentRecord) {
            daysPresent += isHalfDay ? 0.5 : 1;
        }
        if (policy.overtime?.eligible && record.overtimeApproved === true && record.status !== 'absent') {
            overtimeMinutes += Math.max(0, Number(record.overtimeMinutes) || 0);
        }
    }

    const hoursPerDay = Number(policy.workingHours?.hoursPerDay) || 8;
    const scheduledHours = scheduledDays * hoursPerDay;
    const overtimeHours = overtimeMinutes / 60;
    const hourlyRate = scheduledHours > 0 ? Number(basicSalary) / scheduledHours : 0;
    return {
        lateDeduction: policy.latePenalty?.enabled
            ? Number((lateDays * (Number(policy.latePenalty.lateDeductionPerDay) || 0)).toFixed(2)) : 0,
        absenceDeduction: policy.latePenalty?.enabled
            ? Number((absentDays * (Number(policy.latePenalty.absentDeductionPerDay) || 0)).toFixed(2)) : 0,
        overtimeAmount: policy.overtime?.eligible
            ? Number((overtimeHours * hourlyRate * (Number(policy.overtime.rateMultiplier) || 0)).toFixed(2)) : 0,
        overtimeHours: Number(overtimeHours.toFixed(2)),
        lateDays,
        absentDays,
        halfDayDays,
        daysPresent: Number(daysPresent.toFixed(2)),
        scheduledDays,
        scheduledHours,
    };
};

const addMonths = (date, months) => {
    const result = new Date(date);
    const day = result.getUTCDate();
    result.setUTCDate(1);
    result.setUTCMonth(result.getUTCMonth() + months);
    const last = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
    result.setUTCDate(Math.min(day, last));
    return result;
};

export const getPolicyCycle = (policy, referenceDate) => {
    const effective = new Date(policy.effectiveFrom);
    const reference = new Date(referenceDate);
    const duration = Number(policy.durationMonths) || 6;
    const months = (reference.getUTCFullYear() - effective.getUTCFullYear()) * 12
        + reference.getUTCMonth() - effective.getUTCMonth();
    const number = Math.max(0, Math.floor(months / duration));
    const start = addMonths(effective, number * duration);
    return { start, end: addMonths(start, duration), index: number };
};

const leaveQuotaType = (leave) => leave.leaveType === 'sick' ? 'sick' : leave.leaveType;

const usageBetween = (leaves, type, from, to, shortHoursPerDay) => leaves
    .filter((leave) => leave.status === 'approved' && leaveQuotaType(leave) === type
        && new Date(leave.fromDate) <= to && new Date(leave.toDate) >= from)
    .reduce((sum, leave) => {
        if (leave.leaveType === 'short_leave') {
            if (new Date(leave.fromDate) < from || new Date(leave.fromDate) > to) return sum;
            return sum + (Number(leave.durationHours) || 0)
                / (Number(leave.scheduledHoursPerDay) || shortHoursPerDay);
        }
        if (leave.isHalfDay || leave.leaveType === 'half_day') return sum + 0.5;
        const overlapStart = Math.max(new Date(leave.fromDate).getTime(), from.getTime());
        const overlapEnd = Math.min(new Date(leave.toDate).getTime(), to.getTime());
        const overlapDays = Math.floor((overlapEnd - overlapStart) / 86400000) + 1;
        const totalDays = Math.max(1,
            Math.floor((new Date(leave.toDate) - new Date(leave.fromDate)) / 86400000) + 1);
        return sum + (Number(leave.numberOfDays) || totalDays) * overlapDays / totalDays;
    }, 0);

export const calculateLeavePolicyAmounts = ({
    policy,
    leaves = [],
    periodStart,
    periodEnd,
    scheduledHoursPerDay = 8,
}) => {
    if (!policy) return { excessDeduction: 0, encashment: 0, quotas: [] };
    const periodStartDate = new Date(periodStart);
    const periodEndDate = new Date(periodEnd);
    const lastCycleIndex = getPolicyCycle(policy, periodEndDate).index;
    let excessDeduction = 0;
    let encashment = 0;
    const quotaResults = [];

    for (const quota of policy.quotas || []) {
        const hoursPerDay = Math.max(0.25, Number(scheduledHoursPerDay) || 8);
        const unitsPerDay = quota.type === 'short_leave' ? hoursPerDay
            : quota.type === 'half_day' ? 2 : 1;
        const baseQuota = Number(quota.daysQty) / unitsPerDay;
        const carryCap = quota.carryForward ? Number(quota.carryForwardCap) / unitsPerDay : 0;
        const duration = Number(policy.durationMonths) || 6;
        let carryForward = 0;
        let lastResult = null;
        for (let cycleIndex = 0; cycleIndex <= lastCycleIndex; cycleIndex += 1) {
            const cycleStart = addMonths(new Date(policy.effectiveFrom), cycleIndex * duration);
            const cycleEnd = addMonths(new Date(policy.effectiveFrom), (cycleIndex + 1) * duration);
            const cycleEndInclusive = addDays(cycleEnd, -1);
            const overlapsPeriod = periodEndDate >= cycleStart && periodStartDate <= cycleEndInclusive;

            if (!overlapsPeriod) {
                if (cycleEndInclusive < periodStartDate) {
                    const used = usageBetween(leaves, quota.type, cycleStart, cycleEndInclusive, hoursPerDay);
                    carryForward = Math.min(Math.max(0, baseQuota + carryForward - used), carryCap);
                }
                continue;
            }

            const usedThroughPeriod = usageBetween(
                leaves, quota.type, cycleStart, new Date(Math.min(periodEndDate, cycleEndInclusive)), hoursPerDay
            );
            const beforePeriod = addDays(periodStartDate, -1);
            const usedBeforePeriod = beforePeriod >= cycleStart
                ? usageBetween(leaves, quota.type, cycleStart, new Date(Math.min(beforePeriod, cycleEndInclusive)), hoursPerDay)
                : 0;
            const available = baseQuota + carryForward;
            const excess = Math.max(0, usedThroughPeriod - available);
            const previousExcess = Math.max(0, usedBeforePeriod - available);
            const newExcess = Math.max(0, excess - previousExcess);
            const rate = quota.deductExcess
                ? Number(quota.ratePerDay) || 0
                : policy.globalSalaryDeduction?.enabled
                    ? Number(policy.globalSalaryDeduction.amountPerExtraDay) || 0 : 0;
            excessDeduction += newExcess * rate;

            const remaining = Math.max(0, available - usedThroughPeriod);
            const closesCycle = periodStartDate <= cycleEndInclusive && periodEndDate >= cycleEndInclusive;
            const carryForwardAtClose = quota.carryForward ? Math.min(remaining, carryCap) : 0;
            const encashable = closesCycle && policy.encashment?.enabled
                && policy.encashment.eligibleTypes?.includes(quota.type)
                ? Math.max(0, remaining - carryForwardAtClose) : 0;
            encashment += encashable * (Number(policy.encashment?.allowancePerUnusedDay) || 0);
            lastResult = {
                type: quota.type, available, used: usedThroughPeriod, remaining, excess,
                carryForward: closesCycle ? carryForwardAtClose : carryForward, encashable,
            };
            if (closesCycle) carryForward = carryForwardAtClose;
        }
        if (lastResult) quotaResults.push(lastResult);
    }

    return {
        excessDeduction: Number(excessDeduction.toFixed(2)),
        encashment: Number(encashment.toFixed(2)),
        quotas: quotaResults,
    };
};
