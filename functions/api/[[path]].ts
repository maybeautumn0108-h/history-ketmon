interface PagesContext {
  request: Request
  env: {
    YEOKKETMON_API?: {
      fetch(input: Request | string, init?: RequestInit): Promise<Response>
    }
  }
}

const UPSTREAM_WORKER_ORIGIN = 'https://yeokketmon-api.maybeautumn0108.workers.dev'

export async function onRequest(context: PagesContext): Promise<Response> {
  const incomingUrl = new URL(context.request.url)
  const upstreamUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, UPSTREAM_WORKER_ORIGIN)

  const headers = new Headers(context.request.headers)
  headers.delete('host')
  headers.set('Origin', incomingUrl.origin)

  const method = context.request.method.toUpperCase()
  const init: RequestInit = {
    method,
    headers,
    redirect: 'manual',
  }

  if (method !== 'GET' && method !== 'HEAD') {
    init.body = context.request.body
  }

  if (context.env.YEOKKETMON_API) {
    return context.env.YEOKKETMON_API.fetch(new Request(upstreamUrl.toString(), init))
  }

  return fetch(upstreamUrl.toString(), init)
}
