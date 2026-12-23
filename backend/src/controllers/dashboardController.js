import mongoose from 'mongoose';
import asyncHandler from 'express-async-handler';
import SalesOrder from '../models/SalesOrder.js';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import Customer from '../models/Customer.js';
import Supplier from '../models/Supplier.js';
import Product from '../models/Product.js';
import StockItem from '../models/StockItem.js';
import Warehouse from '../models/Warehouse.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import GoodsReceiptNote from '../models/GoodsReceiptNote.js';
import Bill from '../models/Bill.js';
import ProductionOrder from '../models/ProductionOrder.js';
import BillOfMaterials from '../models/BillOfMaterials.js';
import CustomerReturn from '../models/CustomerReturn.js';
import DamageRecord from '../models/DamageRecord.js';
import Expense from '../models/Expense.js';
import BankAccount from '../models/BankAccount.js';
import Cheque from '../models/Cheque.js';
import Employee from '../models/Employee.js';
import LeaveRequest from '../models/LeaveRequest.js';
import User from '../models/User.js';
import { updateInvoiceAging } from './invoiceController.js';
import { updateBillAging } from './billController.js';

/**
 * Parse date range from query params (startDate, endDate).
 * Defaults to start of current month through end of today.
 * Also returns the matching previous comparison window.
 */
const resolveDateRange = (startDateParam, endDateParam) => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    let start = startDateParam ? new Date(startDateParam) : new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    let end = endDateParam ? new Date(endDateParam) : new Date(todayEnd);

    if (Number.isNaN(start.getTime())) start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    if (Number.isNaN(end.getTime())) end = new Date(todayEnd);

    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    if (start > end) {
        const tmp = start;
        start = new Date(end);
        start.setHours(0, 0, 0, 0);
        end = new Date(tmp);
        end.setHours(23, 59, 59, 999);
    }

    // Matching previous period of equal duration
    const durationMs = end.getTime() - start.getTime() + 1;
    let prevStart;
    let prevEnd;

    // If default current-month-to-date, compare against full previous calendar month
    if (!startDateParam && !endDateParam) {
        prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
        prevEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    } else {
        prevEnd = new Date(start.getTime() - 1);
        prevStart = new Date(prevEnd.getTime() - durationMs + 1);
    }

    return { start, end, prevStart, prevEnd, todayStart, todayEnd };
};

/**
 * Resolve optional warehouse/branch filter.
 * Returns { warehouseObjId, warehouseSalesOrderIds } where warehouseSalesOrderIds
 * is populated only when a valid warehouseId is requested.
 */
const resolveBranchFilter = async (warehouseIdParam) => {
    if (!warehouseIdParam || warehouseIdParam === 'all' || !mongoose.Types.ObjectId.isValid(warehouseIdParam)) {
        return { warehouseObjId: null, warehouseSalesOrderIds: null };
    }
    const warehouseObjId = new mongoose.Types.ObjectId(warehouseIdParam);
    const salesOrders = await SalesOrder.find({ deletedAt: null, sourceWarehouseId: warehouseObjId })
        .select('_id')
        .lean();
    const warehouseSalesOrderIds = salesOrders.map((so) => so._id);
    return { warehouseObjId, warehouseSalesOrderIds };
};

const calcPctGrowth = (current, previous) => {
    if (!previous || previous === 0) return current > 0 ? 100 : 0;
    return +(((current - previous) / Math.abs(previous)) * 100).toFixed(1);
};

/**
 * Aggregate financial & operational metrics for a given [rangeStart, rangeEnd] window.
 */
const aggregateWindowMetrics = async ({ rangeStart, rangeEnd, warehouseObjId, warehouseSalesOrderIds }) => {
    const invoiceBaseMatch = {
        deletedAt: null,
        invoiceDate: { $gte: rangeStart, $lte: rangeEnd },
        ...(warehouseSalesOrderIds !== null ? { salesOrderIds: { $in: warehouseSalesOrderIds } } : {}),
    };
    const salesOrderBaseMatch = {
        deletedAt: null,
        orderDate: { $gte: rangeStart, $lte: rangeEnd },
        ...(warehouseObjId ? { sourceWarehouseId: warehouseObjId } : {}),
    };
    const productionBaseMatch = {
        deletedAt: null,
        status: { $in: ['completed', 'partially_completed'] },
        actualEndDate: { $gte: rangeStart, $lte: rangeEnd },
        ...(warehouseObjId ? { $or: [{ sourceWarehouseId: warehouseObjId }, { outputWarehouseId: warehouseObjId }] } : {}),
    };
    const returnBaseMatch = {
        deletedAt: null,
        requestDate: { $gte: rangeStart, $lte: rangeEnd },
        ...(warehouseObjId ? { $or: [{ returnToWarehouseId: warehouseObjId }, { restockedToWarehouseId: warehouseObjId }] } : {}),
    };

    const [
        invoicesAgg,
        billsAgg,
        expensesAgg,
        paymentsInAgg,
        paymentsOutAgg,
        expensesPaidAgg,
        ordersAgg,
        completedProdCount,
        returnsCount,
        newCustomersCount,
    ] = await Promise.all([
        Invoice.aggregate([
            { $match: invoiceBaseMatch },
            { $group: { _id: null, total: { $sum: '$grandTotal' }, count: { $sum: 1 }, amountPaid: { $sum: '$amountPaid' } } },
        ]),
        Bill.aggregate([
            { $match: { deletedAt: null, billDate: { $gte: rangeStart, $lte: rangeEnd } } },
            { $group: { _id: null, total: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
        ]),
        Expense.aggregate([
            { $match: { deletedAt: null, status: { $ne: 'cancelled' }, date: { $gte: rangeStart, $lte: rangeEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ]),
        Payment.aggregate([
            { $match: { deletedAt: null, direction: 'received', paymentDate: { $gte: rangeStart, $lte: rangeEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        Payment.aggregate([
            { $match: { deletedAt: null, direction: 'paid', paymentDate: { $gte: rangeStart, $lte: rangeEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        Expense.aggregate([
            { $match: { deletedAt: null, status: 'paid', date: { $gte: rangeStart, $lte: rangeEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        SalesOrder.aggregate([
            { $match: { ...salesOrderBaseMatch, status: { $nin: ['draft', 'cancelled'] } } },
            { $group: { _id: null, count: { $sum: 1 }, totalValue: { $sum: '$grandTotal' } } },
        ]),
        ProductionOrder.countDocuments(productionBaseMatch),
        CustomerReturn.countDocuments(returnBaseMatch),
        Customer.countDocuments({ deletedAt: null, createdAt: { $gte: rangeStart, $lte: rangeEnd } }),
    ]);

    const revenue = +(invoicesAgg[0]?.total || 0).toFixed(2);
    const invoiceCount = invoicesAgg[0]?.count || 0;
    const bills = +(billsAgg[0]?.total || 0).toFixed(2);
    const generalExpenses = +(expensesAgg[0]?.total || 0).toFixed(2);
    const totalExpenses = +(bills + generalExpenses).toFixed(2);
    const grossProfit = +(revenue - totalExpenses).toFixed(2);
    const grossMarginPct = revenue > 0 ? +((grossProfit / revenue) * 100).toFixed(1) : 0;

    const collected = +(paymentsInAgg[0]?.total || 0).toFixed(2);
    const paymentsPaid = +(paymentsOutAgg[0]?.total || 0).toFixed(2);
    const generalExpensesPaid = +(expensesPaidAgg[0]?.total || 0).toFixed(2);
    const totalPaid = +(paymentsPaid + generalExpensesPaid).toFixed(2);
    const cashFlow = +(collected - totalPaid).toFixed(2);
    const cashFlowPct = revenue > 0 ? +((cashFlow / revenue) * 100).toFixed(1) : 0;
    const collectionRatePct = revenue > 0 ? +((collected / revenue) * 100).toFixed(1) : 0;

    const ordersCount = ordersAgg[0]?.count || 0;
    const ordersValue = +(ordersAgg[0]?.totalValue || 0).toFixed(2);
    const avgOrderValue = ordersCount > 0 ? +(ordersValue / ordersCount).toFixed(2) : 0;

    return {
        revenue,
        invoiceCount,
        bills,
        generalExpenses,
        totalExpenses,
        grossProfit,
        grossMarginPct,
        collected,
        paymentsPaid,
        generalExpensesPaid,
        totalPaid,
        cashFlow,
        cashFlowPct,
        collectionRatePct,
        ordersCount,
        ordersValue,
        avgOrderValue,
        completedProduction: completedProdCount,
        returnsCount,
        newCustomers: newCustomersCount,
    };
};

/**
 * GET /api/reports/dashboard/kpis?startDate=&endDate=&warehouseId=
 * Main admin dashboard key metrics
 */
export const getDashboardKpis = asyncHandler(async (req, res) => {
    await updateInvoiceAging();
    await updateBillAging();

    const { startDate, endDate, warehouseId } = req.query;
    const { start, end, prevStart, prevEnd, todayStart, todayEnd } = resolveDateRange(startDate, endDate);
    const { warehouseObjId, warehouseSalesOrderIds } = await resolveBranchFilter(warehouseId);

    const [current, previous] = await Promise.all([
        aggregateWindowMetrics({ rangeStart: start, rangeEnd: end, warehouseObjId, warehouseSalesOrderIds }),
        aggregateWindowMetrics({ rangeStart: prevStart, rangeEnd: prevEnd, warehouseObjId, warehouseSalesOrderIds }),
    ]);

    const revenueGrowth = calcPctGrowth(current.revenue, previous.revenue);
    const gpGrowth = calcPctGrowth(current.grossProfit, previous.grossProfit);
    const cashFlowGrowth = calcPctGrowth(current.cashFlow, previous.cashFlow);

    const soBranchMatch = warehouseObjId ? { sourceWarehouseId: warehouseObjId } : {};
    const invBranchMatch = warehouseSalesOrderIds !== null ? { salesOrderIds: { $in: warehouseSalesOrderIds } } : {};

    // Orders metrics
    const [todaysOrders, periodOrders, pendingApproval, pendingDispatch] = await Promise.all([
        SalesOrder.countDocuments({ deletedAt: null, ...soBranchMatch, orderDate: { $gte: todayStart, $lte: todayEnd } }),
        SalesOrder.countDocuments({ deletedAt: null, ...soBranchMatch, orderDate: { $gte: start, $lte: end } }),
        SalesOrder.countDocuments({ deletedAt: null, ...soBranchMatch, status: 'draft' }),
        SalesOrder.countDocuments({ deletedAt: null, ...soBranchMatch, status: 'approved' }),
    ]);

    // Outstanding receivables (unpaid + overdue)
    const [arTotal, overdueAr] = await Promise.all([
        Invoice.aggregate([
            { $match: { deletedAt: null, ...invBranchMatch, paymentStatus: { $in: ['unpaid', 'partially_paid', 'overdue'] } } },
            { $group: { _id: null, total: { $sum: '$balanceDue' } } },
        ]),
        Invoice.aggregate([
            { $match: { deletedAt: null, ...invBranchMatch, paymentStatus: 'overdue' } },
            { $group: { _id: null, total: { $sum: '$balanceDue' }, count: { $sum: 1 } } },
        ]),
    ]);

    // Outstanding payables
    const apTotal = await Bill.aggregate([
        { $match: { deletedAt: null, paymentStatus: { $in: ['unpaid', 'partially_paid', 'overdue'] } } },
        { $group: { _id: null, total: { $sum: '$balanceDue' } } },
    ]);

    // Stock alerts (branch-filtered if warehouseId provided)
    const stockMatchStage = warehouseObjId ? [{ $match: { warehouseId: warehouseObjId } }] : [];
    const lowStockProducts = await StockItem.aggregate([
        ...stockMatchStage,
        {
            $group: {
                _id: '$productId',
                totalAvailable: { $sum: { $subtract: ['$quantities.onHand', '$quantities.reserved'] } },
            },
        },
        {
            $lookup: {
                from: 'products', localField: '_id', foreignField: '_id', as: 'product',
            },
        },
        { $unwind: '$product' },
        {
            $match: {
                'product.deletedAt': null,
                'product.canBeSold': true,
                $expr: { $lte: ['$totalAvailable', '$product.stockLevels.reorderLevel'] },
            },
        },
        {
            $project: {
                productId: '$_id', productCode: '$product.productCode',
                productName: '$product.name', available: '$totalAvailable',
                reorderLevel: '$product.stockLevels.reorderLevel',
            },
        },
        { $limit: 10 },
    ]);

    // Production status
    const prodBranchMatch = warehouseObjId
        ? { $or: [{ sourceWarehouseId: warehouseObjId }, { outputWarehouseId: warehouseObjId }] }
        : {};
    const activeProduction = await ProductionOrder.countDocuments({
        deletedAt: null,
        ...prodBranchMatch,
        status: 'in_progress',
    });

    // Customer stats & centralized module counts
    const [
        totalCustomers,
        customersOnHold,
        totalSuppliers,
        totalUsers,
        totalProducts,
        totalWarehouses,
        periodDamages,
        openPurchaseOrders,
        periodGrns,
        unpaidBillsCount,
        totalBankAccounts,
        pendingCheques,
        totalBoms,
        totalEmployees,
        pendingLeaves,
    ] = await Promise.all([
        Customer.countDocuments({ deletedAt: null, status: 'active' }),
        Customer.countDocuments({ deletedAt: null, 'creditStatus.onCreditHold': true }),
        Supplier.countDocuments({ deletedAt: null }),
        User.countDocuments({ deletedAt: null }),
        Product.countDocuments({ deletedAt: null }),
        Warehouse.countDocuments({ deletedAt: null, isActive: true }),
        DamageRecord.countDocuments({
            deletedAt: null,
            ...(warehouseObjId ? { warehouseId: warehouseObjId } : {}),
            createdAt: { $gte: start, $lte: end },
        }),
        PurchaseOrder.countDocuments({
            deletedAt: null,
            ...(warehouseObjId ? { warehouseId: warehouseObjId } : {}),
            status: { $nin: ['received', 'cancelled', 'closed'] },
        }),
        GoodsReceiptNote.countDocuments({
            deletedAt: null,
            ...(warehouseObjId ? { warehouseId: warehouseObjId } : {}),
            createdAt: { $gte: start, $lte: end },
        }),
        Bill.countDocuments({ deletedAt: null, paymentStatus: { $in: ['unpaid', 'partially_paid', 'overdue'] } }),
        BankAccount.countDocuments({ deletedAt: null }),
        Cheque.countDocuments({ deletedAt: null, status: { $in: ['pending', 'deposited'] } }),
        BillOfMaterials.countDocuments({ deletedAt: null }),
        Employee.countDocuments({ deletedAt: null }),
        LeaveRequest.countDocuments({ deletedAt: null, status: 'pending' }),
    ]);

    const receivablesTotal = +(arTotal[0]?.total || 0).toFixed(2);
    const payablesTotal = +(apTotal[0]?.total || 0).toFixed(2);
    const netWorkingCapital = +(receivablesTotal - payablesTotal).toFixed(2);

    res.json({
        success: true,
        data: {
            period: {
                startDate: start.toISOString(),
                endDate: end.toISOString(),
                warehouseId: warehouseObjId ? String(warehouseObjId) : 'all',
            },
            revenue: {
                thisMonth: current.revenue,
                lastMonth: previous.revenue,
                growth: revenueGrowth,
                invoiceCount: current.invoiceCount,
            },
            grossProfit: {
                thisMonth: current.grossProfit,
                lastMonth: previous.grossProfit,
                growth: gpGrowth,
                marginPct: current.grossMarginPct,
            },
            cashFlow: {
                thisMonth: current.cashFlow,
                lastMonth: previous.cashFlow,
                growth: cashFlowGrowth,
                pctOfRevenue: current.cashFlowPct,
            },
            calculations: {
                revenue: current.revenue,
                bills: current.bills,
                generalExpenses: current.generalExpenses,
                totalExpenses: current.totalExpenses,
                grossProfit: current.grossProfit,
                grossMarginPct: current.grossMarginPct,
                collected: current.collected,
                paymentsPaid: current.paymentsPaid,
                generalExpensesPaid: current.generalExpensesPaid,
                totalPaid: current.totalPaid,
                netCashFlow: current.cashFlow,
                cashFlowPct: current.cashFlowPct,
                collectionRatePct: current.collectionRatePct,
                avgOrderValue: current.avgOrderValue,
                ordersValue: current.ordersValue,
                receivables: receivablesTotal,
                payables: payablesTotal,
                netWorkingCapital,
                previous: {
                    revenue: previous.revenue,
                    totalExpenses: previous.totalExpenses,
                    grossProfit: previous.grossProfit,
                    grossMarginPct: previous.grossMarginPct,
                    netCashFlow: previous.cashFlow,
                },
            },
            orders: {
                today: todaysOrders,
                thisMonth: periodOrders,
                pendingApproval,
                pendingDispatch,
                avgOrderValue: current.avgOrderValue,
            },
            receivables: {
                total: receivablesTotal,
                overdue: +(overdueAr[0]?.total || 0).toFixed(2),
                overdueCount: overdueAr[0]?.count || 0,
            },
            payables: {
                total: payablesTotal,
            },
            stock: {
                lowStockCount: lowStockProducts.length,
                lowStockItems: lowStockProducts,
            },
            production: {
                active: activeProduction,
                completedThisMonth: current.completedProduction,
            },
            returns: {
                thisMonth: current.returnsCount,
            },
            customers: {
                total: totalCustomers,
                newThisMonth: current.newCustomers,
                onHold: customersOnHold,
            },
            modules: {
                sales: {
                    ordersInPeriod: periodOrders,
                    invoicesInPeriod: current.invoiceCount,
                    returnsInPeriod: current.returnsCount,
                    pendingDispatch,
                },
                inventory: {
                    totalProducts,
                    totalWarehouses,
                    lowStockCount: lowStockProducts.length,
                    damagesInPeriod: periodDamages,
                },
                procurement: {
                    openPurchaseOrders,
                    grnsInPeriod: periodGrns,
                    unpaidBills: unpaidBillsCount,
                    payablesTotal,
                },
                finance: {
                    bankAccounts: totalBankAccounts,
                    pendingCheques,
                    expensesInPeriod: current.generalExpenses,
                    netCashFlow: current.cashFlow,
                },
                manufacturing: {
                    activeProduction,
                    completedInPeriod: current.completedProduction,
                    totalBoms,
                },
                people: {
                    totalCustomers,
                    newCustomersInPeriod: current.newCustomers,
                    totalSuppliers,
                    totalUsers,
                    customersOnHold,
                },
                hr: {
                    totalEmployees,
                    pendingLeaves,
                },
            },
        },
    });
});

/**
 * GET /api/reports/dashboard/revenue-chart?months=6&startDate=&endDate=&warehouseId=
 */
export const getRevenueChart = asyncHandler(async (req, res) => {
    const months = Number(req.query.months) || 6;
    const { startDate, endDate, warehouseId } = req.query;
    const { warehouseSalesOrderIds } = await resolveBranchFilter(warehouseId);

    const invBranchMatch = warehouseSalesOrderIds !== null ? { salesOrderIds: { $in: warehouseSalesOrderIds } } : {};

    const anchorEnd = endDate ? new Date(endDate) : new Date();
    const validEnd = Number.isNaN(anchorEnd.getTime()) ? new Date() : anchorEnd;
    validEnd.setHours(23, 59, 59, 999);

    let chartStart;
    let bucketCount = months;
    if (startDate && endDate) {
        const parsedStart = new Date(startDate);
        if (!Number.isNaN(parsedStart.getTime())) {
            const monthSpan =
                (validEnd.getFullYear() - parsedStart.getFullYear()) * 12 +
                (validEnd.getMonth() - parsedStart.getMonth()) +
                1;
            if (monthSpan >= 2 && monthSpan <= 24) {
                bucketCount = monthSpan;
                chartStart = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), 1);
            }
        }
    }
    if (!chartStart) {
        chartStart = new Date(validEnd.getFullYear(), validEnd.getMonth() - bucketCount + 1, 1);
    }

    const data = await Invoice.aggregate([
        { $match: { deletedAt: null, ...invBranchMatch, invoiceDate: { $gte: chartStart, $lte: validEnd } } },
        {
            $group: {
                _id: {
                    year: { $year: '$invoiceDate' },
                    month: { $month: '$invoiceDate' },
                },
                revenue: { $sum: '$grandTotal' },
                count: { $sum: 1 },
            },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    const result = [];
    for (let i = 0; i < bucketCount; i++) {
        const d = new Date(chartStart.getFullYear(), chartStart.getMonth() + i, 1);
        const found = data.find((x) => x._id.year === d.getFullYear() && x._id.month === d.getMonth() + 1);
        result.push({
            year: d.getFullYear(),
            month: d.getMonth() + 1,
            monthLabel: d.toLocaleDateString('en-LK', { month: 'short', year: '2-digit' }),
            revenue: found ? +found.revenue.toFixed(2) : 0,
            invoiceCount: found?.count || 0,
        });
    }

    res.json({ success: true, data: result });
});

/**
 * GET /api/reports/dashboard/top-products?limit=10&period=month&startDate=&endDate=&warehouseId=
 */
export const getTopProducts = asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit) || 10;
    const { period = 'month', startDate, endDate, warehouseId } = req.query;
    const { warehouseObjId } = await resolveBranchFilter(warehouseId);

    const now = new Date();
    let rangeStart;
    let rangeEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (startDate || endDate) {
        const r = resolveDateRange(startDate, endDate);
        rangeStart = r.start;
        rangeEnd = r.end;
    } else if (period === 'week') {
        rangeStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (period === 'year') {
        rangeStart = new Date(now.getFullYear(), 0, 1);
    } else {
        rangeStart = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    const data = await SalesOrder.aggregate([
        {
            $match: {
                deletedAt: null,
                ...(warehouseObjId ? { sourceWarehouseId: warehouseObjId } : {}),
                orderDate: { $gte: rangeStart, $lte: rangeEnd },
                status: { $nin: ['draft', 'cancelled'] },
            },
        },
        { $unwind: '$items' },
        {
            $group: {
                _id: '$items.productId',
                productName: { $first: '$items.productName' },
                productCode: { $first: '$items.productCode' },
                quantitySold: { $sum: '$items.orderedQuantity' },
                revenue: { $sum: { $multiply: ['$items.orderedQuantity', '$items.unitPrice'] } },
                orderCount: { $sum: 1 },
            },
        },
        { $sort: { revenue: -1 } },
        { $limit: limit },
    ]);

    res.json({ success: true, data });
});

/**
 * GET /api/reports/dashboard/top-customers?limit=10&period=month&startDate=&endDate=&warehouseId=
 */
export const getTopCustomers = asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit) || 10;
    const { period = 'month', startDate, endDate, warehouseId } = req.query;
    const { warehouseSalesOrderIds } = await resolveBranchFilter(warehouseId);

    const now = new Date();
    let rangeStart;
    let rangeEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (startDate || endDate) {
        const r = resolveDateRange(startDate, endDate);
        rangeStart = r.start;
        rangeEnd = r.end;
    } else if (period === 'week') {
        rangeStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (period === 'year') {
        rangeStart = new Date(now.getFullYear(), 0, 1);
    } else {
        rangeStart = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    const data = await Invoice.aggregate([
        {
            $match: {
                deletedAt: null,
                ...(warehouseSalesOrderIds !== null ? { salesOrderIds: { $in: warehouseSalesOrderIds } } : {}),
                invoiceDate: { $gte: rangeStart, $lte: rangeEnd },
            },
        },
        {
            $group: {
                _id: '$customerId',
                customerName: { $first: '$customerSnapshot.name' },
                customerCode: { $first: '$customerSnapshot.code' },
                totalInvoiced: { $sum: '$grandTotal' },
                totalPaid: { $sum: '$amountPaid' },
                invoiceCount: { $sum: 1 },
            },
        },
        { $sort: { totalInvoiced: -1 } },
        { $limit: limit },
    ]);

    res.json({ success: true, data });
});

/**
 * GET /api/reports/dashboard/two-month-comparison?warehouseId=
 * Compares Previous Month (M-1) vs Month Before That (M-2)
 * and generates actionable suggestions for the Current Month (M).
 */
export const getTwoMonthComparison = asyncHandler(async (req, res) => {
    const { warehouseId } = req.query;
    const { warehouseObjId, warehouseSalesOrderIds } = await resolveBranchFilter(warehouseId);

    const now = new Date();
    const currentMonthLabel = now.toLocaleDateString('en-LK', { month: 'long', year: 'numeric' });

    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    const prevMonthLabel = prevMonthStart.toLocaleDateString('en-LK', { month: 'long', year: 'numeric' });

    const twoMonthsAgoStart = new Date(now.getFullYear(), now.getMonth() - 2, 1, 0, 0, 0, 0);
    const twoMonthsAgoEnd = new Date(now.getFullYear(), now.getMonth() - 1, 0, 23, 59, 59, 999);
    const twoMonthsAgoLabel = twoMonthsAgoStart.toLocaleDateString('en-LK', { month: 'long', year: 'numeric' });

    const [prevMonth, twoMonthsAgo, overdueAr, lowStockCount, customersOnHold, pendingOrdersCount] = await Promise.all([
        aggregateWindowMetrics({
            rangeStart: prevMonthStart,
            rangeEnd: prevMonthEnd,
            warehouseObjId,
            warehouseSalesOrderIds,
        }),
        aggregateWindowMetrics({
            rangeStart: twoMonthsAgoStart,
            rangeEnd: twoMonthsAgoEnd,
            warehouseObjId,
            warehouseSalesOrderIds,
        }),
        Invoice.aggregate([
            {
                $match: {
                    deletedAt: null,
                    ...(warehouseSalesOrderIds !== null ? { salesOrderIds: { $in: warehouseSalesOrderIds } } : {}),
                    paymentStatus: 'overdue',
                },
            },
            { $group: { _id: null, total: { $sum: '$balanceDue' }, count: { $sum: 1 } } },
        ]),
        StockItem.aggregate([
            ...(warehouseObjId ? [{ $match: { warehouseId: warehouseObjId } }] : []),
            {
                $group: {
                    _id: '$productId',
                    totalAvailable: { $sum: { $subtract: ['$quantities.onHand', '$quantities.reserved'] } },
                },
            },
            { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'product' } },
            { $unwind: '$product' },
            {
                $match: {
                    'product.deletedAt': null,
                    'product.canBeSold': true,
                    $expr: { $lte: ['$totalAvailable', '$product.stockLevels.reorderLevel'] },
                },
            },
            { $count: 'count' },
        ]),
        Customer.countDocuments({ deletedAt: null, 'creditStatus.onCreditHold': true }),
        SalesOrder.countDocuments({
            deletedAt: null,
            ...(warehouseObjId ? { sourceWarehouseId: warehouseObjId } : {}),
            status: { $in: ['draft', 'approved'] },
        }),
    ]);

    const deltas = {
        revenuePct: calcPctGrowth(prevMonth.revenue, twoMonthsAgo.revenue),
        revenueDiff: +(prevMonth.revenue - twoMonthsAgo.revenue).toFixed(2),
        expensesPct: calcPctGrowth(prevMonth.totalExpenses, twoMonthsAgo.totalExpenses),
        expensesDiff: +(prevMonth.totalExpenses - twoMonthsAgo.totalExpenses).toFixed(2),
        grossProfitPct: calcPctGrowth(prevMonth.grossProfit, twoMonthsAgo.grossProfit),
        grossMarginDiff: +(prevMonth.grossMarginPct - twoMonthsAgo.grossMarginPct).toFixed(1),
        cashFlowPct: calcPctGrowth(prevMonth.cashFlow, twoMonthsAgo.cashFlow),
        ordersPct: calcPctGrowth(prevMonth.ordersCount, twoMonthsAgo.ordersCount),
        aovPct: calcPctGrowth(prevMonth.avgOrderValue, twoMonthsAgo.avgOrderValue),
        returnsPct: calcPctGrowth(prevMonth.returnsCount, twoMonthsAgo.returnsCount),
        newCustomersPct: calcPctGrowth(prevMonth.newCustomers, twoMonthsAgo.newCustomers),
    };

    const overdueAmount = +(overdueAr[0]?.total || 0).toFixed(2);
    const overdueCount = overdueAr[0]?.count || 0;
    const lowStockTotal = lowStockCount[0]?.count || 0;

    // Generate actionable current-month suggestions using deterministic ERP rules
    const suggestions = [];

    if (prevMonth.revenue === 0 && twoMonthsAgo.revenue === 0) {
        suggestions.push({
            id: 'baseline-sales',
            priority: 'medium',
            category: 'Sales Growth',
            title: `Establish ${currentMonthLabel} sales baseline`,
            detail: `No invoiced revenue was recorded in ${twoMonthsAgoLabel} or ${prevMonthLabel}. Create sales orders and invoices this month to unlock month-over-month trend tracking.`,
            actionLabel: 'Create Sales Order',
            actionPath: '/sales-orders/new',
        });
    } else if (deltas.revenuePct < -5) {
        suggestions.push({
            id: 'rev-recovery',
            priority: 'high',
            category: 'Revenue Recovery',
            title: `Reverse ${Math.abs(deltas.revenuePct)}% revenue drop from ${prevMonthLabel}`,
            detail: `Revenue dipped from ${twoMonthsAgoLabel} to ${prevMonthLabel}. Follow up with top wholesale accounts and review pricing tiers to recover volume in ${currentMonthLabel}.`,
            actionLabel: 'Review Sales Summary',
            actionPath: '/reports/sales',
        });
    } else if (deltas.revenuePct > 10) {
        suggestions.push({
            id: 'rev-momentum',
            priority: 'positive',
            category: 'Growth Momentum',
            title: `Capitalize on +${deltas.revenuePct}% revenue growth`,
            detail: `${prevMonthLabel} outperformed ${twoMonthsAgoLabel}. Ensure fast-moving SKUs stay stocked and lock in repeat orders early in ${currentMonthLabel}.`,
            actionLabel: 'Check Fast Movers',
            actionPath: '/reports/slow-fast-movers',
        });
    }

    if (deltas.expensesPct > 10 && prevMonth.totalExpenses > 0) {
        suggestions.push({
            id: 'expense-control',
            priority: 'high',
            category: 'Cost Control',
            title: `Audit +${deltas.expensesPct}% expense increase`,
            detail: `Combined bills and operating expenses rose in ${prevMonthLabel} vs ${twoMonthsAgoLabel}. Review supplier bills and non-essential overhead before committing new spend this month.`,
            actionLabel: 'Inspect Expenses',
            actionPath: '/expenses',
        });
    }

    if (deltas.grossMarginDiff < -2 && prevMonth.revenue > 0) {
        suggestions.push({
            id: 'margin-protection',
            priority: 'high',
            category: 'Margin Protection',
            title: `Protect gross margin (${deltas.grossMarginDiff} pts MoM)`,
            detail: `Gross margin moved from ${twoMonthsAgo.grossMarginPct}% to ${prevMonth.grossMarginPct}%. Audit wholesale discounts and supplier purchase prices for ${currentMonthLabel}.`,
            actionLabel: 'Review Wholesale Prices',
            actionPath: '/wholesale-prices',
        });
    }

    if (prevMonth.revenue > 0 && prevMonth.collectionRatePct < 75) {
        suggestions.push({
            id: 'collection-rate',
            priority: 'high',
            category: 'Collections',
            title: `Lift payment collection rate (${prevMonth.collectionRatePct}% in ${prevMonthLabel})`,
            detail: `Collections fell below the 75% healthy benchmark. Send payment reminders and tighten credit limits before approving large new credit orders in ${currentMonthLabel}.`,
            actionLabel: 'Record Payments',
            actionPath: '/payments',
        });
    }

    if (prevMonth.cashFlow < 0 || overdueCount > 0) {
        suggestions.push({
            id: 'cashflow-collections',
            priority: 'high',
            category: 'Cash Flow & A/R',
            title: overdueCount > 0
                ? `Collect ${overdueCount} overdue invoice${overdueCount > 1 ? 's' : ''}`
                : `Improve net cash flow in ${currentMonthLabel}`,
            detail: overdueCount > 0
                ? `There is LKR ${overdueAmount.toLocaleString('en-LK')} in overdue receivables. Prioritizing collections will immediately strengthen ${currentMonthLabel} liquidity.`
                : `Net cash flow was negative in ${prevMonthLabel}. Tighten credit terms and match supplier payouts to incoming customer receipts.`,
            actionLabel: 'Open Invoices',
            actionPath: '/invoices',
        });
    }

    if (lowStockTotal > 0) {
        suggestions.push({
            id: 'restock-priority',
            priority: lowStockTotal >= 5 ? 'high' : 'medium',
            category: 'Inventory',
            title: `Replenish ${lowStockTotal} low-stock SKU${lowStockTotal > 1 ? 's' : ''}`,
            detail: `${lowStockTotal} sellable product${lowStockTotal > 1 ? 's are' : ' is'} at or below reorder level. Raise purchase orders early in ${currentMonthLabel} to prevent stockouts.`,
            actionLabel: 'View Low Stock',
            actionPath: '/reports/inventory/low-stock',
        });
    }

    if (pendingOrdersCount >= 5) {
        suggestions.push({
            id: 'order-backlog',
            priority: 'medium',
            category: 'Fulfillment',
            title: `Clear ${pendingOrdersCount} pending sales orders`,
            detail: `You have ${pendingOrdersCount} orders waiting for approval or dispatch. Clearing this backlog accelerates invoicing and improves ${currentMonthLabel} cash conversion.`,
            actionLabel: 'View Sales Orders',
            actionPath: '/sales-orders',
        });
    }

    if (customersOnHold > 0) {
        suggestions.push({
            id: 'credit-holds',
            priority: 'medium',
            category: 'Credit Risk',
            title: `Review ${customersOnHold} customer${customersOnHold > 1 ? 's' : ''} on credit hold`,
            detail: `${customersOnHold} wholesale account${customersOnHold > 1 ? 's are' : ' is'} currently on credit hold. Collect partial settlements to safely reactivate repeat buyers.`,
            actionLabel: 'Manage Customers',
            actionPath: '/customers',
        });
    }

    if (deltas.aovPct < -10 && prevMonth.ordersCount > 0 && twoMonthsAgo.ordersCount > 0) {
        suggestions.push({
            id: 'aov-dip',
            priority: 'medium',
            category: 'Pricing & Bundles',
            title: `Average order value fell ${Math.abs(deltas.aovPct)}% MoM`,
            detail: `Order basket size shrank from LKR ${twoMonthsAgo.avgOrderValue.toLocaleString('en-LK')} to LKR ${prevMonth.avgOrderValue.toLocaleString('en-LK')}. Introduce bulk tier incentives in ${currentMonthLabel}.`,
            actionLabel: 'Wholesale Prices',
            actionPath: '/wholesale-prices',
        });
    }

    if (prevMonth.returnsCount > twoMonthsAgo.returnsCount && prevMonth.returnsCount > 0) {
        suggestions.push({
            id: 'returns-quality',
            priority: 'medium',
            category: 'Quality & Returns',
            title: `Reduce customer returns (${twoMonthsAgo.returnsCount} → ${prevMonth.returnsCount})`,
            detail: `Returns increased in ${prevMonthLabel}. Inspect top return reasons and dispatch accuracy before fulfilling ${currentMonthLabel} bulk orders.`,
            actionLabel: 'View Returns Report',
            actionPath: '/reports/returns-damages',
        });
    }

    if (suggestions.length < 3) {
        suggestions.push({
            id: 'steady-optimization',
            priority: 'positive',
            category: 'Operations',
            title: `Maintain steady margin & customer acquisition in ${currentMonthLabel}`,
            detail: `Key indicators between ${twoMonthsAgoLabel} and ${prevMonthLabel} are stable. Focus on converting active customers into repeat monthly orders and monitoring stock turnover.`,
            actionLabel: 'View Financial Snapshot',
            actionPath: '/reports/financial',
        });
    }

    // 4-Pillar Weighted Rule-Based Health Score (0–25 each = 0–100 total)
    const clamp = (val, min, max) => Math.max(min, Math.min(max, Math.round(val)));

    const hasHistoricalData =
        prevMonth.revenue > 0 ||
        twoMonthsAgo.revenue > 0 ||
        prevMonth.totalExpenses > 0 ||
        twoMonthsAgo.totalExpenses > 0 ||
        prevMonth.ordersCount > 0 ||
        twoMonthsAgo.ordersCount > 0 ||
        prevMonth.collected > 0 ||
        prevMonth.totalPaid > 0;

    let revenueScore = 0;
    let marginScore = 0;
    let cashScore = 0;
    let opsScore = 0;

    if (hasHistoricalData) {
        if (prevMonth.revenue > 0 || twoMonthsAgo.revenue > 0) {
            revenueScore = 18;
            if (deltas.revenuePct >= 10) revenueScore = 24;
            else if (deltas.revenuePct > 0) revenueScore = 21;
            else if (deltas.revenuePct < -10) revenueScore = 10;
            else if (deltas.revenuePct < 0) revenueScore = 14;
            if (deltas.ordersPct > 5) revenueScore += 1;
            revenueScore = clamp(revenueScore, 4, 25);
        }

        if (prevMonth.revenue > 0 || prevMonth.totalExpenses > 0) {
            if (prevMonth.revenue > 0) {
                if (prevMonth.grossMarginPct >= 25) marginScore = 24;
                else if (prevMonth.grossMarginPct >= 15) marginScore = 20;
                else if (prevMonth.grossMarginPct >= 5) marginScore = 14;
                else marginScore = 8;
                if (deltas.expensesPct > 15) marginScore -= 4;
                if (deltas.grossMarginDiff < -3) marginScore -= 3;
            } else {
                marginScore = 6;
            }
            marginScore = clamp(marginScore, 4, 25);
        }

        if (prevMonth.collected > 0 || prevMonth.totalPaid > 0 || overdueCount > 0) {
            cashScore = 18;
            if (prevMonth.cashFlow > 0) cashScore = 22;
            else if (prevMonth.cashFlow < 0) cashScore = 10;
            if (overdueCount > 5) cashScore -= 6;
            else if (overdueCount > 0) cashScore -= 3;
            if (prevMonth.revenue > 0 && prevMonth.collectionRatePct >= 85) cashScore += 3;
            cashScore = clamp(cashScore, 4, 25);
        }

        opsScore = 22;
        if (lowStockTotal >= 5) opsScore -= 6;
        else if (lowStockTotal > 0) opsScore -= 3;
        if (pendingOrdersCount >= 10) opsScore -= 4;
        else if (pendingOrdersCount >= 5) opsScore -= 2;
        if (prevMonth.returnsCount > twoMonthsAgo.returnsCount) opsScore -= 3;
        opsScore = clamp(opsScore, 4, 25);
    }

    const healthScore = hasHistoricalData
        ? clamp(revenueScore + marginScore + cashScore + opsScore, 0, 100)
        : 0;
    const healthBreakdown = [
        { id: 'revenue', label: 'Revenue Momentum', score: revenueScore, max: 25 },
        { id: 'profitability', label: 'Profitability & Cost', score: marginScore, max: 25 },
        { id: 'cashflow', label: 'Cash Flow & A/R', score: cashScore, max: 25 },
        { id: 'operations', label: 'Inventory & Ops', score: opsScore, max: 25 },
    ];

    // Deterministic Current-Month Targets
    const baselineRev = Math.max(prevMonth.revenue, twoMonthsAgo.revenue);
    const targets = {
        revenueTarget: +(baselineRev > 0 ? baselineRev * 1.05 : 0).toFixed(2),
        maxExpenseBudget: +(prevMonth.totalExpenses > 0 ? prevMonth.totalExpenses * 0.97 : 0).toFixed(2),
        targetMarginPct: prevMonth.grossMarginPct > 0
            ? +Math.min(45, Math.max(20, prevMonth.grossMarginPct + 2)).toFixed(1)
            : 25,
    };

    res.json({
        success: true,
        data: {
            engine: 'rule-based',
            hasData: hasHistoricalData,
            currentMonthLabel,
            prevMonth: {
                label: prevMonthLabel,
                startDate: prevMonthStart.toISOString(),
                endDate: prevMonthEnd.toISOString(),
                ...prevMonth,
            },
            twoMonthsAgo: {
                label: twoMonthsAgoLabel,
                startDate: twoMonthsAgoStart.toISOString(),
                endDate: twoMonthsAgoEnd.toISOString(),
                ...twoMonthsAgo,
            },
            deltas,
            healthScore,
            healthBreakdown,
            targets,
            overdue: { total: overdueAmount, count: overdueCount },
            lowStockCount: lowStockTotal,
            suggestions,
        },
    });
});
