import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { parseCsv, parseLinkedInConnections, parseLinkedInDate } from '../js/lib/linkedin.js';
const EXPORT = `Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Léa,Bernard,https://www.linkedin.com/in/lea-bernard,lea@example.com,Doctolib,Product Designer,12 Mar 2024
Tomás,Silva,https://www.linkedin.com/in/tsilva,,"Revolut, Ltd","Engineer, Backend",3 Jan 2023
,,,,,,
`;
describe('parseCsv', () => {
    it('handles quoted commas and doubled quotes', () => {
        expect(parseCsv('a,"b, c","say ""hi"""\n1,2,3')).toEqual([
            ['a', 'b, c', 'say "hi"'],
            ['1', '2', '3'],
        ]);
    });
    it('handles CRLF line endings', () => {
        expect(parseCsv('a,b\r\nc,d')).toEqual([
            ['a', 'b'],
            ['c', 'd'],
        ]);
    });
});
describe('parseLinkedInDate', () => {
    it('reads LinkedIn dates', () => {
        expect(parseLinkedInDate('12 Mar 2024')).toBe('2024-03-12');
        expect(parseLinkedInDate('3 Jan 2023')).toBe('2023-01-03');
    });
    it('refuses anything else', () => {
        expect(parseLinkedInDate('2024-03-12')).toBeNull();
        expect(parseLinkedInDate('')).toBeNull();
    });
});
describe('parseLinkedInConnections', () => {
    const people = parseLinkedInConnections(EXPORT);
    it('finds the header below the notes and skips blank rows', () => {
        expect(people).toHaveLength(2);
    });
    it('maps every column LinkedIn gives', () => {
        expect(people[0]).toMatchObject({
            first_name: 'Léa',
            last_name: 'Bernard',
            email: 'lea@example.com',
            company: 'Doctolib',
            job: 'Product Designer',
            met_date: '2024-03-12',
            links: [{ label: 'linkedin', url: 'https://www.linkedin.com/in/lea-bernard' }],
        });
    });
    it('keeps commas inside quoted company and position names', () => {
        expect(people[1].company).toBe('Revolut, Ltd');
        expect(people[1].job).toBe('Engineer, Backend');
        expect(people[1].email).toBeNull();
    });
    it('returns nothing for a file that is not a LinkedIn export', () => {
        expect(parseLinkedInConnections('name,phone\nA,1')).toEqual([]);
    });
});
