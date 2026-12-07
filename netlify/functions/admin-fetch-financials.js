const { requireAdmin } = require('../lib/require-admin.cjs')
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method not allowed' }
  }

  // Admins only: verified Supabase session + profiles.role (netlify/lib/require-admin.cjs).
  const who = await requireAdmin(event)
  if (!who.ok) return { statusCode: who.statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ success: false, error: who.error }) }
  try {
    const { symbol } = JSON.parse(event.body)
    if (!symbol) return { statusCode: 400, body: 'symbol required' }
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        success: true, 
        message: `Financials fetch queued for ${symbol}` 
      })
    }
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) }
  }
}