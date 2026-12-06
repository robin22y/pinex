/** ThenNowNext — three short columns; any empty part is skipped. */
import { Paras } from './markdown.jsx'
import { hasText } from './data.js'
import { Section } from './primitives.jsx'
import { t } from './uiText.js'

export default function ThenNowNext({ title, then_text, now_text, next_text }) {
  const parts = [
    [t('then'), then_text],
    [t('now'), now_text],
    [t('next'), next_text],
  ].filter(([, text]) => hasText(text))
  if (!parts.length) return null
  return (
    <Section id="then-now-next" title={title}>
      <div className="st-tnn">
        {parts.map(([label, text]) => (
          <div key={label}>
            <h3>{label}</h3>
            <Paras text={text} />
          </div>
        ))}
      </div>
    </Section>
  )
}
