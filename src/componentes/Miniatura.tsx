import { useEffect, useRef, type PointerEvent } from 'react'
import type { Patron } from '../oxs/tipos'

interface Props {
  patron: Patron
  hechas: Uint8Array
  // Zona que se ve en la vista grande, en puntadas (puede salirse del patrón)
  zona: { x0: number; y0: number; x1: number; y1: number }
  tamanoMax: number // lado máximo de la miniatura, en píxeles
  separacion: number // distancia a la esquina, para no tapar las reglas
  alIrA: (x: number, y: number) => void // centra la vista grande en esa puntada
}

// Convierte '#rrggbb' en sus tres componentes [rojo, verde, azul]
function rgb(color: string): [number, number, number] {
  const n = parseInt(color.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function Miniatura({ patron, hechas, zona, tamanoMax, separacion, alIrA }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { ancho, alto } = patron
  const escala = tamanoMax / Math.max(ancho, alto)

  // Dibuja el patrón a 1 píxel por puntada; el navegador lo estira con CSS.
  // Solo se repite al marcar algo: al desplazarse únicamente se mueve el rectángulo
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    const imagen = ctx.createImageData(ancho, alto)
    const tela = rgb(patron.colorTela)
    const colores = patron.hilos.map((h) => rgb(h.color))
    for (let i = 0; i < ancho * alto; i++) {
      const hilo = patron.celdas[i] || patron.parcialEn[i]
      const color = hilo === 0 ? tela : colores[hilo - 1]
      for (let k = 0; k < 3; k++) {
        // Lo ya hecho se ve aclarado, igual que en la vista grande
        imagen.data[4 * i + k] = hechas[i] ? color[k] * 0.35 + 255 * 0.65 : color[k]
      }
      imagen.data[4 * i + 3] = 255 // opaco
    }
    ctx.putImageData(imagen, 0, 0)
  }, [patron, hechas, ancho, alto])

  // Tocar o arrastrar: llevar la vista grande a ese punto
  function ir(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const dentro = (v: number) => Math.min(1, Math.max(0, v)) // no salirse del patrón
    alIrA(
      dentro((e.clientX - rect.left) / rect.width) * ancho,
      dentro((e.clientY - rect.top) / rect.height) * alto,
    )
  }

  // El rectángulo, recortado al patrón y en % del tamaño de la miniatura
  const izquierda = Math.min(ancho, Math.max(0, zona.x0))
  const arriba = Math.min(alto, Math.max(0, zona.y0))
  const derecha = Math.min(ancho, Math.max(0, zona.x1))
  const abajo = Math.min(alto, Math.max(0, zona.y1))

  return (
    <div
      className="miniatura"
      style={{ width: ancho * escala, height: alto * escala, right: separacion, bottom: separacion }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId) // seguir el dedo aunque se salga
        ir(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) ir(e) // solo si está pulsado
      }}
    >
      <canvas ref={canvasRef} width={ancho} height={alto} />
      <div
        className="visible"
        style={{
          left: `${(100 * izquierda) / ancho}%`,
          top: `${(100 * arriba) / alto}%`,
          width: `${(100 * (derecha - izquierda)) / ancho}%`,
          height: `${(100 * (abajo - arriba)) / alto}%`,
        }}
      />
    </div>
  )
}
