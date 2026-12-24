/* Cloudflare Pages runs this for /quake/… only. A link preview gets the page with that quake's title and picture in it;
   a browser gets the page at once, as it fills these in itself. When anything fails, the page goes out as built. */
import { shareTags } from '../../app/lib/share'
import type { QuakeDetail } from '../../app/types/api'

interface Context { request: Request, env: { API_URL?: string, SITE_URL?: string, ASSETS: { fetch: (url: URL) => Promise<Response> } }, params: { path?: string[] } }
interface Tag { setAttribute: (name: string, value: string) => void, setInnerContent: (text: string) => void, append: (html: string, how: { html: true }) => void }
declare const HTMLRewriter: new () => { on: (selector: string, handler: { element: (tag: Tag) => void }) => InstanceType<typeof HTMLRewriter>, transform: (page: Response) => Response }

export async function onRequest({ request, env, params }: Context): Promise<Response> {
  // the redirects file does not count here; the security headers come with the file
  const page = await env.ASSETS.fetch(new URL('/200', request.url))
  const id = params.path?.[0] ?? ''
  if (request.headers.has('Sec-Fetch-Mode') || !env.API_URL || !env.SITE_URL || !/^\w{8,20}$/.test(id)) return page
  try {
    const [api, site] = [new URL(env.API_URL).origin, new URL(env.SITE_URL).origin]
    const answer = await fetch(`${api}/v1/quakes/${id}`, { signal: AbortSignal.timeout(4000) })
    if (!answer.ok) return page
    const { title, contents, address } = shareTags((await answer.json() as QuakeDetail).quake, site, api)
    const rewriter = new HTMLRewriter()
      .on('title', { element: tag => tag.setInnerContent(title) })
      .on('head', { element: tag => tag.append(`<link rel="canonical" href="${encodeURI(address)}"><meta property="og:url" content="${encodeURI(address)}">`, { html: true }) })
    for (const [selector, content] of Object.entries(contents)) rewriter.on(selector, { element: tag => tag.setAttribute('content', content) })
    return rewriter.transform(page)
  } catch {
    return page
  }
}
