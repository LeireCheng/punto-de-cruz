import { useEffect, useRef, type MouseEvent } from 'react'
import type { Patron } from '../oxs/tipos'
import { colorTexto } from '../oxs/simbolos' // NUEVO

const MAX_PIXELES = 16_000_000 // límite aproximado de Safari para un canvas
const LADO_SIMBOLOS = 14 // NUEVO: a partir de este zoom se dibujan los símbolos

// Dibuja una línea recta
function linea(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

interface Props {
  patron: Patron
  hechas: Uint8Array // 1 = hecha, 0 = pendiente; mismo orden que patron.celdas
  alTocar: (indice: number) => void
  lado: number // tamaño de cada celda en píxeles (el zoom)
  hiloActivo: number | null // NUEVO: hilo resaltado (los demás se atenúan)
}

export function VistaPatron({ patron, hechas, alTocar, lado, hiloActivo }: Props) {
  // useRef guarda una referencia al canvas real de la página
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const { ancho, alto, celdas, hilos, colorTela } = patron
    const anchoPx = ancho * lado
    const altoPx = alto * lado

    // Ojo: con mucho zoom en un patrón grande, este límite hace que se vea algo borroso.
    // Se arreglará más adelante dibujando solo la parte visible.
    const densidad = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELES / (anchoPx * altoPx)))
    canvas.width = Math.floor(anchoPx * densidad)
    canvas.height = Math.floor(altoPx * densidad)
    canvas.style.width = `${anchoPx}px`
    canvas.style.height = `${altoPx}px`
    ctx.setTransform(densidad, 0, 0, densidad, 0, 0)

    // 1. Fondo con el color de la tela
    ctx.fillStyle = colorTela
    ctx.fillRect(0, 0, anchoPx, altoPx)

    // 2. Una casilla por puntada: color y, si hay zoom suficiente, su símbolo (NUEVO)
    ctx.font = `${Math.round(lado * 0.7)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const n = celdas[y * ancho + x]
        if (n === 0) continue // celda vacía: se ve la tela
        const hilo = hilos[n - 1]
        ctx.fillStyle = hilo.color
        ctx.fillRect(x * lado, y * lado, lado, lado)
        if (lado >= LADO_SIMBOLOS) {
          ctx.fillStyle = colorTexto(hilo.color)
          ctx.fillText(hilo.simbolo, x * lado + lado / 2, y * lado + lado / 2 + 1)
        }
      }
    }

    // 3. Las celdas hechas se aclaran y llevan una cruz encima
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)'
    ctx.lineWidth = 1
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        if (hechas[y * ancho + x] === 0) continue
        const px = x * lado
        const py = y * lado
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)'
        ctx.fillRect(px, py, lado, lado)
        linea(ctx, px + 2, py + 2, px + lado - 2, py + lado - 2)
        linea(ctx, px + lado - 2, py + 2, px + 2, py + lado - 2)
      }
    }

    // 4. NUEVO: si hay un hilo resaltado, cubrimos con un velo gris todo lo demás
    if (hiloActivo !== null) {
      ctx.fillStyle = 'rgba(128, 128, 128, 0.75)'
      for (let y = 0; y < alto; y++) {
        for (let x = 0; x < ancho; x++) {
          if (celdas[y * ancho + x] !== hiloActivo) ctx.fillRect(x * lado, y * lado, lado, lado)
        }
      }
    }

    // 5. Cuadrícula: líneas finas en cada celda y gruesas cada 10
    for (const gruesa of [false, true]) {
      ctx.strokeStyle = gruesa ? 'rgba(0, 0, 0, 0.7)' : 'rgba(0, 0, 0, 0.15)'
      ctx.lineWidth = gruesa ? 1.5 : 0.5
      for (let i = 0; i <= ancho; i++) {
        if ((i % 10 === 0) === gruesa) linea(ctx, i * lado, 0, i * lado, altoPx)
      }
      for (let j = 0; j <= alto; j++) {
        if ((j % 10 === 0) === gruesa) linea(ctx, 0, j * lado, anchoPx, j * lado)
      }
    }
  }, [patron, hechas, lado, hiloActivo]) // NUEVO: hiloActivo

  // Convierte la posición del toque (en píxeles) en la celda tocada
  function alHacerClic(e: MouseEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.floor((e.clientX - rect.left) / lado)
    const y = Math.floor((e.clientY - rect.top) / lado)
    if (x < 0 || y < 0 || x >= patron.ancho || y >= patron.alto) return
    alTocar(y * patron.ancho + x)
  }

  return <canvas ref={canvasRef} onClick={alHacerClic} />
}
