import type { Patron } from '../oxs/tipos'
import { colorTexto } from '../oxs/simbolos'

interface Props {
  patron: Patron
  hechas: Uint8Array
  hiloActivo: number | null // número del hilo resaltado, o null si ninguno
  alElegir: (numero: number | null) => void
}

export function Leyenda({ patron, hechas, hiloActivo, alElegir }: Props) {
  // Contamos, para cada hilo, cuántas puntadas tiene y cuántas están hechas.
  // Los vectores tienen hueco para el índice 0 (la tela), que no usamos.
  const total = new Array(patron.hilos.length + 1).fill(0)
  const hechasPorHilo = new Array(patron.hilos.length + 1).fill(0)
  patron.celdas.forEach((n, i) => {
    total[n]++
    hechasPorHilo[n] += hechas[i]
  })

  return (
    <table style={{ borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th>Nº</th>
          <th>Símbolo</th>
          <th>Hilo</th>
          <th>Nombre</th>
          <th>Hechas</th>
        </tr>
      </thead>
      <tbody>
        {patron.hilos.map((h) => (
          <tr
            key={h.numero}
            // Tocar una fila resalta ese hilo; tocarla otra vez quita el resaltado
            onClick={() => alElegir(hiloActivo === h.numero ? null : h.numero)}
            style={{ cursor: 'pointer', background: hiloActivo === h.numero ? '#ffe08a' : undefined }}
          >
            <td>{h.numero}</td>
            <td>
              <span
                style={{
                  display: 'inline-block',
                  width: 24,
                  height: 24,
                  lineHeight: '24px',
                  textAlign: 'center',
                  background: h.color,
                  color: colorTexto(h.color),
                }}
              >
                {h.simbolo}
              </span>
            </td>
            <td>
              {h.marca} {h.codigo}
            </td>
            <td>{h.nombre}</td>
            <td>
              {total[h.numero] === 0
                ? 'solo pespunte'
                : `${hechasPorHilo[h.numero]} / ${total[h.numero]}`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
