/** El Gestor Normativo como fuente de normas: primera de la cascada. */
import type { ConsultaNorma, Hallazgo } from '../../nucleo/consulta.ts'
import { idTipo } from '../../nucleo/citas/index.ts'
import { identidadDeTitulo, normalizarTipo } from '../../nucleo/identidad.ts'
import { NoExisteError } from '../../nucleo/parse/errores.ts'
import type { Norma, Resultado } from '../../nucleo/parse/gestor.ts'
import { avisoSinTexto } from '../../nucleo/parse/pdf.ts'
import * as gestor from '../gestor/index.ts'
import { refDe, type Busqueda, type FuenteNorma, type Lectura } from './tipos.ts'

/** Menos caracteres que esto no es un articulado: es una página vacía. */
const TEXTO_MINIMO = 200

/**
 * Con número, «decreto» no se manda como tipo: «Decreto Ley» es otro tipo del
 * catálogo y comparte numeración, así que filtrar por él perdería el Estatuto
 * Tributario. La identidad se comprueba después sobre el título.
 */
function tipoParaElPortal(c: ConsultaNorma): string | number | undefined {
  if (!c.tipo || (c.numero && normalizarTipo(c.tipo).startsWith('decreto'))) return undefined
  return idTipo(c.tipo) ?? c.tipo
}

function hallazgo(r: Resultado): Hallazgo {
  const identidad = identidadDeTitulo(r.titulo)
  return {
    ref: { fuente: 'gestor', id: r.id },
    titulo: r.titulo,
    resumen: r.resumen,
    url: r.url,
    emisor: r.titulo,
    ...(identidad ? { identidad } : {}),
  }
}

async function buscar(c: ConsultaNorma): Promise<Busqueda> {
  const r = await gestor.buscar({
    palabras: c.palabras,
    tipo: tipoParaElPortal(c),
    numero: c.numero,
    anio: c.anio,
  })
  return { hallazgos: r.items.map(hallazgo), ...(r.nota ? { nota: r.nota } : {}) }
}

/** La ficha del portal, y el aviso de que su fecha de vigencia no es una comprobación. */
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
    throw new Error(`El Gestor Normativo no tiene una norma con id ${id}. Vuelve a buscarla con buscar_normas.`)
  }
  const base = { titulo: n.titulo, url: n.url, ficha: ficha(n) }
  if (n.texto.length >= TEXTO_MINIMO) return { ...base, texto: n.texto }
  const sinTexto = avisoSinTexto(n.texto.length, n.urlPdf, await gestor.pdfEscaneado(n.id))
  return { ...base, texto: '', sinTexto }
}

export const GESTOR: FuenteNorma = {
  clave: 'gestor',
  nombre: 'Gestor Normativo de Función Pública',
  buscar,
  leer: (ref) => leer(refDe(ref, 'gestor').id),
}
