import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))

/** Chave de idempotência por tentativa de compra. */
export const newIdempotencyKey = () => `idem_${crypto.randomUUID()}`

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
