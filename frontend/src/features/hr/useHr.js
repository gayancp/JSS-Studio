import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
    departmentsApi, designationsApi, employeesApi, shiftsApi, attendancePoliciesApi, leavePoliciesApi,
    attendanceApi, leavesApi, holidaysApi, salaryStructuresApi, payrollApi, advancePaymentsApi,policiesApi
} from './hrApi';

const onErr = (err) => toast.error(err.response?.data?.message || 'Failed');
const invalidate = (qc, keys) => () => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

// Departments
export const useDepartments = (filters = {}) => useQuery({ queryKey: ['departments', filters], queryFn: () => departmentsApi.list(filters) });
export const useCreateDepartment = () => { const qc = useQueryClient(); return useMutation({ mutationFn: departmentsApi.create, onSuccess: () => { invalidate(qc, ['departments'])(); toast.success('Department created'); }, onError: onErr }); };
export const useUpdateDepartment = () => { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, data }) => departmentsApi.update(id, data), onSuccess: () => { invalidate(qc, ['departments'])(); toast.success('Updated'); }, onError: onErr }); };
export const useDeleteDepartment = () => { const qc = useQueryClient(); return useMutation({ mutationFn: departmentsApi.delete, onSuccess: () => { invalidate(qc, ['departments'])(); toast.success('Deleted'); }, onError: onErr }); };

// Designations
export const useDesignations = (filters = {}) => useQuery({ queryKey: ['designations', filters], queryFn: () => designationsApi.list(filters) });
export const useCreateDesignation = () => { const qc = useQueryClient(); return useMutation({ mutationFn: designationsApi.create, onSuccess: () => { invalidate(qc, ['designations'])(); toast.success('Created'); }, onError: onErr }); };
export const useUpdateDesignation = () => { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, data }) => designationsApi.update(id, data), onSuccess: () => { invalidate(qc, ['designations'])(); toast.success('Updated'); }, onError: onErr }); };
export const useDeleteDesignation = () => { const qc = useQueryClient(); return useMutation({ mutationFn: designationsApi.delete, onSuccess: () => { invalidate(qc, ['designations'])(); toast.success('Deleted'); }, onError: onErr }); };

// Employees
export const useEmployees = (filters = {}) => useQuery({ queryKey: ['employees', filters], queryFn: () => employeesApi.list(filters), placeholderData: (prev) => prev });
export const useEmployee = (id) => useQuery({ queryKey: ['employee', id], queryFn: () => employeesApi.getById(id), enabled: !!id });
export const useCreateEmployee = () => { const qc = useQueryClient(); return useMutation({ mutationFn: employeesApi.create, onSuccess: () => { invalidate(qc, ['employees'])(); toast.success('Employee added'); }, onError: onErr }); };
export const useUpdateEmployee = () => { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, data }) => employeesApi.update(id, data), onSuccess: () => { invalidate(qc, ['employees', 'employee'])(); toast.success('Updated'); }, onError: onErr }); };
export const useDeleteEmployee = () => { const qc = useQueryClient(); return useMutation({ mutationFn: employeesApi.delete, onSuccess: () => { invalidate(qc, ['employees'])(); toast.success('Terminated'); }, onError: onErr }); };

// Shifts
export const useShifts = () => useQuery({ queryKey: ['shifts'], queryFn: shiftsApi.list });
export const useCreateShift = () => { const qc = useQueryClient(); return useMutation({ mutationFn: shiftsApi.create, onSuccess: () => { invalidate(qc, ['shifts'])(); toast.success('Shift created'); }, onError: onErr }); };
export const useUpdateShift = () => { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, data }) => shiftsApi.update(id, data), onSuccess: () => { invalidate(qc, ['shifts'])(); toast.success('Updated'); }, onError: onErr }); };
export const useDeleteShift = () => { const qc = useQueryClient(); return useMutation({ mutationFn: shiftsApi.delete, onSuccess: () => { invalidate(qc, ['shifts'])(); toast.success('Deleted'); }, onError: onErr }); };

// Attendance policies
export const useAttendancePolicies = () => useQuery({ queryKey: ['attendancePolicies'], queryFn: attendancePoliciesApi.list });
export const useCreateAttendancePolicy = () => { const qc = useQueryClient(); return useMutation({ mutationFn: attendancePoliciesApi.create, onSuccess: () => { invalidate(qc, ['attendancePolicies'])(); toast.success('Attendance policy created'); }, onError: onErr }); };
export const useUpdateAttendancePolicy = () => { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, data }) => attendancePoliciesApi.update(id, data), onSuccess: () => { invalidate(qc, ['attendancePolicies'])(); toast.success('Attendance policy updated'); }, onError: onErr }); };
export const useDeleteAttendancePolicy = () => { const qc = useQueryClient(); return useMutation({ mutationFn: attendancePoliciesApi.delete, onSuccess: () => { invalidate(qc, ['attendancePolicies'])(); toast.success('Attendance policy deleted'); }, onError: onErr }); };

// Leave policies
export const useLeavePolicies = (filters = {}) => useQuery({
    queryKey: ['leavePolicies', filters],
    queryFn: () => leavePoliciesApi.list(filters),
});
export const useCreateLeavePolicy = () => { const qc = useQueryClient(); return useMutation({ mutationFn: leavePoliciesApi.create, onSuccess: () => { invalidate(qc, ['leavePolicies', 'leaves'])(); toast.success('Leave policy created'); }, onError: onErr }); };
export const useUpdateLeavePolicy = () => { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, data }) => leavePoliciesApi.update(id, data), onSuccess: () => { invalidate(qc, ['leavePolicies', 'leaves'])(); toast.success('Leave policy updated'); }, onError: onErr }); };
export const useDeleteLeavePolicy = () => { const qc = useQueryClient(); return useMutation({ mutationFn: leavePoliciesApi.delete, onSuccess: () => { invalidate(qc, ['leavePolicies', 'leaves'])(); toast.success('Leave policy deleted'); }, onError: onErr }); };

// Attendance
export const useAttendance = (filters = {}) => useQuery({ queryKey: ['attendance', filters], queryFn: () => attendanceApi.list(filters), placeholderData: (prev) => prev });
export const useMarkAttendance = () => { const qc = useQueryClient(); return useMutation({ mutationFn: attendanceApi.mark, onSuccess: () => { invalidate(qc, ['attendance'])(); toast.success('Marked'); }, onError: onErr }); };
export const useBulkMarkAttendance = () => { const qc = useQueryClient(); return useMutation({ mutationFn: attendanceApi.bulkMark, onSuccess: (r) => { invalidate(qc, ['attendance'])(); toast.success(`Marked ${r.count} records`); }, onError: onErr }); };
export const useApproveAttendanceOvertime = () => { const qc = useQueryClient(); return useMutation({ mutationFn: attendanceApi.approveOvertime, onSuccess: () => { invalidate(qc, ['attendance'])(); toast.success('Overtime approved'); }, onError: onErr }); };

// Leaves
export const useLeaves = (filters = {}) => useQuery({ queryKey: ['leaves', filters], queryFn: () => leavesApi.list(filters), placeholderData: (prev) => prev });
export const useCreateLeave = () => { const qc = useQueryClient(); return useMutation({ mutationFn: leavesApi.create, onSuccess: (r) => { invalidate(qc, ['leaves'])(); toast.success('Leave request submitted'); if (r.warning) toast(r.warning, { icon: '⚠️' }); }, onError: onErr }); };
export const useLeaveActions = () => {
    const qc = useQueryClient();
    return {
        approve: useMutation({ mutationFn: leavesApi.approve, onSuccess: () => { invalidate(qc, ['leaves', 'employees'])(); toast.success('Approved'); }, onError: onErr }),
        reject: useMutation({ mutationFn: ({ id, reason }) => leavesApi.reject(id, reason), onSuccess: () => { invalidate(qc, ['leaves'])(); toast.success('Rejected'); }, onError: onErr }),
        cancel: useMutation({ mutationFn: leavesApi.cancel, onSuccess: () => { invalidate(qc, ['leaves', 'employees'])(); toast.success('Cancelled'); }, onError: onErr }),
    };
};

export const usePolicyBranches = () => useQuery({
        queryKey: ['policyBranches'],
        queryFn: policiesApi.branches,
        staleTime: 300000,
    });
export const useAttendancePolicies = (search = '') => useQuery({
        queryKey: ['attendancePolicies', search],
        queryFn: () => policiesApi.attendanceList(search ? { search } : {}),
    });
export const useLeavePolicies = (search = '') => useQuery({
        queryKey: ['leavePolicies', search],
        queryFn: () => policiesApi.leaveList(search ? { search } : {}),
    });

const usePolicyMutation = (mutationFn, queryKey, message) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: [queryKey] });
            toast.success(message);
        },
        onError: onErr,
    });
};
export const useSaveAttendancePolicy = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }) => id
            ? policiesApi.attendanceUpdate(id, data) : policiesApi.attendanceCreate(data),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['attendancePolicies'] });
            toast.success('Policy saved and awaiting approval');
        },
        onError: onErr,
    });
};
export const useDeleteAttendancePolicy = () => usePolicyMutation(
    ({ id }) => policiesApi.attendanceDelete(id), 'attendancePolicies', 'Policy archived'
);
export const useApproveHrAttendancePolicy = () => usePolicyMutation(
    ({ id }) => policiesApi.attendanceHrApproval(id), 'attendancePolicies', 'HR approval recorded'
);
export const useApprovePayrollAttendancePolicy = () => usePolicyMutation(
    ({ id }) => policiesApi.attendancePayrollApproval(id), 'attendancePolicies', 'Payroll approval recorded'
);
export const useSaveLeavePolicy = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }) => id
            ? policiesApi.leaveUpdate(id, data) : policiesApi.leaveCreate(data),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['leavePolicies'] });
            toast.success('Policy saved and awaiting approval');
        },
        onError: onErr,
    });
};
export const useDeleteLeavePolicy = () => usePolicyMutation(
    ({ id }) => policiesApi.leaveDelete(id), 'leavePolicies', 'Policy archived'
);
export const useApproveHrLeavePolicy = () => usePolicyMutation(
    ({ id }) => policiesApi.leaveHrApproval(id), 'leavePolicies', 'HR approval recorded'
);
export const useApprovePayrollLeavePolicy = () => usePolicyMutation(
    ({ id }) => policiesApi.leavePayrollApproval(id), 'leavePolicies', 'Payroll approval recorded'
);

// Holidays
export const useHolidays = (filters = {}) => useQuery({ queryKey: ['holidays', filters], queryFn: () => holidaysApi.list(filters) });
export const useCreateHoliday = () => { const qc = useQueryClient(); return useMutation({ mutationFn: holidaysApi.create, onSuccess: () => { invalidate(qc, ['holidays'])(); toast.success('Added'); }, onError: onErr }); };
export const useUpdateHoliday = () => { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, data }) => holidaysApi.update(id, data), onSuccess: () => { invalidate(qc, ['holidays'])(); toast.success('Updated'); }, onError: onErr }); };
export const useDeleteHoliday = () => { const qc = useQueryClient(); return useMutation({ mutationFn: holidaysApi.delete, onSuccess: () => { invalidate(qc, ['holidays'])(); toast.success('Deleted'); }, onError: onErr }); };

// Salary Structures
export const useSalaryStructures = (filters = {}) => useQuery({ queryKey: ['salaryStructures', filters], queryFn: () => salaryStructuresApi.list(filters) });
export const useCreateSalaryStructure = () => { const qc = useQueryClient(); return useMutation({ mutationFn: salaryStructuresApi.create, onSuccess: () => { invalidate(qc, ['salaryStructures'])(); toast.success('Created'); }, onError: onErr }); };
export const useUpdateSalaryStructure = () => { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, data }) => salaryStructuresApi.update(id, data), onSuccess: () => { invalidate(qc, ['salaryStructures'])(); toast.success('Updated'); }, onError: onErr }); };
export const useDeleteSalaryStructure = () => { const qc = useQueryClient(); return useMutation({ mutationFn: salaryStructuresApi.delete, onSuccess: () => { invalidate(qc, ['salaryStructures'])(); toast.success('Deleted'); }, onError: onErr }); };

// Payroll
export const usePayrolls = (filters = {}) => useQuery({ queryKey: ['payrolls', filters], queryFn: () => payrollApi.list(filters) });
export const usePayroll = (id) => useQuery({ queryKey: ['payroll', id], queryFn: () => payrollApi.getById(id), enabled: !!id });
export const useProcessPayroll = () => { const qc = useQueryClient(); return useMutation({ mutationFn: payrollApi.process, onSuccess: () => { invalidate(qc, ['payrolls', 'employeePayrollSummary'])(); toast.success('Payroll processed'); }, onError: onErr }); };
export const useEmployeePayrollSummary = (employeeId, year) => useQuery({
    queryKey: ['employeePayrollSummary', employeeId, year],
    queryFn: () => payrollApi.getEmployeeSummary(employeeId, { year: year ?? 'all' }),
    enabled: !!employeeId,
});
export const usePayrollActions = () => {
    const qc = useQueryClient();
    return {
        approve: useMutation({ mutationFn: payrollApi.approve, onSuccess: () => { invalidate(qc, ['payrolls', 'payroll', 'employeePayrollSummary'])(); toast.success('Approved'); }, onError: onErr }),
        markPaid: useMutation({ mutationFn: payrollApi.markPaid, onSuccess: () => { invalidate(qc, ['payrolls', 'payroll', 'employeePayrollSummary'])(); toast.success('Marked as paid'); }, onError: onErr }),
    };
};
export const usePayslip = (payrollId, employeeId) => useQuery({
    queryKey: ['payslip', payrollId, employeeId],
    queryFn: () => payrollApi.getPayslip(payrollId, employeeId),
    enabled: !!payrollId && !!employeeId,
});

// Employee advances
export const useAdvancePayments = (filters = {}) => useQuery({
    queryKey: ['advancePayments', filters],
    queryFn: () => advancePaymentsApi.list(filters),
    placeholderData: (previous) => previous,
});
export const useCreateAdvancePayment = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: advancePaymentsApi.create,
        onSuccess: () => { invalidate(qc, ['advancePayments', 'employeePayrollSummary'])(); toast.success('Advance payment recorded'); },
        onError: onErr,
    });
};
export const useRecordAdvanceRepayment = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: advancePaymentsApi.recordRepayment,
        onSuccess: () => { invalidate(qc, ['advancePayments', 'employeePayrollSummary'])(); toast.success('Repayment recorded'); },
        onError: onErr,
    });
};