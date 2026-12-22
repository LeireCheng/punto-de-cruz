import { useEffect, useState, type FormEvent } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { auth } from '../datos/firebase'

// Recuadro para entrar, crear la cuenta o salir
export function Sesion() {
  const [usuario, setUsuario] = useState<User | null>(null)
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [mensaje, setMensaje] = useState('')

  // Firebase nos avisa cada vez que se entra o se sale (y al abrir la app, si ya había sesión)
  useEffect(() => onAuthStateChanged(auth, setUsuario), [])

  async function entrar(e: FormEvent) {
    e.preventDefault() // que el formulario no recargue la página
    try {
      await signInWithEmailAndPassword(auth, correo, clave)
      setMensaje('')
    } catch (err) {
      setMensaje('No se ha podido entrar: ' + String(err))
    }
  }

  async function crearCuenta() {
    try {
      await createUserWithEmailAndPassword(auth, correo, clave)
      setMensaje('')
    } catch (err) {
      setMensaje('No se ha podido crear la cuenta: ' + String(err))
    }
  }

  if (usuario) {
    return (
      <p>
        Sincronizando como <strong>{usuario.email}</strong>{' '}
        <button onClick={() => signOut(auth)}>Salir</button>
      </p>
    )
  }

  return (
    <form onSubmit={entrar}>
      <h3>Sincronizar entre dispositivos</h3>
      <p>
        <input type="email" placeholder="Correo" value={correo} onChange={(e) => setCorreo(e.target.value)} />{' '}
        <input
          type="password"
          placeholder="Contraseña (mín. 6)"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
      </p>
      <p>
        <button type="submit">Entrar</button>{' '}
        <button type="button" onClick={crearCuenta}>
          Crear cuenta
        </button>
      </p>
      {mensaje && <p style={{ color: 'red' }}>{mensaje}</p>}
    </form>
  )
}
