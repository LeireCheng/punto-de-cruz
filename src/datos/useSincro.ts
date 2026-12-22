import { useCallback, useEffect, useRef, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { Bytes, deleteDoc, doc, onSnapshot, runTransaction } from 'firebase/firestore'
import { auth, nube } from './firebase'
import { db, type Labor } from './db'

// Mezcla casilla a casilla. "base" es el progreso de la última sincronización:
//  - si aquí la casilla ha cambiado respecto a la base, vale lo de aquí
//  - si aquí no ha cambiado, vale lo que diga la nube
export function mezclar(local: Uint8Array, base: Uint8Array, remoto: Uint8Array): Uint8Array {
  const copia = local.slice()
  let cambia = false
  for (let i = 0; i < local.length; i++) {
    if (local[i] === base[i] && local[i] !== remoto[i]) {
      copia[i] = remoto[i]
      cambia = true
    }
  }
  return cambia ? copia : local // sin cambios: el mismo array, y React no redibuja
}

function iguales(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

// Lee la nube, mezcla y guarda el resultado. Es una transacción: si el otro
// dispositivo escribe justo a la vez, Firestore la repite con los datos nuevos.
async function mezclarConNube(uid: string, labor: Labor, local: Uint8Array, base: Uint8Array) {
  const ref = doc(nube, 'usuarios', uid, 'labores', labor.id)
  // NUEVO: el nombre sigue la misma regla que las casillas: si lo has cambiado
  // aquí desde la última sincronización, vale el tuyo; si no, el de la nube
  const renombrada = labor.tituloBase !== undefined && labor.titulo !== labor.tituloBase
  return runTransaction(nube, async (t) => {
    const foto = await t.get(ref)
    if (!foto.exists()) {
      t.set(ref, { titulo: labor.titulo, hechas: Bytes.fromUint8Array(local), actualizado: Date.now() })
      return { hechas: local, titulo: labor.titulo }
    }
    const remoto: Uint8Array = foto.data().hechas.toUint8Array()
    const tituloRemoto: string = foto.data().titulo
    const hechas = mezclar(local, base, remoto)
    const titulo = renombrada ? labor.titulo : tituloRemoto
    if (!iguales(hechas, remoto) || titulo !== tituloRemoto) {
      t.set(ref, { titulo, hechas: Bytes.fromUint8Array(hechas), actualizado: Date.now() })
    }
    return { hechas, titulo }
  })
}

// borra de la nube las marcas de una labor. Sin conexión, Firestore
// lo deja apuntado y lo hace al volver la red.
export async function borrarDeNube(id: string) {
  const uid = auth.currentUser?.uid
  if (uid) await deleteDoc(doc(nube, 'usuarios', uid, 'labores', id))
}

// Mantiene sincronizada la labor abierta. Devuelve un texto con el estado.
// alRecibir(enviado, mezcla): "enviado" es lo que teníamos y "mezcla" el resultado.
export function useSincro(
  laborId: string | null,
  hechas: Uint8Array,
  base: Uint8Array, // NUEVO: progreso de la última sincronización; va siempre a la par de hechas
  alRecibir: (enviado: Uint8Array, mezcla: Uint8Array) => void,
  alRenombrar: () => void, // NUEVO: el nombre ha cambiado en el otro dispositivo
): string {
  const [uid, setUid] = useState<string | null>(null)
  const [estado, setEstado] = useState('')

  // Copia siempre al día de los datos, para leerla desde funciones que tardan
  const actual = useRef({ laborId, hechas, base, alRecibir, alRenombrar })
  useEffect(() => {
    actual.current = { laborId, hechas, base, alRecibir, alRenombrar }
  })

  const ocupado = useRef(false) // hay una sincronización en marcha
  const repetir = useRef(false) // ha llegado otra petición mientras tanto

  useEffect(() => onAuthStateChanged(auth, (u) => setUid(u ? u.uid : null)), [])

  const sincronizar = useCallback(async () => {
    if (ocupado.current) {
      repetir.current = true
      return
    }
    ocupado.current = true
    try {
      do {
        repetir.current = false
        const id = actual.current.laborId
        if (!uid || !id) break
        if (!navigator.onLine) {
          setEstado('Sin conexión: se subirá al volver')
          break
        }
        const guardada = await db.labores.get(id)
        if (!guardada || actual.current.laborId !== id) break
        // NUEVO: los dos salen del mismo dibujado de la pantalla. Si no fueran a la par,
        // una marca recién llegada parecería un cambio hecho aquí y se borraría
        const { hechas: enviado, base: baseEnviada } = actual.current
        setEstado('Sincronizando…')
        const { hechas: mezcla, titulo } = await mezclarConNube(uid, guardada, enviado, baseEnviada)
        if (actual.current.laborId !== id) break // se ha abierto otra labor
        // App lo incorpora al progreso y lo guarda en el dispositivo
        actual.current.alRecibir(enviado, mezcla)
        await db.labores.update(id, { tituloBase: titulo })
        // NUEVO: ponemos el nombre recibido, salvo que lo hayas cambiado durante la espera
        const ahora = await db.labores.get(id)
        if (ahora && ahora.titulo === guardada.titulo && ahora.titulo !== titulo) {
          await db.labores.update(id, { titulo })
          actual.current.alRenombrar()
        }
        setEstado('Sincronizado ✓')
      } while (repetir.current)
    } catch (err) {
      setEstado('No se ha podido sincronizar: ' + String(err))
    } finally {
      ocupado.current = false
    }
  }, [uid])

  // 1) Al marcar algo: sincroniza cuando pasa 1,5 s sin cambios
  useEffect(() => {
    if (!uid || !laborId) return
    const temporizador = setTimeout(sincronizar, 1500)
    return () => clearTimeout(temporizador)
  }, [hechas, laborId, uid, sincronizar])

  // 2) Cuando el otro dispositivo cambia algo, Firestore nos avisa
  // 3) Al recuperar la conexión
  useEffect(() => {
    if (!uid || !laborId) return
    const dejarDeEscuchar = onSnapshot(
      doc(nube, 'usuarios', uid, 'labores', laborId),
      () => void sincronizar(),
      (err) => setEstado('No se ha podido sincronizar: ' + String(err)),
    )
    window.addEventListener('online', sincronizar)
    return () => {
      dejarDeEscuchar()
      window.removeEventListener('online', sincronizar)
    }
  }, [uid, laborId, sincronizar])

  return uid ? estado : 'Sin sesión: solo se guarda en este dispositivo'
}
