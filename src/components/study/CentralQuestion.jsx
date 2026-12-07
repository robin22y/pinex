/** CentralQuestion — the open question the study leaves the reader with. */
import { hasText } from './data.js'
import { Section } from './primitives.jsx'
import { fallbackSummary } from './charts/story.js'

export default function CentralQuestion({ title, central_question, card }) {
  if (!hasText(central_question)) return null
  return (
    <Section id="central-question" title={title} card={card ? { top: fallbackSummary(central_question) } : null}>
      <div className="st-question-block">
        <p className="st-question">{central_question}</p>
      </div>
    </Section>
  )
}
