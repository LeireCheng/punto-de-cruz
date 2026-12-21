import { useRef, useState, type ChangeEvent } from 'react'
import { leerOxs } from './oxs/leerOxs'
import type { Patron } from './oxs/tipos'
import { VistaPatron } from './componentes/VistaPatron'

const LADO_MIN = 4 // zoom mínimo: celdas de 4 px
const LADO_MAX = 40 // zoom máximo: celdas de 40 px

function App() {
  // useState guarda datos que, al cambiar, vuelven a dibujar la pantalla
  const [patron, setPatron] = useState<Patron | null>(null)
  const [hechas, setHechas] = useState<Uint8Array>(new Uint8Array(0))
  const [error, setError] = useState('')
  const [lado, setLado] = useState(12) // NUEVO: tamaño de celda = nivel de zoom
  const cajaRef = useRef<HTMLDivElement>(null) // NUEVO: la caja con barras de desplazamiento

  async function alElegirArchivo(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    if (!archivo) return
    try {
      const nuevo = leerOxs(await archivo.text())
      setPatron(nuevo)
      setHechas(new Uint8Array(nuevo.ancho * nuevo.alto))
      setError('')
    } catch (err) {
      setError(String(err))
    }
  }

  // Marca o desmarca una celda
  function alternarCelda(indice: number) {
    if (!patron || patron.celdas[indice] === 0) return // la tela vacía no se marca
    setHechas((anterior) => {
      const copia = anterior.slice() // copia nueva: así React sabe que ha cambiado
      copia[indice] = anterior[indice] ? 0 : 1
      return copia
    })
  }

  // NUEVO: cambia el zoom manteniendo en el centro de la caja lo que estabas mirando
  function cambiarZoom(deseado: number) {
    const nuevoLado = Math.min(LADO_MAX, Math.max(LADO_MIN, deseado))
    const caja = cajaRef.current
    if (caja) {
      const factor = nuevoLado / lado
      // Punto que está ahora en el centro de la caja, en píxeles del patrón
      const centroX = caja.scrollLeft + caja.clientWidth / 2
      const centroY = caja.scrollTop + caja.clientHeight / 2
      // Esperamos a que React redibuje el canvas con el nuevo tamaño y recolocamos la vista
      requestAnimationFrame(() => {
        caja.scrollLeft = centroX * factor - caja.clientWidth / 2
        caja.scrollTop = centroY * factor - caja.clientHeight / 2
      })
    }
    setLado(nuevoLado)
  }

  const total = patron ? patron.celdas.filter((c) => c > 0).length : 0
  const hechasTotal = hechas.reduce((suma, h) => suma + h, 0)

  return (
    <main>
      <input type="file" accept=".oxs" onChange={alElegirArchivo} />
      {error && <p style={{ color: 'red' }}>{error}</p>}
      {patron && (
        <>
          <h2>{patron.titulo}</h2>
          <p>
            {patron.ancho} × {patron.alto} · {patron.telaCt}ct · {hechasTotal} de {total} puntadas (
            {((100 * hechasTotal) / total).toFixed(1)} %)
          </p>
          {/* NUEVO: controles de zoom */}
          <p>
            <button onClick={() => cambiarZoom(lado - 2)}>−</button>{' '}
            <input
              type="range"
              min={LADO_MIN}
              max={LADO_MAX}
              value={lado}
              onChange={(e) => cambiarZoom(Number(e.target.value))}
            />{' '}
            <button onClick={() => cambiarZoom(lado + 2)}>+</button> Zoom: {lado} px por puntada
          </p>
          <div ref={cajaRef} style={{ overflow: 'auto', maxHeight: '70vh', border: '1px solid #ccc' }}>
            <VistaPatron patron={patron} hechas={hechas} alTocar={alternarCelda} lado={lado} />
          </div>
          <ol>
            {patron.hilos.map((h) => (
              <li key={h.numero}>
                <span style={{ display: 'inline-block', width: 16, height: 16, background: h.color }} />{' '}
                {h.marca} {h.codigo} · {h.nombre} · {h.hebras} hebras
              </li>
            ))}
          </ol>
        </>
      )}
    </main>
  )
}

export default App
