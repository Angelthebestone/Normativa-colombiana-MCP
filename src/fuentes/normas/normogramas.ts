import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { esDeLaConsulta, filtrarPorTipo, normalizarNumero, tipoCompatible } from '../../nucleo/norma/identidad.ts'
import { anioBogota } from '../../nucleo/fecha.ts'
import { leerDocumentoAvance } from '../sectorial/documentos/avance.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http/index.ts'
import * as creg from '../sectorial/propios/creg.ts'
import * as dian from '../sectorial/propios/dian.ts'
import { refDe, hallazgoDe, type Busqueda, type FuenteNorma, type Lectura } from './tipos.ts'

const COBERTURA_CREG = 'La CREG solo publica aquí resoluciones, por año (desde 1994); no busca dentro del articulado.'
const TODAS_DE_UN_ANIO = 1000
// medido el 2026-12-06: «decreto 1165 de 2019» devuelve 1.291 documentos y el decreto es posterior al 1.000.
const TODAS_LAS_DE_LA_DIAN = Number.MAX_SAFE_INTEGER

// Medido el 2026-12-15: el índice y el fichero dicen «101-72», pero el documento y los epígrafes de la CREG escriben
// «101 072» y «101 024»: la serie con prefijo lleva el consecutivo a tres cifras. Solo se muestra así; la identidad
// sigue normalizada para que «101-072» y «101-72» encuentren lo mismo.
const conCerosCreg = (numero: string): string => numero.replace(/^(\d+)-(\d{1,2})$/, (_, p: string, n: string) => `${p}-${n.padStart(3, '0')}`)

function deCreg(x: creg.ResolucionCreg): Hallazgo {
  const numero = x.numero ? normalizarNumero(x.numero) : ''
  return {
    ref: { fuente: 'creg', ruta: x.ruta },
    titulo: numero ? `Resolución CREG ${conCerosCreg(numero)} de ${x.anio}` : x.ruta,
    resumen: x.epigrafe,
    url: x.url,
    estado: x.estadoSegunCompilacion,
    ...(numero ? { identidad: { tipo: 'resolucion', numero, anio: x.anio } } : {}),
  }
}

async function enCompilacion(compilacion: creg.Compilacion, c: ConsultaNorma): Promise<Hallazgo[]> {
  const filtro = c.numero ? undefined : c.palabras
  try {
    const r = await creg.buscar(compilacion, filtro, TODAS_DE_UN_ANIO, c.anio)
    return r.items.map(deCreg).filter((h) => esDeLaConsulta(h, c))
  } catch (e) {
    // Un año sin resoluciones derogadas no tiene esa página; en las vigentes sí sería raro y se dice.
    if (e instanceof creg.SinCompilacionError && compilacion === 'derogadas') return []
    throw e
  }
}

async function buscarCreg(c: ConsultaNorma): Promise<Busqueda> {
  if (c.tipo && !tipoCompatible('resolucion', c.tipo)) return { hallazgos: [], cobertura: COBERTURA_CREG }
  const vigentes = await enCompilacion('vigentes', c)
  const hallazgos = vigentes.length ? vigentes : await enCompilacion('derogadas', c)
  const notas = [
    c.anio ? '' : `Sin año, la CREG solo se consultó para ${anioBogota()}: indica anio.`,
    vigentes.length && !c.numero ? 'Hay resoluciones vigentes: no se consultaron las derogadas de esa búsqueda.' : '',
  ].filter(Boolean)
  return { hallazgos, cobertura: COBERTURA_CREG, ...(notas.length ? { nota: notas.join(' ') } : {}) }
}

async function leerCreg(ruta: string): Promise<Lectura> {
  const d = await creg.obtenerTexto(ruta)
  const m = /resolucion_creg_([\d_-]+[a-z]?)_(\d{4})\.htm/i.exec(ruta)
  const titulo = m ? `Resolución CREG ${normalizarNumero(m[1]!)} de ${m[2]!}` : ruta
  return { titulo, url: d.url, texto: d.texto, ficha: d.ficha, notas: d.notas }
}

export const CREG: FuenteNorma = {
  clave: 'creg',
  nombre: 'Gestor Normativo de la CREG',
  buscar: buscarCreg,
  leer: (ref) => leerCreg(refDe(ref, 'creg').ruta),
}

function deDian(d: dian.DocDian): Hallazgo {
  // Su campo `tipo` viene en plural («Resoluciones»); el nombre, no: «Resolución 165 de 2023 DIAN».
  return hallazgoDe(
    { fuente: 'dian', link: d.link },
    { titulo: d.nombre, resumen: d.epigrafe, url: d.url, emisor: d.entidad },
  )
}

// La consulta que arma «Datos identificadores» en la búsqueda avanzada de la propia DIAN: devuelve solo los documentos cuyo nombre trae
// el número y el año (medido el 2026-12-06: 1 resultado en 449 B frente a 1.291 en 520 KB con el texto libre).
const porIdentificacion = (numero: string, anio: string | undefined): string =>
  `(nombre contains (${[...normalizarNumero(numero).split('-'), ...(anio ? [anio] : [])].join(' AND ')}))`

async function buscarDian(c: ConsultaNorma, limite: number): Promise<Busqueda> {
  // El buscador no filtra por tipo ni por año: sin palabras o número no hay consulta que hacer.
  const texto = c.palabras ?? (c.numero ? porIdentificacion(c.numero, c.anio) : '')
  // Llegan tipos mezclados: se piden todas las coincidencias y el tipo se aplica antes de recortar a `limite`.
  const pedidos = c.numero || c.tipo ? TODAS_LAS_DE_LA_DIAN : limite
  const r = await dian.buscar(sinTildes(texto), pedidos)
  const delTipo = filtrarPorTipo(r.items, c.tipo).map(deDian)
  const deLaConsulta = c.numero ? delTipo.filter((h) => esDeLaConsulta(h, c)) : delTipo
  return {
    hallazgos: deLaConsulta.slice(0, limite),
    cobertura: 'El normograma de la DIAN cubre lo tributario, aduanero y cambiario.',
    ...(r.obsoleta ? { nota: 'La red cayó: se sirvió la búsqueda anterior, ya vencida.' } : {}),
  }
}

function tituloDian(link: string): string {
  const m = /^([a-z_]+?)(?:_dian)?_(\d+)_(\d{4})\.html?$/i.exec(link)
  if (!m) return link
  const tipo = m[1]!.replace(/_/g, ' ')
  return `${tipo.charAt(0).toUpperCase()}${tipo.slice(1)} ${normalizarNumero(m[2]!)} de ${m[3]!} (DIAN)`
}

async function leerDian(link: string): Promise<Lectura> {
  const url = dian.urlDocumento(link)
  const r = await pedir(url, 90_000)
  if (r.status !== 200) throw new Error(`El normograma de la DIAN respondió ${r.status} para "${link}".`)
  const doc = await leerDocumentoAvance(url, r.cuerpo)
  if (!doc) return { titulo: tituloDian(link), url, texto: textoDe(cargar(r.cuerpo), 'body'), ficha: [] }
  return { titulo: tituloDian(link), url, texto: doc.texto, ficha: doc.ficha, notas: doc.notas }
}

export const DIAN: FuenteNorma = {
  clave: 'dian',
  nombre: 'Normograma de la DIAN',
  buscar: buscarDian,
  leer: (ref) => leerDian(refDe(ref, 'dian').link),
}
