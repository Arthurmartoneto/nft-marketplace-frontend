import { Link } from '@tanstack/react-router'

/** Links editoriais/suporte estão fora do escopo: aparecem como indisponíveis, sem simular sucesso. */
export function Footer() {
  return (
    <footer className="mt-16 bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:grid-cols-3">
        <div className="space-y-3">
          <p className="font-mono text-lg font-bold">NFT Marketplace</p>
          <p className="text-sm text-muted">Arte digital simulada para o desafio técnico. Nenhuma transação real é feita.</p>
        </div>
        <nav aria-label="Explorar" className="space-y-3">
          <p className="font-mono font-bold">Explorar</p>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/" className="text-muted hover:text-foreground">
                Marketplace
              </Link>
            </li>
            <li>
              <span className="text-muted" aria-disabled="true">
                Rankings <span className="text-xs">(indisponível nesta versão)</span>
              </span>
            </li>
          </ul>
        </nav>
        <div className="space-y-3">
          <p className="font-mono font-bold">Suporte</p>
          <p className="text-sm text-muted">Central de ajuda e newsletter não fazem parte desta entrega.</p>
        </div>
      </div>
      <p className="border-t border-white/10 py-5 text-center text-xs text-muted">Ⓒ NFT Marketplace — projeto de demonstração</p>
    </footer>
  )
}
