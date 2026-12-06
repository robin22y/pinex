/**
 * Icon — small decorative line icons keyed by icon_key (site_content,
 * study_series, site_updates). Unknown or empty keys render nothing.
 * Always aria-hidden: the adjacent text carries the meaning.
 */
import { ICON_PATHS as PATHS } from './icons.js'

export default function Icon({ name, size = 20, className }) {
  const d = PATHS[name]
  if (!d) return null
  return (
    <svg
      className={`st-icon${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
