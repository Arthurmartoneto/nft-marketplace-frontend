import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/**
 * Campo de senha com botão de mostrar/ocultar (aria-pressed).
 * O nome do botão vem de texto visualmente oculto, não de aria-label, para não
 * concorrer com o <label> do campo em buscas por rótulo ("Senha").
 */
export function PasswordInput({ className, ...props }: Omit<React.ComponentProps<typeof Input>, 'type'>) {
  const [shown, setShown] = useState(false)
  const Icon = shown ? Eye : EyeOff
  return (
    <div className="relative">
      <Input {...props} type={shown ? 'text' : 'password'} className={cn(className, 'pr-12 lg:pr-12')} />
      <button
        type="button"
        aria-pressed={shown}
        title={shown ? 'Ocultar senha' : 'Mostrar senha'}
        onClick={() => setShown((s) => !s)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-[var(--radius-sm)] text-secondary transition-colors hover:text-accent aria-pressed:text-accent"
      >
        <Icon className="size-5" aria-hidden />
        <span className="sr-only">Mostrar senha</span>
      </button>
    </div>
  )
}
