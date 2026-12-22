import Dexie, { type EntityTable } from 'dexie'

// Una labor = un patrón importado + tu progreso en él
export interface Labor {
  id: string // huella del archivo .oxs: el mismo archivo da siempre el mismo id
  titulo: string
  tituloBase?: string // nombre en la última sincronización, para saber si lo has cambiado
  oxs: string // el archivo original completo, para poder volver a abrirlo
  hechas: Uint8Array // progreso: 1 = hecha, 0 = pendiente
  base?: Uint8Array // progreso en la última sincronización (no existe hasta la primera)
  imagen?: string // NUEVO: miniatura para la pantalla de inicio
  total?: number // NUEVO: puntadas del patrón, para calcular el porcentaje
  actualizado: number // fecha del último cambio, en milisegundos
}

// La base de datos del navegador (IndexedDB), con una tabla llamada "labores"
export const db = new Dexie('punto-de-cruz') as Dexie & {
  labores: EntityTable<Labor, 'id'>
}

// Versión 1 del "esquema": la clave es id y podemos ordenar por actualizado.
// Si algún día cambiamos la estructura, añadiremos db.version(2) debajo.
db.version(1).stores({
  labores: 'id, actualizado',
})

// Calcula una huella (hash SHA-256) del texto del archivo, en hexadecimal
export async function huella(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(texto)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
