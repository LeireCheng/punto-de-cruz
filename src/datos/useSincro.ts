import { useCallback, useEffect, useRef, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { Bytes, deleteDoc, doc, onSnapshot, runTransaction } from 'firebase/firestore'
import { auth, nube } from './firebase'
import { db } from './db'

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
async function mezclarConNube(uid: string, id: string, titulo: string, local: Uint8Array, base: Uint8Array) {
  const ref = doc(nube, 'usuarios', uid, 'labores', id)
  return runTransaction(nube, async (t) => {
    const foto = await t.get(ref)
    const remoto: Uint8Array | null = foto.exists() ? foto.data().hechas.toUint8Array() : null
    const mezcla = remoto ? mezclar(local, base, remoto) : local
    if (!remoto || !iguales(mezcla, remoto)) {
      t.set(ref, { titulo, hechas: Bytes.fromUint8Array(mezcla), actualizado: Date.now() })
    }
    return mezcla
  })
}

// NUEVO: borra de la nube las marcas de una labor. Sin conexión, Firestore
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
  alRecibir: (enviado: Uint8Array, mezcla: Uint8Array) => void,
): string {
  const [uid, setUid] = useState<string | null>(null)
  const [estado, setEstado] = useState('')

  // Copia siempre al día de los datos, para leerla desde funciones que tardan
  const actual = useRef({ laborId, hechas, alRecibir })
  useEffect(() => {
    actual.current = { laborId, hechas, alRecibir }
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
        const enviado = actual.current.hechas
        // La primera vez no hay base: todo a 0, así se suman las marcas de los dos
        const base = guardada.base ?? new Uint8Array(enviado.length)
        setEstado('Sincronizando…')
        const mezcla = await mezclarConNube(uid, id, guardada.titulo, enviado, base)
        if (actual.current.laborId !== id) break // se ha abierto otra labor
        // Lo que se haya marcado durante la espera también se conserva
        const final = mezclar(actual.current.hechas, enviado, mezcla)
        actual.current.alRecibir(enviado, mezcla)
        await db.labores.update(id, { hechas: final, base: mezcla })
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
