import { useEffect, useRef } from "react";
import type { Patron } from "../oxs/tipos";

const LADO = 10 // tamaño de cada puntada en píxeles
const MAX_PIXELES = 16_000_000 // límite aproximado de Safari para un canvas

// Dibuja una línea recta de la cuadrícula
function linea(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

export function VistaPatron({ patron }: { patron: Patron }) {
  //useRef guarda una referencia al canvas real de la página
  const canvasRef = useRef<HTMLCanvasElement>(null)

  //useEffect se ejecuta después de dibujar la página, y cada vez que cambia el patrón
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const { ancho, alto, celdas, hilos, colorTela } = patron
    const anchoPx = ancho * LADO
    const altoPx = alto * LADO

    // En pantallas de alta densidad de píxeles (retina), usamos más píxeles reales para que se vea nítido, pero sin pasarnos del límite de Safari
    const densidad = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELES / (anchoPx * altoPx)))
    canvas.width = Math.floor(anchoPx * densidad)
    canvas.height = Math.floor(altoPx * densidad)
    canvas.style.width = `${anchoPx}px`
    canvas.style.height = `${altoPx}px`
    ctx.setTransform(densidad, 0, 0, densidad, 0, 0) // A partir de aquí dibujamos en píxeles de pantalla

    // 1. Fondo con el color de la tela
    ctx.fillStyle = colorTela
    ctx.fillRect(0, 0, anchoPx, altoPx)

    // 2. Una casilla de color por cada puntada
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const n = celdas[y * ancho + x]
        if (n === 0) continue // casilla vacía
        ctx.fillStyle = hilos[n - 1].color
        ctx.fillRect(x * LADO, y * LADO, LADO, LADO)
      }
    }

    // 3. Cuadrícula: líneas finas en cada celda y gruesas cada 10 celdas
    for (const gruesa of [false, true]) {
      ctx.strokeStyle = gruesa ? 'rgba(0,0,0,0.7)' : 'rgba(0,0,0,0.15)'
      ctx.lineWidth = gruesa ? 1.5 : 0.5
      for (let i = 0; i <= ancho; i++) {
        if ((i % 10 === 0) === gruesa) linea(ctx, i * LADO, 0, i * LADO, altoPx)
      }
      for (let j = 0; j <= alto; j++) {
        if ((j % 10 === 0) === gruesa) linea(ctx, 0, j * LADO, anchoPx, j * LADO)
      }
    }
  }, [patron])

  return <canvas ref={canvasRef} />
}