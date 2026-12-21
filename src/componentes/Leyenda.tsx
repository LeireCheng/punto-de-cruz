import type { Patron } from '../oxs/tipos'
import { colorTexto } from '../oxs/simbolos'

interface Props {
  patron: Patron
  hechas: Uint8Array
  hiloActivo: number | null // número del hilo resaltado, o null si ninguno
  alElegir: (numero: number | null) => void
}

// versión compacta para la barra lateral (una lista en vez de una tabla)
export function Leyenda({ patron, hechas, hiloActivo, alElegir }: Props) {
  // Contamos, para cada hilo, cuántas puntadas tiene y cuántas están hechas.
  // Los vectores tienen hueco para el índice 0 (la tela), que no usamos.
  const total = new Array(patron.hilos.length + 1).fill(0)
  const hechasPorHilo = new Array(patron.hilos.length + 1).fill(0)
  patron.celdas.forEach((completa, i) => {
    const n = completa || patron.parcialEn[i] // NUEVO: cuenta también las parciales
    total[n]++
    hechasPorHilo[n] += hechas[i]
  })

  return (
    <ul className="hilos">
      {patron.hilos.map((h) => (
        <li
          key={h.numero}
          className={hiloActivo === h.numero ? 'hilo activo' : 'hilo'}
          // Tocar un hilo lo resalta; tocarlo otra vez quita el resaltado
          onClick={() => alElegir(hiloActivo === h.numero ? null : h.numero)}
        >
          <span className="muestra" style={{ background: h.color, color: colorTexto(h.color) }}>
            {h.simbolo}
          </span>
          <span>
            <strong>
              {h.numero} · {h.marca} {h.codigo}
            </strong>
            <br />
            <span className="dato">{h.nombre}</span>
          </span>
          <span className="dato">
            {total[h.numero] === 0 ? 'pespunte' : `${hechasPorHilo[h.numero]}/${total[h.numero]}`}
          </span>
        </li>
      ))}
    </ul>
  )
}
