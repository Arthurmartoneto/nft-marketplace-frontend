/**
 * Substituto mínimo do `tough-cookie` para o bundle de mocks no navegador.
 *
 * O MSW usa o tough-cookie (+ tldts, ~70 KB gzip) só para o "cookie store" que
 * repassa cookies do documento às requisições interceptadas. A API simulada não
 * usa cookies (a sessão vai no header Authorization: Bearer), então o store
 * vira um mapa em memória por domínio. Registrado em ARCHITECTURE.md.
 */
type CookieJSON = { key: string; value: string; domain?: string; path?: string }

export class Cookie {
  key: string
  value: string
  domain: string
  path: string
  constructor(init: CookieJSON) {
    this.key = init.key
    this.value = init.value
    this.domain = init.domain ?? ''
    this.path = init.path ?? '/'
  }
  static fromJSON(json: string | CookieJSON) {
    return new Cookie(typeof json === 'string' ? (JSON.parse(json) as CookieJSON) : json)
  }
  static parse(raw: string) {
    const [pair = ''] = raw.split(';')
    const i = pair.indexOf('=')
    return i > 0 ? new Cookie({ key: pair.slice(0, i).trim(), value: pair.slice(i + 1).trim() }) : undefined
  }
  toJSON(): CookieJSON {
    return { key: this.key, value: this.value, domain: this.domain, path: this.path }
  }
  cookieString() {
    return `${this.key}=${this.value}`
  }
  toString() {
    return this.cookieString()
  }
}

export class MemoryCookieStore {
  idx: Record<string, Record<string, Record<string, Cookie>>> = {}
}

export class CookieJar {
  constructor(private store: MemoryCookieStore = new MemoryCookieStore()) {}

  getCookiesSync(url: string): Cookie[] {
    const { hostname } = new URL(url)
    return Object.values(this.store.idx[hostname]?.['/'] ?? {})
  }

  async setCookie(cookie: string | Cookie, url: string) {
    const c = typeof cookie === 'string' ? Cookie.parse(cookie) : cookie
    if (!c) return undefined
    const { hostname } = new URL(url)
    c.domain ||= hostname
    ;((this.store.idx[c.domain] ??= {})[c.path] ??= {})[c.key] = c
    return c
  }

  setCookieSync(cookie: string | Cookie, url: string) {
    void this.setCookie(cookie, url)
  }

  removeAllCookiesSync() {
    this.store.idx = {}
  }
}

export default { Cookie, CookieJar, MemoryCookieStore }
