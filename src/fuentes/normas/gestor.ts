import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { idTipo } from '../../nucleo/citas/index.ts'
import { citaNorma } from '../../nucleo/norma/cita_oficial.ts'
import { identidadDeTitulo, normalizarTipo } from '../../nucleo/norma/identidad.ts'
import { NoExisteError } from '../../nucleo/parse/errores.ts'
import type { Norma, Resultado } from '../../nucleo/parse/gestor.ts'
import { avisoSinTexto, CARACTERES_MINIMOS_DE_TEXTO } from '../../nucleo/parse/pdf.ts'
import * as gestor from '../gestor/index.ts'
import { refDe, hallazgoDe, type Busqueda, type FuenteNorma, type Lectura } from './tipos.ts'


// Con número no se filtra por «decreto»: «Decreto Ley» comparte numeración y perdería el Estatuto Tributario.
function tipoParaElPortal(c: ConsultaNorma): string | number | undefined {
  if (!c.tipo || (c.numero && normalizarTipo(c.tipo).startsWith('decreto'))) return undefined
  return idTipo(c.tipo) ?? c.tipo
}

function hallazgo(r: Resultado, emisor: string): Hallazgo {
  return hallazgoDe({ fuente: 'gestor', id: r.id }, { titulo: r.titulo, resumen: r.resumen, url: r.url, emisor })
}

async function buscar(c: ConsultaNorma): Promise<Busqueda> {
  const r = await gestor.buscar({
    palabras: c.palabras,
    tipo: tipoParaElPortal(c),
    numero: c.numero,
    anio: c.anio,
    // Con numero manda la numeración nacional: la Ley 909 pedida con institucion tiene que salir.
    institucion: c.numero ? undefined : c.institucion,
  })
  // El Gestor ya filtró por entidad; decírselo a `esDeLaInstitucion` evita que descarte, p. ej., sus resoluciones.
  return { hallazgos: r.items.map((x) => hallazgo(x, r.institucion ?? x.titulo)), ...(r.nota ? { nota: r.nota } : {}) }
}

function ficha(n: Norma): string[] {
  const fechas = Object.entries(n.fechas).map(([k, v]) => `${k}: ${v || '(vacío en el portal)'}`)
  const anio = identidadDeTitulo(n.titulo)?.anio
  const vigencia = Object.entries(n.fechas)
    .find(([k]) => /entrada\s+en\s+vigencia/i.test(k))?.[1]
    ?.match(/\b((?:19|20)\d{2})\b/)?.[1]
  const desajuste =
    anio && vigencia && anio !== vigencia
      ? [
          `OJO: el portal fecha la entrada en vigencia en ${vigencia} para una norma de ${anio}. Es su dato; ` +
            `no lo cites como fecha de expedición ni como prueba de que rige.`,
        ]
      : []
  return [...fechas, ...desajuste, `PDF: ${n.urlPdf}`]
}

async function leer(id: string): Promise<Lectura> {
  let n: Norma
  try {
    n = await gestor.obtenerNorma(id)
  } catch (e) {
    if (!(e instanceof NoExisteError)) throw e
    throw new Error(`El Gestor Normativo no tiene una norma con id ${id}. Vuelve a buscarla con norma.`)
  }
  const cita = citaNorma({ titulo: n.titulo, fechas: n.fechas })
  const base = { titulo: n.titulo, url: n.url, urlPdf: n.urlPdf, ficha: ficha(n), ...(cita ? { cita } : {}) }
  if (n.texto.length >= CARACTERES_MINIMOS_DE_TEXTO) return { ...base, texto: n.texto }
  const sinTexto = avisoSinTexto(n.texto.length, n.urlPdf, await gestor.pdfEscaneado(n.id))
  return { ...base, texto: '', sinTexto }
}

export const GESTOR: FuenteNorma = {
  clave: 'gestor',
  nombre: 'Gestor Normativo de Función Pública',
  buscar,
  leer: (ref) => leer(refDe(ref, 'gestor').id),
}
