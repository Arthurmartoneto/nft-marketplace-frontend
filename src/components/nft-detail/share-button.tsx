import { Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { announce } from '@/lib/announcer'

/**
 * "Compartilhar este NFT": folha de compartilhamento do sistema quando existe (`navigator.share`);
 * sem ela, copia o endereço da página e avisa. Cancelar a folha não é erro.
 */
export function ShareButton({ name, className }: { name: string; className?: string }) {
  const share = async () => {
    const url = window.location.href
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: name, text: `${name} na Kurio`, url })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        // Qualquer outra falha (ex.: bloqueio do navegador) cai na cópia do link.
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      announce('Link copiado', 'success')
    } catch {
      announce('Não foi possível copiar o link. Copie o endereço na barra do navegador.', 'error')
    }
  }

  return (
    <Button variant="link" className={className} onClick={() => void share()} data-testid="share-button">
      <Share2 aria-hidden />
      Compartilhar este NFT
    </Button>
  )
}
