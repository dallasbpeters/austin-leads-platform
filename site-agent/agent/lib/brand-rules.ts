/**
 * Hard content rules from CLAUDE.md and src/sanity/agent/voice.js.
 * Tools run these checks on anything the agent writes, so a rule break is
 * refused in code instead of relying on the model to remember it.
 * No imports: the tests load this file directly with Node.
 */

/** The federal solar tax credit expired December 31, 2025. Never mention it. */
const TAX_CREDIT_PATTERNS: RegExp[] = [
  /federal\s+(solar\s+)?(investment\s+)?tax\s+credit/iu,
  /\bITC\b/u,
  /investment\s+tax\s+credit/iu,
  /residential\s+clean\s+energy\s+credit/iu,
  /\b30\s?%\s+(federal\s+)?(tax\s+)?credit/iu,
  /section\s+25D/iu,
]

const HYPE_WORDS: RegExp[] = [
  /\brevolutionary\b/iu,
  /\bunbeatable\b/iu,
  /\blimited[-\s]time\b/iu,
  /\bgame[-\s]changer\b/iu,
  /\bno[-\s]brainer\b/iu,
  /\bbest[-\s]in[-\s]class\b/iu,
  /\bturnkey\b/iu,
  /\bseamless(ly)?\b/iu,
  /\bact now\b/iu,
  /\bdon'?t miss out\b/iu,
]

export type RuleHit = { rule: 'tax-credit' | 'hype-word'; match: string }

export function findBrandRuleHits(text: string): RuleHit[] {
  const hits: RuleHit[] = []
  for (const pattern of TAX_CREDIT_PATTERNS) {
    const match = text.match(pattern)
    if (match) hits.push({ rule: 'tax-credit', match: match[0] })
  }
  for (const pattern of HYPE_WORDS) {
    const match = text.match(pattern)
    if (match) hits.push({ rule: 'hype-word', match: match[0] })
  }
  return hits
}

const countTaxCreditMentions = (text: string): number =>
  TAX_CREDIT_PATTERNS.reduce(
    (total, pattern) => total + (text.match(new RegExp(pattern.source, `${pattern.flags}g`))?.length ?? 0),
    0,
  )

/**
 * True when `after` mentions the tax credit more often than `before`.
 * Removing a mention is allowed; adding one is not.
 */
export function addsTaxCreditMention(before: string, after: string): boolean {
  return countTaxCreditMentions(after) > countTaxCreditMentions(before)
}
