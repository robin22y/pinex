/**
 * Skeleton — a placeholder block with a soft shimmer (src/styles/ui.css,
 * `.ui-skel`). Tinted by the theme's --skeleton / --skeleton-shine, still
 * under prefers-reduced-motion. Use SkeletonCard where a study card or
 * media card will land, so the loading state has the card's shape.
 */
export default function Skeleton({ height = 16, width = '100%', radius, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`ui-skel ${className}`}
      style={{ height, width, ...(radius != null ? { borderRadius: radius } : null) }}
    />
  )
}

/** Card-shaped skeleton: 16:9 media, a title and two lines. */
export function SkeletonCard({ media = true, lines = 2, className = '' }) {
  return (
    <div aria-hidden="true" className={`ui-skel-card ${className}`}>
      {media && <span className="ui-skel ui-skel-media" />}
      <div className="ui-skel-body">
        <span className="ui-skel ui-skel-line" style={{ width: '30%' }} />
        <span className="ui-skel ui-skel-title" />
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className="ui-skel ui-skel-line" style={{ width: i === lines - 1 ? '60%' : '100%' }} />
        ))}
      </div>
    </div>
  )
}
