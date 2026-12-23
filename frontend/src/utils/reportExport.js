import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import writeXlsxFile from 'write-excel-file/browser';

/**
 * Reusable PDF export utility for listing and report pages.
 *
 * @param {object} config
 * @param {string} config.title Report title
 * @param {string} [config.subtitle] Optional subtitle
 * @param {string} [config.companyName] Company header name
 * @param {string[]} [config.filterLines] Human-readable active filter badges
 * @param {Array<{label: string, value: string}>} [config.kpis] Up to 4 KPI summary cards
 * @param {string[]} config.headers Column header labels
 * @param {Array<Array<string|number>>} config.rows Table rows
 * @param {Array<string|number>} [config.footRow] Optional footer totals row
 * @param {'portrait'|'landscape'} [config.orientation='landscape'] Page orientation
 * @param {string} [config.fileName] Output file name (without .pdf)
 */
export function exportTableToPdf({
    title,
    subtitle = '',
    companyName = 'JSS Studio',
    filterLines = [],
    kpis = [],
    headers = [],
    rows = [],
    footRow = null,
    orientation = 'landscape',
    fileName = 'report',
}) {
    const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const marginX = 36;
    const generatedAt = new Date().toLocaleString('en-LK', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    // Header
    doc.setFontSize(16);
    doc.setTextColor(17, 24, 39);
    doc.text(companyName, marginX, 38);

    doc.setFontSize(11);
    doc.setTextColor(79, 70, 229);
    doc.text(title, marginX, 54);

    doc.setFontSize(8.5);
    doc.setTextColor(107, 114, 128);
    doc.text(`Generated: ${generatedAt}`, pageWidth - marginX, 38, { align: 'right' });

    let cursorY = 70;
    if (subtitle) {
        doc.setFontSize(8.5);
        doc.setTextColor(75, 85, 99);
        doc.text(subtitle, marginX, cursorY, { maxWidth: pageWidth - marginX * 2 });
        cursorY += 14;
    }

    if (filterLines.length > 0) {
        doc.setFontSize(8.5);
        doc.setTextColor(75, 85, 99);
        doc.text(`Filters: ${filterLines.join('  |  ')}`, marginX, cursorY, {
            maxWidth: pageWidth - marginX * 2,
        });
        cursorY += 16;
    }

    // KPI Strip
    if (kpis.length > 0) {
        const boxWidth = pageWidth - marginX * 2;
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(marginX, cursorY, boxWidth, 42, 6, 6, 'FD');

        const colW = boxWidth / kpis.length;
        kpis.forEach((kpi, idx) => {
            const x = marginX + idx * colW + 12;
            doc.setFontSize(7.5);
            doc.setTextColor(100, 116, 139);
            doc.text(String(kpi.label || '').toUpperCase(), x, cursorY + 15);
            doc.setFontSize(10.5);
            doc.setTextColor(15, 23, 42);
            doc.text(String(kpi.value ?? '—'), x, cursorY + 31);
        });
        cursorY += 54;
    }

    autoTable(doc, {
        startY: cursorY,
        head: [headers],
        body: rows.length > 0 ? rows : [headers.map((_, idx) => (idx === 0 ? 'No records found' : '—'))],
        foot: footRow && rows.length > 0 ? [footRow] : undefined,
        theme: 'grid',
        styles: {
            fontSize: 8,
            cellPadding: 5,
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
        margin: { left: marginX, right: marginX },
        didDrawPage: (data) => {
            const pageHeight = doc.internal.pageSize.getHeight();
            doc.setFontSize(8);
            doc.setTextColor(156, 163, 175);
            doc.text(
                `${companyName} — ${title} · Page ${data.pageNumber}`,
                pageWidth / 2,
                pageHeight - 18,
                { align: 'center' }
            );
        },
    });

    const isoDate = new Date().toISOString().split('T')[0];
    doc.save(`${fileName}-${isoDate}.pdf`);
}

/**
 * Reusable Excel (.xlsx) export utility for listing and report pages.
 *
 * @param {object} config
 * @param {string} config.title Sheet/report title
 * @param {string} [config.companyName] Company header
 * @param {string[]} [config.filterLines] Human-readable active filters
 * @param {Array<{label: string, value: string|number}>} [config.kpis] KPI summary rows
 * @param {string[]} config.headers Column header labels
 * @param {Array<Array<string|number>>} config.rows Data rows
 * @param {Array<string|number>} [config.footRow] Optional footer totals row
 * @param {string} [config.fileName] Output file name (without .xlsx)
 */
export async function exportTableToExcel({
    title,
    companyName = 'JSS Studio',
    filterLines = [],
    kpis = [],
    headers = [],
    rows = [],
    footRow = null,
    fileName = 'report',
}) {
    const sheetData = [];

    // Title & Metadata rows
    sheetData.push([{ value: `${companyName} — ${title}`, fontWeight: 'bold', fontSize: 13 }]);
    sheetData.push([
        {
            value: `Generated: ${new Date().toLocaleString('en-LK')}${filterLines.length ? ` | Filters: ${filterLines.join(', ')}` : ''}`,
            color: '#6b7280',
        },
    ]);
    sheetData.push([]);

    // KPI Summary block
    if (kpis.length > 0) {
        sheetData.push(
            kpis.map((k) => ({
                value: k.label,
                fontWeight: 'bold',
                backgroundColor: '#eef2ff',
                color: '#312e81',
            }))
        );
        sheetData.push(
            kpis.map((k) => ({
                value: k.value,
                fontWeight: 'bold',
                backgroundColor: '#f8fafc',
            }))
        );
        sheetData.push([]);
    }

    // Table Header
    sheetData.push(
        headers.map((h) => ({
            value: h,
            fontWeight: 'bold',
            backgroundColor: '#4f46e5',
            color: '#ffffff',
        }))
    );

    // Table Data Rows
    rows.forEach((row) => {
        sheetData.push(
            row.map((cell) => {
                if (typeof cell === 'number' && !Number.isNaN(cell)) {
                    return { type: Number, value: cell };
                }
                return { type: String, value: cell === null || cell === undefined ? '' : String(cell) };
            })
        );
    });

    // Optional Totals Row
    if (footRow && rows.length > 0) {
        sheetData.push(
            footRow.map((cell) => ({
                type: typeof cell === 'number' ? Number : String,
                value: cell === null || cell === undefined ? '' : cell,
                fontWeight: 'bold',
                backgroundColor: '#f3f4f6',
            }))
        );
    }

    const columns = headers.map((h) => ({ width: Math.max(14, String(h).length + 6) }));
    const isoDate = new Date().toISOString().split('T')[0];

    await writeXlsxFile(sheetData, {
        columns,
        fileName: `${fileName}-${isoDate}.xlsx`,
        sheet: title.slice(0, 31) || 'Report',
    });
}
