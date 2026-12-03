/** SUIN-Juriscol como fuente de normas: segunda de la cascada. */
import type { ConsultaNorma, Hallazgo } from '../../nucleo/consulta.ts'
import { identidadDeTitulo, normalizarNumero, normalizarTipo, tipoCompatible } from '../../nucleo/identidad.ts'
import { avisoSinTexto } from '../../nucleo/parse/pdf.ts'
import { pedirJson } from '../../nucleo/http.ts'
import * as suin from '../suin/index.ts'
import { refDe, type Busqueda, type FuenteNorma, type Lectura, type NotaDeArticulo } from './tipos.ts'

const TEXTO_MINIMO = 200
/** SUIN no contesta a veces durante minutos (medido el 2026-12-03): la cascada no espera los 40 s de su buscador. */
const PLAZO_BUSQUEDA_MS = 8_000

const titulado = (tipo: string): string => tipo.charAt(0) + tipo.slice(1).toLowerCase()

/** «Decreto Ley» es un DECRETO de subtipo DECRETO LEY: gana el que concuerde con lo pedido. */
function tipoDe(f: suin.Ficha, pedido: string | undefined): string {
  const casaSubtipo = pedido !== undefined && f.subtipo !== '' && tipoCompatible(pedido, f.subtipo)
  return normalizarTipo(casaSubtipo ? f.subtipo : f.tipo)
}

function deFicha(f: suin.Ficha, c: ConsultaNorma): Hallazgo {
  return {
    ref: { fuente: 'suin', id: f.id },
    titulo: `${titulado(f.tipo)} ${f.numero} de ${f.anio}${f.entidad ? ` — ${f.entidad}` : ''}`,
    resumen: f.epigrafe,
    url: f.url,
    emisor: f.entidad,
    identidad: { tipo: tipoDe(f, c.tipo), numero: normalizarNumero(f.numero), anio: f.anio },
    ...(f.estado ? { estado: `${f.estado} (ficha SUIN, copiado tal cual)` } : {}),
  }
}

function deResultado(r: suin.ResultadoSuin): Hallazgo {
  const identidad = identidadDeTitulo(r.titulo)
  return {
    ref: { fuente: 'suin', id: r.id },
    titulo: r.titulo,
    resumen: r.epigrafe,
    url: r.url,
    emisor: r.entidad,
    ...(identidad ? { identidad } : {}),
    ...(r.vigencia ? { estado: `${r.vigencia} (ficha SUIN, copiado tal cual)` } : {}),
  }
}

async function buscar(c: ConsultaNorma, limite: number): Promise<Busqueda> {
  if (c.numero && !c.palabras) {
    const fichas = await suin.fichasPorNumero(c.numero, c.anio)
    return { hallazgos: fichas.map((f) => deFicha(f, c)) }
  }
  const texto = [c.tipo, c.numero, c.anio, c.palabras].filter(Boolean).join(' ')
  const r = await suin.buscar({ texto, limite }, { pedirJson: (u, cuerpo) => pedirJson(u, cuerpo, PLAZO_BUSQUEDA_MS) })
  return { hallazgos: r.items.map(deResultado) }
}

function ficha(d: suin.DocumentoSuin): string[] {
  return [
    d.epigrafe,
    d.entidad ? `Entidad: ${d.entidad}` : '',
    d.estado ? `Estado de vigencia (ficha SUIN, copiado tal cual): ${d.estado}` : '',
    ...Object.entries(d.fechas).map(([k, v]) => `${k}: ${v}`),
    ...d.notasVigencia.slice(0, 10).map((n) => `Nota de vigencia: ${n}`),
  ].filter(Boolean)
}

const notas = (d: suin.DocumentoSuin): NotaDeArticulo[] =>
  [...d.modificaciones, ...d.jurisprudencia].map((a) => ({ articulo: a.articulo, nota: a.accion }))

async function leer(id: string): Promise<Lectura> {
  const d = await suin.documento(id)
  if (!d) throw new Error(`SUIN-Juriscol no tiene un documento con id ${id}. Vuelve a buscarlo con buscar_normas.`)
  const base = { titulo: d.titulo || `Documento ${d.id} de SUIN-Juriscol`, url: d.url, ficha: ficha(d), notas: notas(d) }
  if (d.texto.length >= TEXTO_MINIMO) return { ...base, texto: d.texto }
  return { ...base, texto: '', sinTexto: avisoSinTexto(d.texto.length, d.url) }
}

export const SUIN: FuenteNorma = {
  clave: 'suin',
  nombre: 'SUIN-Juriscol',
  buscar,
  leer: (ref) => leer(refDe(ref, 'suin').id),
}
