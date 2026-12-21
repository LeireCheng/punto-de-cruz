import type { FormaParcial, Hilo, Patron, Pespunte, PuntoParcial } from './tipos'
import { simboloDe } from './simbolos'

// Lee un atributo numérico. Si falta o no es válido, devuelve el valor por defecto
function num(el: Element, nombre: string, pordefecto: number): number {
  const texto = (el.getAttribute(nombre) ?? '').replace(',', '.')
  const valor = parseFloat(texto)
  return Number.isFinite(valor) ? valor : pordefecto
}

// "DMC    310 [+]" -> ["DMC", "310"]
function separarCodigo(numero: string): [string, string] {
  const limplio = numero.replace('[+]', '').trim().replace(/\s+/g, ' ')
  const i = limplio.lastIndexOf(' ')
  return i < 0 ? ['', limplio] : [limplio.slice(0, i), limplio.slice(i + 1)]
}

export function leerOxs(texto: string): Patron {
  const doc = new DOMParser().parseFromString(texto, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('El archivo no es un XML válido')
  const chart = doc.querySelector('chart')
  if (!chart) throw new Error('No parece un archivo .oxs (falta chart)')

  // 1. Propiedades generales
  const props = chart.querySelector('properties')
  const ancho = props ? num(props, 'chartwidth', 100) : 100
  const alto = props ? num(props, 'chartheight', 100) : 100
  const titulo = props?.getAttribute('charttitle') ?? 'Sin título'
  const telaCt = props ? num(props, 'stitchesperinch', 14) : 14

  // 2. Paleta: el índice 0 es la tela, el resto son hilos
  const items = Array.from(chart.querySelectorAll('palette > palette_item'))
  const tela = items.find((it) => it.getAttribute('index') === '0')
  const colorTela = '#' + (tela?.getAttribute('color') ?? 'FFFFFF')

  const hilos: Hilo[] = []
  const numeroDe = new Map<number, number>() // palindes -> número de hilo (1..N)
  for (const it of items) {
    const palindex = num(it, 'index', -1)
    if (palindex <= 0) continue // el índice 0 es la tela, no un hilo
    const [marca, codigo] = separarCodigo(it.getAttribute('number') ?? '')
    const hilo: Hilo = {
      numero: hilos.length + 1,
      palindex,
      marca,
      codigo,
      nombre: it.getAttribute('name') ?? '',
      color: '#' + (it.getAttribute('color') ?? 'FF00FF'),
      hebras: num(it, 'strands', 2),
      simbolo: simboloDe(hilos.length + 1),
      caracter: it.getAttribute('fontcharacter'),
    }
    hilos.push(hilo)
    numeroDe.set(palindex, hilo.numero)
  }

  // 3. Puntadas completaas -> cuadrícula
  const celdas = new Uint8Array(ancho * alto)
  for(const s of chart.querySelectorAll('fullstitches > stitch')) {
    const x = num(s, 'x', -1)
    const y = num(s, 'y', -1)
    const n = numeroDe.get(num(s, 'palindex', 0))
    if (n === undefined || x < 0 || x >= ancho || y < 0 || y >= alto) continue
    celdas[y * ancho + x] = n
  }
  // 4. NUEVO: medios puntos y tres cuartos (partstitch).
  // direction 1 y 2 = tres cuartos: palindex1 es el color de la izquierda y palindex2 el de la
  // derecha. direction 3 y 4 = medio punto, con el color en palindex1.
  const parciales: PuntoParcial[] = []
  const parcialEn = new Uint8Array(ancho * alto)
  for (const s of chart.querySelectorAll('partstitches > partstitch')) {
    const x = num(s, 'x', -1)
    const y = num(s, 'y', -1)
    if (x < 0 || x >= ancho || y < 0 || y >= alto) continue
    const direccion = num(s, 'direction', 0)
    const h1 = numeroDe.get(num(s, 'palindex1', 0))
    const h2 = numeroDe.get(num(s, 'palindex2', 0))
    // Qué forma toma cada uno de los dos colores según la dirección
    const formas: Record<number, [FormaParcial, FormaParcial]> = {
      1: ['ii', 'sd'],
      2: ['si', 'id'],
      3: ['/', '/'],
      4: ['\\', '\\'],
    }
    const forma = formas[direccion]
    if (!forma) continue
    if (h1 !== undefined) parciales.push({ x, y, hilo: h1, forma: forma[0] })
    if (h2 !== undefined && direccion <= 2) parciales.push({ x, y, hilo: h2, forma: forma[1] })
    const i = y * ancho + x
    parcialEn[i] = h1 ?? h2 ?? 0
    // WinStitch a veces deja también una puntada completa en la misma celda; la parcial manda
    if (parcialEn[i] !== 0) celdas[i] = 0
  }

  // 5. NUEVO: pespunte (backstitch)
  const pespuntes: Pespunte[] = []
  for (const s of chart.querySelectorAll('backstitches > backstitch')) {
    const hilo = numeroDe.get(num(s, 'palindex', 0))
    if (hilo === undefined) continue
    pespuntes.push({
      x1: num(s, 'x1', 0),
      y1: num(s, 'y1', 0),
      x2: num(s, 'x2', 0),
      y2: num(s, 'y2', 0),
      hilo,
    })
  }

  return { ancho, alto, titulo, telaCt, colorTela, hilos, celdas, parciales, parcialEn, pespuntes }
}