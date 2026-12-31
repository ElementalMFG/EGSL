// What the old app and the prototype claimed on the home page and nobody confirmed: legacy-parity.md "Not
// carried over", docs/rebuild/legacy-review/public-design.md 5.1 (SC-012, constitution VIII).

export const OLD_CLAIMS: readonly RegExp[] = [
  // The four numbers, and what they counted.
  /\b10\s*k\s*\+/i,
  /\b500\s*\+/,
  /\b24\s*\/\s*7\b/,
  /99\.9\s*%/,
  /events powered/i,
  /happy clients/i,
  /support available/i,
  /uptime/i,
  /guarantee/i,
  // The badge, the subtitle and the four facts.
  /professional[- ]grade/i,
  /cutting[- ]edge/i,
  /nationwide/i,
  /expert installation/i,
  /professional a\/v/i,
  // The descriptions of the sections and services.
  /comprehensive catalog/i,
  /full[- ]service/i,
  /professional gear/i,
  /custom installations/i,
  /permanent audio/i,
  /complete technical production/i,
  /experience the future/i,
  // Ratings, certificates, dealer status and the invented address and number.
  /\b[0-5](\.\d)?\s*(\/\s*5\b|stars?\b)/i,
  /certified|certification|award/i,
  /authori[sz]ed dealer/i,
  /555-0123/,
  /professional drive/i,
  /audio city/i,
  // Parts that showed the developers' work or did nothing.
  /live system status/i,
  /watch demo/i,
  /loading 3d/i,
]

/** The old claims in this text. */
export const claimsIn = (text: string): string[] =>
  OLD_CLAIMS.flatMap((claim) => {
    const found = claim.exec(text)
    return found ? [found[0]] : []
  })
