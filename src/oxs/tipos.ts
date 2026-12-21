export interface Hilo {
  numero: number // 1..N, el número que verás en la leyenda
  palindex: number // índice original en el .oxs (para traducir las puntadas)
  marca: string // marca del hilo (DMC, Anchor, Madeira, etc.) texto
  codigo: string // código del hilo (ej. 310, 321, 666, etc.) texto
  nombre: string // nombre del hilo (ej. Black, Red, etc.) texto
  color: string // color del hilo en formato hexadecimal (ej. #000000, #FF0000, etc.) texto
  hebras: number // número de hebras que se deben usar para coser (1..N) entero
  simbolo: string // símbolo que muestra la app para este hilo (ej. "●", "■", "▲", etc.) texto
  caracter: string | null // símbolo de Winstitch (frontcharacter), o null si no tiene símbolo. texto
}

// NUEVO: forma de una puntada parcial dentro de su celda.
// 'si', 'sd', 'ii', 'id' = tres cuartos en la esquina superior izquierda, superior derecha,
// inferior izquierda o inferior derecha. '/' y '\\' (barra invertida) = medio punto en esa diagonal.
export type FormaParcial = 'si' | 'sd' | 'ii' | 'id' | '/' | '\\'

// NUEVO: un medio punto o un tres cuartos
export interface PuntoParcial {
  x: number
  y: number
  hilo: number // número de hilo (1..N)
  forma: FormaParcial
}

// NUEVO: una línea de pespunte. Las coordenadas son de la cuadrícula: 0 es el borde izquierdo
// (o superior) de la primera celda, y pueden ser decimales (39.5 = centro de la celda 39)
export interface Pespunte {
  x1: number
  y1: number
  x2: number
  y2: number
  hilo: number
}

// El patrón completo, tal como lo importamos
export interface Patron {
  titulo: string // título del patrón (ej. "Mi primer patrón") texto
  ancho: number // ancho del patrón en puntadas (ej. 100) entero
  alto: number // alto del patrón en puntadas (ej. 100) entero
  telaCt: number // número de hilos por pulgada de la tela (ej. 14) entero
  colorTela: string // color de la tela en formato hexadecimal (ej. #FFFFFF) texto
  hilos: Hilo[] // lista de hilos que se usan en el patrón
  celdas: Uint8Array // ancho x alto casillas: 0 = vacía, si no, número de hilo (1..N) entero
  parciales: PuntoParcial[] // NUEVO: medios puntos y tres cuartos
  parcialEn: Uint8Array // NUEVO: por celda, hilo de su puntada parcial (0 = ninguna)
  pespuntes: Pespunte[] // NUEVO
}