import Skeleton from './ui/Skeleton'

/**
 * Route-level loading state. Name kept for its callers; it draws a
 * page-shaped skeleton (heading, a line, three card blocks) rather than
 * a spinner, so the page appears to fill in instead of blinking.
 */
export function LoadingSpinner() {
  return (
    <div role="status" aria-label="Loading" style={{ width: '100%', maxWidth: 960, margin: '0 auto', padding: 'var(--space-3) var(--space-2)', display: 'grid', gap: 'var(--space-2)' }}>
      <Skeleton height={28} width="40%" />
      <Skeleton height={14} width="65%" />
      <div style={{ display: 'grid', gap: 'var(--space-2)', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', marginTop: 'var(--space-1)' }}>
        <Skeleton height={140} radius="var(--radius-md)" />
        <Skeleton height={140} radius="var(--radius-md)" />
        <Skeleton height={140} radius="var(--radius-md)" />
      </div>
    </div>
  )
}
