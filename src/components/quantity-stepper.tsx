import { Minus, Plus } from 'lucide-react'

/** Área de toque de 44 px no mobile; no desktop o botão é o próprio quadrado de 24×32. */
const hit =
  'group grid size-11 shrink-0 place-items-center rounded-full disabled:cursor-not-allowed disabled:opacity-50 lg:h-8 lg:w-6 lg:rounded-[6px]'
/** Mobile: círculo escuro; desktop: quadrado primário de 6 px (layout). */
const face =
  'grid size-8 place-items-center rounded-full border border-border bg-surface-2 text-foreground transition-colors group-enabled:group-hover:border-secondary group-enabled:group-active:scale-95 lg:size-full lg:rounded-[6px] lg:border-0 lg:bg-primary lg:text-primary-foreground lg:group-enabled:group-hover:bg-primary-strong'

export function QuantityStepper({ value, max, onChange, label, disabled }: { value: number; max: number; onChange: (v: number) => void; label: string; disabled?: boolean }) {
  return (
    <div className="flex items-center lg:gap-2" role="group" aria-label={label}>
      <button type="button" className={hit} onClick={() => onChange(value - 1)} disabled={disabled || value <= 1} aria-label="Diminuir quantidade">
        <span className={face}>
          <Minus className="size-4" aria-hidden />
        </span>
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={value}
        disabled={disabled}
        aria-label="Quantidade"
        onChange={(e) => {
          const n = Math.trunc(Number(e.target.value))
          if (Number.isFinite(n)) onChange(Math.max(1, Math.min(max, n)))
        }}
        className="h-8 w-7 rounded-[var(--radius-sm)] bg-transparent text-center text-foreground [appearance:textfield] disabled:opacity-60 lg:w-10 [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" className={hit} onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="Aumentar quantidade">
        <span className={face}>
          <Plus className="size-4" aria-hidden />
        </span>
      </button>
    </div>
  )
}
