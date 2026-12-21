import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { leerOxs } from './oxs/leerOxs'
import type { Patron } from './oxs/tipos'
import { VistaPatron } from './componentes/VistaPatron'
import { db, huella, type Labor } from './datos/db'
import { Leyenda } from './componentes/Leyenda' // NUEVO

const LADO_MIN = 4 // zoom mínimo: celdas de 4 px
const LADO_MAX = 40 // zoom máximo: celdas de 40 px

function App() {
  // useState guarda datos que, al cambiar, vuelven a dibujar la pantalla
  const [patron, setPatron] = useState<Patron | null>(null)
  const [hechas, setHechas] = useState<Uint8Array>(new Uint8Array(0))
  const [error, setError] = useState('')
  const [lado, setLado] = useState(12) // tamaño de celda = nivel de zoom
  const cajaRef = useRef<HTMLDivElement>(null) // la caja con barras de desplazamiento
  const [laborId, setLaborId] = useState<string | null>(null) // labor abierta
  const [labores, setLabores] = useState<Labor[]>([]) // labores guardadas
  const [hiloActivo, setHiloActivo] = useState<number | null>(null) // NUEVO: hilo resaltado

  // lee de la base de datos la lista de labores, la más reciente primero
  async function recargarLista() {
    setLabores(await db.labores.orderBy('actualizado').reverse().toArray())
  }

  // al arrancar la app (una sola vez, por eso la lista [] vacía al final)
  useEffect(() => {
    recargarLista()
    // Pide al navegador que no borre nuestros datos aunque falte espacio
    navigator.storage?.persist?.()
  }, [])

  // abre un patrón. Si ya estaba guardado, recupera su progreso.
  async function abrir(texto: string) {
    try {
      const nuevo = leerOxs(texto)
      const id = await huella(texto)
      const guardada = await db.labores.get(id)
      if (!guardada) {
        await db.labores.put({
          id,
          titulo: nuevo.titulo,
          oxs: texto,
          hechas: new Uint8Array(nuevo.ancho * nuevo.alto),
          actualizado: Date.now(),
        })
      }
      setPatron(nuevo)
      setHechas(guardada ? guardada.hechas : new Uint8Array(nuevo.ancho * nuevo.alto))
      setLaborId(id)
      setHiloActivo(null) // NUEVO: al abrir otro patrón no hay hilo resaltado
      setError('')
      await recargarLista()
    } catch (err) {
      setError(String(err))
    }
  }

  async function alElegirArchivo(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    if (archivo) await abrir(await archivo.text())
  }

  // cada vez que cambian las celdas hechas, se guardan
  useEffect(() => {
    if (!laborId) return
    db.labores.update(laborId, { hechas, actualizado: Date.now() })
  }, [hechas, laborId])

  // Marca o desmarca una celda
  function alternarCelda(indice: number) {
    if (!patron || patron.celdas[indice] === 0) return // la tela vacía no se marca
    setHechas((anterior) => {
      const copia = anterior.slice() // copia nueva: así React sabe que ha cambiado
      copia[indice] = anterior[indice] ? 0 : 1
      return copia
    })
  }

  // Cambia el zoom manteniendo en el centro de la caja lo que estabas mirando
  function cambiarZoom(deseado: number) {
    const nuevoLado = Math.min(LADO_MAX, Math.max(LADO_MIN, deseado))
    const caja = cajaRef.current
    if (caja) {
      const factor = nuevoLado / lado
      const centroX = caja.scrollLeft + caja.clientWidth / 2
      const centroY = caja.scrollTop + caja.clientHeight / 2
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
      {/* lista de labores guardadas en este dispositivo */}
      <h3>Mis labores</h3>
      {labores.length === 0 && <p>Todavía no hay ninguna. Importa un archivo .oxs.</p>}
      <ul>
        {labores.map((l) => (
          <li key={l.id}>
            <button onClick={() => abrir(l.oxs)}>{l.titulo}</button>{' '}
            {l.hechas.reduce((s, h) => s + h, 0)} puntadas hechas
          </li>
        ))}
      </ul>
      <p>
        Importar patrón: <input type="file" accept=".oxs" onChange={alElegirArchivo} />
      </p>
      {error && <p style={{ color: 'red' }}>{error}</p>}
      {patron && (
        <>
          <h2>{patron.titulo}</h2>
          <p>
            {patron.ancho} × {patron.alto} · {patron.telaCt}ct · {hechasTotal} de {total} puntadas (
            {((100 * hechasTotal) / total).toFixed(1)} %)
          </p>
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
            <VistaPatron patron={patron} hechas={hechas} alTocar={alternarCelda} lado={lado} hiloActivo={hiloActivo} />
          </div>
          {/* NUEVO: la leyenda sustituye a la lista sencilla de hilos */}
          <Leyenda patron={patron} hechas={hechas} hiloActivo={hiloActivo} alElegir={setHiloActivo} />
        </>
      )}
    </main>
  )
}

export default App
