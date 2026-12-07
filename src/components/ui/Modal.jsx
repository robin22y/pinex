import { useEffect } from 'react'

/** Modal — scrim + raised card from src/styles/ui.css. Escape closes it. */
export default function Modal({ isOpen, onClose, title, children }) {
  useEffect(() => {
    if (!isOpen) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div className="ui-scrim" onClick={onClose}>
      <div
        className="ui-modal"
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="ui-btn ui-btn-ghost ui-btn-icon"
          style={{ position: 'absolute', right: 8, top: 8 }}
        >
          ×
        </button>
        <h3 style={{ margin: '0 40px 12px 0', fontSize: 'var(--text-lg)', fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--text-primary)' }}>
          {title}
        </h3>
        <div>{children}</div>
      </div>
    </div>
  )
}
