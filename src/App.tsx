import { useState, type ChangeEvent } from 'react'
import { leerOxs } from './oxs/leerOxs'
import type { Patron } from './oxs/tipos'
import { VistaPatron } from './componentes/VistaPatron'

function App() {
  // useState guarda datos que, al cambiar, vuelven a dibujar la pantalla
  const [patron, setPatron] = useState<Patron | null>(null)
  const [error, setError] = useState('')

  async function alElegirArchivo(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    if (!archivo) return
    try {
      setPatron(leerOxs(await archivo.text()))
      setError('')
    } catch (err) {
      setError(String(err))
    }
  }

  return (
    <main>
      <input type="file" accept=".oxs" onChange={alElegirArchivo} />
      {error && <p style={{ color: 'red' }}>{error}</p>}
      {patron && (
        <>
          <h2>{patron.titulo}</h2>
          <p>
            {patron.ancho} × {patron.alto} · {patron.telaCt}ct ·{' '}
            {patron.celdas.filter((c) => c > 0).length} puntadas
          </p>
          {/* NUEVO: el patrón dibujado, dentro de una caja con barras de desplazamiento */}
          <div style={{ overflow: 'auto', maxHeight: '70vh', border: '1px solid #ccc' }}>
            <VistaPatron patron={patron} />
          </div>
          <ol>
            {patron.hilos.map((h) => (
              <li key={h.numero}>
                <span style={{ display: 'inline-block', width: 16, height: 16, background: h.color }} />{' '}
                {h.marca} {h.codigo} · {h.nombre} · {h.hebras} hebras
              </li>
            ))}
          </ol>
        </>
      )}
    </main>
  )
}

export default App
