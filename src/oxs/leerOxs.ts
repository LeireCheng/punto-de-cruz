import type {Hilo, Patron} from './tipos'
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
  return { ancho, alto, titulo, telaCt, colorTela, hilos, celdas }
}