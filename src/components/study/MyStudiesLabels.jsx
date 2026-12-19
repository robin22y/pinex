/** Toast text for scripts/static/my-studies.js, translated in one place. */
import { t } from './uiText.js'

export function MyStudiesLabels() {
  return <span className="px-my-l" hidden data-guest={t('act_toast_guest')} data-join={t('act_toast_join')} data-member={t('act_toast_member')} data-my={t('act_my')} data-close={t('source_close')} />
}
