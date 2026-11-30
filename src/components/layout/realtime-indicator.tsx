import { useSyncExternalStore } from 'react'
import { realtime, type RealtimeStatus } from '@/realtime/socket'
import { cn } from '@/lib/utils'

const LABEL: Record<RealtimeStatus, string> = {
  idle: 'Tempo real inativo',
  connecting: 'Conectando ao tempo real',
  connected: 'Tempo real conectado',
  reconnecting: 'Reconectando ao tempo real',
  offline: 'Tempo real indisponível',
}

/** Estado da conexão Socket.IO: cor + texto (não depende só de cor). */
export function RealtimeIndicator() {
  const status = useSyncExternalStore(realtime.subscribe, realtime.getStatus, realtime.getStatus)
  return (
    <span className="flex items-center gap-2 px-2 text-xs text-muted" data-testid="realtime-status" data-status={status} title={LABEL[status]}>
      <span
        aria-hidden
        className={cn(
          'size-2.5 rounded-full',
          status === 'connected' ? 'bg-success' : status === 'offline' ? 'bg-danger' : 'animate-pulse bg-warning',
        )}
      />
      <span className="xl:not-sr-only sr-only">{status === 'connected' ? 'Ao vivo' : LABEL[status]}</span>
    </span>
  )
}
