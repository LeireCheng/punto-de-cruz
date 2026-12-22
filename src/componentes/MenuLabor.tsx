import { useEffect, useRef } from 'react'

interface Props {
  titulo: string
  alRenombrar: () => void
  alCopiar: () => void
  alBorrar: () => void
  alCerrar: () => void
}

// Menú de una labor. <dialog> es la ventana emergente propia del navegador:
// bloquea lo que hay detrás y se cierra con la tecla Escape.
export function MenuLabor({ titulo, alRenombrar, alCopiar, alBorrar, alCerrar }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialogo = ref.current
    dialogo?.showModal()
    return () => dialogo?.close()
  }, [])

  // Cierra el menú y después hace lo elegido
  function elegir(accion: () => void) {
    alCerrar()
    accion()
  }

  return (
    <dialog
      ref={ref}
      className="menu"
      onCancel={alCerrar} // tecla Escape o gesto de volver
      // Tocar fuera cierra: el fondo oscuro cuenta como el propio <dialog>
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) alCerrar()
      }}
    >
      <div>
        <strong>{titulo}</strong>
        <button onClick={() => elegir(alRenombrar)}>Renombrar</button>
        <button onClick={() => elegir(alCopiar)}>Copiar</button>
        <button onClick={() => elegir(alBorrar)}>Borrar</button>
        <button onClick={alCerrar}>Cancelar</button>
      </div>
    </dialog>
  )
}
