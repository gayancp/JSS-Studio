import api from '../../api/axios';

export const departmentsApi = {
    list: async (params = {}) => (await api.get('/hr/departments', { params })).data,
    create: async (data) => (await api.post('/hr/departments', data)).data,
    update: async (id, data) => (await api.put(`/hr/departments/${id}`, data)).data,
    delete: async (id) => (await api.delete(`/hr/departments/${id}`)).data,
};

export const designationsApi = {
    list: async (params = {}) => (await api.get('/hr/designations', { params })).data,
    create: async (data) => (await api.post('/hr/designations', data)).data,
    update: async (id, data) => (await api.put(`/hr/designations/${id}`, data)).data,
    delete: async (id) => (await api.delete(`/hr/designations/${id}`)).data,
};

export const employeesApi = {
    list: async (params = {}) => (await api.get('/hr/employees', { params })).data,
    getById: async (id) => (await api.get(`/hr/employees/${id}`)).data,
    create: async (data) => (await api.post('/hr/employees', data)).data,
    update: async (id, data) => (await api.put(`/hr/employees/${id}`, data)).data,
    delete: async (id) => (await api.delete(`/hr/employees/${id}`)).data,
};

export const shiftsApi = {
    list: async () => (await api.get('/hr/shifts')).data,
    create: async (data) => (await api.post('/hr/shifts', data)).data,
    update: async (id, data) => (await api.put(`/hr/shifts/${id}`, data)).data,
    delete: async (id) => (await api.delete(`/hr/shifts/${id}`)).data,
};

export const attendancePoliciesApi = {
    list: async () => (await api.get('/hr/attendance-policies')).data,
    create: async (data) => (await api.post('/hr/attendance-policies', data)).data,
    update: async (id, data) => (await api.put(`/hr/attendance-policies/${id}`, data)).data,
    delete: async (id) => (await api.delete(`/hr/attendance-policies/${id}`)).data,
};

export const leavePoliciesApi = {
    list: async (params = {}) => (await api.get('/hr/leave-policies', { params })).data,
    create: async (data) => (await api.post('/hr/leave-policies', data)).data,
    update: async (id, data) => (await api.put(`/hr/leave-policies/${id}`, data)).data,
    delete: async (id) => (await api.delete(`/hr/leave-policies/${id}`)).data,
};

export const attendanceApi = {
    list: async (params = {}) => (await api.get('/hr/attendance', { params })).data,
    mark: async (data) => (await api.post('/hr/attendance', data)).data,
    bulkMark: async (data) => (await api.post('/hr/attendance/bulk', data)).data,
    approveOvertime: async (id) => (await api.patch(`/hr/attendance/${id}/approve-overtime`)).data,
};

export const policiesApi = {
    branches: async () => (await api.get('/hr/policy-branches')).data,
    attendanceList: async (params = {}) => (await api.get('/hr/attendance-policies', { params })).data,
    attendanceCreate: async (data) => (await api.post('/hr/attendance-policies', data)).data,
    attendanceUpdate: async (id, data) => (await api.put(`/hr/attendance-policies/${id}`, data)).data,
    attendanceDelete: async (id) => (await api.delete(`/hr/attendance-policies/${id}`)).data,
    attendanceHrApproval: async (id) => (await api.patch(`/hr/attendance-policies/${id}/approvals/hr`)).data,
    attendancePayrollApproval: async (id) => (await api.patch(`/hr/attendance-policies/${id}/approvals/payroll`)).data,
    leaveList: async (params = {}) => (await api.get('/hr/leave-policies', { params })).data,
    leaveCreate: async (data) => (await api.post('/hr/leave-policies', data)).data,
    leaveUpdate: async (id, data) => (await api.put(`/hr/leave-policies/${id}`, data)).data,
    leaveDelete: async (id) => (await api.delete(`/hr/leave-policies/${id}`)).data,
    leaveHrApproval: async (id) => (await api.patch(`/hr/leave-policies/${id}/approvals/hr`)).data,
    leavePayrollApproval: async (id) => (await api.patch(`/hr/leave-policies/${id}/approvals/payroll`)).data,
};

export const leavesApi = {
    list: async (params = {}) => (await api.get('/hr/leaves', { params })).data,
    create: async (data) => (await api.post('/hr/leaves', data)).data,
    approve: async (id) => (await api.patch(`/hr/leaves/${id}/approve`)).data,
    reject: async (id, reason) => (await api.patch(`/hr/leaves/${id}/reject`, { reason })).data,
    cancel: async (id) => (await api.patch(`/hr/leaves/${id}/cancel`)).data,
};

export const holidaysApi = {
    list: async (params = {}) => (await api.get('/hr/holidays', { params })).data,
    create: async (data) => (await api.post('/hr/holidays', data)).data,
    update: async (id, data) => (await api.put(`/hr/holidays/${id}`, data)).data,
    delete: async (id) => (await api.delete(`/hr/holidays/${id}`)).data,
};

export const salaryStructuresApi = {
    list: async (params = {}) => (await api.get('/hr/salary-structures', { params })).data,
    create: async (data) => (await api.post('/hr/salary-structures', data)).data,
    update: async (id, data) => (await api.put(`/hr/salary-structures/${id}`, data)).data,
    delete: async (id) => (await api.delete(`/hr/salary-structures/${id}`)).data,
};

export const payrollApi = {
    list: async (params = {}) => (await api.get('/payroll', { params })).data,
    listPerformanceTargets: async (params = {}) => (await api.get('/payroll/performance-targets', { params })).data,
    createPerformanceTarget: async (data) => (await api.post('/payroll/performance-targets', data)).data,
    deletePerformanceTarget: async (id) => (await api.delete(`/payroll/performance-targets/${id}`)).data,
    getById: async (id) => (await api.get(`/payroll/${id}`)).data,
    getEmployeeSummary: async (employeeId, params = {}) => (
        await api.get(`/payroll/employee/${employeeId}/summary`, { params })
    ).data,
    process: async (data) => (await api.post('/payroll/process', data)).data,
    preview: async (data) => (await api.post('/payroll/preview', data)).data,
    approve: async (id) => (await api.patch(`/payroll/${id}/approve`)).data,
    markPaid: async (id) => (await api.patch(`/payroll/${id}/mark-paid`)).data,
    getPayslip: async (payrollId, employeeId) => (await api.get(`/payroll/${payrollId}/payslip/${employeeId}`)).data,
};

export const advancePaymentsApi = {
    list: async (params = {}) => (await api.get('/hr/advances', { params })).data,
    create: async (data) => (await api.post('/hr/advances', data)).data,
    recordRepayment: async ({ id, data }) => (await api.patch(`/hr/advances/${id}/repayments`, data)).data,
};