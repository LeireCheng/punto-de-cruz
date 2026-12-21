// Símbolos que asigna la app a cada hilo, en orden: el hilo 1 lleva el primero, etc.
// Son caracteres que el iPad y Android muestran como texto, no como emoji de colores.
const FORMAS = '●■▲◆▼★✚✕○□△◇▽☆◐◑⬟⬢✦⊕⊗⊞≡Δ'
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const SIMBOLOS = Array.from(FORMAS + LETRAS) // Array.from separa bien cada carácter

export function simboloDe(numero: number): string {
  // .at() admite el índice calculado; % hace que, si hubiera más hilos que símbolos, se repitan
  return SIMBOLOS.at((numero - 1) % SIMBOLOS.length) ?? '?'
}

// Negro o blanco, lo que mejor se lea encima de un color de fondo "#RRGGBB"
export function colorTexto(fondo: string): string {
  const r = parseInt(fondo.slice(1, 3), 16)
  const g = parseInt(fondo.slice(3, 5), 16)
  const b = parseInt(fondo.slice(5, 7), 16)
  const luminosidad = 0.299 * r + 0.587 * g + 0.114 * b // fórmula clásica de luminancia
  return luminosidad > 150 ? '#000000' : '#FFFFFF'
}
