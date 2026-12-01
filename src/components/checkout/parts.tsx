import { Link } from '@tanstack/react-router'
import type { QuoteLine } from '@/contracts'
import type { FieldA11y } from '@/components/ui/field'
import { Badge } from '@/components/ui/misc'
import { STATUS_TEXT } from '@/components/order-summary'
import { formatEth } from '@/lib/eth'
import { cn } from '@/lib/utils'

/**
 * CTA principal do fluxo de compra. Mobile: pílula com degradê; desktop: botão reto de 4 px.
 * Usar junto de <Button> (variant primary).
 */
export const CTA =
  'h-14 rounded-full bg-transparent bg-linear-to-r from-primary to-primary/85 text-base lg:h-12 lg:rounded-[var(--radius-md)] lg:bg-primary lg:bg-none lg:text-sm'

/** Rádio do layout: anel na cor primária com miolo preenchido quando marcado. */
export const RADIO =
  'size-[18px] shrink-0 cursor-pointer appearance-none rounded-full border-2 border-primary bg-transparent transition-shadow checked:bg-primary checked:shadow-[inset_0_0_0_3px_var(--color-surface)] lg:checked:shadow-[inset_0_0_0_3px_var(--color-background)]'

/** Trilha "Início / Mercado / …" do desktop (no mobile a MobileTopBar cumpre o papel). */
export function Breadcrumb({ current, className }: { current: string; className?: string }) {
  return (
    <nav aria-label="Você está em" className={cn('hidden pb-3 pt-6 text-sm font-bold lg:block', className)}>
      <ol className="flex flex-wrap items-center gap-x-2">
        <li>
          <Link to="/" className="hover:text-accent hover:underline">
            Início
          </Link>
        </li>
        <li aria-hidden>/</li>
        <li>
          <Link to="/" hash="catalogo" className="hover:text-accent hover:underline">
            Mercado
          </Link>
        </li>
        <li aria-hidden>/</li>
        <li aria-current="page">{current}</li>
      </ol>
    </nav>
  )
}

/** Campo do "Perfil do colecionador": label regular com asterisco em destaque nos obrigatórios. */
export function FormField({
  id,
  label,
  error,
  required,
  className,
  children,
}: {
  id: string
  label: string
  error?: string
  required?: boolean
  className?: string
  children: (a11y: FieldA11y & { 'aria-required'?: boolean }) => React.ReactNode
}) {
  const errorId = error ? `${id}-error` : undefined
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={id}>
        {label}
        {required && (
          <span aria-hidden className="ml-1 text-lg font-bold leading-none text-accent">
            *
          </span>
        )}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': errorId, 'aria-required': required || undefined })}
      {error && (
        <p id={errorId} className="text-sm text-danger">
          <span aria-hidden>⚠ </span>
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * Lista "Seus NFTs" (cotação ou snapshot do pedido): miniatura, nome, edição, "(x N)" e total da linha.
 * `strip`: faixas sobre o fundo da página (pagamento); `plain`: linhas dentro do cartão do recibo.
 */
export function LineItems({ lines, variant = 'strip', ...props }: { lines: QuoteLine[]; variant?: 'strip' | 'plain' } & React.ComponentProps<'ul'>) {
  return (
    <ul className={variant === 'strip' ? 'space-y-3' : 'space-y-4'} {...props}>
      {lines.map((l) => (
        <li
          key={l.itemId}
          className={cn(
            'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] lg:gap-x-2',
            variant === 'strip' && 'overflow-hidden rounded-2xl bg-surface pr-3 lg:rounded-none',
            l.status !== 'ok' && 'ring-2 ring-warning',
          )}
        >
          <img
            src={l.imageUrl}
            alt=""
            width={70}
            height={70}
            loading="lazy"
            className={cn('size-14 rounded-lg object-cover sm:size-[70px]', variant === 'strip' && 'max-lg:rounded-2xl')}
          />
          <div className="min-w-0 py-1">
            <p className="line-clamp-2 break-words font-bold">{l.name}</p>
            <p className="text-sm text-muted">Edição: {l.editionName}</p>
            <p className="text-sm text-muted sm:hidden">(x {l.quantity})</p>
            {l.status !== 'ok' && (
              <Badge tone={l.status === 'price-changed' ? 'warning' : 'danger'} className="mt-1">
                {STATUS_TEXT[l.status]}
              </Badge>
            )}
          </div>
          <p className="hidden whitespace-nowrap text-sm text-muted sm:block">
            (x {l.quantity})<span className="sr-only"> unidades</span>
          </p>
          <div className="text-right">
            <p className="whitespace-nowrap font-bold text-accent sm:text-lg">{formatEth(l.lineTotalEth, 6)}</p>
            {l.quantity > 1 && <p className="whitespace-nowrap text-xs text-muted">{formatEth(l.unitPriceEth)} cada</p>}
          </div>
        </li>
      ))}
    </ul>
  )
}
