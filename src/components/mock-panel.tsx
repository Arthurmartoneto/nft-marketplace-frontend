/**
 * Painel de cenários do MSW (só existe com VITE_ENABLE_MOCKS=true).
 * Troca de cenário e reset recarregam a página para partir de um estado conhecido.
 */
import { FlaskConical } from 'lucide-react'
import { useState } from 'react'
import { SCENARIOS, getScenarioId } from '@/mocks/scenarios'
import { cn } from '@/lib/utils'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogTrigger } from './ui/dialog'
import { NativeSelect } from './ui/input'

export default function MockPanel() {
  const [scenario, setScenario] = useState(getScenarioId)
  const [busy, setBusy] = useState(false)
  const current = SCENARIOS.find((s) => s.id === scenario)
  const active = SCENARIOS.find((s) => s.id === getScenarioId())
  // Fora do padrão, o nome do cenário fica visível também no mobile: quem testa precisa saber que há uma falha simulada ligada.
  const custom = active !== undefined && active.id !== 'padrao'

  const apply = async (reset: boolean) => {
    setBusy(true)
    if (reset) await window.__mock?.reset(scenario)
    else window.__mock?.setScenario(scenario)
    const url = new URL(location.href)
    url.searchParams.delete('scenario')
    // reload() e não assign(): navegar para a mesma URL com "#âncora" não recarrega, e o cenário novo só vale após a recarga.
    history.replaceState(null, '', reset ? '/' : url.toString())
    location.reload()
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          // Mobile: aba só com o ícone, da largura da margem lateral (24 px), para não cobrir o conteúdo.
          className={cn(
            'fixed bottom-36 left-0 z-50 flex h-11 items-center justify-center gap-2 rounded-r-[10px] border border-l-0 border-primary/60 bg-background/95 text-accent shadow-lg hover:bg-surface lg:bottom-4 lg:left-4 lg:top-auto lg:h-auto lg:w-auto lg:rounded-full lg:border-l lg:px-4 lg:py-2 lg:text-sm lg:font-bold lg:text-foreground',
            custom ? 'max-lg:border-warning max-lg:px-2 max-lg:text-xs max-lg:font-bold max-lg:text-warning' : 'w-6',
          )}
          data-testid="mock-panel-trigger"
        >
          <FlaskConical className="size-3.5 shrink-0 lg:size-4" aria-hidden />
          <span className={cn(!custom && 'max-lg:sr-only')} data-testid="mock-panel-current">
            Cenário: {active?.label}
          </span>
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
            Usuários: ana@nftmarket.test, bruno@nftmarket.test e arthurcalorio@gmail.com, senha Senha123. Cupons: BEMVINDO10, JUNGLE20, EXPIRADO15 (expirado).
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
