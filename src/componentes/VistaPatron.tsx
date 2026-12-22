import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from 'react'
import type { FormaParcial, Patron } from '../oxs/tipos'
import { colorTexto } from '../oxs/simbolos'
import { Miniatura } from './Miniatura' // NUEVO

// el zoom y el desplazamiento los gestiona ahora este componente
const LADO_MIN = 1 // zoom mínimo: 1 px por puntada (para ver patrones enormes enteros)
const LADO_MAX = 60 // zoom máximo
const LADO_SIMBOLOS = 14 // a partir de este zoom se dibujan los símbolos
const REGLA = 26 // grosor en píxeles de las reglas con la numeración
const LADO_REJILLA_FINA = 6 // por debajo, las líneas finas solo estorban

// qué parte del patrón se ve. x, y = posición (en píxeles del patrón ampliado)
// que queda en la esquina superior izquierda de la pantalla
interface Vista {
  lado: number
  x: number
  y: number
}

interface Punto {
  x: number
  y: number
}

// Dibuja una línea recta
function linea(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

// vértices (en fracciones de celda) del triángulo de cada tres cuartos
const TRIANGULOS: Partial<Record<FormaParcial, [number, number][]>> = {
  si: [[0, 0], [1, 0], [0, 1]],
  sd: [[0, 0], [1, 0], [1, 1]],
  ii: [[0, 0], [0, 1], [1, 1]],
  id: [[1, 0], [1, 1], [0, 1]],
}

// Amplía o reduce manteniendo quieto el punto (px, py) de la pantalla,
// que es el que está bajo los dedos o el ratón
function zoomEn(v: Vista, ladoDeseado: number, px: number, py: number): Vista {
  const lado = Math.min(LADO_MAX, Math.max(LADO_MIN, ladoDeseado))
  const f = lado / v.lado
  return { lado, x: (v.x + px) * f - px, y: (v.y + py) * f - py }
}

// Herramientas de marcado. 'puntada' = la de siempre (tocar o arrastrar);
// 'zona' = todo el trozo del mismo color; 'pincel2/3/4' = cuadrado de 2x2, 3x3 o 4x4;
// 'linea' = recta entre donde apoyas el dedo y donde lo levantas;
// 'rectangulo' = todo lo que queda entre esas dos esquinas
export type Herramienta = 'puntada' | 'zona' | 'pincel2' | 'pincel3' | 'pincel4' | 'linea' | 'rectangulo'

// el "mando a distancia" de la vista: funciones que App puede llamar desde sus botones
export interface ControlVista {
  acercar: () => void
  alejar: () => void
  encajar: () => void
}

interface Props {
  patron: Patron
  hechas: Uint8Array // 1 = hecha, 0 = pendiente; mismo orden que patron.celdas
  alPintar: (indices: number[], valor: number) => void // marca (1) o desmarca (0) varias celdas
  alRestaurar: (copia: Uint8Array) => void // deshace un trazo empezado por error
  hiloActivo: number | null // hilo resaltado (los demás se atenúan)
  alTerminarTrazo: (copiaAntes: Uint8Array) => void // para poder deshacer el trazo
  mostrarPespunte: boolean
  herramienta: Herramienta | null // null = ninguna, un dedo desplaza el patrón
  borrar: boolean // true = la herramienta desmarca
  mostrarMiniatura: boolean // NUEVO
  control?: Ref<ControlVista> // aquí dejamos el mando a distancia
}

export function VistaPatron({
  patron,
  hechas,
  alPintar,
  alRestaurar,
  hiloActivo,
  alTerminarTrazo,
  control,
  mostrarPespunte,
  herramienta,
  borrar,
  mostrarMiniatura,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [tamano, setTamano] = useState({ ancho: 0, alto: 0 }) // tamaño del canvas en pantalla
  const [vista, setVista] = useState<Vista>({ lado: 12, x: 0, y: 0 })
  // useRef guarda datos que NO necesitan redibujar la pantalla al cambiar
  const punteros = useRef(new Map<number, Punto>()) // dedos (o ratón) apoyados ahora mismo
  const moviendo = useRef(false) // true = el gesto actual desplaza el patrón en vez de marcar
  // el trazo que se está pintando
  const trazo = useRef<{
    ultima: Punto | null // última celda por la que ha pasado
    inicio: Punto | null // celda donde empezó
    copia: Uint8Array // progreso de antes de empezar, por si hay que deshacerlo
    cambiado: boolean // ¿ha cambiado alguna celda?
  } | null>(null)
  // línea o rectángulo a medio trazar. Solo se dibuja; se marca al levantar el dedo
  const [previa, setPrevia] = useState<{ a: Punto; b: Punto; celdas: Punto[] } | null>(null)
  const encuadrado = useRef<Patron | null>(null)

  // el canvas ocupa el ancho disponible; ResizeObserver nos avisa si cambia
  // (por ejemplo, al girar el iPad)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observador = new ResizeObserver(() =>
      setTamano({ ancho: canvas.clientWidth, alto: canvas.clientHeight }),
    )
    observador.observe(canvas)
    return () => observador.disconnect() // limpieza al quitar el componente
  }, [])

  // muestra el patrón entero y centrado
  function encajar() {
    if (tamano.ancho === 0) return
    // el hueco útil es el canvas menos las reglas
    const anchoUtil = tamano.ancho - 2 * REGLA // reglas a los dos lados
    const altoUtil = tamano.alto - 2 * REGLA
    const lado = Math.min(LADO_MAX, Math.max(LADO_MIN, Math.min(anchoUtil / patron.ancho, altoUtil / patron.alto)))
    setVista({
      lado,
      x: (patron.ancho * lado - anchoUtil) / 2 - REGLA,
      y: (patron.alto * lado - altoUtil) / 2 - REGLA,
    })
  }

  // al abrir un patrón distinto, encajarlo (en cuanto conocemos el tamaño del canvas)
  useEffect(() => {
    if (tamano.ancho === 0 || encuadrado.current === patron) return
    encuadrado.current = patron
    encajar()
  })

  // rueda del ratón = zoom (en el PC). Se añade "a mano" para poder usar
  // preventDefault y que la página no se desplace a la vez
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    function alRodar(e: WheelEvent) {
      e.preventDefault()
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
      setVista((v) => zoomEn(v, v.lado * factor, e.offsetX, e.offsetY))
    }
    canvas.addEventListener('wheel', alRodar, { passive: false })
    return () => canvas.removeEventListener('wheel', alRodar)
  }, [])

  // Dibujo: ahora solo la parte visible del patrón
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || tamano.ancho === 0) return

    // El canvas tiene siempre el tamaño de la pantalla (ya no el del patrón entero),
    // así que nunca supera el límite de Safari y se ve nítido con cualquier zoom
    const densidad = window.devicePixelRatio || 1
    const anchoReal = Math.floor(tamano.ancho * densidad)
    const altoReal = Math.floor(tamano.alto * densidad)
    if (canvas.width !== anchoReal) canvas.width = anchoReal
    if (canvas.height !== altoReal) canvas.height = altoReal
    ctx.setTransform(densidad, 0, 0, densidad, 0, 0)

    // Fondo fuera del patrón
    ctx.fillStyle = '#d9d9d9'
    ctx.fillRect(0, 0, tamano.ancho, tamano.alto)

    const { ancho, alto, celdas, hilos, colorTela } = patron
    const { lado } = vista
    ctx.translate(-vista.x, -vista.y) // a partir de aquí, coordenadas del patrón ampliado

    // Rango de celdas visibles (las demás no se dibujan)
    const x0 = Math.max(0, Math.floor(vista.x / lado))
    const y0 = Math.max(0, Math.floor(vista.y / lado))
    const x1 = Math.min(ancho, Math.ceil((vista.x + tamano.ancho) / lado))
    const y1 = Math.min(alto, Math.ceil((vista.y + tamano.alto) / lado))
    if (x0 >= x1 || y0 >= y1) return // el patrón está fuera de la pantalla

    // 1. Tela
    ctx.fillStyle = colorTela
    ctx.fillRect(x0 * lado, y0 * lado, (x1 - x0) * lado, (y1 - y0) * lado)

    // 2. Color y símbolo de cada puntada
    ctx.font = `${Math.round(lado * 0.7)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const n = celdas[y * ancho + x]
        if (n === 0) continue
        const hilo = hilos[n - 1]
        ctx.fillStyle = hilo.color
        ctx.fillRect(x * lado, y * lado, lado, lado)
        if (lado >= LADO_SIMBOLOS) {
          ctx.fillStyle = colorTexto(hilo.color)
          ctx.fillText(hilo.simbolo, x * lado + lado / 2, y * lado + lado / 2 + 1)
        }
      }
    }

    // 2b. medios puntos y tres cuartos (solo los visibles)
    for (const p of patron.parciales) {
      if (p.x < x0 || p.x >= x1 || p.y < y0 || p.y >= y1) continue
      const color = hilos[p.hilo - 1].color
      const px = p.x * lado
      const py = p.y * lado
      const triangulo = TRIANGULOS[p.forma]
      if (triangulo) {
        // Tres cuartos: un triángulo que ocupa media celda en su esquina
        ctx.fillStyle = color
        ctx.beginPath()
        triangulo.forEach(([fx, fy], k) => {
          if (k === 0) ctx.moveTo(px + fx * lado, py + fy * lado)
          else ctx.lineTo(px + fx * lado, py + fy * lado)
        })
        ctx.closePath()
        ctx.fill()
      } else {
        // Medio punto: una diagonal gruesa
        ctx.strokeStyle = color
        ctx.lineWidth = Math.max(1, lado * 0.3)
        if (p.forma === '/') linea(ctx, px, py + lado, px + lado, py)
        else linea(ctx, px, py, px + lado, py + lado)
      }
    }

    // 3. Celdas hechas: más claras y con una cruz (la cruz, solo si hay sitio)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)'
    ctx.lineWidth = 1
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (hechas[y * ancho + x] === 0) continue
        const px = x * lado
        const py = y * lado
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)'
        ctx.fillRect(px, py, lado, lado)
        if (lado >= 6) {
          linea(ctx, px + 2, py + 2, px + lado - 2, py + lado - 2)
          linea(ctx, px + lado - 2, py + 2, px + 2, py + lado - 2)
        }
      }
    }

    // 4. Velo gris sobre todo lo que no es el hilo resaltado
    if (hiloActivo !== null) {
      ctx.fillStyle = 'rgba(128, 128, 128, 0.75)'
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if ((celdas[y * ancho + x] || patron.parcialEn[y * ancho + x]) !== hiloActivo) ctx.fillRect(x * lado, y * lado, lado, lado)
        }
      }
    }

    // 5. Cuadrícula (solo la visible)
    for (const gruesa of [false, true]) {
      if (!gruesa && lado < LADO_REJILLA_FINA) continue
      ctx.strokeStyle = gruesa ? 'rgba(0, 0, 0, 0.7)' : 'rgba(0, 0, 0, 0.15)'
      ctx.lineWidth = gruesa ? 1.5 : 0.5
      for (let i = x0; i <= x1; i++) {
        if ((i % 10 === 0) === gruesa) linea(ctx, i * lado, y0 * lado, i * lado, y1 * lado)
      }
      for (let j = y0; j <= y1; j++) {
        if ((j % 10 === 0) === gruesa) linea(ctx, x0 * lado, j * lado, x1 * lado, j * lado)
      }
    }

    // 6. pespunte, por encima de todo
    if (mostrarPespunte) {
      ctx.lineCap = 'round'
      ctx.lineWidth = Math.max(1.5, lado * 0.18)
      for (const p of patron.pespuntes) {
        // Si hay un hilo resaltado, el resto del pespunte se ve muy tenue
        ctx.globalAlpha = hiloActivo === null || hiloActivo === p.hilo ? 1 : 0.2
        ctx.strokeStyle = hilos[p.hilo - 1].color
        linea(ctx, p.x1 * lado, p.y1 * lado, p.x2 * lado, p.y2 * lado)
      }
      ctx.globalAlpha = 1
      ctx.lineCap = 'butt'
    }

    // 6b. vista previa de la línea o el rectángulo (azul al marcar, roja al borrar)
    if (previa) {
      ctx.fillStyle = borrar ? 'rgba(192, 40, 60, 0.45)' : 'rgba(30, 110, 220, 0.5)'
      for (const c of previa.celdas) ctx.fillRect(c.x * lado, c.y * lado, lado, lado)
      if (herramienta === 'rectangulo') {
        ctx.strokeStyle = borrar ? '#c0283c' : '#14509b'
        ctx.lineWidth = 2
        ctx.strokeRect(
          Math.min(previa.a.x, previa.b.x) * lado,
          Math.min(previa.a.y, previa.b.y) * lado,
          (Math.abs(previa.a.x - previa.b.x) + 1) * lado,
          (Math.abs(previa.a.y - previa.b.y) + 1) * lado,
        )
      }
    }

    // 7. Reglas con la numeración de las puntadas en los cuatro lados. Se dibujan en coordenadas de pantalla para que se queden fijas en el borde.
    ctx.setTransform(densidad, 0, 0, densidad, 0, 0)
    const W = tamano.ancho
    const H = tamano.alto
    // Cada cuántas puntadas se numera: cada 10 (las líneas gruesas) si hay sitio para el número;
    // con poco zoom, cada 20, 50, 100... para que los números no se monten
    const paso = [10, 20, 50, 100, 200].find((p) => p * lado >= 28) ?? 500
    ctx.fillStyle = 'rgba(246, 239, 227, 0.92)' // fondo lino casi opaco
    ctx.fillRect(0, 0, W, REGLA) // arriba
    ctx.fillRect(0, H - REGLA, W, REGLA) // abajo
    ctx.fillRect(0, 0, REGLA, H) // izquierda
    ctx.fillRect(W - REGLA, 0, REGLA, H) // derecha
    ctx.fillStyle = '#333'
    ctx.strokeStyle = '#333'
    ctx.lineWidth = 1
    ctx.font = '11px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // Columnas: número arriba y abajo
    for (let i = Math.max(paso, Math.ceil(x0 / paso) * paso); i <= x1; i += paso) {
      const px = i * lado - vista.x // posición en pantalla de la línea gruesa número i
      if (px < REGLA || px > W - REGLA) continue // no pisar las esquinas
      ctx.fillText(String(i), px, REGLA / 2 - 2)
      linea(ctx, px, REGLA - 6, px, REGLA) // marquita que apunta a la línea
      ctx.fillText(String(i), px, H - REGLA / 2 + 2)
      linea(ctx, px, H - REGLA, px, H - REGLA + 6)
    }
    // Filas: número a la izquierda y a la derecha
    for (let j = Math.max(paso, Math.ceil(y0 / paso) * paso); j <= y1; j += paso) {
      const py = j * lado - vista.y
      if (py < REGLA || py > H - REGLA) continue
      ctx.fillText(String(j), REGLA / 2 - 2, py)
      linea(ctx, REGLA - 6, py, REGLA, py)
      ctx.fillText(String(j), W - REGLA / 2 + 2, py)
      linea(ctx, W - REGLA, py, W - REGLA + 6, py)
    }
    // Bordes de las reglas
    ctx.strokeStyle = '#c9bfae'
    linea(ctx, 0, REGLA, W, REGLA)
    linea(ctx, 0, H - REGLA, W, H - REGLA)
    linea(ctx, REGLA, 0, REGLA, H)
    linea(ctx, W - REGLA, 0, W - REGLA, H)
  }, [patron, hechas, hiloActivo, vista, tamano, mostrarPespunte, previa, borrar, herramienta])

  // ---------- Gestos con el dedo, el lápiz o el ratón ----------

  // Posición del puntero dentro del canvas
  function posicion(e: PointerEvent<HTMLCanvasElement>): Punto {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  // ---------- Herramientas de marcado ----------

  // Celda (columna y fila) que hay bajo un punto de la pantalla
  function celdaEn(p: Punto): Punto {
    return { x: Math.floor((vista.x + p.x) / vista.lado), y: Math.floor((vista.y + p.y) / vista.lado) }
  }

  // Hilo de una celda (puntada completa o parcial), o 0 si está vacía
  function hiloDe(i: number): number {
    return patron.celdas[i] || patron.parcialEn[i]
  }

  // ¿Se puede marcar esta celda? Tiene que tener puntada y, si hay un hilo seleccionado, ser de ese hilo
  function permitida(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= patron.ancho || y >= patron.alto) return false
    const h = hiloDe(y * patron.ancho + x)
    return h !== 0 && (hiloActivo === null || h === hiloActivo)
  }

  // Celdas de la recta entre a y b (algoritmo de Bresenham)
  function recta(a: Punto, b: Punto): Punto[] {
    const celdas: Punto[] = []
    let x = a.x
    let y = a.y
    const dx = Math.abs(b.x - x)
    const dy = -Math.abs(b.y - y)
    const sx = x < b.x ? 1 : -1
    const sy = y < b.y ? 1 : -1
    let err = dx + dy
    while (true) {
      celdas.push({ x, y })
      if (x === b.x && y === b.y) break
      const e2 = 2 * err
      if (e2 >= dy) {
        err += dy
        x += sx
      }
      if (e2 <= dx) {
        err += dx
        y += sy
      }
    }
    return celdas
  }

  // Convierte cada celda en un cuadrado de n x n alrededor de ella (el pincel)
  function ampliar(celdas: Punto[], n: number): Punto[] {
    if (n === 1) return celdas
    const resultado: Punto[] = []
    const antes = Math.floor((n - 1) / 2) // con n par, el cuadrado queda un poco hacia abajo y la derecha
    for (const c of celdas) {
      for (let dy = -antes; dy < n - antes; dy++) {
        for (let dx = -antes; dx < n - antes; dx++) resultado.push({ x: c.x + dx, y: c.y + dy })
      }
    }
    return resultado
  }

  // Todo el trozo conectado del mismo hilo que la celda c (relleno por inundación con una cola).
  // "Conectado" = vecinos de arriba, abajo, izquierda y derecha; en diagonal no cuenta.
  function zona(c: Punto): Punto[] {
    if (!permitida(c.x, c.y)) return []
    const { ancho, alto } = patron
    const hilo = hiloDe(c.y * ancho + c.x)
    const visitada = new Uint8Array(ancho * alto)
    const cola: number[] = [c.y * ancho + c.x]
    visitada[cola[0]] = 1
    const resultado: Punto[] = []
    while (cola.length > 0) {
      const i = cola.pop() as number
      const x = i % ancho
      const y = Math.floor(i / ancho)
      resultado.push({ x, y })
      // Los cuatro vecinos: si son del mismo hilo y no los hemos visto, a la cola
      for (const [vx, vy] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (vx < 0 || vy < 0 || vx >= ancho || vy >= alto) continue
        const j = vy * ancho + vx
        if (visitada[j] || hiloDe(j) !== hilo) continue
        visitada[j] = 1
        cola.push(j)
      }
    }
    return resultado
  }

  // todas las celdas del rectángulo que tiene a y b como esquinas opuestas
  function rectangulo(a: Punto, b: Punto): Punto[] {
    const celdas: Punto[] = []
    // Solo la parte que cae dentro del patrón
    const x0 = Math.max(0, Math.min(a.x, b.x))
    const x1 = Math.min(patron.ancho - 1, Math.max(a.x, b.x))
    const y0 = Math.max(0, Math.min(a.y, b.y))
    const y1 = Math.min(patron.alto - 1, Math.max(a.y, b.y))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) celdas.push({ x, y })
    }
    return celdas
  }

  // marca las celdas o, si está activado Borrar, las desmarca.
  // Ya no depende de cómo estuviera la primera celda.
  function aplicar(celdas: Punto[]) {
    const t = trazo.current
    if (!t) return
    const valor = borrar ? 0 : 1
    const indices = celdas.filter((c) => permitida(c.x, c.y)).map((c) => c.y * patron.ancho + c.x)
    if (indices.some((i) => t.copia[i] !== valor)) t.cambiado = true
    if (indices.length > 0) alPintar(indices, valor)
  }

  // Lo que hace la herramienta elegida cuando el dedo está en el punto p
  function usarHerramienta(p: Punto) {
    const t = trazo.current
    if (!t) return
    const destino = celdaEn(p)
    const inicio = t.inicio ?? destino
    if (herramienta === 'zona') {
      // La zona se marca de golpe al apoyar el dedo; mover el dedo después no hace nada
      if (t.inicio === null) aplicar(zona(destino))
    } else if (herramienta === 'linea' || herramienta === 'rectangulo') {
      // de momento solo se enseña; se aplica en alLevantar
      const celdas = herramienta === 'linea' ? recta(inicio, destino) : rectangulo(inicio, destino)
      setPrevia({ a: inicio, b: destino, celdas: celdas.filter((c) => permitida(c.x, c.y)) })
    } else {
      // Puntada o pincel: recta desde la última posición (para no saltarse celdas), ampliada
      const n = herramienta === 'pincel2' ? 2 : herramienta === 'pincel3' ? 3 : herramienta === 'pincel4' ? 4 : 1
      aplicar(ampliar(recta(t.ultima ?? destino, destino), n))
    }
    t.inicio = inicio
    t.ultima = destino
  }

  function alApoyar(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId) // seguir recibiendo el dedo aunque salga del canvas
    const p = posicion(e)
    punteros.current.set(e.pointerId, p)
    if (punteros.current.size === 1) {
      // sin herramienta, un dedo desplaza. Con el ratón también desplazan
      // Ctrl + arrastrar y los botones derecho y central
      const desplazar = herramienta === null || (e.pointerType === 'mouse' && (e.ctrlKey || e.button !== 0))
      moviendo.current = desplazar
      trazo.current = desplazar ? null : { ultima: null, inicio: null, copia: hechas.slice(), cambiado: false }
      usarHerramienta(p)
    } else {
      // ha llegado el segundo dedo: era un gesto de desplazar o hacer zoom, no de pintar.
      // Deshacemos lo que el primer dedo haya podido marcar en ese instante.
      if (trazo.current?.cambiado) alRestaurar(trazo.current.copia)
      setPrevia(null)
      trazo.current = null
      moviendo.current = true
    }
  }

  function alMover(e: PointerEvent<HTMLCanvasElement>) {
    const anterior = punteros.current.get(e.pointerId)
    if (!anterior) return // ratón moviéndose sin pulsar
    const actual = posicion(e)

    if (punteros.current.size === 1) {
      if (moviendo.current) {
        // Sin herramienta, Ctrl + ratón, o el dedo que queda tras levantar uno de los dos: desplazar
        setVista((v) => ({ ...v, x: v.x - (actual.x - anterior.x), y: v.y - (actual.y - anterior.y) }))
      } else {
        usarHerramienta(actual) // un dedo o el ratón sin Ctrl: pintar
      }
    } else if (punteros.current.size === 2) {
      // Dos dedos: zoom según cómo cambia la distancia entre ellos,
      // y desplazamiento según cómo se mueve su punto medio
      const otro = [...punteros.current.entries()].find(([id]) => id !== e.pointerId)?.[1]
      if (otro) {
        const distAntes = Math.hypot(anterior.x - otro.x, anterior.y - otro.y)
        const distAhora = Math.hypot(actual.x - otro.x, actual.y - otro.y)
        const medioAntes = { x: (anterior.x + otro.x) / 2, y: (anterior.y + otro.y) / 2 }
        const medioAhora = { x: (actual.x + otro.x) / 2, y: (actual.y + otro.y) / 2 }
        if (distAntes > 0) {
          setVista((v) => {
            const z = zoomEn(v, (v.lado * distAhora) / distAntes, medioAntes.x, medioAntes.y)
            return { ...z, x: z.x - (medioAhora.x - medioAntes.x), y: z.y - (medioAhora.y - medioAntes.y) }
          })
        }
      }
    }
    punteros.current.set(e.pointerId, actual)
  }

  // al levantar el último dedo termina el gesto
  function alLevantar(e: PointerEvent<HTMLCanvasElement>) {
    punteros.current.delete(e.pointerId)
    if (punteros.current.size === 0) {
      // ahora sí se marca la línea o el rectángulo que se estaba enseñando
      // (si el sistema ha cancelado el gesto, no se marca nada)
      if (previa && e.type !== 'pointercancel') aplicar(previa.celdas)
      setPrevia(null)
      // si el trazo ha cambiado algo, se avisa para guardarlo en el historial
      if (trazo.current?.cambiado) alTerminarTrazo(trazo.current.copia)
      trazo.current = null
      moviendo.current = false
    }
  }

  // Zoom respecto al centro
  function zoomBoton(factor: number) {
    setVista((v) => zoomEn(v, v.lado * factor, tamano.ancho / 2, tamano.alto / 2))
  }

  // entregamos a App las funciones de los botones (que ahora están en la barra lateral)
  useImperativeHandle(control, () => ({
    acercar: () => zoomBoton(1.25),
    alejar: () => zoomBoton(1 / 1.25),
    encajar,
  }))

  // NUEVO: zona del patrón que se ve entre las reglas, en puntadas
  const zonaVisible = {
    x0: (vista.x + REGLA) / vista.lado,
    y0: (vista.y + REGLA) / vista.lado,
    x1: (vista.x + tamano.ancho - REGLA) / vista.lado,
    y1: (vista.y + tamano.alto - REGLA) / vista.lado,
  }
  // La miniatura solo hace falta si queda algo fuera (0.5 = margen por el redondeo)
  const seVeEntero =
    zonaVisible.x0 < 0.5 &&
    zonaVisible.y0 < 0.5 &&
    zonaVisible.x1 > patron.ancho - 0.5 &&
    zonaVisible.y1 > patron.alto - 0.5

  return (
    <>
      <canvas
        ref={canvasRef}
        onPointerDown={alApoyar}
        onPointerMove={alMover}
        onPointerUp={alLevantar}
        onPointerCancel={alLevantar}
        onContextMenu={(e) => e.preventDefault()} // que el botón derecho no abra el menú
        // ocupa todo el hueco del patrón. touchAction none: sin zoom ni scroll del navegador
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          touchAction: 'none',
          cursor: herramienta === null ? 'grab' : 'crosshair',
          border: '1px solid #c9bfae',
          borderRadius: 8,
        }}
      />
      {/* NUEVO */}
      {mostrarMiniatura && !seVeEntero && tamano.ancho > 0 && (
        <Miniatura
          patron={patron}
          hechas={hechas}
          zona={zonaVisible}
          tamanoMax={Math.min(180, 0.35 * Math.min(tamano.ancho, tamano.alto))}
          separacion={REGLA + 6}
          alIrA={(x, y) =>
            setVista((v) => ({ ...v, x: x * v.lado - tamano.ancho / 2, y: y * v.lado - tamano.alto / 2 }))
          }
        />
      )}
    </>
  )
}
