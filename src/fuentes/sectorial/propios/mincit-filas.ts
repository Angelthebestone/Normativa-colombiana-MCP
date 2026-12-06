import type * as cheerio from 'cheerio/slim'
import type { AnyNode } from 'domhandler'

import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { advertenciaPortalRoto } from '../../../nucleo/respuesta/portal_roto.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { mesDe } from '../../../nucleo/fecha.ts'
import type { ActoSectorial } from '../adaptador.ts'

export const BASE = 'https://www.mincit.gov.co'
const CABECERAS = ['No', 'Archivo', 'Tamaño', 'Fecha de expedición', 'Fecha de publicación'] as const
const FECHA = /^(\d{2})\/(\d{2})\/(\d{4})$/
const FECHA_EN_TITULO = /\b(\d{1,2})\s+de\s+([a-záéíóúñ]+)\s+de\s+((?:19|20)\d{2})\b/i
const NUMERO_DE_ACTO = /^\d{1,6}(?:-\d{1,6})?[:.,;]?$/
const SIN_NUMERO = /^(?:de|del)$/i
const ANIO_EN_TITULO = /\bde\s+((?:19|20)\d{2})\b/i

export type Identidad = { readonly tipo: string; readonly numero: string; readonly anio: string; readonly fecha: string }
export type Leida = { readonly items: ActoSectorial[]; readonly omitidas: number; readonly vacia: boolean }

export function urlDe(href: string): URL | undefined {
  try {
    return new URL(href, BASE)
  } catch {
    return undefined
  }
}

export const esDocumento = (href: string): boolean =>
  /\/getattachment\//i.test(href) || /\/mincit_files\//i.test(href) || /\.pdf(?:$|\?)/i.test(href)

function validarCabecera($: cheerio.CheerioAPI, url: string): void {
  const th = $('table#Listado thead th')
    .map((_, e) => colapsarEspacios($(e).text()))
    .get()
  const mal = CABECERAS.flatMap((c, i) => (th[i] === c ? [] : [`${i + 1}: «${th[i] ?? ''}» en vez de «${c}»`]))
  if (mal.length) throw new CanarioError(`la tabla #Listado de MinCIT (${url}) cambió sus columnas (${mal.join(', ')})`)
}

function fechaISO(texto: string): string {
  const m = FECHA.exec(texto)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ''
}

function fechaDeTitulo(texto: string): string {
  const m = FECHA_EN_TITULO.exec(texto)
  const mes = m ? mesDe(m[2] ?? '') : undefined
  return m && mes !== undefined ? `${m[3]}-${String(mes).padStart(2, '0')}-${(m[1] ?? '').padStart(2, '0')}` : ''
}

function identidadNumerada(titulo: string, fechaCelda: string): Identidad | undefined {
  const partes = titulo.split(/\s+/)
  const i = partes.findIndex((p) => NUMERO_DE_ACTO.test(p))
  if (i <= 0 || SIN_NUMERO.test(partes[i - 1] ?? '')) return undefined
  const tipo = colapsarEspacios(partes.slice(0, i).join(' '))
  const numero = normalizarNumero((partes[i] ?? '').replace(/[:.,;]$/, ''))
  const resto = partes.slice(i + 1).join(' ')
  const anio = ANIO_EN_TITULO.exec(resto)?.[1] ?? FECHA.exec(fechaCelda)?.[3] ?? ''
  if (!tipo || !numero || !anio) return undefined
  const corte = resto.search(/[,.:;]/)
  return { tipo, numero, anio, fecha: fechaDeTitulo(corte >= 0 ? resto.slice(0, corte) : resto) }
}

// Medido el 2026-12-06: 7 de las 12 circulares conjuntas no llevan número («Circular conjunta del 11 de abril de 2020: …»).
function identidadSinNumero(titulo: string): Identidad | undefined {
  const m = /^(.+?)\s+del?\s+(\d{1,2}\s+de\s+[a-záéíóúñ]+\s+de\s+((?:19|20)\d{2}))\b/i.exec(titulo)
  if (!m) return undefined
  return { tipo: colapsarEspacios(m[1] ?? ''), numero: '', anio: m[3] ?? '', fecha: fechaDeTitulo(m[2] ?? '') }
}

const identidadDe = (titulo: string, fechaCelda: string): Identidad | undefined =>
  identidadNumerada(titulo, fechaCelda) ?? identidadSinNumero(titulo)

function actoDe($: cheerio.CheerioAPI, tr: AnyNode): ActoSectorial | null {
  const $tr = $(tr)
  const titulo = colapsarEspacios($tr.find('td').eq(1).text())
  const fechaCelda = colapsarEspacios($tr.find('td').eq(3).text())
  const href = $tr
    .find('a[href]')
    .map((_, a) => $(a).attr('href') ?? '')
    .get()
    .find(esDocumento)
  if (!titulo || href === undefined) return null
  const identidad = identidadDe(titulo, fechaCelda)
  const u = urlDe(href)
  if (!identidad || !u) return null
  const columna = fechaISO(fechaCelda)
  // Medido el 2026-12-06: leyes/1973 da 26/09/2011 como expedición de la Ley 8 de 1973; sin día en el título se deja el año.
  const fecha = identidad.fecha || (columna.startsWith(`${identidad.anio}-`) ? columna : identidad.anio)
  const aviso = advertenciaPortalRoto(titulo, u.toString())
  return {
    tipo: identidad.tipo,
    numero: identidad.numero,
    anio: identidad.anio,
    fecha,
    epigrafe: aviso ? `${titulo} ⚠ ${aviso}` : titulo,
    url: u.toString(),
  }
}

export function leerPagina(cuerpo: string, url: string): Leida {
  const $ = cargar(cuerpo)
  const tabla = $('table#Listado')
  if (!tabla.length) throw new CanarioError(`la página de MinCIT (${url}) no trae la tabla #Listado`)
  validarCabecera($, url)
  const filas = tabla.find('tbody tr')
  const items: ActoSectorial[] = []
  filas.each((_, tr) => {
    const acto = actoDe($, tr)
    if (acto) items.push(acto)
  })
  return { items, omitidas: filas.length - items.length, vacia: filas.length === 0 }
}
