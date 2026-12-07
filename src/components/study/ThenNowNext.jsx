/** ThenNowNext — three short columns; any empty part is skipped. */
import { Paras } from './markdown.jsx'
import { hasText } from './data.js'
import { Section } from './primitives.jsx'
import { t, tCount } from './uiText.js'
import { fallbackSummary } from './charts/story.js'

export default function ThenNowNext({ title, then_text, now_text, next_text, card }) {
  const parts = [
    [t('then'), then_text],
    [t('now'), now_text],
    [t('next'), next_text],
  ].filter(([, text]) => hasText(text))
  if (!parts.length) return null
  return (
    <Section id="then-now-next" title={title} card={card ? { count: tCount('count_parts', parts.length), top: `${parts[0][0]}: ${fallbackSummary(parts[0][1])}` } : null}>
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
