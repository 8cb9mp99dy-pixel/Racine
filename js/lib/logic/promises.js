// Detects promises/commitments inside free-text notes ("I need to send
// him...", "il faut que je lui envoie...") so a reminder can be offered.
const PATTERNS = [
    // English
    /\bI (need|have|want) to\b/i,
    /\bI should\b/i,
    /\bI promised\b/i,
    /\bI said I('d| would| will)\b/i,
    /\b(don'?t forget|remember) to\b/i,
    /\bsend (him|her|them|it)\b/i,
    /\bfollow up\b/i,
    /\btodo:?\b/i,
    // French (notes may be written in either language)
    /\bil faut que je\b/i,
    /\bje dois\b/i,
    // `\b` is an ASCII word boundary and never fires next to "à", so the
    // accented phrases spell their boundaries out with Unicode letter classes.
    /(?:^|[^\p{L}])penser [aà](?![\p{L}])/iu,
    /\bje lui ai promis\b/i,
    /\bne pas oublier\b/i,
    /(?:^|[^\p{L}])[aà] faire\s*:/iu,
    /\blui envoyer\b/i,
];
/** Returns the sentences of `text` that look like commitments. */
export function detectPromises(text) {
    if (!text)
        return [];
    const sentences = text
        .split(/(?<=[.!?\n])\s+|\n+/)
        .map((s) => s.trim())
        .filter(Boolean);
    const hits = [];
    for (const sentence of sentences) {
        if (PATTERNS.some((p) => p.test(sentence)))
            hits.push(sentence);
    }
    return hits;
}
