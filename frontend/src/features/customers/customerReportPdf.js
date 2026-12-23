import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const formatLkr = (n) =>
    `LKR ${new Intl.NumberFormat('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(Number(n) || 0)}`;

const formatStatus = (status) =>
    (status || 'active')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Generate and download a Customer Report PDF reflecting the currently filtered customer list.
 */
export function exportCustomerReportPdf({
    customers = [],
    summary = {},
    filters = {},
    companyName = 'JSS Studio',
}) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const generatedAt = new Date().toLocaleString('en-LK', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    // Header
    doc.setFontSize(18);
    doc.setTextColor(17, 24, 39);
    doc.text(companyName, 40, 44);

    doc.setFontSize(12);
    doc.setTextColor(79, 70, 229);
    doc.text('Customer Outstanding & Directory Report', 40, 62);

    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(`Generated: ${generatedAt}`, pageWidth - 40, 44, { align: 'right' });

    // Active Filters Summary
    const activeParts = [];
    if (filters.branchLabel) activeParts.push(`Branch: ${filters.branchLabel}`);
    if (filters.search) activeParts.push(`Search: "${filters.search}"`);
    if (filters.status) activeParts.push(`Status: ${formatStatus(filters.status)}`);
    if (filters.minBalance !== '' && filters.minBalance !== undefined) {
        activeParts.push(`Min Balance: LKR ${Number(filters.minBalance).toLocaleString('en-LK')}`);
    }
    if (filters.maxBalance !== '' && filters.maxBalance !== undefined) {
        activeParts.push(`Max Balance: LKR ${Number(filters.maxBalance).toLocaleString('en-LK')}`);
    }
    if (filters.sortLabel) activeParts.push(`Sorted by: ${filters.sortLabel}`);

    const filterLine = activeParts.length > 0 ? `Filters: ${activeParts.join('  |  ')}` : 'Filters: All Customers';
    doc.setFontSize(8.5);
    doc.setTextColor(75, 85, 99);
    doc.text(filterLine, 40, 80, { maxWidth: pageWidth - 80 });

    // Summary KPI strip
    const totalOutstanding =
        summary.totalOutstanding ??
        customers.reduce((acc, c) => acc + (c.creditStatus?.currentBalance || 0), 0);
    const overdueCount =
        summary.overdueCount ??
        customers.filter((c) => c.creditStatus?.isOverdue).length;
    const holdCount =
        summary.onCreditHoldCount ??
        customers.filter((c) => c.creditStatus?.onCreditHold).length;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(40, 94, pageWidth - 80, 44, 6, 6, 'FD');

    const kpiCols = [
        { label: 'Total Customers', value: String(customers.length), x: 56 },
        { label: 'Total Outstanding', value: formatLkr(totalOutstanding), x: 185 },
        { label: 'Overdue Accounts', value: String(overdueCount), x: 355 },
        { label: 'On Credit Hold', value: String(holdCount), x: 465 },
    ];
    kpiCols.forEach((col) => {
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(col.label.toUpperCase(), col.x, 111);
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(col.value, col.x, 128);
    });

    // Customer Table
    const rows = customers.map((c, idx) => {
        const contactParts = [c.primaryContact?.name, c.primaryContact?.phone, c.primaryContact?.email]
            .filter(Boolean);
        const bal = c.creditStatus?.currentBalance || 0;
        const flags = [
            c.creditStatus?.onCreditHold ? 'Credit Hold' : null,
            c.creditStatus?.isOverdue ? 'Overdue' : null,
        ].filter(Boolean);

        return [
            String(idx + 1),
            c.companyName && c.companyName !== c.displayName
                ? `${c.displayName}\n${c.companyName}`
                : (c.displayName || '—'),
            contactParts.length > 0 ? contactParts.join('\n') : '—',
            formatLkr(bal),
            flags.length > 0 ? `${formatStatus(c.status)} (${flags.join(', ')})` : formatStatus(c.status),
        ];
    });

    autoTable(doc, {
        startY: 152,
        head: [['#', 'Customer', 'Contact', 'Outstanding', 'Status']],
        body: rows.length > 0 ? rows : [['—', 'No matching customers', '—', 'LKR 0.00', '—']],
        foot: rows.length > 0 ? [['', 'Total', `${customers.length} customer(s)`, formatLkr(totalOutstanding), '']] : undefined,
        theme: 'grid',
        styles: {
            fontSize: 8.5,
            cellPadding: 6,
            textColor: [31, 41, 55],
            lineColor: [229, 231, 235],
            lineWidth: 0.5,
        },
        headStyles: {
            fillColor: [79, 70, 229],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
        },
        footStyles: {
            fillColor: [243, 244, 246],
            textColor: [17, 24, 39],
            fontStyle: 'bold',
        },
        columnStyles: {
            0: { cellWidth: 28, halign: 'center' },
            1: { cellWidth: 155 },
            2: { cellWidth: 145 },
            3: { cellWidth: 105, halign: 'right' },
            4: { cellWidth: 82 },
        },
        margin: { left: 40, right: 40 },
        didDrawPage: (data) => {
            const pageHeight = doc.internal.pageSize.getHeight();
            doc.setFontSize(8);
            doc.setTextColor(156, 163, 175);
            doc.text(
                `${companyName} — Customer Report · Page ${data.pageNumber}`,
                pageWidth / 2,
                pageHeight - 20,
                { align: 'center' }
            );
        },
    });

    const isoDate = new Date().toISOString().split('T')[0];
    doc.save(`Customer-Report-${isoDate}.pdf`);
}
