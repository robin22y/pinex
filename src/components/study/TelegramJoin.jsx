/**
 * TelegramJoin — invites readers to the pineX-Learn Telegram group
 * (BRAND.social.telegramLearn). Pure markup for SSR, no script needed:
 * a plain link that opens Telegram. Shown at the end of each study and on
 * the static homepage, next to the weekly email sign-up.
 */
import { BRAND } from '../../brand.js'
import Icon from './Icon.jsx'
import { t } from './uiText.js'

export default function TelegramJoin() {
  const handle = BRAND.social?.telegramLearn
  if (!handle) return null
  return (
    <section className="px-tg" aria-labelledby="px-tg-h">
      <span className="px-tg-i"><Icon name="send" size={22} /></span>
      <div className="px-tg-b">
        <h2 id="px-tg-h">{t('tg_title')}</h2>
        <p>{t('tg_text')}</p>
      </div>
      <a className="px-tg-a" href={`https://t.me/${handle}`} target="_blank" rel="noopener noreferrer">
        {t('tg_button')}
      </a>
    </section>
  )
}
