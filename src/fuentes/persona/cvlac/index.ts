import type { Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { leerHtml, type Nodo } from '../../../nucleo/html/index.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { notaPorNombre, paginarPorTramo, palabrasDeNombre, resumir, textoNodo } from '../seleccion.ts'
import type { FiltroPersona } from '../tipos.ts'

const BUSCADOR = 'https://scienti.minciencias.gov.co/ciencia-war/enRecursoHumanoBusqueda.do'
const VISUALIZADOR = 'https://scienti.minciencias.gov.co/cvlac/visualizador/generarCurriculoCv.do?cod_rh='
const QUE = 'CvLAC / ScienTI (Minciencias)'
const ID_RH = /^\d{10}$/
// El código RH va con ceros delante (medido el 2026-12-24); otro número es una tarjeta o una cédula y no se envía.
const COD_RH = /^000\d{7}$/
const POR_PAGINA = 15
const MAX_ITEMS = 8
// El portal escribe el periodo pegado: «Juniode2015».
const PERIODO_PEGADO = /(Enero|Febrero|Marzo|Abril|Mayo|Junio|Julio|Agosto|Septiembre|Octubre|Noviembre|Diciembre)de ?(\d{4})/g

const CONTEOS: ReadonlyArray<readonly [string, string]> = [
  ['artículos', 'articulos'],
  ['libros', 'libros'],
  ['capítulos', 'capitulos'],
  ['patentes', 'patentes'],
]

function parsearBusqueda(html: string): { readonly registros: ReadonlyArray<Registro>; readonly total: number } {
  if (/No se encontraron resultados/i.test(html)) return { registros: [], total: 0 }
  const totalTxt = /Resultados\s+[\d.]+\s*-\s*[\d.]+\s+de\s+([\d.]+)/i.exec(html)?.[1]
  if (!totalTxt && !/cod_rh=\d{10}/i.test(html)) {
    throw new CanarioError(`${QUE}: el buscador ya no trae el contador de resultados ni enlaces cod_rh`)
  }
  const filas = leerHtml(html).find('tr[id^="investigadores_row"]')
  if (!filas.length) throw new CanarioError(`${QUE}: la tabla ya no trae filas investigadores_row`)
  const registros = filas.mapa((tr) => {
    const id = /cod_rh=(\d{10})/i.exec(tr.find('a[href*="cod_rh="]').attr('href') ?? '')?.[1]
    const tds = tr.find('td').mapa((td) => textoNodo(td) ?? '')
    const titulo = tds[1]
    if (!id || !titulo) throw new CanarioError(`${QUE}: una fila no trae cod_rh o nombre`)
    return { id, titulo, datos: [['Código RH', id], ['Nacionalidad', tds[2] || undefined], ['Categoría', tds[3] || undefined]] as const, enlace: `${VISUALIZADOR}${id}` }
  })
  return { registros, total: totalTxt ? Number(totalTxt.replace(/\./g, '')) : registros.length }
}

async function pedirPagina(nombre: string, pagina: number): Promise<{ readonly registros: ReadonlyArray<Registro>; readonly total: number }> {
  // Sin AND casa cualquiera de las palabras, y el portal lee ISO-8859: una tilde en UTF-8 daba 1 resultado de 525 (medido el 2026-12-24).
  const params = new URLSearchParams({ txtNamesRh: palabrasDeNombre(nombre).join(' AND '), Submit: 'Buscar', investigadores_p_: String(pagina), investigadores_mr_: String(POR_PAGINA) })
  const r = await pedir(`${BUSCADOR}?${params.toString()}`, { plazo: 20_000 })
  return parsearBusqueda(cuerpoOk(r, QUE, 'buscar'))
}

// La tabla va pegada a su ancla; next('table') evita contar la sección siguiente cuando una está vacía (medido el 2026-12-25).
const porAncla = (doc: Nodo, ancla: string): Nodo => doc.find(`a[name="${ancla}"]`).next('table')
const porTitulo = (doc: Nodo, titulo: RegExp): Nodo => doc.find('h3').filter((h) => titulo.test(textoNodo(h) ?? '')).first().closest('table')

const resumirBloque = (tabla: Nodo, etiqueta: RegExp): string | undefined => {
  // El portal pega el valor justo tras el cierre de la etiqueta (p. ej. <i>Activa:</i>Si).
  tabla.find('i').insertar(' ', 'detras')
  return resumir(tabla.find('tr').mapa((tr) => textoNodo(tr)?.replace(PERIODO_PEGADO, '$1 de $2')).filter((v) => !etiqueta.test(v)), MAX_ITEMS, ' | ')
}

function parsearCv(id: string, html: string): Registro | undefined {
  if (!/CvLAC\s*-\s*RG/i.test(html)) throw new CanarioError(`${QUE}: el visualizador ya no muestra la plantilla CvLAC`)
  const doc = leerHtml(html)
  const datosGenerales = porAncla(doc, 'datos_generales')
  if (!datosGenerales.length) return undefined
  const filas = datosGenerales.find('tr').mapa((tr) => tr.find('td').mapa((td) => textoNodo(td) ?? '')).filter((c) => c.length >= 2)
  const campo = (re: RegExp): string | undefined => filas.find(([k]) => re.test(k ?? ''))?.[1] || undefined
  const titulo = campo(/^Nombre$/i)
  if (!titulo) throw new CanarioError(`${QUE}: datos_generales ya no trae la fila Nombre`)
  // Se omite explícitamente Sexo y cualquier dato de contacto o identificación.
  const produccion = CONTEOS.flatMap(([k, ancla]) => {
    const n = porAncla(doc, ancla).find('blockquote').length
    return n ? [`${k}: ${n}`] : []
  }).join(', ')
  return {
    id,
    titulo,
    datos: [
      ['Código RH', id],
      ['Nombre en citaciones', campo(/Nombre en citaciones/i)],
      ['Categoría', campo(/^Categor/i)],
      ['Par evaluador', /Par evaluador reconocido/i.test(datosGenerales.text()) ? 'Sí (reconocido por Minciencias)' : undefined],
      ['Nacionalidad', campo(/^Nacionalidad$/i)],
      ['ORCID', /https?:\/\/orcid\.org\/[\dX-]{15,24}/i.exec(html)?.[0]],
      ['Formación académica', resumirBloque(porAncla(doc, 'formacion_acad'), /^Formaci[oó]n Acad[eé]mica$/i)],
      ['Áreas de actuación', resumirBloque(porTitulo(doc, /^Áreas de actuación$/i), /^Áreas de actuación$/i)],
      ['Líneas de investigación', resumirBloque(porTitulo(doc, /^Líneas de investigación$/i), /^Líneas de investigación$/i)],
      ['Producción registrada (conteo)', produccion || undefined],
    ],
    enlace: `${VISUALIZADOR}${id}`,
  }
}

async function leer(id: string): Promise<Registro | undefined> {
  // abreSesion: sin copia en disco, porque el currículo trae sexo y datos que no se muestran.
  const r = await pedir(`${VISUALIZADOR}${id}`, { plazo: 20_000, abreSesion: true })
  return r.status === 404 ? undefined : parsearCv(id, cuerpoOk(r, QUE, 'leer el currículo'))
}

function noAplica({ nombre, registro }: FiltroPersona): string | undefined {
  if (nombre !== undefined || COD_RH.test(registro ?? '')) return undefined
  return 'CvLAC no busca por número de registro profesional, solo por nombre o por su código RH tal como lo publica (10 cifras que empiezan en 000): no se consultó.'
}

async function buscar(filtro: FiltroPersona, tramo: Tramo): Promise<Pagina> {
  if (filtro.nombre === undefined) {
    const cv = tramo.desde === 0 ? await leer(filtro.registro ?? '') : undefined
    return { registros: cv ? [cv] : [], hayMas: false, nota: filtro.profesion === undefined ? undefined : 'No filtra por profesión.' }
  }
  const nombre = filtro.nombre
  return { ...(await paginarPorTramo(tramo, POR_PAGINA, (p) => pedirPagina(nombre, p + 1))), nota: notaPorNombre(filtro) }
}

export const CVLAC: Portal<FiltroPersona> = {
  descriptor: {
    clave: 'cvlac',
    dominio: 'persona',
    nombre: 'CvLAC / ScienTI (Minciencias)',
    portal: 'https://scienti.minciencias.gov.co/ciencia-war/jsp/enRecurso/IndexRecursoHumano.jsp',
    cobertura: 'Hojas de vida públicas de investigadores del sistema ScienTI / CvLAC de Minciencias (buscador Ciencia y Tecnología para Todos y visualizador por cod_rh): categoría, formación, áreas, líneas, ORCID y conteos de producción. No trae la experiencia laboral.',
    limitaciones: 'Solo lista hojas de vida cuyos titulares aceptaron hacerlas públicas; los datos son autorreportados y la categoría corresponde a la última convocatoria publicada. No se exponen sexo, documento, correos, teléfonos ni direcciones.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '0000864862',
  esId: (id: string): boolean => ID_RH.test(id),
  noAplica,
  buscar,
  leer,
}
