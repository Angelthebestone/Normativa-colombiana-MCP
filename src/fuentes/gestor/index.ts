import { Memoria, recordando, TTL_BUSQUEDA_MS } from '../../nucleo/cache/memoria.ts'
import { idTipo } from '../../nucleo/citas/index.ts'
import { cuerpoPdf, textoDeWord } from '../../nucleo/documento/lectura.ts'
import { primerAnio } from '../../nucleo/fecha.ts'
import { leerHtml, type Nodo } from '../../nucleo/html/index.ts'
import { pedir, pedirBytes, type Respuesta } from '../../nucleo/http/index.ts'
import { citaNorma } from '../../nucleo/norma/cita_oficial.ts'
import { type ConsultaNorma, refATexto, type Busqueda, type FuenteNorma, hallazgoDe, type Lectura, refDe } from '../../nucleo/norma/fuente.ts'
import { segmentar } from '../../nucleo/norma/documento.ts'
import { identidadDeTitulo, normalizarTipo } from '../../nucleo/norma/identidad.ts'
import { institucionDe, normalizarNombre } from '../../nucleo/norma/cobertura.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar, IMAGEN_NO_REPRODUCIDA, textoDe } from '../../nucleo/parse/limpieza.ts'
import { avisoSinTexto, CARACTERES_MINIMOS_DE_TEXTO, pdfEsEscaneo } from '../../nucleo/parse/pdf.ts'
import { quitarStopwords, terminosSignificativos } from '../../nucleo/parse/stopwords.ts'
import { colapsarEspacios, paraComparar, sinTildes } from '../../nucleo/parse/texto.ts'
import { mensajeDe, registrar } from '../../nucleo/registro.ts'

const BASE_GESTOR = 'https://www.funcionpublica.gov.co/eva/gestornormativo'

export async function traer(url: string, siNoExiste = 'El portal redirigió la consulta en vez de responderla.'): Promise<string> {
  let r: Respuesta
  try {
    r = await pedir(url)
  } catch (e) {
    throw new Error(`No se pudo contactar el Gestor Normativo (${mensajeDe(e)}). Revisa tu conexión o intenta más tarde: el portal a veces está en mantenimiento.`)
  }
  if (r.status >= 300 && r.status < 400) throw new Error(siNoExiste)
  if (r.status !== 200) throw new Error(`El portal respondió ${r.status}.`)
  return r.cuerpo
}

type Opcion = { readonly id: string; readonly nombre: string; readonly comparable: string }
type Catalogos = { readonly tipos: ReadonlyArray<Opcion>; readonly entidades: ReadonlyArray<Opcion> }

let guardados: Catalogos | undefined

async function catalogos(): Promise<Catalogos> {
  if (guardados) return guardados
  const pagina = leerHtml(await traer(`${BASE_GESTOR}/consulta_avanzada.php`))
  const opciones = (id: string): Opcion[] => {
    const lista = pagina.find(`#${id}`)
    if (!lista.length) throw new CanarioError(`no existe el select #${id} en la consulta avanzada`)
    return lista
      .find('option')
      .mapa((o) => ({ id: (o.attr('value') ?? '').trim(), nombre: o.text().trim() }))
      .filter((o) => o.id && o.nombre)
      .map((o) => ({ ...o, comparable: normalizarNombre(o.nombre) }))
  }
  const c = { tipos: opciones('tipodoc'), entidades: opciones('entidad1') }
  if (c.tipos.length < 10) throw new CanarioError(`el catálogo de tipos trae ${c.tipos.length} opciones`)
  return (guardados = c)
}

async function idDeTipo(tipo: string): Promise<string | undefined> {
  if (/^\d+$/.test(tipo)) return tipo
  const buscado = paraComparar(tipo)
  const { tipos } = await catalogos()
  return (tipos.find((o) => o.comparable === buscado) ?? tipos.find((o) => o.comparable.includes(buscado)))?.id
}

// Cómo rotula el portal a las entidades que no se llaman como su alias.
const ROTULOS: Readonly<Record<string, ReadonlyArray<string>>> = {
  mintrabajo: ['Ministerio de Trabajo', 'Ministerio del Trabajo'],
  minagricultura: ['Ministerio de Agricultura y Desarrollo Rural'],
}

async function entidadesDe(institucion: string): Promise<string[]> {
  const i = institucionDe(institucion)
  if (!i) return []
  const nombres = new Set((ROTULOS[i.id] ?? i.alias).map(normalizarNombre))
  return (await catalogos()).entidades.filter((e) => nombres.has(e.comparable)).map((e) => e.id)
}

export type Resultado = { readonly id: string; readonly titulo: string; readonly resumen: string; readonly url: string }

export type Filtros = { readonly palabras?: string; readonly tipo?: string; readonly numero?: string; readonly anio?: string; readonly institucion?: string }

type Encontrado = { readonly items: ReadonlyArray<Resultado>; readonly nota?: string; readonly omitida?: string }

const TIPDOC_ACTO_LEGISLATIVO = String(idTipo('acto legislativo'))
const guardadas = new Memoria<ReadonlyArray<Resultado>>({ entradas: 128 })

function leerResultados(html: string, termino: string): Resultado[] {
  const declarados = /encontrados:\s*(\d+)/i.exec(html)?.[1]
  if (!declarados) throw new CanarioError('no aparece "Número de documentos encontrados"')
  const aguja = paraComparar(termino)
  const porId = new Map<string, Resultado>()
  cargar(html).find('a[href*="norma.php?i="]').cada((a) => {
    const id = (a.attr('href') ?? '').replace(/\D/g, '')
    if (!id || porId.has(id)) return
    const textos = (selector: string): string[] => a.find(selector).mapa((n) => colapsarEspacios(n.text())).filter(Boolean)
    const items = textos('li')
    const parrafos = items.length ? items : textos('p')
    const resumen = (aguja && parrafos.find((t) => paraComparar(t).includes(aguja))) || parrafos.join(' ')
    const todo = colapsarEspacios(a.text())
    const titulo = colapsarEspacios(a.find('h5').text()) || (resumen && todo.endsWith(resumen) ? todo.slice(0, -resumen.length) : todo).trim()
    porId.set(id, { id, titulo, resumen, url: `${BASE_GESTOR}/norma.php?i=${id}` })
  })
  if (Number(declarados) > 0 && !porId.size) throw new CanarioError('hay resultados pero ningún enlace de norma')
  return [...porId.values()]
}

async function consultar(p: URLSearchParams, termino = ''): Promise<ReadonlyArray<Resultado>> {
  const consulta = new URLSearchParams([...p, ['t', 'ejecuta_busqueda_avanzada2']]).toString()
  const clave = `${consulta}|${termino}`
  const guardada = guardadas.obtener(clave)
  if (guardada) return guardada
  const items = leerResultados(await traer(`${BASE_GESTOR}/gestion/funphp/funajax.php?${consulta}`), termino)
  return items.length ? guardadas.poner(clave, items, TTL_BUSQUEDA_MS) : items
}

const avisoPalabrasVacias = (palabras: string): string[] => {
  const { descartadas } = quitarStopwords(palabras)
  return descartadas.length ? [`Se ignoraron palabras vacías (${descartadas.join(', ')}): el buscador del portal las une con OR e inundan el resultado.`] : []
}

const entero = (v: string | undefined): string => String(Number((v ?? '').replace(/\D/g, '')) || '')

// El portal compara nrodoc al pie de la letra: «003» y «3» son búsquedas distintas (medido el 2026-12-29).
const numeroEscrito = (v = ''): string => (/^\s*\d+\s*$/.test(v) ? v.trim() : entero(v))

const ANCHOS_CON_CEROS = [2, 3, 4] as const

/** Las otras maneras de escribir un número corto. Del acto legislativo, el portal solo usa dos cifras. */
function otrasFormas(numero: string, tipo: string | null): string[] {
  if (!/^\d{1,4}$/.test(numero)) return []
  const sinCeros = String(Number(numero))
  const anchos = tipo === TIPDOC_ACTO_LEGISLATIVO ? ANCHOS_CON_CEROS.slice(0, 1) : ANCHOS_CON_CEROS
  return [...new Set([sinCeros, ...anchos.map((a) => sinCeros.padStart(a, '0'))])].filter((forma) => forma !== numero)
}

// Se prueban todas y no solo la primera que responda: con «03» y «003» salen las dos y no se elige.
async function conOtrasFormas(p: URLSearchParams, palabras: string): Promise<{ readonly usados: URLSearchParams; readonly items: ReadonlyArray<Resultado> }> {
  const halladas: { usados: URLSearchParams; items: ReadonlyArray<Resultado> }[] = []
  for (const forma of otrasFormas(p.get('nrodoc') ?? '', p.get('tipdoc'))) {
    const usados = con(p, 'nrodoc', forma)
    const items = await consultar(usados, palabras)
    if (items.length) halladas.push({ usados, items })
  }
  return { usados: halladas[0]?.usados ?? p, items: sinRepetir(halladas.flatMap((h) => h.items)) }
}

async function parametros(f: Filtros): Promise<{ p: URLSearchParams; notas: string[] }> {
  const id = f.tipo && (await idDeTipo(f.tipo))
  const campos = { palabras: f.palabras && quitarStopwords(f.palabras).usadas, tipdoc: id, nrodoc: numeroEscrito(f.numero), ano: entero(f.anio) }
  const notas = f.palabras ? avisoPalabrasVacias(f.palabras) : []
  if (f.tipo && !id) notas.push(`El Gestor no tiene el tipo "${f.tipo}"; se buscó sin filtrar por tipo.`)
  return { p: new URLSearchParams(Object.entries(campos).filter((c): c is [string, string] => Boolean(c[1]))), notas }
}

const con = (p: URLSearchParams, campo: string, valor: string): URLSearchParams => {
  const q = new URLSearchParams(p)
  q.set(campo, valor)
  return q
}

const sinRepetir = (items: ReadonlyArray<Resultado>): Resultado[] => [...new Map([...items].reverse().map((i) => [i.id, i])).values()].reverse()

const henoDe = (i: Resultado): string => paraComparar(`${i.titulo} ${i.resumen}`)

async function buscarPorEntidad(f: Filtros, entidades: ReadonlyArray<string>): Promise<Encontrado> {
  const { palabras = '', ...resto } = f
  const { p, notas } = await parametros(resto)
  const items: Resultado[] = []
  for (const entidad of entidades) items.push(...(await consultar(con(p, 'entidad1', entidad))))
  const terminos = terminosSignificativos(palabras)
  if (terminos.length) {
    notas.push('El Gestor no combina entidad y palabras (medido el 2026-12-04: devuelve 0); se listó la entidad y se filtraron las palabras en título y resumen.')
  } else notas.push(...avisoPalabrasVacias(palabras))
  const filtrados = sinRepetir(items).filter((i) => terminos.every((t) => henoDe(i).includes(t)))
  return { items: filtrados, nota: notas.join(' ') || undefined }
}

// El portal trata la palabra con tilde y sin ella como búsquedas distintas.
async function conVarianteSinTildes(p: URLSearchParams, palabras: string, items: ReadonlyArray<Resultado>): Promise<Encontrado> {
  const usadas = p.get('palabras') ?? ''
  if (sinTildes(usadas) === usadas) return { items }
  try {
    const unidos = sinRepetir([...items, ...(await consultar(con(p, 'palabras', sinTildes(usadas)), palabras))])
    if (unidos.length === items.length) return { items }
    return { items: unidos, nota: 'Se unieron los resultados con y sin tildes: el portal los trata como búsquedas distintas.' }
  } catch (e) {
    registrar({ evento: 'gestor_busqueda_sin_tildes', error: mensajeDe(e) })
    return { items }
  }
}

function ordenadosPorPalabras(items: ReadonlyArray<Resultado>, palabras: string, pedidas: string): { items: ReadonlyArray<Resultado>; notas: string[] } {
  const terminos = terminosSignificativos(palabras)
  if (!items.length || !palabras) return { items, notas: [] }
  const contados = items.map((item) => ({ item, heno: henoDe(item) })).map((x) => ({ ...x, n: terminos.filter((t) => x.heno.includes(t)).length }))
  const completas = contados.filter((c) => c.n === terminos.length).length
  const ausentes = pedidas.split(' ').filter((t) => t && !contados.some((c) => c.heno.includes(paraComparar(t))))
  const notas = [
    terminos.length > 0 &&
      completas < items.length &&
      `${completas} de ${items.length} resultado(s) contienen ${terminos.length > 1 ? `las ${terminos.length} palabras` : 'la palabra'} en título o resumen (el portal busca también en otros campos y une con OR); van primero los que cubren más.`,
    ausentes.length > 0 &&
      `Atención: ${ausentes.map((t) => `"${t}"`).join(' y ')} ${ausentes.length === 1 ? 'no aparece' : 'no aparecen'} en ningún resultado — el portal une los términos con OR, así que coincidió solo el resto.`,
  ].filter((n) => n !== false)
  return { items: contados.sort((a, b) => b.n - a.n).map((c) => c.item), notas }
}

export async function buscar(f: Filtros): Promise<Encontrado> {
  if (f.institucion && !f.numero) {
    const entidades = await entidadesDe(f.institucion)
    if (entidades.length) return buscarPorEntidad(f, entidades)
    const omitida = `El catálogo del Gestor no tiene una entidad para "${f.institucion}": se omitió este paso en vez de buscar sin filtro y devolver normas de otra entidad.`
    return { items: [], omitida }
  }
  const { p, notas } = await parametros(f)
  if (!p.size) throw new Error('Indica al menos un filtro o unas palabras para buscar.')
  const palabras = f.palabras ?? ''
  let usados = p
  let items = await consultar(p, palabras)
  if (!items.length) ({ usados, items } = await conOtrasFormas(p, palabras))
  const unidos = await conVarianteSinTildes(usados, palabras, items)
  const orden = ordenadosPorPalabras(unidos.items, palabras, p.get('palabras') ?? '')
  return { items: orden.items, nota: [...notas, unidos.nota, ...orden.notas].filter(Boolean).join(' ') || undefined }
}

type Enlace = { readonly rotulo: string; readonly ruta: string }

export type Norma = {
  readonly titulo: string
  readonly fechas: Readonly<Record<string, string>>
  readonly texto: string
  readonly anexos: ReadonlyArray<Enlace & { readonly articulo: string }>
}

// Cada anexo deja una marca en el texto: el artículo donde cae es su dueño.
function marcarAnexos(pagina: Nodo): Enlace[] {
  const enlaces: Enlace[] = []
  pagina.find('div.descripcion-contenido a[href^="documentos/"]').cada((a) => {
    const ruta = a.attr('href') ?? ''
    if (!/^documentos\/[A-Za-z0-9_.%()+-]+\.(?:pdf|docx?)$/i.test(ruta)) return
    const texto = colapsarEspacios(a.text())
    a.insertar(` ⟦ANEXO ${enlaces.length}⟧`, 'detras')
    enlaces.push({ rotulo: /^https?:/i.test(texto) || !texto ? ruta.slice('documentos/'.length) : texto, ruta })
  })
  return enlaces
}

function anexosPorArticulo(texto: string, enlaces: ReadonlyArray<Enlace>): Norma['anexos'] {
  if (!enlaces.length) return []
  const dueno = new Map(segmentar(texto).bloques.flatMap((b) => [...b.texto.matchAll(/⟦ANEXO (\d+)⟧/g)].map((m) => [Number(m[1]), b.rotulo] as const)))
  const unicos = new Map<string, Enlace & { articulo: string }>()
  enlaces.forEach((e, i) => {
    const articulo = dueno.get(i) ?? ''
    const clave = `${articulo}|${e.ruta}`
    if (!unicos.has(clave)) unicos.set(clave, { articulo, ...e })
  })
  return [...unicos.values()]
}

// El portal guarda el texto anterior y la jurisprudencia de cada artículo tras un botón.
function aplanarPestanas(pagina: Nodo): void {
  pagina.find('button[onclick*="mostrar_ocultar_jurisprudencia"]').cada((boton) => {
    const tarjeta = pagina.find(`#juris${/\((\d+)\)/.exec(boton.attr('onclick') ?? '')?.[1] ?? ''}`)
    const cabecera = tarjeta.children('.card-header')
    const rotulo = cabecera.text()
    cabecera.reemplazar()
    if (/norma anterior/i.test(boton.text())) {
      tarjeta.insertar('TEXTO ANTERIOR:\n', 'dentro')
      tarjeta.insertar('\nFIN DEL TEXTO ANTERIOR\n', 'detras')
    } else if (/texto anterior/i.test(rotulo)) {
      // Solo lo dice la tarjeta (Código Penal, art. 73): se rotula en su renglón sin ocultarlo, porque ahí está la única marca «INEXEQUIBLE» (medido el 2026-12-29).
      tarjeta.find('p').first().insertar('[La página lo rotula «Texto Anterior»] ', 'dentro')
      tarjeta.insertar('\n[Fin de lo que la página rotula «Texto Anterior»]\n', 'detras')
    }
    boton.reemplazar()
  })
}

// Casi todo el párrafo en cursiva: queda fuera el espacio o el signo suelto que Word deja sin marcar.
const enCursiva = (p: Nodo): boolean => p.find('em, i').text().trim().length >= 0.8 * p.text().trim().length

// El Gestor también publica la redacción anterior en cursiva, rotulada «Texto anterior»: acaba donde acaba la cursiva (Ley 769 arts. 37 y 131, medido el 2026-12-29).
function marcarTextoAnteriorCursiva(pagina: Nodo): void {
  let ultimo: Nodo | undefined
  let esPrimero = true
  const cerrar = (): void => {
    ultimo?.insertar('\nFIN DEL TEXTO ANTERIOR\n', 'detras')
    ultimo = undefined
    esPrimero = true
  }
  pagina.find('div.descripcion-contenido p, div.col-lg-9 p').cada((p) => {
    const t = p.text().trim()
    if (!t) return
    // La redacción anterior puede abrir con su «ARTÍCULO N»; otro más adelante ya es el artículo siguiente.
    if (!enCursiva(p) || (ultimo && !esPrimero && /^ART[IÍ]CULO\s+\d/i.test(t))) return cerrar()
    if (ultimo) {
      ultimo = p
      esPrimero = false
    } else if (/^texto anterior\b/i.test(t)) {
      p.insertar('TEXTO ANTERIOR:\n', 'dentro')
      ultimo = p
    }
  })
  cerrar()
}

// Word parte la línea de HTML entre «ARTÍCULO» y su número (Acto Legislativo 1 de 1968, medido el 2026-12-29).
const ROTULO_PARTIDO = /^(ART[IÍ]CULO|Art[ií]culo)[ \t]*\n[ \t]*(\d+[ \t]*[.º°o])/gm
// El Gestor parte «Artículo 361» y «. Derogaciones.» en dos nodos (Ley 685 de 2001, medido el 2026-12-29).
const PUNTO_TRAS_NUMERO = /^((?:ART[IÍ]CULO|Art[ií]culo)[ \t]+\d+[A-Za-z]?)[ \t]*\n(?:[ \t]*\n)*[ \t]*\.[ \t]*/gm

// El Gestor dice con subrayado y cursiva qué aparte es exequible o inexequible: solo importan donde una nota lo menciona.
const RESALTES = [
  { selector: 'u', abre: '\uE000', cierra: '\uE001', huecos: /[\uE000\uE001]/g, mencion: /subrayad/i, marca: '__' },
  { selector: 'em, i', abre: '\uE002', cierra: '\uE003', huecos: /[\uE002\uE003]/g, mencion: /cursiva/i, marca: '^^' },
] as const

const COMIENZO_DE_ARTICULO = /(?=^[\uE000-\uE003 ]*(?:ART[IÍ]CULO|Art[ií]culo)\.?[\uE000-\uE003 ]*\d)/m

function senalarResaltes(pagina: Nodo): void {
  const contenido = pagina.find('div.descripcion-contenido, div.col-lg-9')
  for (const { selector, abre, cierra } of RESALTES) {
    // De dentro afuera: al volver texto un resalte exterior se llevaría la marca del interior.
    for (const resalte of contenido.find(selector).mapa((n) => n).reverse()) {
      const [, antes = '', dicho = '', despues = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(resalte.textoConSaltos()) ?? []
      if (dicho) resalte.reemplazar(`${antes}${abre}${dicho}${cierra}${despues}`)
    }
  }
}

/** Cada artículo conserva la marca de la que habla su propia nota y pierde la otra. */
const marcarResaltes = (texto: string): string =>
  texto
    .split(COMIENZO_DE_ARTICULO)
    .map((articulo) => RESALTES.reduce((t, r) => t.replace(r.huecos, r.mencion.test(t) ? r.marca : ''), articulo))
    .join('')

const DOCTRINA_EN_EL_TITULO = /^\s*(?:concepto|oficio|doctrina)\b/i
// La frase puede venir partida en dos renglones.
const CIERRE_DE_CONCEPTO = /\b(?:anterior|presente)\s+concepto\s+se\s+(?:emite|imparte|rinde|expide)\b/i

// El portal titula «Acto Legislativo» algunos conceptos, que abren con radicado y dicen que se emiten como concepto (medido el 2026-12-29).
function tituloDe(portal: string, texto: string): string {
  const i = identidadDeTitulo(portal)
  const esConcepto = !DOCTRINA_EN_EL_TITULO.test(portal) && /Radicado\s*No\.?\s*:/i.test(texto.slice(0, 3000)) && CIERRE_DE_CONCEPTO.test(texto)
  return i && esConcepto ? `Concepto ${i.numero} de ${i.anio} (el Gestor lo titula «${portal}»)` : portal
}

const leerNorma = recordando((html): Norma => {
  const pagina = cargar(html)
  const rotulado = pagina.find('h2.titulo-norma').text().trim()
  if (!rotulado) throw new CanarioError('no se encontró h2.titulo-norma')
  const fechas = pagina.find('#collapseOne p').mapa((p) => /^([^:]+):([\s\S]*)$/.exec(p.text().trim()))
  const enlaces = marcarAnexos(pagina)
  pagina.find('div.descripcion-contenido img, div.col-lg-9 img').cada((img) => {
    const src = img.attr('src')
    if (src) img.reemplazar(`${IMAGEN_NO_REPRODUCIDA} (tabla, fórmula o gráfico): ${new URL(src, `${BASE_GESTOR}/`)}]`)
  })
  aplanarPestanas(pagina)
  marcarTextoAnteriorCursiva(pagina)
  if (/subrayad|cursiva/i.test(html)) senalarResaltes(pagina)
  const bruto = textoDe(pagina.find('div.descripcion-contenido')) || textoDe(pagina.find('div.col-lg-9'))
  const marcado = marcarResaltes(bruto).replace(ROTULO_PARTIDO, '$1 $2').replace(PUNTO_TRAS_NUMERO, '$1. ')
  const titulo = tituloDe(rotulado, marcado)
  return {
    titulo,
    fechas: Object.fromEntries(fechas.map(([, campo, valor]) => [campo!.trim(), valor!.trim()])),
    texto: marcado.replace(/ ?⟦ANEXO \d+⟧/g, ''),
    anexos: anexosPorArticulo(marcado, enlaces),
  }
})

export type DocumentoTematico = { readonly tema: string; readonly subtema: string; readonly titulo: string; readonly id: string; readonly url: string }

type Tematica = {
  readonly declarados: number
  readonly normas: ReadonlyArray<DocumentoTematico>
  readonly conceptos: ReadonlyArray<DocumentoTematico>
  readonly jurisprudencia: number
}

const COLUMNAS = ['normas', 'conceptos', 'jurisprudencia'] as const
const LLAMADA = /info_restrictor\('([^']*)','([^']*)','([^']*)',\d+,(\d+)\)/

const documentosDe = (celda: Nodo): DocumentoTematico[] =>
  celda.find('a[onclick]').mapa((a) => {
    const [, tema = '', subtema = '', titulo = '', id] = LLAMADA.exec(a.attr('onclick') ?? '') ?? []
    if (!id) return null
    return { tema: colapsarEspacios(tema), subtema: colapsarEspacios(subtema), titulo: colapsarEspacios(titulo), id, url: `${BASE_GESTOR}/norma.php?i=${id}` }
  })

/** Las normas, conceptos y providencias que el Gestor clasifica bajo un tema. */
export async function tematica(texto: string): Promise<Tematica> {
  const pagina = cargar(await traer(`${BASE_GESTOR}/consulta-tematica.php?${new URLSearchParams({ texto })}`))
  const declarados = Number(/temas y subtemas encontrados:\s*(\d+)/i.exec(pagina.text())?.[1])
  if (!Number.isInteger(declarados)) throw new CanarioError('no aparece "Número de temas y subtemas encontrados" en la consulta temática')
  if (declarados === 0) return { declarados, normas: [], conceptos: [], jurisprudencia: 0 }
  const rotulos = pagina.find('thead').first().find('th').mapa((th) => paraComparar(colapsarEspacios(th.text())))
  const columnas = COLUMNAS.map((c) => rotulos.indexOf(c))
  if (columnas.includes(-1)) throw new CanarioError('la tabla de la consulta temática no trae las columnas Tema, Normas, Jurisprudencia y Conceptos')
  const filas = pagina.find('tr').mapa((tr) => tr.children('td')).filter((celdas) => celdas.length > Math.max(...columnas))
  if (!filas.length) throw new CanarioError(`la consulta temática anuncia ${declarados} temas y subtemas pero ninguna fila de resultados`)
  const [normas, conceptos, providencias] = columnas.map((c, i) => {
    const clave = (d: DocumentoTematico): string => (i === 2 ? d.id : `${d.tema}\0${d.subtema}\0${d.id}`)
    const unicos = new Map<string, DocumentoTematico>()
    for (const d of filas.flatMap((celdas) => documentosDe(celdas.eq(c)))) if (!unicos.has(clave(d))) unicos.set(clave(d), d)
    return [...unicos.values()]
  }) as [DocumentoTematico[], DocumentoTematico[], DocumentoTematico[]]
  if (!normas.length && !conceptos.length && !providencias.length) {
    throw new CanarioError(`la consulta temática anuncia ${declarados} temas y subtemas pero ninguna fila con id de documento`)
  }
  return { declarados, normas, conceptos, jurisprudencia: providencias.length }
}

const NOMBRE = 'Gestor Normativo de Función Pública'
const ORIGEN = { nombre: NOMBRE, dominios: [BASE_GESTOR] }

// Un decreto con número se busca sin tipo: el portal separa los decretos leyes y los reglamentarios.
const tipoParaElPortal = ({ tipo, numero }: ConsultaNorma): string | undefined =>
  !tipo || (numero && normalizarTipo(tipo).startsWith('decreto')) ? undefined : String(idTipo(tipo) ?? tipo)

async function buscarGestor(c: ConsultaNorma): Promise<Busqueda> {
  const { items, nota, omitida } = await buscar({ ...c, tipo: tipoParaElPortal(c), institucion: c.numero ? undefined : c.institucion })
  const deEntidad = c.numero ? undefined : c.institucion
  return { hallazgos: items.map(({ id, ...r }) => hallazgoDe({ fuente: 'gestor', id }, { ...r, emisor: deEntidad ?? r.titulo })), nota, omitida }
}

function fichaDe({ titulo, fechas }: Norma): string[] {
  const anio = identidadDeTitulo(titulo)?.anio
  const vigencia = primerAnio(Object.entries(fechas).find(([k]) => /entrada\s+en\s+vigencia/i.test(k))?.[1] ?? '')
  const lineas = Object.entries(fechas).map(([k, v]) => `${k}: ${v || '(vacío en el portal)'}`)
  if (anio && vigencia && anio !== vigencia) {
    lineas.push(`OJO: el portal fecha la entrada en vigencia en ${vigencia} para una norma de ${anio}. Es su dato; no lo cites como fecha de expedición ni como prueba de que rige.`)
  }
  return lineas
}

async function pdfEscaneado(url: string): Promise<boolean> {
  try {
    return pdfEsEscaneo((await pedirBytes(url)).datos)
  } catch {
    // Sin el PDF no se sabe si es un escaneo: el aviso queda en «no trae texto publicado».
    return false
  }
}

async function leer(id: string): Promise<Lectura> {
  const url = `${BASE_GESTOR}/norma.php?i=${id}`
  const urlPdf = `${BASE_GESTOR}/norma_pdf.php?i=${id}`
  const n = leerNorma(await traer(url, `El Gestor Normativo no tiene una norma con id ${id}. Vuelve a buscarla con norma.`))
  const anexos = n.anexos.map(({ articulo, rotulo, ruta }) => ({
    articulo,
    nota: `Anexo enlazado «${rotulo}»: léelo con norma y ref="${refATexto({ fuente: 'gestor_anexo', id, ruta })}" (${BASE_GESTOR}/${ruta})`,
  }))
  const notas = anexos.filter((a) => a.articulo)
  const base = {
    titulo: n.titulo,
    url,
    urlPdf,
    ficha: [...fichaDe(n), `PDF: ${urlPdf}`, ...anexos.filter((a) => !a.articulo).map((a) => a.nota)],
    notas: notas.length ? notas : undefined,
    cita: citaNorma(n),
  }
  if (n.texto.length >= CARACTERES_MINIMOS_DE_TEXTO) return { ...base, texto: n.texto }
  return { ...base, texto: '', sinTexto: avisoSinTexto(n.texto.length, urlPdf, await pdfEscaneado(urlPdf)) }
}

async function leerAnexo(id: string, ruta: string): Promise<Lectura> {
  const url = `${BASE_GESTOR}/${ruta}`
  const base = {
    titulo: `Anexo ${decodeURIComponent(ruta.slice('documentos/'.length))} de la norma gestor:${id}`,
    url,
    ficha: [`Anexo enlazado por el Gestor Normativo en ${BASE_GESTOR}/norma.php?i=${id}`],
  }
  if (/\.pdf$/i.test(ruta)) return { ...base, ...(await cuerpoPdf(ORIGEN, url)), ficha: base.ficha }
  const texto = await textoDeWord(ORIGEN, url)
  return texto ? { ...base, texto } : { ...base, texto: '', sinTexto: avisoSinTexto(0, url) }
}

export const GESTOR: FuenteNorma = {
  clave: 'gestor',
  nombre: NOMBRE,
  buscar: buscarGestor,
  leer: (ref) => (ref.fuente === 'gestor_anexo' ? leerAnexo(ref.id, ref.ruta) : leer(refDe(ref, 'gestor').id)),
}
