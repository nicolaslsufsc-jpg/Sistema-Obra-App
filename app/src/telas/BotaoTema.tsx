import { useState } from 'preact/hooks'
import { definirTema, lerTema } from './tema'

/** Botão do menu: no claro (padrão) oferece o "Tema escuro"; no escuro, volta ao claro. */
export function BotaoTema() {
  const [tema, setTema] = useState(lerTema)
  const trocar = () => {
    const novo = tema === 'claro' ? 'escuro' : 'claro'
    definirTema(novo)
    setTema(novo)
  }
  // No topo só cabe o ícone (20/11/2026): o nome completo fica no aria-label e na dica.
  const nome = tema === 'claro' ? 'Tema escuro' : 'Tema claro'
  return (
    <button type="button" class="botao-tema" data-testid="botao-tema" aria-pressed={tema === 'escuro'} aria-label={nome} title={nome} onClick={trocar}>
      {tema === 'claro' ? <IconeLua /> : <IconeSol />}
    </button>
  )
}

// Ícones desenhados (os símbolos de texto ☀/☾ mudam de cara em cada aparelho)
function IconeSol() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="12" cy="12" r="4.5" fill="currentColor" />
      <path d="M12 1.5v2.5M12 20v2.5M1.5 12h2.5M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8" />
    </svg>
  )
}
// Lua em contorno, do PDF da marca VIGA (28/11/2026)
function IconeLua() {
  return (
    <svg viewBox="0 0 32.5 32" width="24" height="24" aria-hidden="true" fill="currentColor" fill-rule="evenodd">
      <path d="M28.98 21.70C27.57 22.29 26.35 22.71 25.05 22.92C16.48 24.34 8.76 17.68 8.92 9.00C8.95 7.11 9.36 5.29 10.17 3.39C6.46 5.28 3.89 8.86 3.10 12.64C2.15 17.12 3.40 21.52 6.33 24.79C11.18 30.18 19.33 30.90 25.04 26.45C26.65 25.20 28.02 23.62 28.98 21.70M32.00 18.63L32.00 19.29C31.95 19.33 31.91 19.39 31.88 19.49C30.21 26.17 24.46 30.94 17.60 31.46L15.54 31.47C7.62 30.99 1.27 24.73 0.65 16.84C0.30 12.45 1.87 7.97 4.94 4.74C7.01 2.56 9.64 0.96 12.55 0.23C13.01 0.11 13.45 0.49 13.60 0.79C13.80 1.20 13.72 1.62 13.44 1.96C12.32 3.32 11.60 4.89 11.22 6.62C10.35 10.49 11.47 14.52 14.19 17.37C16.86 20.17 20.79 21.50 24.67 20.86C26.77 20.51 28.68 19.57 30.32 18.23C30.61 17.99 30.97 17.94 31.32 18.03C31.61 18.10 31.82 18.34 32.00 18.63Z" />
    </svg>
  )
}
