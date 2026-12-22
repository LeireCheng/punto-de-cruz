// Los iconos, dibujados con líneas en una cuadrícula de 24 x 24.
// Antes eran caracteres de texto (⤢, ▦...) y cada sistema los dibuja con su
// propia letra: en Android algunos salían diminutos. Un SVG se ve igual en todos.
const TRAZOS = {
  mas: 'M12 5v14M5 12h14', // NUEVO
  menu: 'M4 6h16M4 12h16M4 18h16',
  puntada: 'M5 5l14 14M19 5L5 19',
  zona: 'M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16',
  linea: 'M5 19L19 5',
  rectangulo: 'M3 6h18v12H3z',
  borrar: 'M9 5h12v14H9l-6-7zM12 9l6 6M18 9l-6 6',
  deshacer: 'M8 4L4 8l4 4M4 8h10a5.5 5.5 0 0 1 0 11H8',
  encajar: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
}

export type NombreIcono = keyof typeof TRAZOS // 'menu' | 'puntada' | ...

export function Icono({ nombre }: { nombre: NombreIcono }) {
  return (
    <svg className="icono" viewBox="0 0 24 24" aria-hidden="true">
      <path d={TRAZOS[nombre]} />
    </svg>
  )
}
