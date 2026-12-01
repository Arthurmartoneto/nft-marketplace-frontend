import { announce } from '@/lib/announcer'

/** Campo das telas de acesso: 48 px e raio 12 no mobile; 40 px e raio 2 no desktop. */
export const authInput = 'h-12 rounded-xl px-4 text-[15px] lg:h-10 lg:rounded-[var(--radius-sm)] lg:text-sm'

/** O layout mostra só o placeholder: o <label> continua existindo, visualmente oculto. */
export const authField = '[&>label]:sr-only'

export const authSubmit = 'h-14 w-full rounded-xl text-base lg:h-11 lg:rounded-[var(--radius-md)]'

/** Ações fora do escopo (login social, recuperar senha, remover avatar): avisam em vez de simular sucesso. */
export const UNAVAILABLE = 'Indisponível nesta versão'
export const announceUnavailable = () => {
  announce(`${UNAVAILABLE}.`, 'info')
}
