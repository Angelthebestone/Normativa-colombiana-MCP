import {
  type ClaseDeProyecto, DESCRIPTORES_PROYECTOS, type Documento, type FiltroDeProyectos, type FuenteDeProyecto, type Hallados, type NumeroDeProyecto, type Proyecto, type ProyectoDeLey, PROYECTOS, refDeProyecto, sinCeros,
} from '../../fuentes/proyectos/index.ts'
import { exigirOrigen, type Origen } from '../../nucleo/http/index.ts'
import { institucionDe } from '../../nucleo/norma/cobertura.ts'
import { leerActo } from '../../nucleo/documento/lectura.ts'
import { paginar, segmentarDoctrina } from '../../nucleo/norma/documento.ts'
import { ArgumentoInvalidoError, exigir } from '../../nucleo/parse/errores.ts'
import { paraComparar, recortado } from '../../nucleo/parse/texto.ts'
import { avisoPaginasSinTexto } from '../../nucleo/pdf/ilegibles.ts'
import { PdfIlegibleError, PdfProtegidoError } from '../../nucleo/pdf/tipos.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { CARACTERES_POR_DEFECTO } from '../../nucleo/respuesta/lectura.ts'
import { enLineas } from './pedido.ts'

/** Los parámetros de `norma` que entran al pedir proyectos, ya validados por el esquema. */
export type PedidoDeProyectos = {
  readonly tipo?: string
  readonly numero?: string
  readonly anio?: string
  readonly palabras?: string
  readonly institucion?: string
  readonly ref?: string
  readonly limite: number
  readonly desde?: number
  readonly limite_caracteres?: number
}

export const AYUDA_PROYECTOS =
  'Con proyectos:true norma admite, para listar, tipo ("ley", "acto legislativo", "decreto" o "resolución"), numero, anio, palabras, institucion ("camara", "senado" o el nombre de una entidad) y limite; para leer, ref con desde y limite_caracteres.'

const ROTULO = 'Proyectos en trámite o en consulta: NINGUNO es norma vigente.'
const TITULO_MAXIMO = 300
const AUTORES_MAXIMO = 200

const CLASES: ReadonlyMap<string, ClaseDeProyecto> = new Map([
  ['ley', 'ley'], ['proyecto de ley', 'ley'], ['acto legislativo', 'acto_legislativo'], ['decreto', 'decreto'], ['resolucion', 'resolucion'],
])

const NOMBRE_CLASE: Readonly<Record<ClaseDeProyecto, string>> = { ley: 'ley', acto_legislativo: 'acto legislativo', decreto: 'decreto', resolucion: 'resolución' }

const NOMBRE_FUENTE: Readonly<Record<FuenteDeProyecto, string>> = { camara: 'Cámara', senado: 'Senado', sucop: 'SUCOP' }

const CAMARAS: ReadonlyArray<FuenteDeProyecto> = ['camara', 'senado']
const FUENTES: ReadonlyArray<FuenteDeProyecto> = [...CAMARAS, 'sucop']

function claseDe(tipo: string | undefined): ClaseDeProyecto | undefined {
  if (tipo === undefined) return undefined
  const clase = CLASES.get(paraComparar(tipo))
  exigir(clase, `No hay proyectos de tipo «${tipo}». ${AYUDA_PROYECTOS}`)
  return clase
}

type Destino = { readonly fuentes: ReadonlyArray<FuenteDeProyecto>; readonly entidad?: string }

// SUCOP publica el nombre completo: de una clave de regulador se usa su alias más largo.
const nombreDeEntidad = (institucion: string): string => (institucionDe(institucion)?.alias ?? []).reduce((largo, a) => (a.length > largo.length ? a : largo), institucion)

/** A qué fuentes se pregunta: las decide el tipo y las acota `institucion`. */
function destinoDe(clase: ClaseDeProyecto | undefined, institucion: string | undefined): Destino {
  const legislativo = clase === 'ley' || clase === 'acto_legislativo'
  const ejecutivo = clase === 'decreto' || clase === 'resolucion'
  const posibles: ReadonlyArray<FuenteDeProyecto> = legislativo ? CAMARAS : ejecutivo ? ['sucop'] : FUENTES
  if (institucion === undefined) return { fuentes: posibles }
  const pedida = paraComparar(institucion)
  const fuente = FUENTES.find((f) => f === pedida)
  if (fuente) {
    exigir(posibles.includes(fuente), `${NOMBRE_FUENTE[fuente]} no tiene proyectos de ese tipo. ${AYUDA_PROYECTOS}`)
    return { fuentes: [fuente] }
  }
  exigir(!legislativo, `Los proyectos de ${clase && NOMBRE_CLASE[clase]} se piden a institucion="camara" o "senado", no a «${institucion}».`)
  return { fuentes: ['sucop'], entidad: nombreDeEntidad(institucion) }
}

type Respuesta = { readonly fuente: FuenteDeProyecto } & (Hallados | { readonly fallo: string })

async function preguntar(fuente: FuenteDeProyecto, filtro: FiltroDeProyectos): Promise<Respuesta> {
  const { clave, nombre } = DESCRIPTORES_PROYECTOS[fuente]
  if (!activa(clave)) return { fuente, omitida: avisoApagada(clave, nombre) }
  try {
    return { fuente, ...(await PROYECTOS[fuente].buscar(filtro)) }
  } catch (e) {
    return { fuente, fallo: mensajeDe(e) }
  }
}

function estadoDeFuente(r: Respuesta, mostrados: number): string {
  const { nombre } = DESCRIPTORES_PROYECTOS[r.fuente]
  if ('fallo' in r) return `${nombre} FALLÓ: ${r.fallo.replace(/\.?$/, '.')} No es un vacío: no se sabe qué publica; reintenta más tarde.`
  if ('omitida' in r) return r.omitida
  const hay = r.proyectos.length
  const cuantos = hay ? `${mostrados} de ${hay} mostrados` : 'respondió sin resultados'
  return `${nombre}: ${cuantos}.${r.nota ? ` ${r.nota}` : ''}`
}

const numerosDichos = (numeros: ReadonlyArray<NumeroDeProyecto>, conFuente = false): string =>
  numeros
    .map((n) => {
      const dicho = `${n.acumulado ? 'acumulado ' : ''}${NOMBRE_FUENTE[n.camara]} ${n.numero}/${n.anio}`
      return conFuente && n.segunFuente ? `${dicho} (${n.numero}/${n.segunFuente} según la fuente)` : dicho
    })
    .join(', ')

const estadoSegun = (fuente: FuenteDeProyecto, estado: string): string => (estado ? `Estado según ${NOMBRE_FUENTE[fuente]}: ${estado}` : `${NOMBRE_FUENTE[fuente]} no publica estado.`)

const nombreDe = (p: Proyecto, conFuente = false): string => `Proyecto de ${NOMBRE_CLASE[p.clase]} ${'codigo' in p ? p.codigo : numerosDichos(p.numeros, conFuente)}`

function detalleDe(p: Proyecto): ReadonlyArray<string> {
  if ('codigo' in p) return [`Entidad: ${p.entidad || 'no consta'}`, `Consulta: del ${p.apertura || '?'} al ${p.cierre || '?'}`]
  return [
    p.legislatura && `Legislatura: ${p.legislatura}`,
    p.comision && `Comisión: ${p.comision}`,
    p.fechas && `Fechas: ${p.fechas}`,
    p.autores && `Autores: ${recortado(p.autores, AUTORES_MAXIMO)}`,
  ].filter((l): l is string => Boolean(l))
}

const elementoDe = (p: Proyecto, i: number): string =>
  [`${i + 1}. ${nombreDe(p)} — ${recortado(p.titulo, TITULO_MAXIMO)}`, estadoSegun(p.fuente, p.estadoPublicado), ...detalleDe(p), `Enlace: ${p.url}`, `ref: ${refDeProyecto(p)}`].join('\n   ')

/** Uno de cada fuente por turnos hasta el límite, para que ninguna ocupe todo. O(filas). */
function porTurnos(listas: ReadonlyArray<ReadonlyArray<Proyecto>>, limite: number): ReadonlyArray<Proyecto> {
  const salida: Proyecto[] = []
  for (let i = 0; salida.length < limite && listas.some((l) => i < l.length); i++) salida.push(...listas.flatMap((l) => l.slice(i, i + 1)))
  return salida.slice(0, limite)
}

function escribirLista(respuestas: ReadonlyArray<Respuesta>, limite: number): string {
  const listas = respuestas.map((r) => ('proyectos' in r ? r.proyectos : []))
  const elegidos = porTurnos(listas, limite)
  const estados = respuestas.map((r) => estadoDeFuente(r, elegidos.filter((p) => p.fuente === r.fuente).length))
  const fallidas = respuestas.every((r) => 'fallo' in r)
  const sinConsultar = respuestas.every((r) => 'omitida' in r)
  const cabecera = enLineas(ROTULO, fallidas && 'Fallaron todas las fuentes consultadas: no se sabe si hay proyectos; no es un vacío.', sinConsultar && 'No se consultó ningún portal: no es un vacío.', ...estados)
  if (!elegidos.length) return fallidas || sinConsultar ? cabecera : `${cabecera}\n\nNo encontré proyectos. Esto no prueba que no existan: prueba con menos palabras, otro anio o sin tipo.`
  const quedan = listas.flat().length > elegidos.length ? 'Hay más: sube limite (hasta 50) o acota con palabras, numero o anio.' : ''
  return [cabecera, elegidos.map(elementoDe).join('\n\n'), enLineas(quedan, 'Lee uno con norma: proyectos=true y su ref.')].join('\n\n')
}

async function listar(p: PedidoDeProyectos): Promise<string> {
  const clase = claseDe(p.tipo)
  const { fuentes, entidad } = destinoDe(clase, p.institucion)
  const filtro: FiltroDeProyectos = { clase, entidad, numero: p.numero, anio: p.anio, palabras: p.palabras, limite: p.limite }
  return escribirLista(await Promise.all(fuentes.map((f) => preguntar(f, filtro))), p.limite)
}

type RefDeProyecto = { readonly fuente: FuenteDeProyecto; readonly id: string; readonly memoria: boolean }

function refDe(ref: string): RefDeProyecto {
  const [, dicha, id = '', memoria] = /^proyecto:([a-z]+):([^:]+?)(:memoria)?$/.exec(ref.trim()) ?? []
  const fuente = FUENTES.find((f) => f === dicha)
  exigir(fuente && PROYECTOS[fuente].formaDeId.test(id) && (!memoria || fuente === 'sucop'), `«${ref}» no es la ref de un proyecto: usa una tal como la da la lista, proyecto:<camara|senado|sucop>:<id>.`)
  return { fuente, id, memoria: Boolean(memoria) }
}

/** El estado que la otra cámara publica del mismo número; nunca se elige entre los dos. */
async function estadoEnLaOtra(p: ProyectoDeLey): Promise<string> {
  const otra = p.fuente === 'camara' ? 'senado' : 'camara'
  const numero = p.numeros.find((n) => n.camara === otra)
  if (!numero) return ''
  const r = await preguntar(otra, { clase: p.clase, numero: numero.numero, anio: numero.anio, limite: 1 })
  const dicho = `${NOMBRE_FUENTE[otra]} ${numero.numero}/${numero.anio}`
  if ('fallo' in r) return `Estado según ${NOMBRE_FUENTE[otra]}: no se pudo consultar (${r.fallo}).`
  if ('omitida' in r) return `Estado según ${NOMBRE_FUENTE[otra]}: no consultado. ${r.omitida}`
  const otro = r.proyectos.find((x) => 'numeros' in x && x.numeros.some((n) => n.camara === otra && n.numero === numero.numero && n.anio === numero.anio))
  return otro ? `${estadoSegun(otra, otro.estadoPublicado)} (${dicho})` : `${NOMBRE_FUENTE[otra]} no devolvió el ${dicho}: no prueba que no exista.`
}

function leyDe(ley: string | undefined, fuente: FuenteDeProyecto): string {
  if (!ley) return ''
  const [, numero, anio] = /ley\s+(\d+)\b.*?\b((?:19|20)\d{2})\b/i.exec(ley) ?? []
  const como = numero && anio ? ` Léela con norma: {tipo:"ley", numero:"${sinCeros(numero)}", anio:"${anio}"}.` : ''
  return `Ley resultante según ${NOMBRE_FUENTE[fuente]} (dato suyo, sin comprobar): ${ley.replace(/\.$/, '')}.${como}`
}

const documentoDicho = ({ etapa, url, gaceta }: Documento): string =>
  `- ${etapa}:${url ? ` ${url}` : ''}${gaceta ? ` Gaceta ${gaceta} (norma con institucion="gaceta_congreso", palabras="${gaceta}")` : ''}`

async function fichaDe(p: Proyecto): Promise<string> {
  const otra = 'numeros' in p ? await estadoEnLaOtra(p) : ''
  const ley = 'numeros' in p ? leyDe(p.leySegunFuente, p.fuente) : ''
  return enLineas(
    `Lectura de un proyecto de ${NOMBRE_CLASE[p.clase]}: NO es una norma vigente.`,
    nombreDe(p, true),
    p.titulo,
    estadoSegun(p.fuente, p.estadoPublicado),
    otra,
    ley,
    ...detalleDe(p),
    'objeto' in p && p.objeto !== undefined && `Objeto: ${p.objeto}`,
    `Enlace oficial: ${p.url}`,
    p.documentos.length ? 'Documentos:' : 'La fuente no publica documentos de este proyecto aquí: consulta el enlace.',
    ...p.documentos.map(documentoDicho),
  )
}

type Recorte = { readonly origen: Origen; readonly desde: number; readonly limite: number; readonly ref: string }

/** El texto de un documento del proyecto por párrafos, o por qué no se puede leer aquí. */
async function textoDe({ etapa, url = '' }: Documento, { origen, desde, limite, ref }: Recorte): Promise<string> {
  const titulo = `--- Texto: ${etapa} ---`
  exigirOrigen(origen, url)
  try {
    const cuerpo = await leerActo(origen, url)
    if (cuerpo.sinTexto) return `${titulo}\n${cuerpo.sinTexto}`
    const { bloques, siguiente, total } = paginar(segmentarDoctrina(cuerpo.texto).bloques, desde, limite)
    if (!bloques.length) return `${titulo}\ndesde=${desde} está más allá del final: hay ${total} párrafos (desde=0 a ${total - 1}).`
    const sigue = siguiente === null ? 'No quedan más.' : `Trozo siguiente: norma con proyectos=true, ref="${ref}", desde=${siguiente}.`
    const ilegibles = cuerpo.ilegibles ? avisoPaginasSinTexto(cuerpo.ilegibles, (n) => `${url}#page=${n}`) : ''
    return enLineas(titulo, ilegibles, ...bloques.map((b) => b.texto), sigue)
  } catch (e) {
    if (e instanceof PdfIlegibleError || e instanceof PdfProtegidoError) return `${titulo}\nEste PDF no se puede leer aquí (${mensajeDe(e)}). Ábrelo en ${url}.`
    return `${titulo}\nNo se pudo traer el documento: ${mensajeDe(e)} Ábrelo en ${url}.`
  }
}

const esMemoria = (d: Documento): boolean => d.etapa === 'Memoria justificativa'

/** Un proyecto con su ficha escrita y el documento que pide su ref: el principal o la memoria. */
export type ProyectoCargado = { readonly proyecto: Proyecto; readonly ficha: string; readonly documento?: Documento; readonly origen: Origen }

async function cargarProyecto({ fuente, id, memoria }: RefDeProyecto): Promise<ProyectoCargado> {
  const { origen, leer } = PROYECTOS[fuente]
  const proyecto = await leer(id)
  return { proyecto, ficha: await fichaDe(proyecto), documento: proyecto.documentos.find((d) => d.url && esMemoria(d) === memoria), origen }
}

/** El proyecto de una ref para guardarlo; lanza si su fuente está apagada. */
export async function proyectoDeRef(ref: string): Promise<ProyectoCargado> {
  const pedida = refDe(ref)
  const { clave, nombre } = DESCRIPTORES_PROYECTOS[pedida.fuente]
  if (!activa(clave)) throw new Error(avisoApagada(clave, nombre))
  return cargarProyecto(pedida)
}

async function leer(p: PedidoDeProyectos, ref: string): Promise<string> {
  const pedida = refDe(ref)
  const { fuente, memoria } = pedida
  const { clave, nombre } = DESCRIPTORES_PROYECTOS[fuente]
  if (!activa(clave)) return `Lectura de un proyecto: NO es una norma vigente.\n${avisoApagada(clave, nombre)}`
  const { proyecto, ficha, documento, origen } = await cargarProyecto(pedida)
  const aviso = fuente === 'sucop' && !memoria && proyecto.documentos.some(esMemoria) ? `Para el texto de la memoria justificativa: norma con proyectos=true, ref="${ref}:memoria".` : ''
  const texto = documento ? await textoDe(documento, { origen, desde: p.desde ?? 0, limite: p.limite_caracteres ?? CARACTERES_POR_DEFECTO, ref }) : ''
  return [ficha, texto, aviso].filter(Boolean).join('\n\n')
}

/** Lista o lee proyectos; no toca la cascada de normas. */
export async function escribirProyectos(p: PedidoDeProyectos): Promise<string> {
  if (p.ref !== undefined) {
    const sobran = (['tipo', 'numero', 'anio', 'palabras', 'institucion'] as const).filter((k) => p[k] !== undefined)
    exigir(!sobran.length, `Con ref no aplica «${sobran.join('», «')}». ${AYUDA_PROYECTOS}`)
    return leer(p, p.ref)
  }
  const soloLectura = (['desde', 'limite_caracteres'] as const).filter((k) => p[k] !== undefined)
  if (soloLectura.length) throw new ArgumentoInvalidoError(`«${soloLectura.join('», «')}» solo se usa leyendo una ref. ${AYUDA_PROYECTOS}`)
  return listar(p)
}
