import { announceUnavailable, UNAVAILABLE } from './styles'

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px] shrink-0 text-accent" fill="currentColor" aria-hidden>
      <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" />
    </svg>
  )
}

function FacebookGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-accent" fill="currentColor" aria-hidden>
      <path d="M13.5 22v-8.5h2.6l.4-3.1h-3V8.5c0-.9.3-1.5 1.6-1.5h1.6V4.2c-.3 0-1.3-.2-2.4-.2-2.3 0-3.8 1.4-3.8 3.9v2.5H8v3.1h2.5V22z" />
    </svg>
  )
}

const PROVIDERS = [
  { name: 'Google', Glyph: GoogleGlyph },
  { name: 'Facebook', Glyph: FacebookGlyph },
] as const

/** Divisor "Ou continue com" + botões sociais. Login social está fora do escopo: os botões só avisam. */
export function SocialLogin() {
  return (
    <div className="mt-8 lg:mt-7">
      <div className="flex items-center gap-3 lg:-mx-20">
        <span className="h-px flex-1 bg-line" aria-hidden />
        <p className="text-[13px]">Ou continue com</p>
        <span className="h-px flex-1 bg-line" aria-hidden />
      </div>
      <div className="mt-3 space-y-3">
        {PROVIDERS.map(({ name, Glyph }) => (
          <button
            key={name}
            type="button"
            aria-disabled="true"
            title={UNAVAILABLE}
            onClick={announceUnavailable}
            className="flex h-11 w-full cursor-not-allowed items-center justify-center gap-3 rounded-[var(--radius-md)] border border-border text-[13px] font-bold text-muted transition-colors hover:bg-surface-2/40 lg:h-10"
          >
            <Glyph />
            Continuar com {name}
          </button>
        ))}
      </div>
    </div>
  )
}

/** "Esqueceu a senha?": recuperação de senha não existe nesta versão. */
export function ForgotPassword() {
  return (
    <div className="flex justify-end">
      <button
        type="button"
        aria-disabled="true"
        title={UNAVAILABLE}
        onClick={announceUnavailable}
        className="inline-flex min-h-11 cursor-not-allowed items-center rounded-[var(--radius-sm)] text-sm text-accent underline-offset-4 hover:underline lg:min-h-0 lg:text-[13px]"
      >
        Esqueceu a senha?
      </button>
    </div>
  )
}
