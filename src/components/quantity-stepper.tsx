import { Minus, Plus } from 'lucide-react'
import { Button } from './ui/button'

export function QuantityStepper({ value, max, onChange, label, disabled }: { value: number; max: number; onChange: (v: number) => void; label: string; disabled?: boolean }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <Button variant="secondary" size="icon" className="h-8 w-6 rounded-[6px] bg-primary text-primary-foreground hover:bg-primary-strong [&_svg]:size-4" onClick={() => onChange(value - 1)} disabled={disabled || value <= 1} aria-label="Diminuir quantidade">
        <Minus aria-hidden />
      </Button>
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
        className="h-8 w-10 bg-transparent text-center font-mono text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <Button variant="secondary" size="icon" className="h-8 w-6 rounded-[6px] bg-primary text-primary-foreground hover:bg-primary-strong [&_svg]:size-4" onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="Aumentar quantidade">
        <Plus aria-hidden />
      </Button>
    </div>
  )
}
