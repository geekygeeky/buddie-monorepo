// Cloudflare Pages advanced mode worker.
// Proxies /api/* to the Buddie Worker so the browser only ever talks to the
// Pages origin. That keeps the session cookie first-party (no cross-site
// cookie blocking) and needs no CORS.
//
// Requires a Pages environment variable: API_URL=https://your-worker.workers.dev
// (or your API custom domain). See apps/web/public/_routes.json for routing.

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request)
    }

    if (!env.API_URL) {
      return new Response(
        JSON.stringify({ ok: false, error: 'API_URL is not configured on this Pages project.' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } },
      )
    }

    const target = new URL(url.pathname + url.search, env.API_URL)
    const proxied = new Request(target, request)

    return fetch(proxied)
  },
}
