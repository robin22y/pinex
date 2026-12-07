"""
Builds the Entero Healthcare company study as:
  scripts/sql/study_entero_healthcare.sql   (run in the Supabase SQL editor)
  scratch/entero-study.json                 (same content, for a local render check)

Every figure comes from the PineX research brief (company disclosures for
FY26 and H1/Q2 FY27). PineX arithmetic is labelled as such in the text.
Re-run this script after editing the content below; never edit the SQL by hand.
"""
import json, os, uuid

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SID = str(uuid.uuid5(uuid.NAMESPACE_URL, 'pinex.in/company/entero-healthcare'))
def uid(name): return str(uuid.uuid5(uuid.NAMESPACE_URL, f'pinex.in/company/entero-healthcare/{name}'))

PUB = 'Entero Healthcare Solutions Ltd'
SOURCES = [
    dict(id=uid('src-ip'), sort_order=1, kind='investor_presentation', title='Investor presentation, Q2 FY27 (acquisition history, scale, MedTech outlook, market size)', publisher=PUB),
    dict(id=uid('src-q2'), sort_order=2, kind='quarterly_result', title='Results for the quarter and half year ended 30 September 2026 (incl. balance sheet and cash flow)', publisher=PUB),
    dict(id=uid('src-fy26'), sort_order=3, kind='annual_report', title='FY26 results and annual disclosures', publisher=PUB),
    dict(id=uid('src-ip-q1'), sort_order=4, kind='investor_presentation', title='Investor presentation, Q1 FY27', publisher=PUB),
]
S_IP, S_Q2, S_FY, S_Q1 = (s['id'] for s in SOURCES)

STORY = r"""
### A market made of small pieces

In 2018, a tablet made in Gujarat reached a chemist in Madurai through a chain of regional distributors and stockists. Most covered a city or a district. Few had the systems, capital or reach to serve a manufacturer nationally.

That fragmentation was a problem for manufacturers, who had to manage hundreds of relationships with different terms, data and reliability. It was also an opportunity for anyone who could stitch the pieces together.

Entero's founders made a deliberate choice. Rather than spend a decade building warehouses city by city, they would **acquire the regional distributors that already existed and join them onto a common platform.**

### The acquisition machine

Entero says it has completed **51 acquisitions since inception**, in markets including Bengaluru, Kochi, Mumbai, Coimbatore, Madurai, Gurugram, Visakhapatnam, Delhi, Pune and Chennai. The yearly pattern it has disclosed:

- **2018:** 7 · **2019:** 11 · **2020:** 11
- **2021:** 4 · **2022:** 2
- **2023:** 5 · **2024:** 5 · **2025:** 6
- **2026 (period shown):** 1

*These yearly figures add up to 52, not 51. The difference may come from how individual deals are counted or dated; we could not reconcile it from the disclosed material.*

The shape tells a story: a burst of 29 deals in 2018–2020 to build the footprint, a slowdown, then a steadier pace, with later deals increasingly in specialised categories rather than plain geography.

For a distributor, an acquisition rarely just adds revenue. It can bring a new city with its warehouse and delivery routes, the pharmacies and hospitals that already trust the local team, manufacturer relationships, new product categories, specialist people, cold chain and local licences. The playbook appears to be:

**Acquire → integrate → connect to the Entero network → offer each customer more categories → improve economics → repeat.**

The obvious danger: **acquiring 51 companies is much easier than integrating 51 companies.** Each one comes with its own software, credit policies, inventory habits and relationships.

### From fulfilling demand to creating it

Most distributors move products from manufacturers to pharmacies and hospitals and take a thin margin for it. Entero now describes two jobs:

- **Demand fulfilment:** stocking, delivering and collecting payment.
- **Demand generation:** helping healthcare brands *grow their sales*, through sales and marketing, medical representatives, channel management, market access, demand intelligence and last-mile delivery.

A distributor that only fulfils demand competes on cost and reliability. A partner that helps a brand create demand becomes part of its go-to-market plan, which is harder to replace. Whether brands will pay meaningfully more for that is not yet clear from the disclosures.

### MedTech: the possible second engine

The logic, as management presents it: **pharma gives Entero scale; MedTech could give it better economics; technology could make the network run more efficiently; the distribution network connects all three.**

Devices, consumables and diagnostics usually need more product knowledge and after-sales support than medicines, and distributors that provide those can usually charge more. FY26 included seven acquisitions, several of them in MedTech: cardiology, IVD (in-vitro diagnostics) and specialty MedTech.

Management expects **MedTech revenue to exceed roughly ₹1,000 crore in FY27.** For scale: H1 FY27 revenue was ₹4,028 crore. If full-year revenue ended near ₹8,000 crore (an illustration, not a forecast), MedTech would be about one-eighth of the business.

What is not yet visible: MedTech margins on their own, how much MedTech growth is organic rather than acquired, and whether selling devices through a pharma-built network holds up as volumes grow. **MedTech is a hypothesis Entero is trying to prove, not a result it has delivered.**

### Can the network become a data network?

Entero has built and acquired technology, including the Aayu Chemist / Medcords assets, to connect manufacturers, distributors, pharmacies and hospitals. Every order through its warehouses records which product sold, where, to whom, at what price and how often.

Across 92,200+ retail customers and 2,900+ hospitals, that could become a detailed picture of what India's healthcare market buys, district by district. Uses include inventory visibility, pricing, demand forecasting, secondary-sales data for manufacturers, micro-market intelligence and warehouse placement.

At first, the physical network *is* the business. Over time, the information it generates could become part of the moat. **That is a possibility, not a fact.** Many distributors hold transaction data and never earn from it beyond running their own operations.

### Scale

Latest disclosed reach: **90,400+ SKUs, 3,200+ manufacturers, 92,200+ retail customers, 2,900+ hospitals, 499 districts and 148 warehouses.** The Q1 FY27 presentation described more than 72,000 pharmacies and 2,300 hospitals; the definitions may differ, but the direction is up.

Scale can create a loop: more manufacturers → more products → more customers → more purchasing scale → potentially better supplier terms → more infrastructure → easier integration of the next acquisition.

But scale alone does not guarantee good returns. Distribution businesses can be very large and still earn thin margins on a lot of capital.

### The margin line

EBITDA margin has moved from about **2.9% in FY24** to **3.4% in FY25**, **4.0% in FY26**, **5.2% in H1 FY27** and **5.3% in Q2 FY27.**

A distributor growing revenue on a thin, flat margin is one kind of business. A distributor whose margin has nearly doubled in about two and a half years, *while* organic growth speeds up, is a different kind.

In rupees: on revenue of roughly ₹8,000 crore a year, each percentage point of margin is about ₹80 crore of EBITDA. Moving from 4.0% to 5.3% is worth roughly ₹100 crore a year, against FY26 PAT of ₹146 crore. *(PineX arithmetic.)*

H1 FY27 also had **no new acquisitions**: management said the focus had moved to consolidation, integration and organic growth. Organic growth rose from 15.6% in FY26 to 18%, which suggests Entero can grow without buying another company, at least so far.

### The uncomfortable part: cash

**Operating cash flow for H1 FY27 was negative ₹46.5 crore**, in a half year with ₹207.7 crore of EBITDA.

- **Management's explanation:** timing of trade receivables on certain government contracts. The company says the money was collected in November.
- **The investor's question:** can Entero *consistently* turn rising EBITDA into cash, across years and not just in a good quarter?

FY26 doesn't settle it either: operating cash flow of about ₹96 crore was roughly **36% of EBITDA** and two-thirds of PAT. *(PineX arithmetic.)*

A distributor buys stock before selling it, gives customers time to pay and gets some credit from suppliers. At September 2026:

- **Inventory:** ₹867 crore (about 39 days of revenue*)
- **Trade receivables:** ₹1,461 crore (about 66 days*)
- **Trade payables:** ₹779 crore (about 35 days*)
- **Net trade working capital:** about ₹1,549 crore (about 70 days*)

*\*PineX arithmetic, using H1 FY27 revenue doubled (~₹8,055 crore). Inventory and payables are usually measured against cost of goods, which isn't disclosed here, so these are indicative only.*

If revenue grows 30% a year and these days stay the same, the cash tied up grows about 30% a year too. That is why EBITDA and cash can move apart for a long time.

### Debt

At September 2026, borrowings were about **₹794 crore** (₹188 crore non-current, ₹606 crore current) against cash and bank balances of about **₹103 crore**: net debt of roughly ₹691 crore. Against a trailing-twelve-month EBITDA of about ₹361 crore, that is a little under **2 times**. *(PineX arithmetic; the trailing figure is FY26 plus H1 FY27 minus a back-calculated H1 FY26.)*

That is not alarming on its own for a distributor of this size, and short-term debt is typical for funding stock and receivables. But debt, working capital and acquisitions are one issue seen from three angles: if cash conversion stays weak while the company grows, borrowing fills the gap.

### What did the acquisitions earn?

Goodwill, the part of an acquisition price paid above the book value of what was acquired, stood at about **₹749 crore** at September 2026. It is a bet that acquired businesses will earn more than their balance sheets suggest.

Counting deals doesn't test that bet. A proper test follows each acquisition through: **price paid → acquired revenue → acquired EBITDA → EBITDA after integration → working capital absorbed → return on invested capital.** The disclosed material doesn't let an outsider build that chain today; PineX will track it as the data allows.

Some acquired businesses are also **not 100% owned.** Part of consolidated profit belongs to minority holders, so the number that matters is profit *attributable to Entero's shareholders*.

### Platform or expensive distributor?

**The bull case.** Entero has assembled a national network that would be slow and expensive to copy. Organic growth is accelerating, margins are expanding fast, MedTech is becoming meaningful and technology could add efficiency and data. If organic growth holds *and* cash conversion improves, Entero could become a far more valuable healthcare supply-chain platform than a low-margin distributor.

**The bear case.** Entero may be a capital-hungry distributor whose growth always needs more working capital and more acquisitions. Margins may level off once integration and mix gains are used up. MedTech may not earn what the strategy assumes. Fifty-one acquisitions can hide problems for years. Working capital may absorb much of reported profit, as it did in H1 FY27, and debt and minority interests reduce what is left for shareholders. A transformation that investors already expect is not an undiscovered one; this study does not discuss valuation.

The first two acts, assembling the network and widening it into MedTech and technology, are largely done. The third, proving that the combined business earns more and turns it into cash without needing to keep acquiring, has started well on growth and margins and badly on cash. **The answer will come from the cash flow statement more than from the acquisition count.**
""".strip()

COMPANY = dict(
    id=SID, slug='entero-healthcare', name='Entero Healthcare Solutions', country='IN', exchange='NSE', ticker='ENTERO',
    sector='Healthcare', industry='Healthcare distribution and MedTech',
    reporting_currency='INR', reporting_unit='crore', accounting_standard='ind_as', fiscal_year_end_month=3,
    status='reviewed', featured=False, label='Company Study',
    headline='From pharma distributor to healthcare platform?',
    story_hook='51 acquisitions built a national medicine distribution network. Now Entero is betting on MedTech, technology and better margins, and the cash flow statement will decide whether it works.',
    summary='Entero assembled a national healthcare distribution network through 51 acquisitions since 2018. Margins have risen from about 2.9% to 5.3% and organic growth is accelerating, but H1 FY27 operating cash flow was negative. Can an acquisition-built distributor become a higher-margin healthcare platform?',
    card_title='Entero Healthcare: from pharma distributor to healthcare platform?',
    story_md=STORY,
    central_question='Can Entero turn an acquisition-built distribution network into a higher-margin healthcare platform, and convert its rising profits into cash without needing to keep acquiring?',
    then_text='2018: a new company in a fragmented market, acquiring regional medicine distributors to build national reach instead of building it city by city.',
    now_text='51 acquisitions later: 499 districts, 148 warehouses, MedTech expected above ₹1,000 crore in FY27, EBITDA margin at 5.3% in Q2 FY27, and a pause on acquisitions in H1 FY27 to focus on integration.',
    next_text='The proof stage: can margins keep rising, can MedTech earn more than pharma distribution, and can rising EBITDA turn into operating cash flow consistently?',
)

FOUNDERS = [
    dict(name='Prabhat Agrawal', sort_order=1,
         education='Chartered Accountant, CFA; management education at ISB Hyderabad.',
         previous_career='Former CEO of Alkem Laboratories; corporate strategy, business development, finance and international operating roles.',
         founding_story='Co-founded Entero in 2018. His background in finance, strategy and deal-making helps explain why Entero reads as a capital-allocation and consolidation strategy rather than a conventional wholesaler: the questions that matter are what it acquires, how well it integrates, and what each rupee of capital earns.',
         source_id=S_IP),
    dict(name='Prem Sethi', sort_order=2,
         education='Pharmacy and clinical research background.',
         previous_career='Product management, business analysis and M&A experience.',
         founding_story='Co-founded Entero in 2018. His pharmacy and product background complements the deal side of the strategy: knowing which product categories and specialist businesses are worth adding to the network.',
         source_id=S_IP),
]

TIMELINE = [
    dict(event_year=2018, title='Founded; 7 acquisitions in year one', body='Prabhat Agrawal and Prem Sethi start Entero with a plan to consolidate India\'s fragmented healthcare distribution market by acquiring regional distributors.', source_id=S_IP),
    dict(event_year=2019, title='11 acquisitions', body='The footprint expands quickly across southern, western and northern markets.', source_id=S_IP),
    dict(event_year=2020, title='11 acquisitions', body='29 deals in three years build the base of the national network.', source_id=S_IP),
    dict(event_year=2022, title='Deal pace slows: 4 in 2021, 2 in 2022', body='A period of fewer acquisitions after the initial build-out.', source_id=S_IP),
    dict(event_year=2025, title='Steadier pace, more specialised deals', body='5 acquisitions in 2023, 5 in 2024 and 6 in 2025, increasingly in specialised categories such as MedTech rather than plain geography.', source_id=S_IP),
    dict(event_year=2026, event_date='2026-03-31', title='FY26: ₹6,591 crore revenue, seven acquisitions', body='Revenue grew 29.3%, organic growth 15.6%, EBITDA margin about 4.0%. Several of the seven acquisitions were in MedTech: cardiology, IVD and specialty MedTech.', source_id=S_FY, is_pull_quote=False),
    dict(event_year=2026, event_date='2026-09-30', title='H1 FY27: no acquisitions, margin above 5%', body='Management shifts the focus to consolidation, integration and organic growth. Organic growth reaches 18% and EBITDA margin 5.2% for the half year, but operating cash flow is negative ₹46.5 crore.', source_id=S_Q2, is_pull_quote=True),
]

PRODUCTS = [
    dict(name='Pharmaceutical distribution', category='Demand fulfilment', description='Stocking, delivering and collecting payment for medicines from 3,200+ manufacturers to pharmacies and hospitals, across 90,400+ SKUs.', end_markets='92,200+ retail customers, 2,900+ hospitals in 499 districts', interesting_fact='The scale business: it gives Entero volume, reach and warehouse density (148 warehouses).', source_id=S_IP),
    dict(name='MedTech', category='Medical devices and diagnostics', description='Medical devices, surgical consumables, diagnostics and IVD, cardiology, orthopaedics and imaging products, much of it added through FY26 acquisitions.', end_markets='Hospitals, diagnostic labs and clinics', interesting_fact='Management expects MedTech revenue above roughly ₹1,000 crore in FY27 and argues it earns better margins than pharma distribution.', source_id=S_IP),
    dict(name='Homecare, rehabilitation and private label', category='Adjacent categories', description='Homecare and rehabilitation products, plus private-label products sold through the same network.', source_id=S_IP),
    dict(name='Demand generation services', category='Services for healthcare brands', description='Sales and marketing, medical representatives, channel management, market access, demand intelligence and last-mile delivery for manufacturers.', interesting_fact='Turns Entero from a delivery partner into part of a brand\'s go-to-market plan, if brands pay for it.', source_id=S_IP),
    dict(name='Healthcare technology', category='Technology', description='Technology connecting manufacturers, distributors, pharmacies and hospitals, including acquired Aayu Chemist / Medcords assets.', applications='Inventory visibility, ordering, pricing, demand forecasting, secondary-sales data, warehouse optimisation', interesting_fact='The physical network generates data on what sells where; whether that becomes a paid service is unproven.', source_id=S_IP),
]

TAM = [
    dict(market='Healthcare supply chain', geography='India', level='tam', estimate_type='company', inputs=[], result_value=33, result_currency='USD', result_unit='billion', as_of_year=None,
         notes='Company figure: "more than US$33 billion". This is a total market, not Entero\'s addressable share: it includes products, channels and segments Entero does not serve.', source_id=S_IP),
    dict(market='MedTech', geography='India', level='tam', estimate_type='company',
         inputs=[dict(label='Market size, FY25 (company presentation)', value='13–13.5', unit='US$ billion', source_id=S_IP), dict(label='Possible market size, FY35 (company presentation)', value='45–50', unit='US$ billion', source_id=S_IP)],
         calculation='Growing from US$13–13.5 billion to US$45–50 billion over ten years implies roughly 13–14% a year (PineX arithmetic on the company\'s figures).',
         result_value=13.5, result_currency='USD', result_unit='billion', as_of_year=2025,
         notes='Upper end of the company\'s FY25 range. A projection to FY35, not a forecast PineX has checked.', source_id=S_IP),
    dict(market='Serviceable market (SAM)', geography='India', level='sam', estimate_type='pinex_calc', inputs=[],
         calculation='No reliable estimate. The disclosed material does not show how much of the US$33 billion runs through channels a third-party distributor like Entero can reach, in its categories and geographies.',
         result_value=None, notes='PineX will not publish a SAM or obtainable-share number without a sound basis.', source_id=None),
    dict(market='Entero today, for proportion', geography='India', level='company_opportunity', estimate_type='pinex_calc',
         inputs=[dict(label='FY26 revenue', value=6591, unit='₹ crore', source_id=S_FY), dict(label='Assumed exchange rate (PineX assumption)', value=88, unit='₹ per US$'), dict(label='Expected FY27 MedTech revenue (company)', value=1000, unit='₹ crore', source_id=S_IP)],
         calculation='₹6,591 crore ÷ ₹88 ≈ US$0.75 billion, about 2% of the US$33 billion figure.\n₹1,000 crore ÷ ₹88 ≈ US$0.11 billion, under 1% of the FY25 MedTech market.',
         result_value=0.75, result_currency='USD', result_unit='billion', as_of_year=2026,
         notes='Shows how small Entero is relative to the headline numbers. It does not show how much of those markets it could win.', source_id=None),
]

FIN = [
    dict(period_end='2026-03-31', period_type='FY', fiscal_label='FY26', revenue=6591, ebitda=266, pat=145.84, cfo=96, source_id=S_FY),
    dict(period_end='2026-09-30', period_type='H', fiscal_label='H1 FY27', revenue=4027.6, ebitda=207.7, pat=112.8, cfo=-46.5, total_debt=794, cash=103, source_id=S_Q2),
    dict(period_end='2026-09-30', period_type='Q', fiscal_label='Q2 FY27', revenue=2087.1, ebitda=110.7, pat=60.7, source_id=S_Q2),
]
NOTES = [
    dict(period_end='2026-09-30', fiscal_label='Q2 FY27', what_changed_md=(
        'Compared with Q2 FY26, as reported by the company: **revenue up about 33%, EBITDA up about 78%, PAT up about 66%.** EBITDA margin reached **5.3%**.\n\n'
        '- No acquisitions in H1 FY27; management says the focus is consolidation, integration and organic growth\n'
        '- H1 FY27 organic growth was 18% (FY26: 15.6%)\n'
        '- H1 FY27 operating cash flow was **negative ₹46.5 crore**; the company attributes this to the timing of government-contract receivables, which it says were collected in November')),
]

RISKS = [
    ('Acquisition integration', 'high', '51 acquisitions mean many systems, credit policies and founders. Integration problems show up slowly: lost customers, bad debts, inventory write-offs.'),
    ('Working capital', 'high', 'Receivables (~₹1,461 crore) and inventory (~₹867 crore) tie up large amounts of capital at September 2026, and that grows with revenue.'),
    ('Cash conversion', 'high', 'FY26 operating cash flow was about 36% of EBITDA and H1 FY27 was negative. Accounting profit has to become cash.'),
    ('Debt', 'medium', 'About ₹794 crore of borrowings, mostly short term, against ~₹103 crore of cash. Manageable at present scale, but it rises if cash conversion stays weak.'),
    ('MedTech execution', 'medium', 'The higher-margin thesis depends on scaling MedTech profitably. Segment margins are not yet visible to outsiders.'),
    ('Supplier dependence', 'medium', 'Entero does not make what it sells. Losing key manufacturers, or a change in their channel strategy, would hurt.'),
    ('Product quality', 'medium', 'Distributing defective, expired, damaged or counterfeit products carries regulatory, legal and reputational risk.'),
    ('Technology and cybersecurity', 'medium', 'The more the model relies on software and data, the more an outage or breach matters.'),
    ('Minority interests', 'low', 'Some acquired businesses are not 100% owned, so part of consolidated profit belongs to minority holders, not Entero shareholders.'),
    ('Acquisition accounting', 'medium', 'About ₹749 crore of goodwill at September 2026. If acquired businesses underperform, write-downs are possible.'),
]
WATCH = [
    ('Organic growth', 'Does it stay in the mid-to-high teens without new acquisitions? (FY26 15.6%, H1 FY27 18%)'),
    ('EBITDA margin', 'Does it hold above 5%, keep rising, or slip back? (Q2 FY27: 5.3%)'),
    ('Operating cash flow vs EBITDA', 'Does conversion improve over a full year? Did the November government collection show up as promised?'),
    ('Receivable days', 'Are customers, especially government customers, paying faster or slower?'),
    ('Net debt', 'Is it rising faster than EBITDA? (~₹691 crore at September 2026, PineX arithmetic)'),
    ('MedTech revenue', 'Does it pass ₹1,000 crore in FY27, and does the company start disclosing MedTech margins?'),
    ('Acquisitions', 'If deal-making resumes, at what prices and in which categories?'),
    ('Goodwill', 'Stable, rising with new deals, or being written down? (~₹749 crore at September 2026)'),
    ('Minority interests', 'What share of profit is attributable to Entero shareholders, and are minority stakes being bought out?'),
    ('Demand generation', 'Any disclosed evidence that manufacturers pay Entero for sales, marketing or data services separately from distribution?'),
]

def rows(lst, **extra):
    return [dict(id=uid(f"{extra.get('_p', 'r')}-{i}"), study_company_id=SID, sort_order=r.get('sort_order', i + 1), **{k: v for k, v in r.items() if k != 'sort_order'}) for i, r in enumerate(lst)]

study = {
    'company': COMPANY,
    'sources': [dict(s, study_company_id=SID) for s in SOURCES],
    'founders': rows(FOUNDERS, _p='f'),
    'timeline': rows(TIMELINE, _p='t'),
    'products': rows(PRODUCTS, _p='p'),
    'tam': rows(TAM, _p='m'),
    'developments': [],
    'risks': rows([dict(title=t, severity=s, body=b, source_id=S_Q2) for t, s, b in RISKS], _p='k'),
    'watch_items': rows([dict(label=l, note=n, is_active=True) for l, n in WATCH], _p='w'),
    'financial_periods': rows([dict(f, basis='consolidated', currency='INR', unit='crore', revision=1) for f in FIN], _p='fp'),
    'segment_periods': [], 'shareholding': [], 'ownership_changes': [],
    'period_notes': rows(NOTES, _p='n'),
}

# ── SQL ──
def lit(v):
    if v is None: return 'NULL'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return repr(v)
    if isinstance(v, (list, dict)): v = json.dumps(v, ensure_ascii=False); return f'$j${v}$j$::jsonb'
    assert '$q$' not in v
    return f'$q${v}$q$'

def insert(table, recs):
    out = []
    for r in recs:
        r = {k: v for k, v in r.items() if not k.startswith('_')}
        cols = ', '.join(r)
        out.append(f'INSERT INTO public.{table} ({cols})\nVALUES ({", ".join(lit(v) for v in r.values())});')
    return '\n\n'.join(out)

company = dict(COMPANY); company['reviewed_at'] = '__NOW__'
sql = f"""-- ════════════════════════════════════════════════════════════════════════
-- PineX Company Study: Entero Healthcare Solutions (NSE: ENTERO)
-- Generated by scripts/studies/entero_build.py; edit that file, not this one.
--
-- Inserts the study as status 'reviewed' (NOT public). To make it live:
-- /admin/studies → Entero Healthcare → status → Publish. That runs the
-- admin-publish-study function, which publishes it and starts the site rebuild.
--
-- Safe to re-run: refuses if the slug already exists. Run after v3–v6.
-- ════════════════════════════════════════════════════════════════════════

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.study_companies WHERE slug = 'entero-healthcare') THEN
    RAISE EXCEPTION 'A study with slug entero-healthcare already exists. Nothing was changed.';
  END IF;
END $$;

{insert('study_companies', [company]).replace("$q$__NOW__$q$", 'now()')}

{insert('study_sources', study['sources'])}

{insert('study_founders', study['founders'])}

{insert('study_timeline', study['timeline'])}

{insert('study_products', study['products'])}

{insert('study_tam', study['tam'])}

{insert('study_financial_periods', study['financial_periods'])}

{insert('study_period_notes', study['period_notes'])}

{insert('study_risks', study['risks'])}

{insert('study_watch_items', study['watch_items'])}

COMMIT;

-- ROLLBACK (removes the study and all its rows):
--   DELETE FROM public.study_companies WHERE slug = 'entero-healthcare';
"""
open(os.path.join(ROOT, 'scripts/sql/study_entero_healthcare.sql'), 'w', encoding='utf-8', newline='\n').write(sql)
os.makedirs(os.path.join(ROOT, 'scratch'), exist_ok=True)
json.dump(study, open(os.path.join(ROOT, 'scratch/entero-study.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok', SID, len(sql) // 1024, 'KB')
