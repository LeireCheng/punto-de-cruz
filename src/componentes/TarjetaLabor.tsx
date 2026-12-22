import { useRef, type PointerEvent } from 'react'
import type { Labor } from '../datos/db'

const TIEMPO_PULSACION = 500 // ms que hay que mantener pulsado para abrir el menú
const TOLERANCIA = 10 // píxeles que puede moverse el dedo sin que se anule

interface Props {
  labor: Labor
  alAbrir: () => void
  alMantener: () => void // pulsación larga (o botón derecho del ratón)
}

// Una labor en la pantalla de inicio: miniatura, nombre y porcentaje
export function TarjetaLabor({ labor, alAbrir, alMantener }: Props) {
  const temporizador = useRef<number | undefined>(undefined)
  const inicio = useRef({ x: 0, y: 0 })
  const fueLarga = useRef(false) // para que, al soltar, no se abra además la labor

  const hechas = labor.hechas.reduce((s, h) => s + h, 0)
  const porcentaje = labor.total ? (100 * hechas) / labor.total : 0

  function apoyar(e: PointerEvent) {
    fueLarga.current = false
    if (e.button !== 0) return // el botón derecho lo atiende onContextMenu
    inicio.current = { x: e.clientX, y: e.clientY }
    clearTimeout(temporizador.current)
    temporizador.current = window.setTimeout(mantener, TIEMPO_PULSACION)
  }

  // Si el dedo se mueve es que se está desplazando la página: no es una pulsación larga
  function mover(e: PointerEvent) {
    if (Math.hypot(e.clientX - inicio.current.x, e.clientY - inicio.current.y) > TOLERANCIA) anular()
  }

  function anular() {
    clearTimeout(temporizador.current)
  }

  function mantener() {
    anular()
    fueLarga.current = true
    alMantener()
  }

  return (
    <button
      className="tarjeta"
      onClick={() => {
        if (!fueLarga.current) alAbrir()
        fueLarga.current = false
      }}
      onPointerDown={apoyar}
      onPointerMove={mover}
      onPointerUp={anular}
      onPointerLeave={anular}
      onPointerCancel={anular}
      // Tras una pulsación larga, que al levantar el dedo no se pulse lo que haya debajo
      onTouchEnd={(e) => {
        if (fueLarga.current && e.cancelable) e.preventDefault()
      }}
      // Botón derecho en el PC. En Android también salta al mantener pulsado
      onContextMenu={(e) => {
        e.preventDefault() // que no salga el menú del navegador
        if (!fueLarga.current) mantener()
      }}
    >
      <span className="marco">
        {labor.imagen && <img src={labor.imagen} alt="" draggable={false} />}
      </span>
      <strong>{labor.titulo}</strong>
      <span className="dato">{porcentaje.toFixed(1)} %</span>
    </button>
  )
}
