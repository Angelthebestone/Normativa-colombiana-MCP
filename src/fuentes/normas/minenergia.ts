import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { normalizarNumero, normalizarTipo } from '../../nucleo/norma/identidad.ts'
import minenergia, { leer as leerDocumento } from '../sectorial/propios/minenergia.ts'
import { refDe, type Busqueda, type FuenteNorma, type Lectura } from './tipos.ts'

const NOMBRE = 'Ministerio de Minas y Energía'
const COBERTURA = minenergia.advertencia

function tituloDe(a: { readonly tipo: string; readonly numero: string; readonly anio: string }): string {
  const numero = a.numero ? normalizarNumero(a.numero) : ''
  const partes = [a.tipo, numero, a.anio ? `de ${a.anio}` : ''].filter(Boolean)
  return `${partes.join(' ')} — ${NOMBRE}`
}

function hallazgo(a: { readonly tipo: string; readonly numero: string; readonly anio: string; readonly epigrafe: string; readonly url: string }): Hallazgo {
  return {
    ref: { fuente: 'sectorial', entidad: 'minenergia', url: a.url },
    titulo: tituloDe(a),
    resumen: a.epigrafe,
    url: a.url,
    emisor: NOMBRE,
    ...(a.numero && a.anio
      ? { identidad: { tipo: normalizarTipo(a.tipo), numero: normalizarNumero(a.numero), anio: a.anio } }
      : {}),
  }
}

async function buscar(c: ConsultaNorma, limite: number): Promise<Busqueda> {
  // El portal busca en el texto completo: con número no hace falta el filtro de identificación.
  const r = await minenergia.buscar({
    texto: c.palabras ?? c.numero,
    anio: c.anio,
    tipo: c.tipo,
    limite,
    pagina: 1,
  })
  return {
    hallazgos: r.items.map(hallazgo),
    cobertura: COBERTURA,
    ...(r.nota ? { nota: r.nota } : {}),
  }
}

function anioDe(vigencia: string): string {
  return /\b((?:19|20)\d{2})\b/.exec(vigencia)?.[1] ?? ''
}

const vacio = (valor: string): string => valor || '(vacío en el portal)'

async function leer(url: string): Promise<Lectura> {
  const d = await leerDocumento(url)
  const { ficha } = d
  const anio = anioDe(ficha.vigencia) || anioDe(ficha.pdfUrl ?? '')
  const titulo = [ficha.tipo, ficha.numero ? normalizarNumero(ficha.numero) : '', anio ? `de ${anio}` : '']
    .filter(Boolean)
    .join(' ')
  return {
    titulo: `${titulo || 'Acto del Ministerio de Minas y Energía'} (${NOMBRE})`,
    url: d.url,
    ...(d.urlPdf ? { urlPdf: d.urlPdf } : {}),
    texto: d.texto,
    ...(d.sinTexto ? { sinTexto: d.sinTexto } : {}),
    ...(d.ilegibles ? { ilegibles: d.ilegibles } : {}),
    ficha: [
      `Tema: ${vacio(ficha.tema)}`,
      `Subtema: ${vacio(ficha.subtema)}`,
      `Entidad: ${vacio(ficha.entidad)}`,
      `Vigencia (fecha que publica la ficha): ${vacio(ficha.vigencia)}`,
      `Estado (ficha del portal, copiado tal cual): ${ficha.estado}`,
      ficha.pdfUrl ? `PDF: ${ficha.pdfUrl}` : '',
      ficha.anexos.length
        ? `Anexos de la ficha (no se descargan): ${ficha.anexos.map((a) => a.nombre).join('; ')}`
        : '',
    ].filter(Boolean),
  }
}

export const MINENERGIA: FuenteNorma = {
  clave: 'sectorial',
  nombre: NOMBRE,
  buscar,
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
