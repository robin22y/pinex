/**
 * RelatedStudies — "Read next" at the end of a study: up to three other
 * studies, same sector first (relatedStudies() in homeConfig.js, chosen by
 * the prerender). Links to the English pages: a translated version may not
 * exist for each.
 */
import { hasText } from './data.js'
import { sectorOf } from './homeConfig.js'
import { studyHref } from './media.js'
import { t } from './uiText.js'

export default function RelatedStudies({ studies }) {
  const list = (studies || []).filter((c) => c?.slug && hasText(c.name))
  if (!list.length) return null
  return (
    <section className="px-rel" aria-labelledby="px-rel-h">
      <h2 id="px-rel-h">{t('read_next')}</h2>
      <ul>
        {list.map((c) => {
          const hook = [c.card_title, c.headline, c.story_hook].find((x) => hasText(x) && x !== c.name)
          const sec = sectorOf(c)
          return (
            <li key={c.slug}>
              <a href={studyHref(c.slug)}>
                {sec && <span className="px-rel-s">{sec}</span>}
                <span className="px-rel-n">{c.name}</span>
                {hook && <span className="px-rel-h">{hook}</span>}
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
