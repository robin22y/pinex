/**
 * fileCardGlossary.js — every "tap to learn" text on the File Card.
 *
 * One entry per figure, plain strings only, so the whole file can be
 * translated (Malayalam first) by swapping the strings. No imports, no
 * logic. The drawer shows:
 *   what  — What it is (one sentence)
 *   how   — How we worked it out (formula in words, or reported by the company)
 *   check — What to check next (one question)
 * plus the source title of the row the figure came from (from the data).
 *
 * The page does not carry this text: the prerender writes it once as
 * /file-card-glossary.json (fileCardGlossaryJson) and the page script
 * fetches it on the first tap. The admin preview imports it on demand.
 *
 * Keep the wording factual: no verdicts, no advice.
 */
export const FILE_CARD_GLOSSARY = {
  revenue: {
    what: 'The money the company took in from customers in the year.',
    how: 'Reported by the company.',
    check: 'Which products or regions brought in most of it?',
  },
  profit_margin: {
    what: 'The share of sales left as profit after all costs and tax.',
    how: 'Profit after tax divided by revenue (our calculation).',
    check: 'Did one-off items lift or cut profit this year?',
  },
  operating_cash: {
    what: 'The cash the business itself brought in during the year.',
    how: 'Reported by the company in its cash flow statement.',
    check: 'How much of this cash went back into the business?',
  },
  cash_conversion: {
    what: 'How much cash came in for each 100 of reported profit.',
    how: 'Operating cash flow added up over the years, divided by profit after tax added up over the same years, times 100 (our calculation).',
    check: 'Were customers paying more slowly, or was stock building up?',
  },
  net_debt: {
    what: 'The gap between the cash the company holds and what it owes lenders.',
    how: 'Cash minus total borrowings at the year-end (our calculation).',
    check: 'When do the largest loans fall due?',
  },
  debt_to_equity: {
    what: 'How much the company has borrowed for each unit of its owners’ money.',
    how: 'Total borrowings divided by shareholders’ equity at the year-end (our calculation).',
    check: 'What is the borrowed money being used for?',
  },
  roce: {
    what: 'Operating profit for each 100 put into the business by owners and lenders.',
    how: 'EBITDA plus other income minus depreciation, divided by equity plus borrowings, times 100 (our calculation).',
    check: 'Has this figure moved much from year to year?',
  },
  roe: {
    what: 'Profit for each 100 of the owners’ own money in the business.',
    how: 'Profit after tax divided by shareholders’ equity, times 100 (our calculation).',
    check: 'How much of this comes from borrowed money rather than the business itself?',
  },
  promoter: {
    what: 'The share of the company owned by its promoters (founders and their group).',
    how: 'Reported by the company in its shareholding filing.',
    check: 'Have promoters bought or sold shares in recent quarters?',
  },
  pledge: {
    what: 'The share of promoters’ shares given to lenders as security for loans.',
    how: 'Reported by the company in its shareholding filing.',
    check: 'What were the loans against these shares taken for?',
  },
  insiders: {
    what: 'The share of the company owned by its directors and other insiders.',
    how: 'Reported by the company in its filings.',
    check: 'Have directors bought or sold shares in the last year?',
  },
  gnpa: {
    what: 'The share of loans where the borrower has stopped paying for 90 days or more.',
    how: 'Reported by the company.',
    check: 'How much has the company set aside to cover these loans?',
  },
  crar: {
    what: 'The lender’s own capital as a share of the loans and other risks it carries.',
    how: 'Reported by the company.',
    check: 'What is the minimum the regulator asks for?',
  },
  aum: {
    what: 'The total loans the lender manages at the year-end.',
    how: 'Reported by the company.',
    check: 'Which kinds of loans make up most of it?',
  },
  receivables: {
    what: 'Money customers owe the company for goods or services already delivered.',
    how: 'Reported by the company in its balance sheet.',
    check: 'Are customers taking longer to pay than before?',
  },
  interest_cover: {
    what: 'How many times operating profit covers the interest on borrowings.',
    how: 'EBITDA divided by finance cost (our calculation).',
    check: 'Will interest costs change as loans are renewed?',
  },
  dilution: {
    what: 'How much the number of shares has grown, which shrinks each existing share’s part of the company.',
    how: 'The company’s share count, or profit after tax divided by earnings per share where no share count is given (our calculation).',
    check: 'Were new shares issued to raise money, or for staff options?',
  },
  equity: {
    what: 'The owners’ money in the business: what they put in plus profits kept.',
    how: 'Reported by the company in its balance sheet.',
    check: 'Did equity change because of profit, new shares or dividends?',
  },
  debt: {
    what: 'The total the company has borrowed from banks, bondholders and other lenders.',
    how: 'Reported by the company in its balance sheet.',
    check: 'How much of it is due within a year?',
  },
  profit: {
    what: 'What was left after all costs, interest and tax for the year.',
    how: 'Reported by the company.',
    check: 'Did one-off items lift or cut profit this year?',
  },
}

/** Drawer captions. */
export const FILE_CARD_DRAWER = {
  what: 'What it is',
  how: 'How we worked it out',
  source: 'Source',
  check: 'What to check next',
  no_source: 'Company filings',
}

/** The reader's checklist at the end of a study (built in the browser). */
export const CHECKLIST = [
  'I understand how it makes money',
  'I understand its main products',
  'I understand the revenue and profit trend',
  'I understand whether profit turns into cash',
  'I understand its debt',
  'I understand who owns it',
  'I understand the risks listed',
  'I know what would change my mind',
]


/** What /file-card-glossary.json holds (written by the prerender). */
export function fileCardGlossaryJson() {
  return { g: FILE_CARD_GLOSSARY, d: FILE_CARD_DRAWER, c: CHECKLIST }
}
