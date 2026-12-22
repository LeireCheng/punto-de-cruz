import type { Patron } from './tipos'

// Convierte '#rrggbb' en sus tres componentes [rojo, verde, azul]
function rgb(color: string): [number, number, number] {
  const n = parseInt(color.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// Pinta el patrón en un canvas a 1 píxel por puntada. Si se pasa "hechas",
// lo ya hecho se ve aclarado, igual que en la vista grande.
export function pintarPatron(canvas: HTMLCanvasElement, patron: Patron, hechas?: Uint8Array) {
  const { ancho, alto } = patron
  canvas.width = ancho
  canvas.height = alto
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const imagen = ctx.createImageData(ancho, alto)
  const tela = rgb(patron.colorTela)
  const colores = patron.hilos.map((h) => rgb(h.color))
  for (let i = 0; i < ancho * alto; i++) {
    const hilo = patron.celdas[i] || patron.parcialEn[i]
    const color = hilo === 0 ? tela : colores[hilo - 1]
    for (let k = 0; k < 3; k++) {
      imagen.data[4 * i + k] = hechas?.[i] ? color[k] * 0.35 + 255 * 0.65 : color[k]
    }
    imagen.data[4 * i + 3] = 255 // opaco
  }
  ctx.putImageData(imagen, 0, 0)
}

// Cuántas celdas hay que bordar (con puntada completa o parcial)
export function contarPuntadas(patron: Patron): number {
  return patron.celdas.filter((c, i) => c > 0 || patron.parcialEn[i] > 0).length
}

// Lo que necesita la pantalla de inicio. Se calcula una vez y se guarda con la
// labor, para no tener que leer todos los .oxs cada vez que se abre la app.
export function crearResumen(patron: Patron): { imagen: string; total: number } {
  const canvas = document.createElement('canvas')
  pintarPatron(canvas, patron)
  return { imagen: canvas.toDataURL(), total: contarPuntadas(patron) } // imagen PNG en forma de texto
}
