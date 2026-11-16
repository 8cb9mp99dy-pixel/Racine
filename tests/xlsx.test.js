import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { buildXlsx } from '../js/lib/xlsx.js';
async function text(blob) {
    // Entries are stored uncompressed, so the XML is readable straight out of
    // the archive bytes.
    return new TextDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
}
describe('buildXlsx', () => {
    it('escapes markup and strips control characters that would corrupt the file', async () => {
        const xml = await text(buildXlsx([{ name: 'People', columns: ['Name'], rows: [['Tom & <Jerry>\u0001\u0008ok']] }]));
        // The control characters sat between "&gt;" and "ok"; they must be gone.
        expect(xml).toContain('Tom &amp; &lt;Jerry&gt;ok');
    });
    it('keeps tabs and newlines, which XML allows', async () => {
        const xml = await text(buildXlsx([{ name: 'N', columns: ['a'], rows: [['line1\nline2\tx']] }]));
        expect(xml).toContain('line1\nline2\tx');
    });
    it('makes sheet names Excel-legal and unique', async () => {
        const xml = await text(buildXlsx([
            { name: 'Work / education', columns: ['a'], rows: [] },
            { name: 'work / EDUCATION', columns: ['a'], rows: [] },
        ]));
        expect(xml).toContain('name="Work   education"');
        expect(xml).toContain('name="work   EDUCATION 2"');
    });
    it('writes numbers as numbers', async () => {
        const xml = await text(buildXlsx([{ name: 'S', columns: ['n'], rows: [[42]] }]));
        expect(xml).toContain('<c r="A2"><v>42</v></c>');
    });
});
