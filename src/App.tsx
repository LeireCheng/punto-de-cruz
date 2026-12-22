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
import { Icono } from './componentes/Icono'
import { TarjetaLabor } from './componentes/TarjetaLabor' // NUEVO
import { MenuLabor } from './componentes/MenuLabor' // NUEVO
import { contarPuntadas, crearResumen } from './oxs/resumen' // NUEVO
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
  const [laborMenu, setLaborMenu] = useState<Labor | null>(null) // NUEVO: labor con el menú abierto
  const selector = useRef<HTMLInputElement>(null) // NUEVO: el selector de archivos, que está oculto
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

  // NUEVO: crea la miniatura de las labores que se importaron antes de que existiera
  async function completarMiniaturas() {
    const pendientes = await db.labores.filter((l) => !l.imagen).toArray()
    for (const l of pendientes) {
      try {
        await db.labores.update(l.id, crearResumen(leerOxs(l.oxs)))
      } catch (err) {
        setError(String(err))
      }
    }
    if (pendientes.length > 0) await recargarLista()
  }

  // al arrancar la app (una sola vez, por eso la lista [] vacía al final)
  useEffect(() => {
    recargarLista()
    completarMiniaturas() // NUEVO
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
          ...crearResumen(nuevo), // NUEVO: añade imagen y total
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
      imagen: l.imagen, // NUEVO
      total: l.total, // NUEVO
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
    if (!archivo) return
    const texto = await archivo.text()
    e.target.value = '' // NUEVO: para poder elegir el mismo archivo otra vez
    await importar(texto)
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
        {/* NUEVO: cuadrícula de miniaturas. La primera casilla es el botón + */}
        <div className="labores">
          <button className="tarjeta" title="Añadir patrón" onClick={() => selector.current?.click()}>
            <span className="marco anadir">
              <Icono nombre="mas" />
            </span>
            Añadir patrón
          </button>
          {labores.map((l) => (
            <TarjetaLabor
              key={l.id}
              labor={l}
              alAbrir={() => abrirLabor(l.id)}
              alMantener={() => setLaborMenu(l)}
            />
          ))}
        </div>
        {/* El selector de archivos de siempre, oculto: lo abre el botón + */}
        <input ref={selector} type="file" accept=".oxs" onChange={alElegirArchivo} hidden />
        {labores.length > 0 && (
          <p className="dato">Mantén pulsada una labor (o botón derecho en el PC) para renombrarla, copiarla o borrarla.</p>
        )}
        {laborMenu && (
          <MenuLabor
            titulo={laborMenu.titulo}
            alRenombrar={() => renombrarLabor(laborMenu)}
            alCopiar={() => copiarLabor(laborMenu)}
            alBorrar={() => borrarLabor(laborMenu)}
            alCerrar={() => setLaborMenu(null)}
          />
        )}
        {error && <p style={{ color: 'red' }}>{error}</p>}
      </main>
    )
  }

  // ---------- pantalla de la labor: barra lateral + patrón ----------
  const total = contarPuntadas(patron) // NUEVO: la misma cuenta que en la pantalla de inicio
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
              <Icono nombre="deshacer" /> Deshacer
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
            <Icono nombre="menu" />
          </button>
          <Herramientas compacta herramienta={herramienta} borrar={borrar} alCambiar={cambiarHerramienta} />
          <button title="Deshacer" onClick={deshacer} disabled={historial.length === 0}>
            <Icono nombre="deshacer" />
          </button>
          <button title="Encajar" onClick={() => control.current?.encajar()}>
            <Icono nombre="encajar" />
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
