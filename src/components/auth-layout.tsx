/** Layout das telas de login/cadastro: arte à esquerda, formulário à direita (empilha no mobile). */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="grid lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:block" aria-hidden>
        <img src="/assets/nfts/nft-012-1.svg" alt="" width={400} height={400} className="absolute inset-0 size-full object-cover" />
      </div>
      <div className="flex items-center px-5 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-md">
          <h1 className="text-4xl font-semibold sm:text-5xl">{title}</h1>
          <p className="mb-8 mt-3 text-lg text-[#d4d4d4]">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  )
}
