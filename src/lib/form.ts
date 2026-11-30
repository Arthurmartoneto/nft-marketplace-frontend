/**
 * Formulário mínimo validado pelo mesmo schema Zod do contrato.
 * Erros do cliente e erros por campo retornados pela API caem no mesmo mapa;
 * no envio inválido o foco vai para o primeiro campo com erro.
 */
import { useCallback, useState } from 'react'
import type { z } from 'zod'
import { isApiError } from '@/api/client'

type Errors<T> = Partial<Record<keyof T | '_form', string>>

export function useZodForm<S extends z.ZodObject>(schema: S, initial: z.input<S>, idPrefix: string) {
  type V = z.input<S>
  const [values, setValues] = useState<V>(initial)
  const [errors, setErrors] = useState<Errors<V>>({})
  const [touched, setTouched] = useState<Partial<Record<keyof V, boolean>>>({})

  const validate = useCallback(
    (v: V): Errors<V> => {
      const r = schema.safeParse(v)
      if (r.success) return {}
      const out: Errors<V> = {}
      for (const issue of r.error.issues) {
        const k = issue.path[0] as keyof V
        out[k] ??= issue.message
      }
      return out
    },
    [schema],
  )

  const set = <K extends keyof V>(key: K, value: V[K]) => {
    const next = { ...values, [key]: value }
    setValues(next)
    // Depois de tocado, revalida enquanto digita (só o próprio campo).
    if (touched[key]) setErrors((e) => ({ ...e, [key]: validate(next)[key], _form: undefined }))
  }

  const blur = (key: keyof V) => {
    setTouched((t) => ({ ...t, [key]: true }))
    setErrors((e) => ({ ...e, [key]: validate(values)[key] }))
  }

  const focusFirst = (errs: Errors<V>) => {
    const first = Object.keys(errs).find((k) => k !== '_form' && errs[k as keyof V])
    if (first) document.getElementById(`${idPrefix}-${first}`)?.focus()
    else document.getElementById(`${idPrefix}-form-error`)?.focus()
  }

  /** Valida e chama `onValid`; erros da API (fields) são mapeados para os campos. */
  const submit = (onValid: (data: z.output<S>) => Promise<unknown>) => async (e?: React.FormEvent) => {
    e?.preventDefault()
    const errs = validate(values)
    setTouched(Object.fromEntries(Object.keys(values as object).map((k) => [k, true])) as Partial<Record<keyof V, boolean>>)
    if (Object.keys(errs).length) {
      setErrors(errs)
      requestAnimationFrame(() => focusFirst(errs))
      return
    }
    setErrors({})
    try {
      await onValid(schema.parse(values))
    } catch (err) {
      if (isApiError(err)) {
        const apiErrs: Errors<V> = { ...(err.fields as Errors<V>), _form: err.message }
        setErrors(apiErrs)
        requestAnimationFrame(() => focusFirst(apiErrs))
      } else throw err
    }
  }

  /** Props para <Input> dentro de <Field>. */
  const bind = <K extends keyof V>(key: K) => ({
    name: String(key),
    value: (values[key] ?? '') as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(key, e.target.value as V[K]),
    onBlur: () => blur(key),
  })

  const fieldId = (key: keyof V) => `${idPrefix}-${String(key)}`

  return { values, setValues, set, errors, setErrors, submit, bind, fieldId, formErrorId: `${idPrefix}-form-error` }
}
