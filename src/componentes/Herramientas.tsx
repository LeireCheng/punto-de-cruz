import type { Herramienta } from './VistaPatron'
import { Icono, type NombreIcono } from './Icono' // NUEVO

// NUEVO: cada herramienta con su nombre interno, el icono (o null) y el texto
const HERRAMIENTAS: [Herramienta, NombreIcono | null, string][] = [
  ['puntada', 'puntada', 'Puntada'],
  ['zona', 'zona', 'Zona'],
  ['linea', 'linea', 'Línea'],
  ['rectangulo', 'rectangulo', 'Rectángulo'],
  ['pincel2', null, '2×2'],
  ['pincel3', null, '3×3'],
  ['pincel4', null, '4×4'],
]

interface Props {
  herramienta: Herramienta | null // null = ninguna: un dedo desplaza el patrón
  borrar: boolean // true = la herramienta elegida desmarca en vez de marcar
  compacta?: boolean // true = solo iconos, para la barra de pantallas pequeñas
  alCambiar: (herramienta: Herramienta | null, borrar: boolean) => void
}

export function Herramientas({ herramienta, borrar, compacta = false, alCambiar }: Props) {
  return (
    <>
      {HERRAMIENTAS.map(([valor, icono, texto]) => (
        <button
          key={valor}
          title={icono ? texto : 'Pincel ' + texto} // NUEVO
          className={herramienta === valor ? 'activa' : ''}
          // Tocar la herramienta que ya está elegida la suelta (y apaga también Borrar)
          onClick={() => (herramienta === valor ? alCambiar(null, false) : alCambiar(valor, borrar))}
        >
          {/* NUEVO: en la barra compacta, el texto solo si no hay icono */}
          {icono && <Icono nombre={icono} />}
          {(!compacta || !icono) && texto}
        </button>
      ))}
      <button
        title="Borrar"
        className={borrar ? 'activa borrar' : ''}
        // Si no hay ninguna herramienta elegida, Borrar empieza puntada a puntada
        onClick={() => alCambiar(herramienta ?? 'puntada', !borrar)}
      >
        <Icono nombre="borrar" /> {/* NUEVO */}
        {!compacta && 'Borrar'}
      </button>
    </>
  )
}
