import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Coupon } from '@/contracts'
import { q } from '@/api/queries'
import { AccountShell } from '@/components/account-nav'
import { EmptyState, ListSkeleton, listRow, rowAction, SectionHeader } from '@/components/account/parts'
import { accountButton } from '@/components/account/styles'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/misc'
import { announce } from '@/lib/announcer'

export const Route = createFileRoute('/_auth/account/offers')({ component: OffersPage })

/** Cupons promocionais ativos (`GET /coupons`), para aplicar no carrinho. */
function OffersPage() {
  const coupons = useQuery(q.coupons())
  return (
    <AccountShell title="Ofertas">
      <section aria-labelledby="offers-title">
        <SectionHeader id="offers-title" title="Ofertas">
          Cupons promocionais ativos. Ofertas entre colecionadores (lances) não fazem parte desta versão.
        </SectionHeader>
        {coupons.isPending ? (
          <ListSkeleton label="Carregando ofertas" rows={2} />
        ) : coupons.isError ? (
          <Alert tone="error" live title="Não foi possível carregar as ofertas" action={<Button size="sm" onClick={() => coupons.refetch()}>Tentar de novo</Button>}>
            {coupons.error.message}
          </Alert>
        ) : coupons.data.items.length === 0 ? (
          <EmptyState
            title="Nenhuma oferta ativa no momento"
            action={
              <Button asChild className={accountButton}>
                <Link to="/" hash="catalogo">
                  Explorar o catálogo
                </Link>
              </Button>
            }
          >
            Quando houver um cupom promocional válido, ele aparece aqui.
          </EmptyState>
        ) : (
          <ul className="space-y-3" data-testid="offers-list">
            {coupons.data.items.map((c) => (
              <CouponRow key={c.code} coupon={c} />
            ))}
          </ul>
        )}
      </section>
    </AccountShell>
  )
}

function CouponRow({ coupon }: { coupon: Coupon }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 3000)
    return () => clearTimeout(t)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code)
      setCopied(true)
      announce(`Código ${coupon.code} copiado.`, 'success')
    } catch {
      // Sem permissão ou fora de contexto seguro: o código continua visível e selecionável.
      setCopied(false)
      announce(`Não foi possível copiar. Selecione o código ${coupon.code} e copie manualmente.`, 'error')
    }
  }

  return (
    <li className={listRow} data-testid="offer" data-code={coupon.code}>
      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="font-bold">{coupon.description}</h3>
        <p className="text-sm text-muted">
          Código:{' '}
          <code className="select-all rounded-[var(--radius-sm)] border border-border px-2 py-1 font-bold text-accent" data-testid="offer-code">
            {coupon.code}
          </code>
        </p>
      </div>
      <Link
        to="/cart"
        className="inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-sm)] text-sm text-accent underline-offset-4 hover:underline lg:min-h-0"
      >
        Aplicar no carrinho<span className="sr-only"> o cupom {coupon.code}</span>
      </Link>
      <Button type="button" variant="outline" className={rowAction} onClick={copy}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied ? 'Copiado' : 'Copiar código'}
        <span className="sr-only"> {coupon.code}</span>
      </Button>
    </li>
  )
}
