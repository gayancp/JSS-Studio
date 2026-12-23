import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { invoicesApi } from './invoicesApi';

export const useInvoices = (filters = {}) => useQuery({
    queryKey: ['invoices', filters],
    queryFn: () => invoicesApi.list(filters),
    placeholderData: (prev) => prev,
});

export const useInvoice = (id) => useQuery({
    queryKey: ['invoice', id],
    queryFn: () => invoicesApi.getById(id),
    enabled: !!id,
});

const invalidateFinancials = (qc) => {
    qc.invalidateQueries({ queryKey: ['invoices'] });
    qc.invalidateQueries({ queryKey: ['invoicesAging'] });
    qc.invalidateQueries({ queryKey: ['customers'] });
    qc.invalidateQueries({ queryKey: ['dashboardKpis'] });
    qc.invalidateQueries({ queryKey: ['revenueChart'] });
    qc.invalidateQueries({ queryKey: ['topCustomers'] });
    qc.invalidateQueries({ queryKey: ['twoMonthComparison'] });
    qc.invalidateQueries({ queryKey: ['financialSnapshot'] });
    qc.invalidateQueries({ queryKey: ['financial-reports'] });
    qc.invalidateQueries({ queryKey: ['salesSummary'] });
};

export const useCreateInvoice = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: invoicesApi.create,
        onSuccess: () => {
            invalidateFinancials(qc);
            toast.success('Invoice created & synced with Financials');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed'),
    });
};

export const useGenerateFromSO = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: invoicesApi.createFromSalesOrder,
        onSuccess: () => {
            invalidateFinancials(qc);
            qc.invalidateQueries({ queryKey: ['salesOrders'] });
            toast.success('Invoice generated from sales order');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed'),
    });
};

export const useChangeInvoiceStatus = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, status, reason }) => invoicesApi.changeStatus(id, status, reason),
        onSuccess: () => {
            invalidateFinancials(qc);
            qc.invalidateQueries({ queryKey: ['invoice'] });
            toast.success('Status updated');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed'),
    });
};

export const useAgingSummary = (filters = {}) => useQuery({
    queryKey: ['invoicesAging', filters],
    queryFn: () => invoicesApi.agingSummary(filters),
});