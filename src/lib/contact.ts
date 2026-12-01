/** Contatos exibidos no rodapé e no guia. */
export const CONTACT_EMAIL = 'arthurcalorio@gmail.com'
export const CONTACT_PHONE = { label: '+55 61 99878-0905', href: 'tel:+5561998780905' }

export const mailto = (subject?: string) => `mailto:${CONTACT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`
