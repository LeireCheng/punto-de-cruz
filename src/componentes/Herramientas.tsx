import type { Herramienta } from './VistaPatron'

// Cada herramienta: su nombre interno, el icono y el texto
const HERRAMIENTAS: [Herramienta, string, string][] = [
  ['puntada', '✕', 'Puntada'],
  ['zona', '▦', 'Zona'],
  ['linea', '╱', 'Línea'],
  ['rectangulo', '▭', 'Rectángulo'],
  ['pincel2', '2×2', ''],
  ['pincel3', '3×3', ''],
  ['pincel4', '4×4', ''],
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
          title={texto || 'Pincel ' + icono}
          className={herramienta === valor ? 'activa' : ''}
          // Tocar la herramienta que ya está elegida la suelta (y apaga también Borrar)
          onClick={() => (herramienta === valor ? alCambiar(null, false) : alCambiar(valor, borrar))}
        >
          {compacta ? icono : `${icono} ${texto}`}
        </button>
      ))}
      <button
        title="Borrar"
        className={borrar ? 'activa borrar' : ''}
        // Si no hay ninguna herramienta elegida, Borrar empieza puntada a puntada
        onClick={() => alCambiar(herramienta ?? 'puntada', !borrar)}
      >
        {compacta ? '⌫' : '⌫ Borrar'}
      </button>
    </>
  )
}
