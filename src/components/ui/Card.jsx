/**
 * Card — the shared surface: --bg-surface, 1px hairline, 12px radius,
 * no resting shadow (src/styles/ui.css `.ui-card`). `highlight` draws a
 * 3px left rule in the given colour (a token such as C.green).
 */
export default function Card({ children, className = '', highlight }) {
  return (
    <div
      className={`ui-card ${className}`}
      style={highlight ? { borderLeft: `3px solid ${highlight}` } : undefined}
    >
      {children}
    </div>
  )
}
