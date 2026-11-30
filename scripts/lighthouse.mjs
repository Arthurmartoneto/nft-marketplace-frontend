/**
 * Auditoria Lighthouse: páginas × perfis × N medições, mediana por categoria.
 * Pré-requisito: build com mocks servido em `baseUrl` (pnpm build && pnpm preview).
 * Saída: lighthouse/runs/ (todas as medições, não versionado), lighthouse/reports/ (medição
 * mediana de cada página/perfil, versionada) e lighthouse/RESULTS.md.
 * Uso: node scripts/lighthouse.mjs
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import * as chromeLauncher from 'chrome-launcher'
import lighthouse from 'lighthouse'
import desktopConfig from 'lighthouse/core/config/desktop-config.js'
import { chromium } from '@playwright/test'

const cfg = JSON.parse(readFileSync('lighthouse/config.json', 'utf8'))
const outDir = 'lighthouse/runs'
mkdirSync(outDir, { recursive: true })
mkdirSync('lighthouse/reports', { recursive: true })

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

const chrome = await chromeLauncher.launch({
  chromePath: process.env.CHROME_PATH ?? chromium.executablePath(),
  chromeFlags: ['--headless=new', '--no-sandbox'],
})
const lhVersion = JSON.parse(readFileSync('node_modules/lighthouse/package.json', 'utf8')).version

const rows = []
try {
  for (const page of cfg.pages) {
    for (const profile of cfg.profiles) {
      const scores = Object.fromEntries(cfg.categories.map((c) => [c, []]))
      const metrics = { lcp: [], cls: [], tbt: [], fcp: [] }
      for (let i = 1; i <= cfg.runs; i++) {
        const url = cfg.baseUrl + page.path
        const res = await lighthouse(
          url,
          { port: chrome.port, output: ['html', 'json'], onlyCategories: cfg.categories, logLevel: 'error' },
          profile === 'desktop' ? desktopConfig : undefined,
        )
        const [html, json] = res.report
        const base = `${outDir}/${page.name}-${profile}-${i}.report`
        writeFileSync(`${base}.html`, html)
        writeFileSync(`${base}.json`, json)
        const lhr = res.lhr
        for (const c of cfg.categories) scores[c].push(Math.round((lhr.categories[c]?.score ?? 0) * 100))
        metrics.lcp.push(lhr.audits['largest-contentful-paint'].numericValue)
        metrics.cls.push(lhr.audits['cumulative-layout-shift'].numericValue)
        metrics.tbt.push(lhr.audits['total-blocking-time'].numericValue)
        metrics.fcp.push(lhr.audits['first-contentful-paint'].numericValue)
        console.log(`${page.name} ${profile} #${i}:`, cfg.categories.map((c) => `${c}=${scores[c].at(-1)}`).join(' '))
      }
      // Medição mediana pela performance → relatório versionado.
      const order = scores.performance.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0])
      const mid = order[Math.floor(order.length / 2)][1] + 1
      for (const ext of ['html', 'json']) copyFileSync(`${outDir}/${page.name}-${profile}-${mid}.report.${ext}`, `lighthouse/reports/${page.name}-${profile}.report.${ext}`)
      rows.push({
        page: page.name,
        profile,
        ...Object.fromEntries(cfg.categories.map((c) => [c, median(scores[c])])),
        lcp: median(metrics.lcp),
        cls: median(metrics.cls),
        tbt: median(metrics.tbt),
        fcp: median(metrics.fcp),
      })
    }
  }
} finally {
  await chrome.kill()
}

const ok = (c, v) => (v >= cfg.targets[c] ? `${v}` : `**${v}** ⚠`)
const md = [
  '# Resultados Lighthouse',
  '',
  `Gerado em ${new Date().toISOString()} · Lighthouse ${lhVersion} · Chromium ${chromium.name()} (Playwright) · Node ${process.version} · ${os.type()} ${os.release()} · ${os.cpus()[0]?.model ?? ''}`,
  '',
  `Build otimizado (\`vite build\`) servido por \`vite preview\`, mocks ativos no cenário padrão (latência 120–450 ms). ${cfg.runs} medições por página e perfil; valores = mediana. Perfil mobile = throttling simulado padrão do Lighthouse (Moto G Power, 4G lento, CPU 4×); desktop = preset desktop.`,
  '',
  '| Página | Perfil | Performance | Accessibility | Best Practices | SEO | LCP (ms) | CLS | TBT (ms) | FCP (ms) |',
  '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...rows.map(
    (r) =>
      `| ${r.page} | ${r.profile} | ${ok('performance', r.performance)} | ${ok('accessibility', r.accessibility)} | ${ok('best-practices', r['best-practices'])} | ${ok('seo', r.seo)} | ${Math.round(r.lcp)} | ${r.cls.toFixed(3)} | ${Math.round(r.tbt)} | ${Math.round(r.fcp)} |`,
  ),
  '',
  'Relatório da medição mediana de cada página/perfil (HTML e JSON) em `lighthouse/reports/`; todas as medições ficam em `lighthouse/runs/` ao rodar localmente.',
  '',
]
writeFileSync('lighthouse/RESULTS.md', md.join('\n'))
console.log('\n' + md.join('\n'))
