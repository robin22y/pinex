/**
 * keyNumbers.js — ratio and lender helpers shared by the File Card
 * (fileCard.js). Pure. The Key numbers panel these came from is now the
 * File Card.
 *
 *   - Lenders: sector or industry reads bank / NBFC / lender / insurer /
 *     financial services, or the slug is in LENDER_SLUGS.
 *   - Ratios use the house formula; every one is labelled
 *     "(our calculation)" where it is shown.
 */
import { toNum } from './format.js'

const n = toNum

/** Sector or industry that reads as a lender. */
export const LENDER_RE = /\b(bank|banks|banking|nbfcs?|lenders?|lending|insurers?|insurance|financial services)\b/i
/** Lenders whose sector/industry text does not say so. */
export const LENDER_SLUGS = ['klarna-group-plc', 'paisalo-digital']

export function isLender(company) {
  const c = company || {}
  if (LENDER_SLUGS.includes(c.slug)) return true
  return LENDER_RE.test(String(c.sector || '')) || LENDER_RE.test(String(c.industry || ''))
}

/** (EBITDA + other income − depreciation) ÷ (equity + debt) × 100. */
export function calcRoce(row) {
  // Every input must be filed: a missing depreciation read as 0 overstates ROCE.
  const v = ['ebitda', 'other_income', 'depreciation', 'equity', 'total_debt'].map((k) => n(row[k]))
  if (v.some((x) => x === null)) return null
  const [ebitda, other, dep, equity, debt] = v
  const den = equity + debt
  if (den <= 0) return null
  return ((ebitda + other - dep) / den) * 100
}

/** PAT ÷ equity × 100. */
export function calcRoe(row) {
  const pat = n(row.pat)
  const equity = n(row.equity)
  if (pat === null || equity === null || equity <= 0) return null
  return (pat / equity) * 100
}

/** Total debt ÷ equity. */
export function calcDebtEquity(row) {
  const debt = n(row.total_debt)
  const equity = n(row.equity)
  if (debt === null || equity === null || equity <= 0) return null
  return debt / equity
}
