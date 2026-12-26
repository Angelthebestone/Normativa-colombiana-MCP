import { enCascada } from '../../fuentes/normas/cascada.ts'
import { fuenteDeRef, leerRef } from '../../fuentes/normas/registro.ts'
import { articulo as articuloDelSenado } from '../../fuentes/senado/index.ts'
import * as suin from '../../fuentes/suin/index.ts'
import { Memoria } from '../../nucleo/cache/memoria.ts'
import { NOMBRES_DE_MES } from '../../nucleo/fecha.ts'
import { nombreCanonico } from '../../nucleo/norma/cita_oficial.ts'
import { codigoDe, equivalencia, type Codigo } from '../../nucleo/norma/codigos.ts'
import { refATexto, refDeTexto, type ConsultaNorma, type Hallazgo, type Identidad, type Ref } from '../../nucleo/norma/consulta.ts'
import { articulosPorNumero, buscarBloques, numeralesQueFaltan, numeroDeRotulo, segmentar, segmentarDoctrina, type Documento } from '../../nucleo/norma/documento.ts'
import type { Lectura } from '../../nucleo/norma/fuente.ts'
import { esNumeracionNacional, identidadDeTitulo, publicacionIncoherente } from '../../nucleo/norma/identidad.ts'
import { lineaDeNivel } from '../../nucleo/norma/jerarquia.ts'
import { avisoPaginasSinTexto } from '../../nucleo/pdf/ilegibles.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { soloTexto, type Contenido } from '../../nucleo/respuesta/contenido.ts'
import { leerEscaneo } from './escaneo.ts'
import { recorrido } from './listado.ts'
import { enLineas, type PedidoLectura } from './pedido.ts'
import { leerDelSenado } from './senado.ts'
import { vacanciaDe } from './vacancia.ts'
import { tramoVisible, vista } from './vista.ts'

const CANDIDATAS = 10
const MAXIMO_COMPLETADOS = 5

export const VIGENCIA_SIN_SUIN = 'Vigencia: no consta (SUIN no disponible).'

type Vigencia = { readonly completa: string; readonly compacta: string }

type Cargada = { readonly lectura: Lectura; readonly documento: Documento; readonly fuente: string; readonly identidad?: Identidad; readonly vigencia?: Vigencia }

type NormaCargada = Cargada & { readonly ref: string; readonly titulo: string; readonly nivel?: string; readonly estado?: string; readonly avisos: ReadonlyArray<string> }

const guardadas = new Memoria<Cargada>({ entradas: 32, peso: 8_000_000, medir: (c) => c.lectura.texto.length })

async function vigenciaDe(ref: Ref, i: Identidad | undefined): Promise<Vigencia | undefined> {
  if (ref.fuente !== 'gestor' || !i || !esNumeracionNacional(i.tipo) || i.tipo.startsWith('constitucion')) return undefined
  if (!activa('suin')) return { completa: `Estado de vigencia: ${avisoApagada('suin')}`, compacta: 'Vigencia: no consta (SUIN desactivada por FUENTES).' }
  const f = await suin.ficha(i.tipo, i.numero, i.anio)
  if (f.ok) {
    const linea = `Estado de vigencia según SUIN-Juriscol (ficha consultada hoy): ${f.ficha.estado || 'SUIN no publica el estado de esta norma'} — ${f.ficha.url}`
    return { completa: linea, compacta: linea }
  }
  if (f.razon === 'ficha-caida') {
    return { completa: `Estado de vigencia: no consta; SUIN-Juriscol no respondió (${f.detalle}). No es que la norma carezca de estado.`, compacta: VIGENCIA_SIN_SUIN }
  }
  return {
    completa: 'Estado de vigencia: no consta (SUIN-Juriscol no tiene ficha de esta norma). No concluyas que rige ni que está derogada.',
    compacta: 'Vigencia: no consta (SUIN-Juriscol no tiene ficha de esta norma).',
  }
}

const DOCTRINA = /^\s*(?:concepto|oficio|doctrina)\b/i

async function descargar(ref: Ref, pista: Identidad | undefined): Promise<Cargada> {
  const [{ lectura, fuente }, adelantada] = await Promise.all([leerRef(ref), vigenciaDe(ref, pista)])
  const identidad = identidadDeTitulo(lectura.titulo)
  return { lectura, documento: (DOCTRINA.test(lectura.titulo) ? segmentarDoctrina : segmentar)(lectura.texto), fuente: fuente.nombre, identidad, vigencia: adelantada ?? (await vigenciaDe(ref, identidad)) }
}

async function cargar(ref: Ref, hallazgo: Hallazgo | undefined, avisos: ReadonlyArray<string>): Promise<NormaCargada> {
  const clave = refATexto(ref)
  const c = guardadas.obtener(clave) ?? guardadas.poner(clave, await descargar(ref, hallazgo?.identidad))
  const nivel = c.identidad?.tipo ?? hallazgo?.identidad?.tipo
  return { ...c, ref: clave, titulo: hallazgo?.titulo ?? c.lectura.titulo, nivel, identidad: c.identidad ?? hallazgo?.identidad, estado: hallazgo?.estado, avisos }
}

export type Destino = { readonly norma: NormaCargada } | { readonly senado: Codigo & { readonly senado: string } } | { readonly lista: string } | { readonly vacio: string }

const descripcionDe = (c: ConsultaNorma): string =>
  [c.tipo ? `${/^(?:decreto|acto|acuerdo|concepto|oficio|estatuto|c[oó]digo|auto|documento|reglamento)/i.test(c.tipo) ? 'el' : 'la'} ${c.tipo}` : 'la norma', c.numero, c.anio && `de ${c.anio}`, c.institucion && `(${c.institucion})`].filter(Boolean).join(' ')

/** La norma que identifica el pedido, ya cargada; si coinciden varias, la lista para elegir. */
export async function destinoDe(p: PedidoLectura): Promise<Destino> {
  if ('ref' in p.via) {
    const ref = refDeTexto(p.via.ref)
    const { clave, nombre } = fuenteDeRef(ref)
    if (!activa(clave)) return { vacio: `${avisoApagada(clave, nombre)}\n\nNo se consultó la fuente de la ref ${p.via.ref}.` }
    return { norma: await cargar(ref, undefined, p.avisos) }
  }
  const { consulta, codigo } = p.via
  if (codigo?.senado) return { senado: { ...codigo, senado: codigo.senado } }
  const r = await enCascada(consulta, CANDIDATAS)
  const unicas = [...new Map(r.hallazgos.map((h) => [refATexto(h.ref), h])).values()]
  const [primera] = unicas
  if (!primera) return { vacio: `No encontré ${descripcionDe(consulta)}.\n${recorrido(r)}\n\nEsto no prueba que no exista: ${r.fallos.length ? 'reintenta más tarde, porque no respondieron todas las fuentes; SUIN-Juriscol es la que más normas antiguas cubre' : 'revisa número y año, o indica institucion'}.` }
  if (unicas.length > 1) {
    const mostradas = unicas.slice(0, p.candidatas).map((h) => `- ${h.titulo}\n  ref: ${refATexto(h.ref)}\n  ${h.url}`)
    const resto = mostradas.length < unicas.length && `(Se muestran ${mostradas.length}; sube limite para ver más.)`
    return { lista: `${recorrido(r)}\n\n${enLineas(`Hay ${unicas.length} normas que coinciden; no elijo por ti. Repite con la ref de la que buscas:`, ...mostradas, resto)}` }
  }
  const avisos = [...(codigo ? [equivalencia(codigo, primera.titulo)] : []), ...r.notas, ...r.fallos.map((f) => `No se pudo consultar: ${f}`)]
  return { norma: await cargar(primera.ref, primera, avisos) }
}

function avisoDeVacancia({ lectura, documento }: NormaCargada): string {
  const v = vacanciaDe(documento.bloques, lectura.texto, lectura.ficha)
  if (!v) return ''
  const [anio = '', mes = '', dia = ''] = v.desde.split('-')
  return `${v.enParte ? 'PARTE DE ESTA NORMA ' : ''}AÚN NO RIGE según su cláusula de vigencia: «${v.clausula}» (desde el ${Number(dia)} de ${NOMBRES_DE_MES[Number(mes) - 1]} de ${anio}).`
}

function avisoCompacto(aviso: string, vigencia: string | undefined): string {
  const fallo = /^No se pudo consultar: ([^(]+?)\s*\(/.exec(aviso)?.[1]
  if (!fallo) return aviso
  return vigencia === VIGENCIA_SIN_SUIN && fallo.includes('SUIN') ? '' : `No se pudo consultar: ${fallo}.`
}

/** El cuerpo con la procedencia: cabecera entera si se pide; si no, lo crítico arriba y una línea al pie. */
function componer(n: NormaCargada, completa: boolean, ...partes: ReadonlyArray<string>): string {
  const { lectura, vigencia, estado } = n
  const vacancia = avisoDeVacancia(n)
  const fechas = publicacionIncoherente(n.identidad?.anio, lectura.ficha, lectura.texto) ?? undefined
  const titulo = nombreCanonico(n.titulo)
  if (!completa) {
    const deFicha = lectura.ficha.filter((l) => /^Estado\b/.test(l))
    const criticos = [vacancia, fechas, estado && `Estado: ${estado}`, ...deFicha, vigencia?.compacta, ...n.avisos.map((a) => avisoCompacto(a, vigencia?.compacta))]
    return enLineas(...criticos, ...partes, `${titulo.includes(n.fuente) ? titulo : `${titulo} — ${n.fuente}`} — ${n.ref.endsWith(lectura.url) ? '' : `${lectura.url} — `}ref: ${n.ref}`)
  }
  const { cita } = lectura
  return `${enLineas(
    titulo,
    `Fuente: ${n.fuente}`,
    `URL: ${lectura.url}`,
    `ref: ${n.ref}`,
    cita && `Cita oficial: ${cita.cita}${cita.faltan.length ? ` (no consta en la ficha: ${cita.faltan.join(', ')})` : ''}`,
    /^Constitución Política de \d/.test(titulo) ? 'Nivel: constitución anterior a la de 1991, cuyo artículo 380 derogó «la Constitución hasta ahora vigente».' : lineaDeNivel(n.nivel),
    estado && `Estado: ${estado}`,
    vigencia?.completa,
    ...lectura.ficha,
    vacancia,
    fechas,
    ...n.avisos,
  )}\n${enLineas(...partes)}`
}

/** Lo que registra SUIN sobre la norma; un vacío suyo no prueba que nadie la haya afectado. */
async function providenciasSobre(i: Identidad | undefined): Promise<string> {
  const no = 'No lo concluyas como que ninguna providencia la ha afectado: SUIN anota lo que anota.'
  if (!activa('suin')) return `Providencias en SUIN-Juriscol: ${avisoApagada('suin')}`
  if (!i) return 'Providencias en SUIN-Juriscol: no se consultó porque el título de esta norma no declara tipo, número y año, y SUIN indexa por esos tres campos.'
  if (!esNumeracionNacional(i.tipo)) {
    return `Providencias en SUIN-Juriscol: no se consultó. SUIN busca por la numeración nacional y esta norma es un(a) «${i.tipo}», que se numera por entidad.`
  }
  const f = await suin.ficha(i.tipo, i.numero, i.anio)
  if (!f.ok) {
    return f.razon === 'no-consta'
      ? `Providencias en SUIN-Juriscol: no consta. SUIN no tiene ficha de esta norma, así que no publica qué providencias registra. ${no}`
      : `Providencias en SUIN-Juriscol: no consta; SUIN no respondió (${f.detalle}). No es que la norma no tenga jurisprudencia.`
  }
  const d = await suin.documento(f.ficha.id)
  if (!d) return `Providencias en SUIN-Juriscol: SUIN tiene ficha de esta norma (${f.ficha.url}) pero no publica su documento, así que no consta qué providencias registra. ${no}`
  if (!d.jurisprudencia.length) return `Providencias en SUIN-Juriscol: no registra ninguna en la ficha de esta norma (${d.url}). ${no}`
  const lineas = d.jurisprudencia.map((a) => `- ${a.por || '(sin identificar en el portal)'}${a.articulo ? ` (${a.articulo})` : ''}: ${a.accion || 'efecto no publicado'}`)
  return `Providencias que SUIN-Juriscol registra sobre esta norma (${lineas.length}, de su ficha en ${d.url}):\n${lineas.join('\n')}\n\nEs lo que el índice de SUIN anota como afectación de la norma, copiado tal cual; no se deduce vigencia. Para el texto de una, búscala con jurisprudencia por su tipo, número y año.`
}

/** Los bloques que la respuesta va a enseñar. */
function porMostrar({ bloques }: Documento, p: PedidoLectura): ReadonlyArray<{ readonly rotulo: string; readonly texto: string }> {
  if (p.articulos.length) return p.articulos.flatMap((a) => articulosPorNumero(bloques, a))
  const visibles = new Set(tramoVisible(p.buscar ? buscarBloques(bloques, p.buscar, { exacto: p.exacto, leer: (b) => b }) : bloques, p).elegidos.map((b) => b.rotulo))
  return bloques.filter((b) => visibles.has(b.rotulo))
}

/** Los artículos a los que la fuente les come un numeral, tomados del Senado cuando allí están completos. */
async function completarDelSenado(n: NormaCargada, p: PedidoLectura): Promise<{ readonly norma: NormaCargada; readonly notas: ReadonlyArray<string> }> {
  const { identidad: i, documento } = n
  const archivo = i && codigoDe(i.tipo, i.numero, i.anio)?.senado
  if (!archivo) return { norma: n, notas: [] }
  const candidatos = porMostrar(documento, p)
  const sustitutos = new Map<string, string>()
  const notas: string[] = []
  for (const b of candidatos.filter((c) => numeralesQueFaltan(c.texto).length).slice(0, MAXIMO_COMPLETADOS)) {
    if (!activa('senado')) {
      notas.push(`${n.fuente} publica el ${b.rotulo} sin su numeral ${numeralesQueFaltan(b.texto).join(', ')} y no se completó: ${avisoApagada('senado')}`)
      continue
    }
    const r = await articuloDelSenado(archivo, numeroDeRotulo(b.rotulo))
    if (!r.ok || numeralesQueFaltan(r.texto).length) continue
    sustitutos.set(b.rotulo, r.texto)
    notas.push(
      `${n.fuente} publica el ${b.rotulo} sin su numeral ${numeralesQueFaltan(b.texto).join(', ')}; ese artículo se tomó de la Secretaría del Senado, que lo trae completo (${r.url}). Sus notas de vigencia están en ese enlace.`,
    )
  }
  const bloques = documento.bloques.map((b) => ({ ...b, texto: sustitutos.get(b.rotulo) ?? b.texto }))
  return { norma: sustitutos.size ? { ...n, documento: { ...documento, bloques } } : n, notas }
}

/** Los campos de lectura que el pedido trae, para decir cuáles no se usaron. */
function puestos(p: PedidoLectura, campos: ReadonlyArray<'articulos' | 'buscar' | 'seccion' | 'desde' | 'cabecera' | 'exacto' | 'paragrafos' | 'notas'>): string {
  const pone = { articulos: p.articulos.length, buscar: p.buscar, seccion: p.seccion, desde: p.desde, cabecera: p.cabecera, exacto: p.exacto, paragrafos: p.paragrafos.clase !== 'todos', notas: p.notas !== 'resumen' }
  return campos.filter((c) => pone[c]).join(', ')
}

async function sinTexto(n: NormaCargada, p: PedidoLectura, motivo: string): Promise<Contenido> {
  const { url, urlPdf } = n.lectura
  const sobran = puestos(p, ['articulos', 'buscar', 'seccion', 'paragrafos'])
  const ignorado = sobran && `Se ignoró ${sobran}: un PDF escaneado se entrega por páginas y no se puede buscar ni recortar por artículo.`
  const escaneo: Awaited<ReturnType<typeof leerEscaneo>> = urlPdf || /\.pdf($|[?#])/i.test(url) ? await leerEscaneo(urlPdf ?? url, n.ref, p) : { nada: true }
  if ('imagenes' in escaneo) return { texto: componer(n, p.cabecera, ignorado, escaneo.texto), imagenes: escaneo.imagenes }
  return soloTexto(componer(n, p.cabecera, ignorado, motivo, 'fallo' in escaneo ? `(Las páginas no se pudieron entregar como imágenes: ${escaneo.fallo}.)` : ''))
}

export async function escribirLectura(p: PedidoLectura): Promise<Contenido & { readonly esLista?: true }> {
  const destino = await destinoDe(p)
  if ('lista' in destino) return { ...soloTexto(destino.lista), esLista: true }
  if ('vacio' in destino) return soloTexto(destino.vacio)
  if ('senado' in destino) {
    const sobran = puestos(p, ['buscar', 'seccion', 'desde', 'cabecera', 'exacto', 'paragrafos', 'notas'])
    const ignorado = sobran && `Se ignoró ${sobran}: este código se lee del Senado artículo por artículo, tal como lo publica.\n`
    return soloTexto(`${ignorado && `${ignorado}\n`}${enLineas(lineaDeNivel(destino.senado.tipo), await leerDelSenado(destino.senado, p.articulos))}`)
  }
  const n = destino.norma
  if (p.seccion === 'jurisprudencia') {
    const sobran = puestos(p, ['articulos', 'buscar', 'desde'])
    const ignorado = sobran && `Se ignoró ${sobran}: seccion="jurisprudencia" lista lo que SUIN registra y no lee el texto.`
    return soloTexto(componer(n, p.cabecera, ignorado, await providenciasSobre(n.identidad)))
  }
  const { lectura } = n
  if (lectura.sinTexto) return sinTexto(n, p, lectura.sinTexto)
  const sinLeer = lectura.ilegibles ? avisoPaginasSinTexto(lectura.ilegibles, (pagina) => `${lectura.urlPdf ?? lectura.url}#page=${pagina}`) : ''
  const { norma, notas } = p.seccion ? { norma: n, notas: [] } : await completarDelSenado(n, p)
  return soloTexto(componer(n, p.cabecera, sinLeer, ...notas, vista({ ...norma, tipo: n.identidad?.tipo }, { ...p, ref: n.ref })))
}
