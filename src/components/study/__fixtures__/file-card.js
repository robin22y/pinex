/**
 * Fixtures for the File Card (FileCard.jsx), shaped like five live studies.
 * Amounts are ILLUSTRATIVE, not the companies' filings: the render test
 * never reads production data. Only the paisalo-digital KPIs (ROE, GNPA,
 * CAR, AUM) are the values in scripts/sql/study_kpis_paisalo-digital.sql.
 *
 *   honasa-consumer  IN, consolidated, no debt → "Net cash"; an older
 *                    revision and a standalone row that must not be used
 *   rossell-techsys  IN, standalone only, debt above cash → "Net debt"
 *   paisalo-digital  IN lender (slug), INR million → GNPA, D/E, ROE, AUM
 *   currys           GB, GBP million → insiders, no promoter lines
 *   ibm              US, USD billion → "US$…bn"
 */
const row = (cur, unit, basis = 'consolidated') => (o) => ({ period_type: 'FY', basis, currency: cur, unit, revision: 1, source_id: 'src-ar', ...o })
const fy = row('INR', 'crore')
const sources = (t) => [{ id: 'src-ar', kind: 'annual_report', title: t, sort_order: 1 }, { id: 'src-sh', kind: 'shareholding_filing', title: 'Shareholding pattern Sep 2026', sort_order: 2 }]
const sh = (period_end, pct, pledged_pct = null) => ({ period_end, category: 'promoter_insider', pct, pledged_pct, source_id: 'src-sh' })
const note = (period_end, fiscal_label, what_changed_md) => ({ id: period_end, period_end, fiscal_label, what_changed_md })

export const honasaConsumer = {
  company: {
    slug: 'honasa-consumer', name: 'Honasa Consumer Ltd', country: 'IN', sector: 'Consumer Goods', industry: 'Personal Care',
    card_summary: 'Sells skincare and personal care products online and in shops.', reporting_currency: 'INR', reporting_unit: 'crore',
  },
  sources: sources('Annual Report FY2025-26'),
  financial_periods: [
    fy({ period_end: '2021-03-31', fiscal_label: 'FY21', revenue: 460, ebitda: 20, pat: -1330, equity: 300, cash: 200, total_debt: 0, cfo: 30, eps: -50, receivables: 30, finance_cost: 2 }),
    fy({ period_end: '2022-03-31', fiscal_label: 'FY22', revenue: 943, ebitda: 30, pat: 14, equity: 520, cash: 400, total_debt: 0, cfo: 10, eps: 0.5, receivables: 60, finance_cost: 3 }),
    fy({ period_end: '2023-03-31', fiscal_label: 'FY23', revenue: 1493, ebitda: 40, pat: -151, equity: 650, cash: 500, total_debt: 0, cfo: 60, eps: -5, receivables: 100, finance_cost: 5 }),
    fy({ period_end: '2024-03-31', fiscal_label: 'FY24', revenue: 1920, ebitda: 140, pat: 111, equity: 1200, cash: 1000, total_debt: 0, cfo: 140, eps: 3.4, receivables: 120, finance_cost: 6 }),
    fy({ period_end: '2025-03-31', fiscal_label: 'FY25', revenue: 2067, ebitda: 68, pat: 73, equity: 1350, cash: 1150, total_debt: 0, cfo: 120, eps: 2.25, receivables: 150, finance_cost: 6 }),
    // revision 1 of FY26 was corrected by revision 2: only revision 2 may show
    fy({ period_end: '2026-03-31', fiscal_label: 'FY26', revenue: 2392, ebitda: 200, pat: 150, equity: 1500, cash: 1600, total_debt: 0, cfo: 100 }),
    fy({ period_end: '2026-03-31', fiscal_label: 'FY26', revision: 2, revenue: 2392, ebitda: 232, other_income: 70, depreciation: 52, pat: 175, equity: 1600, cash: 1713, total_debt: 0, cfo: 141, eps: 5.4, receivables: 170, finance_cost: 7 }),
    fy({ period_end: '2026-03-31', fiscal_label: 'FY26', basis: 'standalone', revenue: 2200, ebitda: 210, pat: 160, equity: 1580, cash: 900, total_debt: 0, cfo: 90 }),
  ],
  kpi_periods: [],
  shareholding: [sh('2025-09-30', 35.2, 0), sh('2025-12-31', 35.1, 0), sh('2026-03-31', 35.1, 0), sh('2026-06-30', 35.0, 0), sh('2026-09-30', 34.9, 0)],
  period_notes: [
    note('2026-03-31', 'FY26', 'Revenue rose 16% as offline shops grew. Profit more than doubled.'),
    note('2026-09-30', 'Q2 FY27', '**Revenue** rose 17% on the year. The company added two brands.'),
    note('2026-06-30', 'Q1 FY27', 'Margins widened on lower ad spending.'),
    note('2025-12-31', 'Q3 FY26', 'Older note: must not show.'),
  ],
}

export const rossellTechsys = {
  company: {
    slug: 'rossell-techsys', name: 'Rossell Techsys Ltd', country: 'IN', sector: 'Industrials', industry: 'Aerospace & Defence',
    card_summary: 'Builds wiring and electronic parts for aircraft makers.', reporting_currency: 'INR', reporting_unit: 'crore',
  },
  sources: sources('Annual Report FY2025-26'),
  financial_periods: [
    row('INR', 'crore', 'standalone')({ period_end: '2025-03-31', fiscal_label: 'FY25', revenue: 140, ebitda: 22, pat: 6, equity: 150, cash: 8, total_debt: 110, cfo: -15, finance_cost: 8 }),
    row('INR', 'crore', 'standalone')({ period_end: '2026-03-31', fiscal_label: 'FY26', revenue: 210, ebitda: 34, other_income: 3, depreciation: 9, pat: 11, equity: 170, cash: 12.4, total_debt: 141.6, cfo: -22.5, finance_cost: 12 }),
  ],
  kpi_periods: [],
  shareholding: [sh('2026-03-31', 74.8, 2.5), sh('2026-09-30', 74.8, 3.1)],
  period_notes: [],
}

const pk = (period_end, fiscal_label, metric_key, value, unit, period_type = 'FY') => ({ period_end, period_type, fiscal_label, metric_key, label: metric_key.toUpperCase(), value, unit, revision: 1, source_id: 'src-ip' })
export const paisaloDigital = {
  company: {
    slug: 'paisalo-digital', name: 'Paisalo Digital Ltd', country: 'IN', sector: 'Financials', industry: 'Microfinance',
    card_summary: 'Lends small loans to people and small firms across India.', reporting_currency: 'INR', reporting_unit: 'million',
  },
  sources: [...sources('Annual Report FY2025-26'), { id: 'src-ip', kind: 'investor_presentation', title: 'Q4 FY26 Investor Presentation', sort_order: 3 }],
  financial_periods: [
    row('INR', 'million')({ period_end: '2025-03-31', fiscal_label: 'FY25', revenue: 7900, ebitda: 6000, pat: 2100, equity: 16000, cash: 2500, total_debt: 38000, cfo: -6000 }),
    row('INR', 'million')({ period_end: '2026-03-31', fiscal_label: 'FY26', revenue: 9000, ebitda: 6900, pat: 2300, total_debt: 43600 }),
  ],
  kpi_periods: [
    pk('2025-03-31', 'FY25', 'roe', 13.0, '%'), pk('2026-03-31', 'FY26', 'roe', 13.2, '%'),
    pk('2025-03-31', 'FY25', 'gnpa', 0.99, '%'), pk('2026-03-31', 'FY26', 'gnpa', 0.76, '%'), pk('2026-09-30', 'Q2 FY27', 'gnpa', 0.66, '%', 'Q'),
    pk('2026-03-31', 'FY26', 'car', 37.4, '%'),
    pk('2026-03-31', 'FY26', 'debt_equity', 2.46, 'x'),
    pk('2025-03-31', 'FY25', 'aum', 52328, 'INR million'), pk('2026-03-31', 'FY26', 'aum', 61009, 'INR million'),
  ],
  shareholding: [sh('2026-03-31', 39.1, 0), sh('2026-09-30', 38.9, null)],
  period_notes: [note('2026-09-30', 'Q2 FY27', 'AUM rose to ₹72,659 million. Gross NPA eased to 0.66%.')],
}

const gb = row('GBP', 'million')
export const currys = {
  company: {
    slug: 'currys', name: 'Currys plc', country: 'GB', sector: 'Consumer Discretionary', industry: 'Electronics Retail',
    card_summary: 'Sells electrical goods in shops and online in the UK, Ireland and the Nordics.', reporting_currency: 'GBP', reporting_unit: 'million',
  },
  sources: sources('Annual Report 2025/26'),
  financial_periods: [
    gb({ period_end: '2023-04-29', fiscal_label: 'FY23', revenue: 9480, ebitda: 420, pat: -481, equity: 2400, cash: 100, total_debt: 400, cfo: 380, eps: -42, receivables: 400, finance_cost: 140 }),
    gb({ period_end: '2024-04-27', fiscal_label: 'FY24', revenue: 8476, ebitda: 450, pat: 162, equity: 2500, cash: 140, total_debt: 300, cfo: 450, eps: 14.3, receivables: 380, finance_cost: 130 }),
    gb({ period_end: '2025-05-03', fiscal_label: 'FY25', revenue: 8737, ebitda: 480, pat: 312, equity: 2600, cash: 200, total_debt: 120, cfo: 400, eps: 27.6, receivables: 390, finance_cost: 120 }),
  ],
  kpi_periods: [],
  shareholding: [sh('2025-05-03', 0.4)],
  period_notes: [note('2025-05-03', 'FY25', 'Profit before tax rose 22%. Net cash at year-end.')],
}

const us = row('USD', 'billion')
export const ibm = {
  company: {
    slug: 'ibm', name: 'IBM', country: 'US', sector: 'Technology', industry: 'IT Services',
    card_summary: 'Sells software, consulting and computer hardware to large organisations.', reporting_currency: 'USD', reporting_unit: 'billion',
  },
  sources: sources('Form 10-K 2025'),
  financial_periods: [
    us({ period_end: '2023-12-31', fiscal_label: '2023', revenue: 61.9, ebitda: 14.7, pat: 7.5, equity: 22.5, cash: 13.1, total_debt: 56.5, cfo: 13.9, eps: 8.14, receivables: 7.2, finance_cost: 1.6 }),
    us({ period_end: '2024-12-31', fiscal_label: '2024', revenue: 62.8, ebitda: 13.9, pat: 6.0, equity: 27.3, cash: 14.6, total_debt: 54.9, cfo: 13.4, eps: 6.43, receivables: 6.8, finance_cost: 1.7 }),
    us({ period_end: '2025-12-31', fiscal_label: '2025', revenue: 67.5, ebitda: 16.0, pat: 10.6, equity: 32.0, cash: 14.0, total_debt: 61.4, cfo: 13.2, eps: 11.1, receivables: 7.5, finance_cost: 1.9 }),
  ],
  kpi_periods: [],
  shareholding: [sh('2025-12-31', 0.1)],
  period_notes: [note('2025-12-31', '2025', 'Software revenue rose 9%. Free cash flow reached US$14.7 billion.')],
}
