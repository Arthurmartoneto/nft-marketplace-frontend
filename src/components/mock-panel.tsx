/**
 * Painel de cenários do MSW (só existe com VITE_ENABLE_MOCKS=true).
 * Troca de cenário e reset recarregam a página para partir de um estado conhecido.
 */
import { FlaskConical } from 'lucide-react'
import { useState } from 'react'
import { SCENARIOS, getScenarioId } from '@/mocks/scenarios'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogTrigger } from './ui/dialog'
import { NativeSelect } from './ui/input'

export default function MockPanel() {
  const [scenario, setScenario] = useState(getScenarioId)
  const [busy, setBusy] = useState(false)
  const current = SCENARIOS.find((s) => s.id === scenario)

  const apply = async (reset: boolean) => {
    setBusy(true)
    if (reset) await window.__mock?.reset(scenario)
    else window.__mock?.setScenario(scenario)
    const url = new URL(location.href)
    url.searchParams.delete('scenario')
    location.assign(reset ? '/' : url.toString())
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          // Mobile: aba só com o ícone, da largura da margem lateral (24 px), para não cobrir o conteúdo.
          className="fixed bottom-36 left-0 z-50 flex h-11 w-6 items-center justify-center gap-2 rounded-r-[10px] border border-l-0 border-primary/60 bg-background/95 text-accent shadow-lg hover:bg-surface lg:bottom-4 lg:left-4 lg:top-auto lg:h-auto lg:w-auto lg:rounded-full lg:border-l lg:px-4 lg:py-2 lg:text-sm lg:font-bold lg:text-foreground"
          data-testid="mock-panel-trigger"
        >
          <FlaskConical className="size-3.5 shrink-0 lg:size-4" aria-hidden />
          <span className="max-lg:sr-only">Cenário: {SCENARIOS.find((s) => s.id === getScenarioId())?.label}</span>
        </button>
      </DialogTrigger>
      <DialogContent title="Cenários simulados" description="Dados e falhas vêm do MSW. Troque o cenário ou restaure o estado inicial.">
        <div className="space-y-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="mock-scenario" className="text-sm font-semibold">
              Cenário
            </label>
            <NativeSelect id="mock-scenario" value={scenario} onChange={(e) => setScenario(e.target.value)} aria-describedby="mock-scenario-desc">
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
            <p id="mock-scenario-desc" className="text-sm text-muted">
              {current?.description}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => apply(false)} loading={busy}>
              Aplicar cenário
            </Button>
            <Button variant="outline" onClick={() => apply(true)} loading={busy}>
              Resetar tudo
            </Button>
          </div>
          <p className="text-xs text-muted">
            Usuários: ana@nftmarket.test e bruno@nftmarket.test, senha Senha123. Cupons: BEMVINDO10, JUNGLE20, EXPIRADO15 (expirado).
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
