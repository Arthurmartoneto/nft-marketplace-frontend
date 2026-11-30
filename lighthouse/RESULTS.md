# Resultados Lighthouse

Gerado em 2026-11-30T21:10:17.916Z · Lighthouse 13.6.0 · Chromium chromium (Playwright) · Node v24.13.0 · Windows_NT 10.0.26300 · AMD Ryzen 5 7400F 6-Core Processor             

Build otimizado (`vite build`) servido por `vite preview`, mocks ativos no cenário padrão (latência 120–450 ms). 3 medições por página e perfil; valores = mediana. Perfil mobile = throttling simulado padrão do Lighthouse (Moto G Power, 4G lento, CPU 4×); desktop = preset desktop.

| Página | Perfil | Performance | Accessibility | Best Practices | SEO | LCP (ms) | CLS | TBT (ms) | FCP (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| inicio | mobile | 99 | 100 | 100 | 100 | 757 | 0.000 | 96 | 757 |
| inicio | desktop | 100 | 100 | 100 | 100 | 221 | 0.001 | 0 | 221 |
| detalhe | mobile | **88** ⚠ | 100 | 100 | 100 | 3790 | 0.000 | 86 | 756 |
| detalhe | desktop | 99 | 100 | 100 | 100 | 965 | 0.001 | 0 | 206 |

Relatório da medição mediana de cada página/perfil (HTML e JSON) em `lighthouse/reports/`; todas as medições ficam em `lighthouse/runs/` ao rodar localmente.
