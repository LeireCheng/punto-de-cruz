import { useEffect, useState, type ChangeEvent } from 'react'
import { leerOxs } from './oxs/leerOxs'
import type { Patron } from './oxs/tipos'
import { VistaPatron } from './componentes/VistaPatron'
import { db, huella, type Labor } from './datos/db'
import { Leyenda } from './componentes/Leyenda'

function App() {
  // useState guarda datos que, al cambiar, vuelven a dibujar la pantalla
  const [patron, setPatron] = useState<Patron | null>(null)
  const [hechas, setHechas] = useState<Uint8Array>(new Uint8Array(0))
  const [error, setError] = useState('')
  const [laborId, setLaborId] = useState<string | null>(null) // labor abierta
  const [labores, setLabores] = useState<Labor[]>([]) // labores guardadas
  const [hiloActivo, setHiloActivo] = useState<number | null>(null) // hilo resaltado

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
      setHiloActivo(null) // al abrir otro patrón no hay hilo resaltado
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

  // NUEVO: guardado con espera. Al arrastrar el dedo, hechas cambia muchas veces por segundo;
  // en vez de escribir en la base de datos cada vez, esperamos a que pasen 300 ms sin cambios.
  // Si llega otro cambio antes, la función de limpieza (return) cancela el temporizador anterior.
  useEffect(() => {
    if (!laborId) return
    const temporizador = setTimeout(async () => {
      await db.labores.update(laborId, { hechas, actualizado: Date.now() })
      await recargarLista() // así "Mis labores" muestra el número de puntadas actualizado
    }, 300)
    return () => clearTimeout(temporizador)
  }, [hechas, laborId])

  // NUEVO: pone varias celdas a 1 (hechas) o a 0 (pendientes) de una vez
  function pintar(indices: number[], valor: number) {
    setHechas((anterior) => {
      if (indices.every((i) => anterior[i] === valor)) return anterior // nada cambia: no redibujar
      const copia = anterior.slice()
      for (const i of indices) copia[i] = valor
      return copia
    })
  }

  // NUEVO: borra todo el progreso de la labor abierta, tras pedir confirmación
  function borrarTodo() {
    if (!patron) return
    const seguro = window.confirm(
      `¿Seguro que quieres borrar todo lo marcado en "${patron.titulo}"? No se puede deshacer.`,
    )
    if (seguro) setHechas(new Uint8Array(patron.ancho * patron.alto))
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
          {/* NUEVO */}
          <p>
            <button onClick={borrarTodo}>Borrar todo lo marcado</button>
          </p>
                    <VistaPatron
            patron={patron}
            hechas={hechas}
            alPintar={pintar}
            alRestaurar={setHechas}
            hiloActivo={hiloActivo}
          />
          {/* la leyenda sustituye a la lista sencilla de hilos */}
          <Leyenda patron={patron} hechas={hechas} hiloActivo={hiloActivo} alElegir={setHiloActivo} />
        </>
      )}
    </main>
  )
}

export default App
