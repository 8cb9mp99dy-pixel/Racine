/**
 * A minimal .xlsx writer — enough for a multi-sheet workbook of plain
 * values, with no dependency. Cells are written as inline strings or
 * numbers, and the package is a stored (uncompressed) ZIP, which Excel,
 * Numbers and Google Sheets all open natively.
 */
// ------------------------------------------------------------------ zip
const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++)
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        table[n] = c >>> 0;
    }
    return table;
})();
function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++)
        crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}
/** Stored-only ZIP (compression method 0) with a standard central directory. */
function zip(entries) {
    const chunks = [];
    const central = [];
    let offset = 0;
    const encoder = new TextEncoder();
    for (const entry of entries) {
        const nameBytes = encoder.encode(entry.name);
        const crc = crc32(entry.bytes);
        const size = entry.bytes.length;
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true); // version needed
        local.setUint16(6, 0, true); // flags
        local.setUint16(8, 0, true); // stored
        local.setUint16(10, 0, true); // time
        local.setUint16(12, 0x2821, true); // date (2000-01-01)
        local.setUint32(14, crc, true);
        local.setUint32(18, size, true);
        local.setUint32(22, size, true);
        local.setUint16(26, nameBytes.length, true);
        local.setUint16(28, 0, true);
        chunks.push(new Uint8Array(local.buffer), nameBytes, entry.bytes);
        const dir = new DataView(new ArrayBuffer(46));
        dir.setUint32(0, 0x02014b50, true);
        dir.setUint16(4, 20, true);
        dir.setUint16(6, 20, true);
        dir.setUint16(8, 0, true);
        dir.setUint16(10, 0, true);
        dir.setUint16(12, 0, true);
        dir.setUint16(14, 0x2821, true);
        dir.setUint32(16, crc, true);
        dir.setUint32(20, size, true);
        dir.setUint32(24, size, true);
        dir.setUint16(28, nameBytes.length, true);
        dir.setUint16(30, 0, true);
        dir.setUint16(32, 0, true);
        dir.setUint16(34, 0, true);
        dir.setUint16(36, 0, true);
        dir.setUint32(38, 0, true);
        dir.setUint32(42, offset, true);
        central.push(new Uint8Array(dir.buffer), nameBytes);
        offset += 30 + nameBytes.length + size;
    }
    const centralSize = central.reduce((sum, c) => sum + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
}
// ----------------------------------------------------------------- xlsx
function escapeXml(value) {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        // Control characters are illegal in XML and would corrupt the file.
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}
function columnName(index) {
    let name = '';
    let n = index;
    while (n >= 0) {
        name = String.fromCharCode(65 + (n % 26)) + name;
        n = Math.floor(n / 26) - 1;
    }
    return name;
}
function sheetXml(sheet) {
    const rows = [];
    const header = sheet.columns
        .map((col, i) => `<c r="${columnName(i)}1" t="inlineStr" s="1"><is><t>${escapeXml(col)}</t></is></c>`)
        .join('');
    rows.push(`<row r="1">${header}</row>`);
    sheet.rows.forEach((row, rowIndex) => {
        const cells = row
            .map((value, i) => {
            if (value == null || value === '')
                return '';
            const ref = `${columnName(i)}${rowIndex + 2}`;
            if (typeof value === 'number' && Number.isFinite(value)) {
                return `<c r="${ref}"><v>${value}</v></c>`;
            }
            return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(value))}</t></is></c>`;
        })
            .join('');
        rows.push(`<row r="${rowIndex + 2}">${cells}</row>`);
    });
    const widths = sheet.columns
        .map((col, i) => {
        const longest = sheet.rows.reduce((max, row) => Math.max(max, String(row[i] ?? '').length), col.length);
        return `<col min="${i + 1}" max="${i + 1}" width="${Math.min(Math.max(longest + 2, 10), 60)}" customWidth="1"/>`;
    })
        .join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><outlinePr summaryBelow="1" summaryRight="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${rows.join('')}</sheetData></worksheet>`;
}
/** Safe, unique, Excel-legal sheet names (31 chars, no []:*?/\). */
function sheetNames(sheets) {
    const used = new Set();
    return sheets.map((sheet) => {
        let name = sheet.name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Sheet';
        let suffix = 2;
        while (used.has(name.toLowerCase())) {
            name = `${name.slice(0, 28)} ${suffix++}`;
        }
        used.add(name.toLowerCase());
        return name;
    });
}
export function buildXlsx(sheets) {
    const encoder = new TextEncoder();
    const names = sheetNames(sheets);
    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
        .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
        .join('')}</Types>`;
    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
    const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
        .map((name, i) => `<sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join('')}</sheets></workbook>`;
    const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
    // Two formats: default, and a bold header row.
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    return zip([
        { name: '[Content_Types].xml', bytes: encoder.encode(contentTypes) },
        { name: '_rels/.rels', bytes: encoder.encode(rootRels) },
        { name: 'xl/workbook.xml', bytes: encoder.encode(workbook) },
        { name: 'xl/_rels/workbook.xml.rels', bytes: encoder.encode(workbookRels) },
        { name: 'xl/styles.xml', bytes: encoder.encode(styles) },
        ...sheets.map((sheet, i) => ({
            name: `xl/worksheets/sheet${i + 1}.xml`,
            bytes: encoder.encode(sheetXml(sheet)),
        })),
    ]);
}
