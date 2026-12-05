// Six made-up people (fiction-reserved phone numbers, example.* emails) in
// the format an iPhone exports, so the Inbox can be
// tried before importing real contacts (Settings → Import → Try it first).
// They are marked imported_from: 'sample' and can be removed in one tap.

export const SAMPLE_VCF = `BEGIN:VCARD
VERSION:3.0
N:Moreau;Camille;;;
FN:Camille Moreau
item1.TEL;type=pref:+33 6 39 98 00 01
item1.X-ABLabel:_$!<Mobile>!$_
EMAIL;type=INTERNET;type=HOME:camille.moreau@example.com
BDAY:--06-14
ADR;type=HOME:;;;Lyon;;;France
X-SOCIALPROFILE;type=instagram;x-user=camille.mrx:x-apple:camille.mrx
END:VCARD
BEGIN:VCARD
VERSION:3.0
N:Okafor;Daniel;;;
FN:Daniel Okafor
TEL;type=CELL:+44 7700 900456
TEL;type=WORK:+44 20 7946 0001
EMAIL;type=WORK:daniel@example.org
TITLE:Analyst
ORG:Northwind Capital
ADR;type=WORK:;;1 Example Street;London;;EC1A 1AA;United Kingdom
URL:https://www.linkedin.com/in/daniel-okafor-example
END:VCARD
BEGIN:VCARD
VERSION:3.0
N:García;Lucía;;;
FN:Lucía García
TEL;type=CELL:+44 7700 900111
IMPP;X-SERVICE-TYPE=WhatsApp:x-apple:+447700900111
BDAY:1999-11-02
ADR;type=HOME:;;;Madrid;;;Spain
NOTE:Erasmus semester, shared flat
END:VCARD
BEGIN:VCARD
VERSION:3.0
N:Tanaka;Ren;;;
FN:Ren Tanaka
EMAIL;type=INTERNET:ren.tanaka@example.jp
X-SOCIALPROFILE;type=snapchat:x-apple:ren.tnk
ADR;type=HOME:;;;Tokyo;;;Japan
END:VCARD
BEGIN:VCARD
VERSION:3.0
N:Weber;Jonas;;;
FN:Jonas Weber
TEL;type=CELL:+44 7700 900222
ADR;type=HOME:;;;Berlin;;;Germany
NICKNAME:Joe
END:VCARD
BEGIN:VCARD
VERSION:3.0
N:Haddad;Inès;;;
FN:Inès Haddad
TEL;type=CELL:+33 6 39 98 00 02
EMAIL;type=HOME:ines.h@example.net
BDAY:2001-03-21
ADR;type=HOME:;;;Paris;;;France
X-SOCIALPROFILE;type=instagram:https://instagram.com/ines.example
END:VCARD
`;
