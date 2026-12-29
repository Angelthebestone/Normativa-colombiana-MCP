import * as corte from '../../fuentes/jurisprudencia/corte/index.ts'
import { type Crudo, anioDe, CAMPOS_DE_LECTURA, conAvisos, palabrasDe, type Pedido, puestos, rangoDe, soloAdmite } from './pedido.ts'
import { cargada, type Destino, lectura, noHallada, numeroDeSentencia, tiposDe } from './lectura.ts'
import { rutaDeSentencia } from '../../nucleo/citas/index.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { avisoSinTexto, CARACTERES_MINIMOS_DE_TEXTO } from '../../nucleo/parse/pdf.ts'
import { FIRMA_CONSTITUCIONAL, ROTULO_SECCION } from '../../nucleo/parse/secciones.ts'
import { paraComparar, recortado, sinTildes } from '../../nucleo/parse/texto.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { vacio } from '../../nucleo/respuesta/contenido.ts'

const TOPE_PORTAL = 100
const TEMA_MAXIMO = 220

const ADVERTENCIAS =
  'Advertencias (siempre, léelas antes de concluir):\n- Que una providencia la mencione o la cite NO es que la reitere ni que la respete: se cita también para apartarse de ella, criticarla o distinguirla, y esta lista no dice qué hizo ninguna.\n- La relación es la que mantiene la propia relatoría en su ficha; puede estar incompleta y no incluye todo lo que menciona la sentencia.\n- Que una SU posterior sobre la misma materia la haya reiterado o superado NO se puede deducir de esta lista: hay que leer la providencia.'

const rango = (s: string): number => (/^SU/i.test(s) ? 0 : /^C/i.test(s) ? 1 : 2)

async function escribir(sentencia: string, limite: number): Promise<string> {
  const v = await corte.verificar(sentencia)
  if (v.estado === 'no-medido') {
    return `${alcance('corte', 'falló')}\n\nNo pude medir si «${sentencia}» está en la relatoría: ${v.motivo.replace(/\.?$/, '.')} Es un FALLO de la fuente, no una negativa: vuelve a intentarlo.`
  }
  if (v.estado === 'no-existe') {
    return `${alcance('corte', `${v.sondeos.length} sondeo(s)`)}\n\nNo encontré «${sentencia}» en la relatoría (probé: ${v.sondeos.join(', ')}). No significa que no exista: puede estar sin indexar o citarse de otra forma; búscala con jurisprudencia con corte="constitucional".`
  }
  const base = v.providencia
  const { total, items } = await corte.citantes(base.id)
  const cabecera = [
    `${alcance('corte', `${total} citante(s)`)}\n`,
    `${base.sentencia} — ${base.tipo || '(sin tipo)'}, ${base.fecha || '(sin fecha)'}`,
    `Ponente(s): ${base.magistrados.join('; ') || '(la relatoría no los lista en la ficha)'}`,
    base.tema && `Tema: ${recortado(base.tema, TEMA_MAXIMO)}`,
    base.ruta && `ruta: ${base.ruta}`,
    base.url,
  ].filter(Boolean).join('\n')
  if (!items.length) {
    return `${cabecera}\n\nLa relatoría no registra providencias que la citen: su relación de citaciones está vacía (conteo del portal: ${total}). Eso no prueba que nadie la haya mencionado, solo que su relación no lo registra.\n\n${ADVERTENCIAS}`
  }
  const mostradas = [...items]
    .sort((a, b) => rango(a.sentencia) - rango(b.sentencia) || b.fecha.localeCompare(a.fecha) || a.sentencia.localeCompare(b.sentencia))
    .slice(0, limite)
  const faltan = total - mostradas.length
  const tope =
    total > TOPE_PORTAL
      ? ` ${total} es el total que cuenta la relatoría; ${TOPE_PORTAL} es lo máximo que entrega su relación, así que ${total - TOPE_PORTAL} citante(s) no se pueden listar aquí.`
      : total === TOPE_PORTAL
        ? ` ${TOPE_PORTAL} es también lo máximo que entrega la relación del portal: puede haber más citantes que no cuenta.`
        : ''
  const recuento = `La relatoría registra ${total} providencia(s) que la citan; se muestran ${mostradas.length}, con las SU y las C en cabeza y, dentro de cada grupo, la más reciente primero.${faltan > 0 ? ` Quedan ${faltan}: repite con limite=${Math.min(total, TOPE_PORTAL)}.` : ''}${tope}`
  const lista = mostradas.map((c) =>
    [`- ${c.sentencia} (${c.tipo || 'sin tipo'}, ${c.fecha || 'sin fecha'})`, c.tema && `  ${recortado(c.tema, TEMA_MAXIMO)}`, c.url ? `  ${c.url}` : '  (sin ruta en la ficha)'].filter(Boolean).join('\n'),
  )
  return `${cabecera}\n\n${recuento}\n\n${lista.join('\n')}\n\n${ADVERTENCIAS}\n\nPara leer cualquiera de ellas usa jurisprudencia con corte="constitucional" y su URL como ruta.`
}

function citadaPor(r: Crudo): Pedido {
  exigir(r.ruta === undefined, '«seccion»="citada_por" necesita la sentencia por su tipo, numero y anio (tipo="C", numero="337", anio="2011"): la ruta no dice quién la cita.')
  soloAdmite(r, { corte: 'constitucional', modo: 'la línea de citantes', permitidos: ['tipo', 'numero', 'anio', 'seccion', 'limite'], alternativa: 'Solo se identifica la sentencia con tipo+numero+anio: no lee texto, así que no lleva buscar, desde, hasta ni pagina.' })
  const { tipo, numero, anio } = r
  exigir(tipo !== undefined && numero !== undefined && anio !== undefined, '«seccion»="citada_por" necesita tipo, numero y anio de la sentencia: por ejemplo tipo="C", numero="337", anio="2011" lista quién cita la C-337/11.')
  const tipos = tiposDe(tipo)
  exigir(tipos.length === 1, 'Una lista de tipos no identifica una sentencia: deja uno solo, por ejemplo tipo="C".')
  const sentencia = `${tipos[0]}-${numeroDeSentencia(numero)}/${anioDe(anio, 'anio').slice(2)}`
  return { clase: 'citada_por', escribir: () => escribir(sentencia, r.limite ?? 20) }
}

const PRIMER_ANIO_CORTE = 1992
const { BLOQUE } = corte

const TESAURO: Readonly<Record<string, string>> = {
  cesantias: 'auxilio de cesantía',
  teletrabajo: 'trabajo remoto',
  despido: 'terminación del contrato',
  retencion: 'retención en la fuente',
  iva: 'impuesto al valor agregado',
  pension: 'pensión de vejez',
  salud: 'sistema general de seguridad social en salud',
  contratacion: 'contratación estatal',
  licencia: 'licencia ambiental',
  vigencia: 'vigencia fiscal',
  jornada: 'jornada de trabajo',
  salario: 'salario mínimo legal mensual vigente',
  arbitraje: 'laudo arbitral',
  estabilidad: 'fuero de estabilidad laboral',
  presupuesto: 'presupuesto general de la nación',
}

const ABREVIATURAS: Readonly<Record<string, string>> = {
  smlmv: 'salario mínimo legal mensual vigente',
  dur: 'decreto único reglamentario',
  cpc: 'código de procedimiento civil',
  cca: 'código contencioso administrativo',
  cpaca: 'código de procedimiento administrativo y de lo contencioso administrativo',
  cgp: 'código general del proceso',
  cp: 'código penal',
  cpt: 'código procesal del trabajo',
  cpl: 'código procesal laboral',
  cst: 'código sustantivo del trabajo',
  cps: 'código procesal penal',
  cet: 'contrato estatal de trabajo',
  cdi: 'convenio para evitar la doble imposición',
  iva: 'impuesto al valor agregado',
  rte: 'régimen tributario especial',
  pnr: 'programa de las naciones unidas para el desarrollo',
}

/** Otras formas de escribir el término, con el rótulo que las declara. */
function variantesDe(termino: string): Array<{ readonly termino: string; readonly rotulo: string }> {
  const plano = sinTildes(termino)
  const abreviatura = termino.split(/\s+/).find((p) => ABREVIATURAS[paraComparar(p.replace(/[^\w]/g, ''))])
  const desarrollo = abreviatura && ABREVIATURAS[paraComparar(abreviatura.replace(/[^\w]/g, ''))]
  const formas = new Set([termino, plano, TESAURO[plano.toLowerCase()], desarrollo])
  return [...formas].filter((f) => f !== undefined && f !== '').map((f) => ({ termino: f!, rotulo: f === desarrollo ? `${f} = ${abreviatura}` : f! }))
}

export function destinoDe(args: string, ruta: string, rotulo: string): Destino {
  return {
    args: `corte="constitucional", ${args}`,
    async cargar() {
      const doc = await corte.leer(ruta)
      if (!doc) return noHallada(`La relatoría no tiene una providencia en la ruta "${ruta}"; no significa que no exista. Verifícala con jurisprudencia con corte="constitucional".`)
      const cabecera = [`${/^A[-\d]/.test(rotulo) ? 'Auto' : 'Sentencia'} ${rotulo}`, 'Fuente: Corte Constitucional', `URL: ${doc.url}`]
      if (doc.texto.length < CARACTERES_MINIMOS_DE_TEXTO) return `${cabecera.join('\n')}\n\n${avisoSinTexto(doc.texto.length, doc.url)}`
      return cargada(cabecera, doc.texto, { encabezado: ROTULO_SECCION.encabezado, firma: FIRMA_CONSTITUCIONAL })
    },
  }
}

function porCita(r: Crudo, numeroCrudo: string): Destino {
  exigir(r.tipo !== undefined, '«numero» de la Constitucional necesita «tipo»: por ejemplo tipo="C", numero="337", anio="2011" lee la C-337/11.')
  const tipos = tiposDe(r.tipo)
  exigir(tipos.length === 1, 'Una lista de tipos («C,T») no identifica una sentencia: deja un solo tipo, por ejemplo tipo="C".')
  exigir(r.anio !== undefined, 'Con «numero» hace falta «anio»: por ejemplo tipo="C", numero="337", anio="2011" lee la C-337/11.')
  const anio = anioDe(r.anio, 'anio')
  exigir(
    Number(anio) >= PRIMER_ANIO_CORTE && Number(anio) <= new Date().getFullYear(),
    `La Corte Constitucional publica sentencias desde ${PRIMER_ANIO_CORTE}: «anio»=${anio} está fuera de ese rango. No se consultó ningún portal.`,
  )
  const numero = numeroDeSentencia(numeroCrudo)
  const sentencia = `${tipos[0]}-${numero}/${anio.slice(2)}`
  const ruta = rutaDeSentencia(sentencia)
  exigir(ruta, `No pude formar la ruta de ${sentencia}: revisa tipo, numero y anio.`)
  return destinoDe(`tipo="${tipos[0]}", numero="${numero}", anio="${anio}"`, ruta, sentencia)
}

type Lista = corte.Filtros & { readonly palabras: string; readonly tipos: ReadonlyArray<corte.TipoProvidencia>; readonly pagina: number }

function listaDe(r: Crudo): Pedido {
  exigir(r.anio === undefined, '«anio» sin «numero» no identifica ni filtra en la Constitucional: para un año usa desde y hasta con fecha completa (2011-01-01 y 2011-12-31); para leer, agrega tipo y numero.')
  soloAdmite(
    r,
    {
      corte: 'constitucional',
      modo: 'una lista',
      permitidos: ['tipo', 'palabras', 'tema', 'desde', 'hasta', 'pagina', 'limite'],
      alternativa: 'Para leer una providencia identifícala con tipo+numero+anio o con su ruta; para buscar dentro, usa buscar o seccion con esa identificación.',
    },
  )
  exigir(r.palabras === undefined || r.tema === undefined, '«palabras» y «tema» listan de dos formas; en la Constitucional no hay tesauro, así que usa una sola: palabras="teletrabajo".')
  const crudo = r.palabras ?? r.tema
  exigir(
    crudo !== undefined,
    'Indica qué listar (palabras o tema) o qué providencia leer (tipo+numero+anio o ruta), por ejemplo {corte:"constitucional", palabras:"teletrabajo"} o {corte:"constitucional", tipo:"C", numero:"337", anio:"2011"}.',
  )
  const { texto: palabras, comillas } = palabrasDe(crudo)
  const p: Lista = { palabras, tipos: r.tipo === undefined ? ['C', 'T', 'SU'] : tiposDe(r.tipo), ...rangoDe(r), pagina: r.pagina ?? 1, limite: r.limite ?? 10 }
  const avisos = [
    ...(r.tema === undefined ? [] : [`La Corte Constitucional no clasifica por tema: se buscó «${palabras}» como palabras.`]),
    ...(comillas ? ['La relatoría de la Corte no tiene modo de frase exacta: se buscaron las palabras con su tolerancia (slop=1).'] : []),
  ]
  return { clase: 'lista', escribir: async () => conAvisos(avisos, await escribirLista(p)) }
}

/** La primera variante del término que rinde resultados; si ninguna rinde, la respuesta al término tal cual. */
async function buscarConVariantes(p: Lista): Promise<{ readonly r: corte.Hallado; readonly termino: string; readonly variante?: string }> {
  let primera: corte.Hallado | undefined
  for (const { termino, rotulo } of variantesDe(p.palabras)) {
    const r = await corte.buscar(termino, p)
    if (r.items.length || p.pagina > 1) return { r, termino, variante: termino === p.palabras ? undefined : rotulo }
    primera ??= r
  }
  return { r: primera!, termino: p.palabras }
}

function sinResultados(p: Lista, { total, delTipo }: corte.Hallado): string {
  const bloques = Math.max(1, Math.ceil(total / BLOQUE))
  if (delTipo && total > 0) {
    const siguiente = p.pagina < bloques ? ` Pide pagina=${p.pagina + 1} (hay ${bloques} bloques) o quita el tipo.` : ' Sin tipo en la página 1 salen de cualquier tipo.'
    const enPagina = p.pagina > 1 ? ` (página ${p.pagina})` : ''
    return `${alcance('corte', '0 providencias del tipo')}\n\n${total} providencia(s) de cualquier tipo coinciden con "${p.palabras}"; de ${delTipo.revisadas} revisada(s) en este bloque${enPagina}, ninguna es ${p.tipos.join(', ')}.${siguiente}`
  }
  const fuera = p.pagina > 1 ? ` La relatoría tiene ${total} providencia(s): la página ${p.pagina} (bloques de 100) no trae ninguna; pide una entre 1 y ${bloques}.` : ''
  return vacio(`providencias sobre "${p.palabras}"`, `Prueba un término más general o revisa el rango de fechas.${fuera}`, alcance('corte', '0 providencias'))
}

function avisoDeAlternativa(p: Lista, { nucleos = [], sinBuscar = [], enTodos = 0 }: corte.Hallado, variante: string | undefined): string {
  if (variante) return `La búsqueda exacta de "${p.palabras}" no rindió resultados; se usó «${variante}». Verifica que sea lo que buscabas.\n\n`
  if (!nucleos.length) return ''
  const reunen = nucleos.length < 2 ? '' : enTodos ? `De las traídas, ${enTodos} las reúnen todas y van primero.` : 'Ninguna de las traídas las reúne todas.'
  return `La relatoría no indexa la frase completa; se combinaron ${nucleos.map((n) => `«${n}»`).join(', ')} (de la más rara a la más común)${sinBuscar.length ? `, sin ${sinBuscar.map((n) => `«${n}»`).join(', ')}` : ''}. ${reunen} La cobertura es amplia: verifica que sea lo que buscabas.\n\n`
}

function avisoDePagina({ pagina, limite }: Lista, { total, delTipo }: corte.Hallado): string {
  if (pagina <= 1) {
    const quedan = (delTipo ? delTipo.halladas : total) > limite
    const otra = total > BLOQUE ? `; pagina=2 empieza en la ${BLOQUE + 1}` : ''
    return quedan ? `\n\nHay más: para ver las siguientes repite con limite=${BLOQUE}${otra}.` : total > BLOQUE ? `\n\nHay más en pagina=2, que empieza en la ${BLOQUE + 1}.` : ''
  }
  const perdida = 'La relatoría pagina en bloques de 100 y cada salto puede perder el documento que queda en el índice 100 (medido el 2026-12-04: «aborto» tenía 664 providencias y solo 663 se alcanzan).'
  const recorte = ` Esta página empieza en el índice ${(pagina - 1) * BLOQUE + 1} y trae hasta ${BLOQUE}: limite recorta lo que se muestra, así que para recorrerla entera usa limite=100.`
  return `\n\n${perdida}${recorte}${pagina * BLOQUE < total ? ` Hay más: repite con pagina=${pagina + 1}.` : ''}`
}

async function escribirLista(p: Lista): Promise<string> {
  const { r, termino, variante } = await buscarConVariantes(p)
  const { items, total, delTipo, nucleos } = r
  if (!items.length) return sinResultados(p, r)
  const buscado = r.nucleos?.[0] ?? termino
  const menciona = (x: corte.Providencia): boolean => paraComparar(`${x.tema} ${x.sintesis} ${x.sentencia}`).includes(paraComparar(buscado))
  const flojas = items.filter((x) => !menciona(x)).length
  const soloAutos = p.tipos.join() === 'A' ? ', o sin restringir a autos, que suelen ser de trámite' : ''
  const avisoFlojas = `\n\nAtención: ${flojas} marcada(s) con ⚠ no menciona(n) "${buscado}" en su tema ni en su síntesis. El buscador de la relatoría indexa el texto completo, así que devuelve providencias donde el término aparece de pasada. Prueba un término más específico${soloAutos}.`
  const conteo = delTipo ? `de las ${delTipo.revisadas} de este bloque, ${delTipo.halladas} son ${p.tipos.join(', ')}${p.tipos.includes('A') ? '' : ' (sin autos)'}; ` : ''
  const fichas = items.map((x) =>
    [`- ${x.sentencia} (${x.tipo}, ${x.fecha})${menciona(x) ? '' : ' ⚠ no menciona el término'}`, `  ${x.tema || '(sin tema)'}`, x.sintesis && `  Síntesis: ${recortado(x.sintesis, 300)}`, `  ${x.url}`].filter(Boolean).join('\n'),
  )
  return [
    `${alcance('corte', `${items.length} providencia(s)`)}\n\n${avisoDeAlternativa(p, r, variante)}`,
    `${nucleos ? `Hasta ${total} providencia(s) coinciden con una sola de esas palabras; no hay un total para la frase` : `${total} providencia(s) ${delTipo ? 'de cualquier tipo ' : ''}coinciden`}${p.pagina > 1 ? ` (página ${p.pagina})` : ''}; ${conteo}se muestran ${items.length}.\n\n${fichas.join('\n')}`,
    `${flojas ? avisoFlojas : ''}${avisoDePagina(p, r)}\n\nPara el texto completo usa jurisprudencia con corte="constitucional" y esa URL como ruta.`,
  ].join('')
}

export function pedidoConstitucional(r: Crudo): Pedido {
  if (r.seccion === 'citada_por') return citadaPor(r)
  if (r.numero === undefined && r.ruta === undefined) return listaDe(r)
  exigir(r.palabras === undefined, '«palabras» lista por texto; para buscar dentro de esta providencia usa buscar. Quita la identificación para listar, por ejemplo palabras="teletrabajo".')
  exigir(r.tema === undefined, '«tema» lista por texto y no se combina con la identificación de una providencia. Quita tipo, numero, anio y ruta para listar.')
  const ignorados = r.ruta === undefined ? [] : puestos(r, ['tipo', 'numero', 'anio'])
  const destino = r.ruta === undefined ? porCita(r, r.numero!) : destinoDe(`ruta="${r.ruta}"`, r.ruta, r.ruta.split('/').at(-1)?.replace(/\.html?$/i, '') || r.ruta)
  soloAdmite(
    r,
    {
      corte: 'constitucional',
      modo: 'una lectura',
      permitidos: ['tipo', 'numero', 'anio', 'ruta', ...CAMPOS_DE_LECTURA],
      alternativa: 'Para listar usa palabras o tema (y pagina para recorrer); dentro de la providencia solo van seccion, buscar, desde y limite_caracteres.',
    },
  )
  return lectura(r, destino, ignorados.length ? [`Se usó ruta y se ignoró ${ignorados.join(', ')}.`] : [])
}
