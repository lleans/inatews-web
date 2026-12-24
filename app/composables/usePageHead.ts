import { toValue, type MaybeRefOrGetter } from 'vue'
import { pageTags, type PageText } from '~/lib/seo'

/** Title, description and address of the page that is open. */
export const usePageHead = (path: string, text: MaybeRefOrGetter<PageText>) =>
  useHead(() => pageTags(import.meta.env.SITE_URL ?? '', path, toValue(text)))
