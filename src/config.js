const monetisationEnv = import.meta.env.VITE_MONETISATION
const adsEnv = import.meta.env.VITE_ADS_ACTIVE

/**
 * MONETISATION — the one switch for every paid-tier gate.
 *
 * Off (default, env unset): every feature is open to every visitor and
 * logged-in user. No upgrade prompts, Pro badges, view limits, caps or
 * pricing. All gating code stays in place but resolves to "allowed".
 *
 * Set VITE_MONETISATION=true and MONETISATION=true to bring gating back.
 * (VITE_ is read by the browser bundle; MONETISATION by Netlify functions.)
 */
const monetisation = monetisationEnv === 'true' || monetisationEnv === '1'

export const CONFIG = {
  admin: {
    superAdminEmail: (import.meta.env.VITE_SUPERADMIN_EMAIL ?? '').trim(),
  },
  features: {
    monetisation,
    // Derived from monetisation so existing reads keep working.
    paywallActive: monetisation,
    adsActive:
      adsEnv === 'true' || adsEnv === '1',
  },
  // Caps apply only while monetisation is on; Infinity = no cap.
  limits: {
    watchlistStocks: monetisation ? 10 : Infinity,
    portfolioHoldings: monetisation ? 10 : Infinity,
    downloadsMonthly: monetisation ? 5 : Infinity,
  },
}

/** True when paid-tier gating is on. See MONETISATION above. */
export const MONETISATION_ON = monetisation
