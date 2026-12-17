import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { usePayslip } from '../features/hr/useHr';

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

export default function PayslipDetailPage() {
    const { payrollId, employeeId } = useParams();
    const navigate = useNavigate();
    const { data } = usePayslip(payrollId, employeeId);

    const d = data?.data;
    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

    if (!d) return <div className="py-16 text-center text-gray-500">Loading...</div>;

    const { payslip: ps, payroll, employee } = d;

    return (
        <div>
            <PageHeader title="Payslip"
                actions={
                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={() => navigate(`/payroll/${payrollId}`)}>
                            <ArrowLeft size={16} className="mr-1.5" /> Back
                        </Button>
                        <Button variant="outline" onClick={() => window.print()}>
                            <Printer size={16} className="mr-1.5" /> Print
                        </Button>
                    </div>
                } />

            <Card className="p-4 sm:p-8 max-w-3xl">
                <div className="border-b pb-4 mb-4 flex flex-col sm:flex-row justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-bold">PAYSLIP</h2>
                        <p className="text-sm text-gray-600">{monthNames[payroll.periodMonth - 1]} {payroll.periodYear}</p>
                        <p className="text-xs text-gray-500 font-mono">{payroll.payrollNumber}</p>
                    </div>
                    <div className="text-left sm:text-right text-sm">
                        <p className="text-gray-500">Period</p>
                        <p>{new Date(payroll.periodStartDate).toLocaleDateString('en-LK')} — {new Date(payroll.periodEndDate).toLocaleDateString('en-LK')}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6 text-sm">
                    <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Employee</p>
                        <p className="font-medium text-base">{employee.firstName} {employee.lastName}</p>
                        <p className="text-gray-600">{employee.employeeCode}</p>
                        <p className="text-gray-600">{employee.designation} · {employee.department}</p>
                    </div>
                    <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Statutory</p>
                        <p>EPF: <span className="font-mono">{employee.epfNumber || '—'}</span></p>
                        <p>Bank: {employee.bankDetails?.bankName || '—'}</p>
                        <p>Account: <span className="font-mono">{employee.bankDetails?.accountNumber || '—'}</span></p>
                    </div>
                </div>

                <div className="mb-6">
                    <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Attendance</p>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-sm">
                        <div><p className="text-gray-500 text-xs">Working Days</p><p className="font-semibold">{ps.workingDays}</p></div>
                        <div><p className="text-gray-500 text-xs">Present</p><p className="font-semibold">{ps.daysPresent}</p></div>
                        <div><p className="text-gray-500 text-xs">Absent</p><p className="font-semibold">{ps.daysAbsent}</p></div>
                        <div><p className="text-gray-500 text-xs">Leave</p><p className="font-semibold">{ps.leaveDays}</p></div>
                        <div><p className="text-gray-500 text-xs">OT Hours</p><p className="font-semibold">{ps.overtimeHours}</p></div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Earnings</p>
                        <table className="w-full text-sm">
                            <tbody>
                                {ps.earnings?.map((e, i) => (
                                    <tr key={i} className="border-b">
                                        <td className="py-1">{e.name}</td>
                                        <td className="py-1 text-right">{fmt(e.amount)}</td>
                                    </tr>
                                ))}
                                <tr className="font-semibold">
                                    <td className="py-2">Gross Earnings</td>
                                    <td className="py-2 text-right">{fmt(ps.grossEarnings)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <div>
                        <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Deductions</p>
                        <table className="w-full text-sm">
                            <tbody>
                                {ps.deductions?.map((d, i) => (
                                    <tr key={i} className="border-b">
                                        <td className="py-1">{d.name}</td>
                                        <td className="py-1 text-right text-red-600">-{fmt(d.amount)}</td>
                                    </tr>
                                ))}
                                <tr className="font-semibold">
                                    <td className="py-2">Total Deductions</td>
                                    <td className="py-2 text-right text-red-600">-{fmt(ps.totalDeductions)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="mt-6 pt-4 border-t-2 border-gray-900 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <p className="text-xs text-gray-500">NET PAY</p>
                        <p className={`text-2xl font-bold ${ps.netPay < 0 ? 'text-red-600' : 'text-primary-600'}`}>{fmt(ps.netPay)}</p>
                    </div>
                    <div className="text-left sm:text-right text-xs text-gray-500">
                        <p>EPF Employer (12%): {fmt(ps.epfEmployerContribution)}</p>
                        <p>ETF (3%): {fmt(ps.etfContribution)}</p>
                        <p className="mt-1 italic">Employer contributions (not deducted from salary)</p>
                    </div>
                </div>

                {ps.reviewFlags?.length > 0 && (
                    <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
                        role="alert">
                        <p className="font-semibold">Payroll review required</p>
                        <ul className="mt-1 list-disc pl-5">
                            {ps.reviewFlags.map((flag, index) => <li key={`${flag}-${index}`}>{flag}</li>)}
                        </ul>
                    </div>
                )}

                <p className="text-xs text-gray-500 mt-6 text-center">
                    This is a computer-generated payslip and does not require a signature.
                </p>
            </Card>
        </div>
    );
}