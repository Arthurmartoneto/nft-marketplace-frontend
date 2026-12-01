/** Rótulo dos formulários da conta: 15 px regular (o Field padrão usa 14 px semibold). */
export const accountField = '[&>label]:text-[15px] [&>label]:font-normal [&>label]:tracking-wide'

/** Asterisco em accent para campos obrigatórios (decorativo: o controle leva aria-required). */
export const requiredField = `${accountField} [&>label]:after:ml-1 [&>label]:after:text-accent [&>label]:after:content-['*']`

/** Campo: 48 px e raio 12 no mobile; 40 px e raio 2 no desktop. */
export const accountInput = 'h-12 rounded-xl px-4 text-[15px] lg:h-10 lg:rounded-[var(--radius-sm)] lg:px-3 lg:text-sm'

/** Botão primário: largura total, 48 px e raio 12 no mobile; compacto no desktop. */
export const accountButton = 'h-12 w-full rounded-xl text-[15px] lg:h-10 lg:w-auto lg:min-w-[131px] lg:rounded-[var(--radius-md)] lg:text-sm'

export const sectionTitle = 'text-base font-bold tracking-wide'

export const formError = 'rounded-[var(--radius-sm)] bg-danger/15 p-3 text-sm text-danger'
