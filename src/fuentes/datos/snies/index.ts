import { paginaDe, type Dato, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { leerHtml, type Nodo } from '../../../nucleo/html/index.ts'
import { cuerpoOk, formulario, pedir, type Respuesta } from '../../../nucleo/http/index.ts'
import { sinDatosPersonales } from '../../../nucleo/parse/cedulas.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes, textoONada } from '../../../nucleo/parse/texto.ts'
import { exigirSinFiltros } from '../filtros.ts'
import type { ConsultaDatos, FiltroDatos } from '../tipos.ts'

const ORIGEN = 'https://hecaa.mineducacion.gov.co'
const PORTAL = `${ORIGEN}/consultaspublicas/programas`
const DETALLE = `${ORIGEN}/consultaspublicas/detallePrograma`
const QUE = 'SNIES — Programas (HECAA, MinEducación)'
const PLAZO = 30_000
const FORM_FILTRO = 'formFiltro'
const CAMPO_NOMBRE_PROGRAMA = 'formFiltro:j_idt48'
const CAMPO_CODIGO_PROGRAMA = 'formFiltro:codigoPrograma'
const BOTON_BUSCAR = 'formFiltro:j_idt81'

type Sesion = { readonly html: string; readonly cookie: string; readonly action: string; readonly viewState: string }

type FilaPrograma = {
  readonly ies: string
  readonly codigoIes?: string
  readonly codigoSnies: string
  readonly nombre: string
  readonly estado?: string
  readonly nivel?: string
  readonly modalidad?: string
  readonly reconocimiento?: string
  readonly formId?: string
  readonly action?: string
  readonly linkId?: string
}

function cookieDe(r: Respuesta, action: string): string {
  if (r.cookies) return r.cookies
  const jsession = /;jsessionid=([^?;#]+)/i.exec(action)?.[1]
  return jsession ? `JSESSIONID=${jsession}` : ''
}

function sesionDe(r: Respuesta, formId: string): Sesion {
  const html = cuerpoOk(r, QUE, 'abrir el buscador de programas')
  const doc = leerHtml(html)
  const action = doc.find(`form#${formId}`).attr('action')
  const viewState = doc.find('input[name="javax.faces.ViewState"]').attr('value')
  if (!action || !viewState) throw new CanarioError(`${QUE}: no se encontró el formulario ${formId} o javax.faces.ViewState`)
  return { html, cookie: cookieDe(r, action), action, viewState }
}

const urlAbsoluta = (action: string): string => new URL(action, ORIGEN).toString().replace(/^http:/, 'https:')

async function enviarForm(sesion: Sesion, campos: Readonly<Record<string, string>>): Promise<Respuesta> {
  return pedir(urlAbsoluta(sesion.action), {
    plazo: PLAZO,
    abreSesion: true,
    ...formulario({ ...campos, 'javax.faces.ViewState': sesion.viewState }, sesion.cookie),
  })
}

let cola: Promise<unknown> = Promise.resolve()

/** Una conversación con el portal cada vez: intercaladas, la ficha respondía 500 (medido el 2026-12-25). */
function enTurno<T>(tarea: () => Promise<T>): Promise<T> {
  const turno = cola.then(tarea)
  cola = turno.catch(() => undefined)
  return turno
}

async function consultarLista(consulta: Readonly<Record<string, string>>): Promise<{ readonly html: string; readonly cookie: string; readonly viewState: string }> {
  const inicio = sesionDe(await pedir(PORTAL, { plazo: PLAZO, abreSesion: true }), FORM_FILTRO)
  // JSF ignora un campo que no conoce y devolvería la lista sin filtrar.
  const falta = [BOTON_BUSCAR, ...Object.keys(consulta)].find((campo) => !inicio.html.includes(`"${campo}"`))
  if (falta) throw new CanarioError(`${QUE}: el formulario ya no trae el campo ${falta}`)
  const r = await enviarForm(inicio, { [FORM_FILTRO]: FORM_FILTRO, [BOTON_BUSCAR]: BOTON_BUSCAR, ...consulta })
  const html = cuerpoOk(r, QUE, 'buscar programas')
  const viewState = leerHtml(html).find('input[name="javax.faces.ViewState"]').attr('value')
  if (!viewState) throw new CanarioError(`${QUE}: la respuesta de búsqueda no trae javax.faces.ViewState`)
  return { html, cookie: r.cookies || inicio.cookie, viewState }
}

function filaDeTr(tr: Nodo): FilaPrograma | undefined {
  const celdas = tr.find('td').mapa((td) => colapsarEspacios(td.text()))
  const codigoSnies = celdas[4]
  const nombre = celdas[5]
  if (!codigoSnies || !/^\d+$/.test(codigoSnies) || !nombre) return undefined
  const form = tr.find('form').first()
  const link = form.find('a').first()
  return {
    ies: celdas[0] ?? 'no publicado',
    codigoIes: textoONada(celdas[1]),
    codigoSnies,
    nombre,
    estado: textoONada(celdas[6]),
    nivel: textoONada(celdas[7]),
    modalidad: textoONada(celdas[8]),
    reconocimiento: textoONada(celdas[9]),
    formId: form.attr('id'),
    action: form.attr('action'),
    linkId: link.attr('id'),
  }
}

function filasDe(html: string): ReadonlyArray<FilaPrograma> {
  const doc = leerHtml(html)
  const tabla = doc.find('table').filter((t) => /C[oó]digo SNIES programa/i.test(t.find('thead').text())).first()
  if (!tabla.length) {
    if (/No se encontraron registros|0 registros/i.test(html)) return []
    throw new CanarioError(`${QUE}: la página de resultados ya no trae la tabla de programas`)
  }
  return tabla.find('tbody tr').mapa(filaDeTr)
}

const registroDe = (f: FilaPrograma): Registro => ({
  id: f.codigoSnies,
  titulo: f.nombre,
  datos: [
    ['Institución (IES)', f.ies],
    ['Código IES', f.codigoIes],
    ['Estado', f.estado],
    ['Nivel académico', f.nivel],
    ['Modalidad', f.modalidad],
    ['Reconocimiento', f.reconocimiento],
  ],
  enlace: PORTAL,
})

async function buscar(filtro: FiltroDatos, { desde, cuantos }: Tramo): Promise<Pagina> {
  // Con tildes HECAA responde vacío aunque el título las lleve (medido el 2026-12-26).
  const texto = sinTildes([filtro.palabras, filtro.tema].filter((x): x is string => Boolean(x?.trim())).join(' ').trim())
  const params: Readonly<Record<string, string>> = /^\d+$/.test(texto) ? { [CAMPO_CODIGO_PROGRAMA]: texto } : texto ? { [CAMPO_NOMBRE_PROGRAMA]: texto } : {}
  const { html } = await enTurno(() => consultarLista(params))
  const filas = filasDe(html)
  return paginaDe(
    filas.slice(desde),
    cuantos,
    registroDe,
    filas.length ? 'Busca por nombre del programa o código SNIES; para el directorio de IES consulta datos_gov (n5yy-8nav).' : undefined,
  )
}

function paresDeDetalle(html: string): ReadonlyArray<Dato> {
  const doc = leerHtml(html)
  const etiquetas = [
    'Código SNIES',
    'Nombre del programa',
    'Estado del programa',
    'Reconocimiento del Ministerio',
    'Nivel académico',
    'Modalidad',
    'Nivel de formación',
    'Número de créditos',
    '¿Cuánto dura el programa?',
    'Título otorgado',
    '¿Cada cuánto se hacen admisiones de estudiantes nuevos?',
    'Nombre Institución',
    'Código IES',
    'Campo amplio',
    'Campo específico',
    'Campo detallado',
    'Área de conocimiento',
    'Núcleo Básico del Conocimiento - NBC',
  ]
  const datos: Dato[] = []
  doc.find('div.row, tr').cada((bloque) => {
    const textos = bloque.children().mapa((h) => colapsarEspacios(h.text())).filter(Boolean)
    if (textos.length < 2) return
    const clave = textos[0]!.replace(/[:!]+$/, '').trim()
    const match = etiquetas.find((e) => e.toLowerCase() === clave.toLowerCase())
    if (match && !datos.some(([k]) => k === match)) datos.push([match, sinDatosPersonales(textos.slice(1).join(' — '))])
  })
  return datos
}

async function leerPrograma(id: string): Promise<Registro | undefined> {
  const { html, cookie, viewState } = await consultarLista({ [CAMPO_CODIGO_PROGRAMA]: id })
  const fila = filasDe(html).find((f) => f.codigoSnies === id)
  if (!fila) return undefined
  if (!fila.formId || !fila.action || !fila.linkId) return registroDe(fila)
  const sesion: Sesion = { html, cookie, action: fila.action, viewState }
  await enviarForm(sesion, { [fila.formId]: fila.formId, [fila.linkId]: fila.linkId })
  // El portal devuelve Location en http://; se fuerza https:// conservando la cookie de sesión.
  const rDet = await pedir(DETALLE, { plazo: PLAZO, abreSesion: true, cabeceras: cookie ? { Cookie: cookie } : undefined })
  const htmlDet = cuerpoOk(rDet, QUE, `leer el detalle del programa ${id}`)
  const extras = paresDeDetalle(htmlDet)
  const base = registroDe(fila)
  const combinados: ReadonlyArray<Dato> = extras.length >= 3 ? extras : base.datos
  return {
    id: fila.codigoSnies,
    titulo: fila.nombre,
    datos: combinados,
    enlace: PORTAL,
    notas: ['Información pública reportada por la institución al SNIES (HECAA).'],
  }
}

async function leer(id: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  exigirSinFiltros(extra, () => 'Un programa del SNIES es una ficha, no filas: no admite palabras, territorio, desde ni hasta. Busca otro programa sin ref con fuente="snies".')
  return enTurno(() => leerPrograma(id))
}

export const SNIES: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'snies',
    dominio: 'datos',
    nombre: 'SNIES — Programas (HECAA)',
    portal: PORTAL,
    cobertura: 'Registro público de programas de educación superior en Colombia (HECAA / MinEducación): código SNIES, institución, estado, reconocimiento, créditos, duración, título, modalidad y clasificación CINE/NBC.',
    limitaciones: 'Consulta el buscador público por nombre de programa o código SNIES (hasta 200 resultados por búsqueda). El listado de IES está en datos_gov (n5yy-8nav).',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '1',
  esId: (id) => /^\d{1,7}$/.test(id),
  buscar,
  leer,
}
