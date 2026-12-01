/** Contatos exibidos no rodapé e no guia (conteúdo de exemplo do layout). */
export const CONTACT_EMAIL = 'contato@email.com'
export const CONTACT_PHONE = { label: '+55 11 4002 8922', href: 'tel:+551140028922' }

export const mailto = (subject?: string) => `mailto:${CONTACT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`
