import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { leerOxs } from './oxs/leerOxs'
import type { Patron } from './oxs/tipos'
import { VistaPatron, type ControlVista, type Herramienta } from './componentes/VistaPatron'
import { db, huella, type Labor } from './datos/db'
import { Leyenda } from './componentes/Leyenda'
import { Sesion } from './componentes/Sesion'
import { borrarDeNube, mezclar, useSincro } from './datos/useSincro'
import { auth } from './datos/firebase'
import { Herramientas } from './componentes/Herramientas'
import { Icono } from './componentes/Icono' // NUEVO
import { colorTexto } from './oxs/simbolos'

// qué consideramos una pantalla pequeña (la misma condición que en index.css)
const PANTALLA_PEQUENA = '(max-width: 700px), (max-height: 500px)'

const MAX_HISTORIAL = 50 // cuántos pasos se pueden deshacer

function App() {
  // useState guarda datos que, al cambiar, vuelven a dibujar la pantalla
  const [patron, setPatron] = useState<Patron | null>(null)
  const [hechas, setHechas] = useState<Uint8Array>(new Uint8Array(0))
  // el progreso tal como quedó en la última sincronización
  const [base, setBase] = useState<Uint8Array>(new Uint8Array(0))
  const [error, setError] = useState('')
  const [laborId, setLaborId] = useState<string | null>(null) // labor abierta
  const [labores, setLabores] = useState<Labor[]>([]) // labores guardadas
  const [hiloActivo, setHiloActivo] = useState<number | null>(null) // hilo resaltado
  // historial para deshacer: copias del progreso de antes de cada cambio
  const [historial, setHistorial] = useState<Uint8Array[]>([])
  // el "mando a distancia" de la vista del patrón (zoom y encajar)
  const control = useRef<ControlVista>(null)
  const [mostrarPespunte, setMostrarPespunte] = useState(true)
  // null = ninguna herramienta, un dedo desplaza el patrón
  const [herramienta, setHerramienta] = useState<Herramienta | null>(null)
  const [mostrarMiniatura, setMostrarMiniatura] = useState(true)
  const [borrar, setBorrar] = useState(false) // la herramienta desmarca
  // ¿se ve la columna lateral? En pantallas pequeñas empieza oculta
  const [lateralVisible, setLateralVisible] = useState(() => !window.matchMedia(PANTALLA_PEQUENA).matches)

  // Sincroniza la labor abierta. Cuando llegan marcas del otro dispositivo
  // se añaden al progreso y también al historial, para que Deshacer no las borre.
  const estadoSincro = useSincro(laborId, hechas, base, (enviado, mezcla) => {
    setHechas((h) => mezclar(h, enviado, mezcla))
    setBase(mezcla) // en el mismo paso que hechas
    setHistorial((lista) => lista.map((h) => mezclar(h, enviado, mezcla)))
  }, recargarLista) // si cambia el nombre, se vuelve a leer la lista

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

  // guarda ya el progreso de la labor abierta (sin esperar los 300 ms)
  async function guardarAhora() {
    if (laborId) await db.labores.update(laborId, { hechas, base, actualizado: Date.now() })
  }

  // los botones de herramientas los usan la columna y la barra compacta
  function cambiarHerramienta(nueva: Herramienta | null, nuevoBorrar: boolean) {
    setHerramienta(nueva)
    setBorrar(nuevoBorrar)
  }

  // abre una labor que ya está guardada en este dispositivo
  async function abrirLabor(id: string) {
    try {
      await guardarAhora() // por si veníamos de otra labor
      const guardada = await db.labores.get(id)
      if (!guardada) return
      setPatron(leerOxs(guardada.oxs))
      setHechas(guardada.hechas)
      // si nunca se ha sincronizado, todo a 0: así se suman las marcas de los dos
      setBase(guardada.base ?? new Uint8Array(guardada.hechas.length))
      setLaborId(id)
      setHiloActivo(null) // al abrir otro patrón no hay hilo resaltado
      cambiarHerramienta(null, false) // se abre sin herramienta, para no marcar sin querer
      setHistorial([]) // el historial es de cada labor
      setError('')
      await recargarLista()
    } catch (err) {
      setError(String(err))
    }
  }

  // importa un archivo .oxs (si ya estaba, conserva su progreso) y lo abre
  async function importar(texto: string) {
    try {
      const nuevo = leerOxs(texto)
      const id = await huella(texto)
      if (!(await db.labores.get(id))) {
        await db.labores.put({
          id,
          titulo: nuevo.titulo,
          oxs: texto,
          hechas: new Uint8Array(nuevo.ancho * nuevo.alto),
          actualizado: Date.now(),
        })
      }
      await abrirLabor(id)
    } catch (err) {
      setError(String(err))
    }
  }

  // duplica una labor con su progreso. El id de la copia es la huella del
  // archivo + "-2", "-3"... Así, si haces la misma copia en el otro dispositivo,
  // las dos tienen el mismo id y se sincronizan.
  async function copiarLabor(l: Labor) {
    const original = l.id.split('-')[0]
    let n = 2
    while (await db.labores.get(`${original}-${n}`)) n++
    const titulo = l.titulo.replace(/ \(copia \d+\)$/, '') // sin el "(copia 1)" si ya era una copia
    await db.labores.put({
      id: `${original}-${n}`,
      titulo: `${titulo} (copia ${n - 1})`,
      oxs: l.oxs,
      hechas: l.hechas.slice(),
      actualizado: Date.now(),
    })
    await recargarLista()
  }

  // cambia el nombre de una labor
  async function renombrarLabor(l: Labor) {
    const titulo = window.prompt('Nombre de la labor:', l.titulo)?.trim()
    if (!titulo || titulo === l.titulo) return // cancelado, vacío o sin cambios
    // tituloBase recuerda el nombre anterior: así, al sincronizar, se sabe que lo has cambiado aquí
    await db.labores.update(l.id, { titulo, tituloBase: l.tituloBase ?? l.titulo })
    await recargarLista()
  }

  // borra una labor de este dispositivo y, si quieres, también de la nube
  async function borrarLabor(l: Labor) {
    if (!window.confirm(`¿Borrar "${l.titulo}" de este dispositivo?`)) return
    const tambienNube =
      auth.currentUser !== null &&
      window.confirm(
        '¿Borrar también las marcas guardadas en la nube?\n\n' +
          'Aceptar: se borran de la nube.\n' +
          'Cancelar: se conservan, y las recuperarás si vuelves a importar el patrón.',
      )
    if (l.id === laborId) {
      // era la última labor abierta: la soltamos para que no se vuelva a guardar
      setLaborId(null)
      setHechas(new Uint8Array(0))
      setBase(new Uint8Array(0))
    }
    await db.labores.delete(l.id)
    await recargarLista()
    if (tambienNube) borrarDeNube(l.id).catch((err) => setError(String(err)))
  }

  async function alElegirArchivo(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    if (archivo) await importar(await archivo.text())
  }

  // volver a la lista de labores
  async function volver() {
    await guardarAhora()
    await recargarLista()
    setPatron(null)
  }

  // Guardado con espera: se guarda cuando pasan 300 ms sin cambios
  useEffect(() => {
    if (!laborId) return
    const temporizador = setTimeout(async () => {
      await db.labores.update(laborId, { hechas, base, actualizado: Date.now() })
    }, 300)
    return () => clearTimeout(temporizador)
  }, [hechas, base, laborId])

  // Pone varias celdas a 1 (hechas) o a 0 (pendientes) de una vez
  function pintar(indices: number[], valor: number) {
    setHechas((anterior) => {
      if (indices.every((i) => anterior[i] === valor)) return anterior // nada cambia: no redibujar
      const copia = anterior.slice()
      for (const i of indices) copia[i] = valor
      return copia
    })
  }

  // apunta en el historial cómo estaba el progreso antes de un cambio
  function anotarEnHistorial(copiaAntes: Uint8Array) {
    setHistorial((h) => [...h.slice(-(MAX_HISTORIAL - 1)), copiaAntes])
  }

  // vuelve al estado anterior al último cambio
  function deshacer() {
    const anterior = historial.at(-1)
    if (!anterior) return
    setHistorial((h) => h.slice(0, -1))
    setHechas(anterior)
  }

  // Borra todo el progreso de la labor abierta, tras pedir confirmación
  function borrarTodo() {
    if (!patron) return
    const titulo = labores.find((l) => l.id === laborId)?.titulo ?? patron.titulo // distingue las copias
    const seguro = window.confirm(
      `¿Seguro que quieres borrar todo lo marcado en "${titulo}"? ` +
        'Podrás recuperarlo con Deshacer mientras no cierres la labor.',
    )
    if (!seguro) return
    anotarEnHistorial(hechas) // así "borrar todo" también se puede deshacer
    setHechas(new Uint8Array(patron.ancho * patron.alto))
  }

  // ---------- pantalla de inicio (ninguna labor abierta) ----------
  if (!patron) {
    return (
      <main className="inicio">
        <h1>Punto de cruz</h1>
        <Sesion />
        <h3>Mis labores</h3>
        {labores.length === 0 && <p>Todavía no hay ninguna. Importa un archivo .oxs.</p>}
        <ul className="labores">
          {labores.map((l) => (
            <li key={l.id}>
              <button className="abrir" onClick={() => abrirLabor(l.id)}>
                {l.titulo}
                <br />
                <span className="dato">{l.hechas.reduce((s, h) => s + h, 0)} puntadas hechas</span>
              </button>
             
              <button onClick={() => renombrarLabor(l)}>Renombrar</button>
              <button onClick={() => copiarLabor(l)}>Copiar</button>
              <button onClick={() => borrarLabor(l)}>Borrar</button>
            </li>
          ))}
        </ul>
        <p>
          Importar patrón: <input type="file" accept=".oxs" onChange={alElegirArchivo} />
        </p>
        {error && <p style={{ color: 'red' }}>{error}</p>}
      </main>
    )
  }

  // ---------- pantalla de la labor: barra lateral + patrón ----------
  // cuentan las celdas con puntada completa o parcial
  const total = patron.celdas.filter((c, i) => c > 0 || patron.parcialEn[i] > 0).length
  const hechasTotal = hechas.reduce((suma, h) => suma + h, 0)
  const porcentaje = (100 * hechasTotal) / total
  // el título guardado, que en las copias lleva "(copia 1)"
  const titulo = labores.find((l) => l.id === laborId)?.titulo ?? patron.titulo
  const hiloElegido = hiloActivo === null ? null : patron.hilos[hiloActivo - 1]
  // Tamaño en cm: puntadas / ct * 2,54 cm/pulgada
  const cm = (puntadas: number) => ((puntadas / patron.telaCt) * 2.54).toLocaleString('es-ES', {maximumFractionDigits: 1})

  return (
    <main className={lateralVisible ? 'labor' : 'labor sin-lateral'}>
      {/* la columna solo se dibuja si está visible */}
      {lateralVisible && (
        <aside className="lateral">
          <div className="cabecera">
            <button onClick={volver}>← Mis labores</button>
            <button onClick={() => setLateralVisible(false)}>« Ocultar</button>
          </div>

          {/* Nombre del patrón */}
          <div>
            <h2>{titulo}</h2>
            <span className="dato">
              {patron.ancho} × {patron.alto} ({cm(patron.ancho)} × {cm(patron.alto)} cm) · {patron.telaCt}ct · {patron.hilos.length} hilos
            </span>
          </div>

          {/* Hilos */}
          <Leyenda patron={patron} hechas={hechas} hiloActivo={hiloActivo} alElegir={setHiloActivo} />

          {/* Progreso */}
          <div>
            <div>
              {hechasTotal} de {total} puntadas · <strong>{porcentaje.toFixed(1)} %</strong>
            </div>
            <div className="barra-progreso">
              <div style={{ width: `${porcentaje}%` }} />
            </div>
            <span className="dato">{estadoSincro}</span>
          </div>

          {/* Selector de herramienta */}
          <div className="herramientas">
            <Herramientas herramienta={herramienta} borrar={borrar} alCambiar={cambiarHerramienta} />
          </div>

          {/* Accesos rápidos */}
          <div className="botones">
            <button onClick={deshacer} disabled={historial.length === 0}>
              <Icono nombre="deshacer" /> Deshacer {/* NUEVO */}
            </button>
            <button onClick={borrarTodo} style={{ gridColumn: 'span 2' }}>
              Borrar todo
            </button>
            <button onClick={() => control.current?.alejar()}>−</button>
            <button onClick={() => control.current?.acercar()}>+</button>
            <button onClick={() => control.current?.encajar()}>Encajar</button>
            <button onClick={() => setMostrarPespunte(!mostrarPespunte)} style={{ gridColumn: 'span 3' }}>
              {mostrarPespunte ? 'Ocultar pespunte' : 'Mostrar pespunte'}
            </button>
           
            <button onClick={() => setMostrarMiniatura(!mostrarMiniatura)} style={{ gridColumn: 'span 3' }}>
              {mostrarMiniatura ? 'Ocultar miniatura' : 'Mostrar miniatura'}
            </button>
          </div>
        </aside>
      )}

      <section className="patron">
        {/* barra compacta; index.css la enseña en pantallas pequeñas o con la columna oculta */}
        <div className="barra">
          <button title="Mostrar la columna" onClick={() => setLateralVisible(true)}>
            <Icono nombre="menu" /> {/* NUEVO */}
          </button>
          <Herramientas compacta herramienta={herramienta} borrar={borrar} alCambiar={cambiarHerramienta} />
          <button title="Deshacer" onClick={deshacer} disabled={historial.length === 0}>
            <Icono nombre="deshacer" /> {/* NUEVO */}
          </button>
          <button title="Encajar" onClick={() => control.current?.encajar()}>
            <Icono nombre="encajar" /> {/* NUEVO */}
          </button>
          {/* El hilo seleccionado, para no olvidarlo con la lista oculta. Tocarlo lo suelta */}
          {hiloElegido && (
            <button
              title="Dejar de resaltar este hilo"
              style={{ background: hiloElegido.color, color: colorTexto(hiloElegido.color) }}
              onClick={() => setHiloActivo(null)}
            >
              {hiloElegido.simbolo} {hiloElegido.codigo}
            </button>
          )}
        </div>
        <div className="lienzo">
          <VistaPatron
            patron={patron}
            hechas={hechas}
            alPintar={pintar}
            alRestaurar={setHechas}
            hiloActivo={hiloActivo}
            alTerminarTrazo={anotarEnHistorial}
            control={control}
            mostrarPespunte={mostrarPespunte}
            herramienta={herramienta}
            borrar={borrar}
            mostrarMiniatura={mostrarMiniatura}
          />
        </div>
      </section>
    </main>
  )
}

export default App
