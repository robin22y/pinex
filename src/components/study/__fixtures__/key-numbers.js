/**
 * Fixtures for the Key numbers panel (KeyNumbers.jsx), shaped like three
 * live studies. Amounts are ILLUSTRATIVE, not the companies' filings: the
 * render test never reads production data. Only the paisalo-digital ROE
 * KPI (13.2% for FY26) is the value in scripts/sql/study_kpis_paisalo-digital.sql.
 *
 *   honasa-consumer  consolidated, no debt, no ROCE/ROE KPI → calculated
 *                    ROCE/ROE and "Net cash"; also an older revision and a
 *                    standalone row that must not be used
 *   rossell-techsys  standalone only, debt above cash → "Net debt"
 *   paisalo-digital  NBFC → lender layout (Cash, Debt, ROE KPI, Debt/equity)
 */
const fy = (o) => ({ period_type: 'FY', basis: 'consolidated', currency: 'INR', unit: 'crore', revision: 1, ...o })

export const honasaConsumer = {
  company: {
    slug: 'honasa-consumer', name: 'Honasa Consumer Ltd', sector: 'Consumer Goods', industry: 'Personal Care',
    reporting_currency: 'INR', reporting_unit: 'crore', fiscal_year_end_month: 3,
  },
  financial_periods: [
    fy({ id: 'h25', period_end: '2025-03-31', fiscal_label: 'FY25', revenue: 2067, ebitda: 68, pat: 73, equity: 1350, cash: 1150, total_debt: 0, cfo: 120 }),
    // revision 1 of FY26 was corrected by revision 2: only revision 2 may show
    fy({ id: 'h26a', period_end: '2026-03-31', fiscal_label: 'FY26', revenue: 2392, ebitda: 200, pat: 150, equity: 1500, cash: 1600, total_debt: 0, cfo: 100 }),
    fy({ id: 'h26b', period_end: '2026-03-31', fiscal_label: 'FY26', revision: 2, revenue: 2392, ebitda: 232, other_income: 70, depreciation: 52, pat: 175, equity: 1600, cash: 1713, total_debt: 0, cfo: 141 }),
    fy({ id: 'h26s', period_end: '2026-03-31', fiscal_label: 'FY26', basis: 'standalone', revenue: 2200, ebitda: 210, pat: 160, equity: 1580, cash: 900, total_debt: 0, cfo: 90 }),
  ],
  kpi_periods: [],
}

export const rossellTechsys = {
  company: {
    slug: 'rossell-techsys', name: 'Rossell Techsys Ltd', sector: 'Industrials', industry: 'Aerospace & Defence',
    reporting_currency: 'INR', reporting_unit: 'crore', fiscal_year_end_month: 3,
  },
  financial_periods: [
    fy({ id: 'r25', basis: 'standalone', period_end: '2025-03-31', fiscal_label: 'FY25', revenue: 140, ebitda: 22, pat: 6, equity: 150, cash: 8, total_debt: 110, cfo: -15 }),
    fy({ id: 'r26', basis: 'standalone', period_end: '2026-03-31', fiscal_label: 'FY26', revenue: 210, ebitda: 34, other_income: 3, depreciation: 9, pat: 11, equity: 170, cash: 12.4, total_debt: 141.6, cfo: -22.5 }),
  ],
  kpi_periods: [],
}

export const paisaloDigital = {
  company: {
    slug: 'paisalo-digital', name: 'Paisalo Digital Ltd', sector: 'Financials', industry: 'Microfinance',
    reporting_currency: 'INR', reporting_unit: 'crore', fiscal_year_end_month: 3,
  },
  financial_periods: [
    fy({ id: 'p26', period_end: '2026-03-31', fiscal_label: 'FY26', revenue: 900, ebitda: 600, pat: 230, equity: 1750, cash: 260, total_debt: 4300, cfo: -700 }),
  ],
  kpi_periods: [
    { id: 'pk1', period_end: '2026-03-31', period_type: 'FY', fiscal_label: 'FY26', metric_key: 'roe', label: 'ROE', value: 13.2, unit: '%', revision: 1 },
    { id: 'pk2', period_end: '2026-03-31', period_type: 'FY', fiscal_label: 'FY26', metric_key: 'roa', label: 'ROA', value: 3.5, unit: '%', revision: 1 },
  ],
}
