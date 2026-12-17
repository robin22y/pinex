import { CONFIG } from '../config'
import { supabase } from './supabase'
import { BRAND } from '../brand.js'

export function signInWithGoogle() {
  // Redirect lands on /auth/callback, NOT a feature page. The callback
  // page waits for getSession() and then forwards to /home (success) or
  // /login (failure). Supabase Dashboard's Redirect URLs allowlist
  // must include https://pinex.in/auth/callback for prod; without that
  // entry Google login lands on a Supabase error page.
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/auth/callback` },
  })
}

export function signInWithEmail(email, password) {
  return supabase.auth.signInWithPassword({ email, password })
}

export async function signUpWithEmail(email, password, fullName, opts = {}) {
  // opts.tosAccepted — required to be `true` by the Register form's
  // checkbox gate. We persist tos_accepted + tos_accepted_at on the
  // initial profile insert so TosGate (in App.jsx) doesn't fire the
  // post-signup modal a second time for users who already agreed at
  // the registration step. Google OAuth users still hit TosAcceptance
  // because their profile is created without these columns set.
  const tosAccepted = opts.tosAccepted === true

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // Email-confirm link lands on /auth/callback alongside the OAuth
      // flow above. The same callback page resolves either kind of
      // session and forwards to /home.
      emailRedirectTo: `${window.location.origin}/auth/callback`,
    },
  })
  if (error) return { data, error }

  const user = data.user
  if (!user) return { data, error: null }

  const emailTrimmed = (email ?? '').trim()
  const superEmail = CONFIG.admin.superAdminEmail
  const role =
    superEmail && emailTrimmed && emailTrimmed === superEmail
      ? 'superadmin'
      : 'user'

  // No upsert here. Supabase's auth-trigger now writes the entire
  // base row (id, email, full_name, plan, role, is_active) on
  // auth.users INSERT. ANY frontend write that also touches those
  // columns re-fires the UNIQUE checks on the row even when values
  // are unchanged — and any orphan row (soft-deleted account, partial
  // prior signup, case-mismatch) with the same email then trips a
  // 23505 on the email constraint. The previous referral_code fix
  // closed one collision surface; this drops the rest by writing
  // ONLY columns the trigger doesn't fill.
  //
  // What the trigger already sets:
  //   id, email, full_name, plan='free', role='user', is_active=true
  // What this function still needs to set:
  //   - tos_accepted + tos_accepted_at (only when the user ticked the
  //     consent checkbox at signup; OAuth users do this later via
  //     TosGate)
  //   - role='superadmin' (only when the email matches CONFIG.admin
  //     allowlist; trigger writes 'user' for everyone)
  //   - referral_code (race-safe backfill — same pattern as before)
  //
  // Each of the three above is a targeted UPDATE WHERE id = X with no
  // overlap on UNIQUE columns the trigger touches. Failure of any one
  // is non-fatal — signup proceeds even if a backfill misses; later
  // visits can patch.

  if (tosAccepted) {
    try {
      await supabase
        .from('profiles')
        .update({
          tos_accepted: true,
          tos_accepted_at: new Date().toISOString(),
        })
        .eq('id', user.id)
    } catch {
      // Non-fatal — TosGate will catch a missing flag next visit.
    }
  }

  if (role === 'superadmin') {
    try {
      await supabase
        .from('profiles')
        .update({ role: 'superadmin' })
        .eq('id', user.id)
        .neq('role', 'superadmin')
    } catch {
      // Non-fatal — admin can be re-stamped manually.
    }
  }

  // referral_code is handled by the database trigger now. Frontend
  // must never send it — every write here was tripping 23505 on the
  // UNIQUE constraint because the trigger had already filled the
  // column with a server-generated value, and our backfill UPDATE
  // raced that with a new client-generated code.

  return { data, error: null }
}

export async function signOut() {
  await supabase.auth.signOut()
  window.location.assign('/')
}

export function sendPasswordReset(email) {
  return supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  })
}

export function updatePassword(newPassword) {
  return supabase.auth.updateUser({ password: newPassword })
}

// ── Email sign-in links (no password) ──────────────────────────────────
// Register sends one with createUser: true (it makes the account on first
// use); Login with createUser: false, so a typo can't create a stray
// account. The link lands on /auth/callback like Google and email confirm.
export function sendMagicLink(email, { createUser = false } = {}) {
  return supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: createUser,
      emailRedirectTo: `${window.location.origin}/auth/callback`,
    },
  })
}

// ── Consent given on the Register page, before a redirect ───────────────
// Google and email-link sign-ups leave the site before an account exists,
// so the Terms/Privacy tick can't be written to the profile yet. Register
// stores the time it was ticked; AuthCallback writes it once there is a
// session. Without it TosGate would ask the same question a second time.
const CONSENT_KEY = `${BRAND.storagePrefix}_pending_consent`
const CONSENT_MAX_AGE_MS = 60 * 60 * 1000

export function rememberConsent() {
  try { localStorage.setItem(CONSENT_KEY, new Date().toISOString()) } catch { /* private mode */ }
}

export function forgetConsent() {
  try { localStorage.removeItem(CONSENT_KEY) } catch { /* private mode */ }
}

/**
 * Write a consent ticked within the last hour to this user's profile.
 * Resolves true when it wrote one (the caller should then reload, so the
 * profile the app already holds is read again).
 */
export async function applyPendingConsent(user) {
  let at
  try { at = localStorage.getItem(CONSENT_KEY) } catch { return false }
  if (!at || !user?.id) return false
  forgetConsent()
  const t = Date.parse(at)
  if (!Number.isFinite(t) || Date.now() - t > CONSENT_MAX_AGE_MS) return false
  try {
    const { error } = await supabase
      .from('profiles')
      .update({ tos_accepted: true, tos_accepted_at: new Date(t).toISOString() })
      .eq('id', user.id)
      .or('tos_accepted.is.null,tos_accepted.eq.false')
    return !error
  } catch {
    return false // Non-fatal: TosGate asks again.
  }
}
