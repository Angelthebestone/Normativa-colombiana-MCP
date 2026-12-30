import { baseDeNit, digitoDeVerificacion, dvEscrito, esNitDeSociedad, esPersonaJuridica, type FiltroIdentidad, type Nit, tieneFormaDeSociedad } from '../../nucleo/dominios/nit.ts'
import { paginaDe, type Portal, type Registro, type DescriptorFuente } from '../../nucleo/dominios/portal.ts'
import { sinDatosPersonales } from '../../nucleo/parse/cedulas.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { entreFechas, literal, palabrasDeNombre } from '../../nucleo/parse/soql.ts'
import { recortado, textoONada } from '../../nucleo/parse/texto.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { conjuntoDe, consultaPaginada, type Fila, filasDe } from '../../nucleo/socrata.ts'
import { leerUrl } from '../../nucleo/url.ts'

type Opcional = 'nitEntidad' | 'referencia' | 'contratista' | 'nitContratista' | 'objeto' | 'tipo' | 'modalidad' | 'fechaFirma' | 'fechaInicio' | 'fechaFin' | 'valor' | 'estado' | 'ubicacion' | 'proceso' | 'enlace' | 'actualizado'

/** `otros` resume las demás filas del mismo proceso; `fila` distingue las que comparten número y `aviso` dice cuál se muestra. */
export type Contrato = { readonly id: string; readonly entidad: string; readonly otros?: string; readonly fila?: string; readonly aviso?: string } & { readonly [K in Opcional]?: string }

export type FiltroContratos = {
  readonly palabras?: string
  readonly entidad?: FiltroIdentidad
  readonly contratista?: FiltroIdentidad
  readonly desde?: string
  readonly hasta?: string
  readonly valorMin?: number
  readonly valorMax?: number
  readonly modalidad?: string
  readonly tipo?: string
  readonly estado?: string
  readonly departamento?: string
  readonly limite: number
  readonly pagina: number
}

export type PaginaContratos = { readonly contratos: ReadonlyArray<Contrato>; readonly hayMas: boolean; readonly repetidos: number }

export type Campo = readonly [etiqueta: string, valor: string]

/** El expediente original: sus campos ya rotulados y los documentos, o por qué no se pudieron leer. */
export type Expediente = {
  readonly campos: ReadonlyArray<Campo>
  readonly fichaOriginal: string
  readonly oportunidad?: string
  readonly ocid?: string
  // Por qué falta la parte que publica la API OCDS.
  readonly sinRelease?: string
  /** `plantilla` es la ruta de descarga, con <id> donde va el de cada documento; `aviso` dice si la lista vino de otra vía oficial. */
  readonly documentos: { readonly plantilla: string; readonly lista: ReadonlyArray<{ readonly nombre: string; readonly id: string }>; readonly aviso?: string } | { readonly noLeidos: string }
}

/** Lo que otros conjuntos publican de un contrato: sus campos y las secciones que no se pudieron leer. */
export type Relacionados = { readonly campos: ReadonlyArray<Campo>; readonly avisos: ReadonlyArray<string> }

/** Una plataforma de contratos; solo SECOP II trae expediente original. */
export type FuenteContratos = {
  readonly descriptor: DescriptorFuente
  /** La página pública del conjunto de datos. */
  readonly conjunto: string
  readonly ejemploId: string
  readonly advertencia: string
  readonly sobreVacio: string
  esId(id: string): boolean
  buscar(filtro: FiltroContratos): Promise<PaginaContratos>
  leer(id: string): Promise<Contrato | undefined>
  expediente?(contrato: Contrato): Promise<Expediente>
  relacionados(contrato: Contrato): Promise<Relacionados>
}

const SIN_DATO = /^no\s+definid[oa]$/i

/** El texto de un campo de SECOP; «No definido» cuenta como ausente. */
export function texto(v: unknown): string | undefined {
  const limpio = textoONada(v)
  return limpio && !SIN_DATO.test(limpio) ? limpio : undefined
}

/** @example valorLegible('1234567.50') // '1.234.567,50' */
export function valorLegible(valor: string): string {
  const [entero = '', decimales] = valor.split('.')
  const agrupado = entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return decimales && /[1-9]/.test(decimales) ? `${agrupado},${decimales}` : agrupado
}

/** Una cifra de SECOP con separador de miles, o nada si no la publica. */
export const cifra = (v: unknown): string | undefined => {
  const t = texto(v)
  return t && valorLegible(t)
}

export const ubicacionDe = (municipio: unknown, departamento: unknown): string | undefined => [texto(municipio), texto(departamento)].filter(Boolean).join(', ') || undefined

/** El enlace a un proceso de SECOP I; datos.gov.co lo publica como texto o como objeto. */
export function enlaceDeProceso(v: unknown): string | undefined {
  const url = leerUrl(String(typeof v === 'object' && v !== null && 'url' in v ? v.url : (v ?? '')))
  return url?.protocol === 'https:' && url.hostname === 'www.contratos.gov.co' ? url.toString() : undefined
}

// Celular (3XX) y fijo (60X) de diez cifras, o el número que sigue a un rótulo de teléfono.
const TELEFONO = /(?<![\w$.,-])(?:\+?57[ -]?)?(?:3\d{2}|60[1-8])[ -]?\d{3}[ -]?\d{4}(?![\w-]|[.,]\d)/g
const TELEFONO_ROTULADO = /((?:tel[eé]fonos?|celular|\btel\.|\bfax)[^\d\n]{0,15})\d{7}/gi
const LARGO_DE_TEXTO_LIBRE = 240

/** Un texto escrito por la entidad, entero y sin cédulas, correos ni teléfonos. */
export const textoEntero = (v: unknown): string | undefined => {
  const limpio = texto(v)
  return limpio && sinDatosPersonales(limpio).replace(TELEFONO_ROTULADO, '$1[teléfono omitido]').replace(TELEFONO, '[teléfono omitido]')
}

/** Un texto escrito por la entidad: sin cédulas, correos ni teléfonos, y recortado. */
export function textoLibre(v: unknown): string | undefined {
  const tapado = textoEntero(v)
  if (!tapado) return undefined
  return recortado(tapado, LARGO_DE_TEXTO_LIBRE)
}

const LETRAS_COMODIN = 3

const patronLike = (palabra: string): string => {
  const limpia = palabra.replace(/[%_]/g, '')
  return limpia.length >= LETRAS_COMODIN ? limpia.replace(/[AEIOUÁÉÍÓÚÜNÑ]/g, '_') : limpia
}

/** La cláusula que exige cada palabra del nombre en la columna, sin importar tildes. */
export const contiene = (columna: string, nombre: string): string =>
  palabrasDeNombre(nombre)
    .map((p) => `upper(${columna}) like ${literal(`%${patronLike(p)}%`)}`)
    .join(' AND ')

// El nombre con que casa en todas las plataformas: el oficial de San Andrés lleva una coma que SECOP I no escribe.
const NOMBRES_CORTOS = [[/bogot/i, 'Bogotá'], [/san andr[eé]s/i, 'San Andrés']] as const
const sinArticulo = (nombre: string): string => nombre.trim().toUpperCase().replace(/^LA\s+/, '')
const sinVocales = (texto: string): string => texto.replace(/[%_]/g, '').replace(/[AEIOUÁÉÍÓÚÜÑ]/g, '_')

// «Santander» no debe traer «Norte de Santander» ni «Cauca», «Valle del Cauca»; Bogotá se escribe distinto en cada plataforma.
function delDepartamento(columna: string, departamento: string): string {
  const corto = NOMBRES_CORTOS.find(([forma]) => forma.test(departamento))?.[1]
  if (corto) return contiene(columna, corto)
  const patron = sinVocales(sinArticulo(departamento))
  return `(upper(${columna}) like ${literal(`${patron}%`)} OR upper(${columna}) like ${literal(`LA ${patron}%`)})`
}

export type ColumnasDeFiltros = Readonly<Partial<Record<'fecha' | 'valor' | 'modalidad' | 'tipo' | 'estado' | 'departamento', string>>>

/** Las cláusulas SoQL de los filtros que ese conjunto publica; de los demás se avisa en `motivoDeOmision`. */
export function clausulasDeFiltros(f: FiltroContratos, c: ColumnasDeFiltros): ReadonlyArray<string> {
  const si = <T>(columna: string | undefined, valor: T | undefined, clausula: (columna: string, valor: T) => string): ReadonlyArray<string> =>
    columna === undefined || valor === undefined ? [] : [clausula(columna, valor)]
  return [
    ...(c.fecha ? entreFechas(c.fecha, f) : []),
    ...si(c.valor, f.valorMin, (k, v) => `${k} >= ${v}`),
    ...si(c.valor, f.valorMax, (k, v) => `${k} <= ${v}`),
    ...si(c.modalidad, f.modalidad, contiene),
    ...si(c.tipo, f.tipo, contiene),
    ...si(c.estado, f.estado, contiene),
    ...si(c.departamento, f.departamento, delDepartamento),
  ]
}

/** La base y la base con su dígito de verificación pegado: SECOP guarda ambas. */
export function formasDeNit(nit: Nit): ReadonlyArray<string> {
  const base = baseDeNit(nit)
  const escrito = dvEscrito(nit)
  const dvs = new Set([digitoDeVerificacion(base), ...(escrito === undefined ? [] : [escrito])])
  return [base, ...[...dvs].map((dv) => `${base}${dv}`)]
}

/** Las formas de un NIT en una columna de texto, con el dígito de verificación pegado o tras un guion, ya citadas. */
function formasEscritas(nit: Nit): string {
  const [base, ...conDv] = formasDeNit(nit)
  return [base!, ...conDv, ...conDv.map((x) => `${base}-${x.slice(-1)}`)].map(literal).join(', ')
}

type ClausulaDeIdentidad = (f: FiltroIdentidad) => string

/** La cláusula que busca una entidad o un contratista por su nombre o por su NIT escrito como texto. */
export const porNombreONit = (nombre: string, nit: string): ClausulaDeIdentidad => (f) => (f.clase === 'nombre' ? contiene(nombre, f.nombre) : `${nit} in (${formasEscritas(f.nit)})`)

/** El NIT de un proponente o contratista solo si es de una sociedad, por su número o por su nombre: el de una persona natural es su cédula. */
export const nitVisible = (v: unknown, nombre: unknown): string | undefined => {
  const nit = texto(v)
  if (!nit) return undefined
  return esNitDeSociedad(nit) || (tieneFormaDeSociedad(nit) && esPersonaJuridica(texto(nombre) ?? '')) ? nit : undefined
}

export const nombreConNit = (nombre: unknown, nit: unknown): string => {
  const quien = textoLibre(nombre) ?? 'sin nombre publicado'
  const visible = nitVisible(nit, nombre)
  return visible ? `${quien} (NIT ${visible})` : quien
}

const JURIDICA_SECOP_I = /^nit de persona jur/i

/** El nombre de un proponente de SECOP I; el tipo de documento dice si su número es un NIT de sociedad. */
export const nombreDeProponenteI = (fila: Readonly<Record<string, unknown>>): string =>
  nombreConNit(fila['proponente'], JURIDICA_SECOP_I.test(texto(fila['tipo_doc_proponente']) ?? '') ? fila['num_doc_proponente'] : undefined)

export const proponenteSecopI = (fila: Readonly<Record<string, unknown>>): string =>
  [nombreDeProponenteI(fila), texto(fila['calificacion']) && `calificación publicada ${texto(fila['calificacion'])}`, texto(fila['adjudicado']) && `adjudicado: ${texto(fila['adjudicado'])}`]
    .filter(Boolean)
    .join(' — ')

/** Un portal de lo que se busca suelto en contratación, fuera del contrato: multas, proponentes o planes. */
export type PortalContratacion = Portal<FiltroContratos>

type Filtrables = ColumnasDeFiltros & { readonly entidad?: ClausulaDeIdentidad; readonly contratista?: ClausulaDeIdentidad }

// Cada filtro con el nombre que le da la herramienta y la columna que hace falta para aplicarlo.
const FILTROS = [
  ['entidad', 'entidad', 'entidad'],
  ['contratista', 'contratista', 'contratista'],
  ['valorMin', 'valor_min', 'valor'],
  ['valorMax', 'valor_max', 'valor'],
  ['modalidad', 'modalidad', 'modalidad'],
  ['tipo', 'tipo', 'tipo'],
  ['estado', 'estado', 'estado'],
  ['departamento', 'departamento', 'departamento'],
] as const satisfies ReadonlyArray<readonly [keyof FiltroContratos, string, keyof Filtrables]>

/** Por qué un portal no se consulta: un filtro que no publica. */
function motivoDeOmision(nombre: string, f: FiltroContratos, filtrables: Filtrables): string | undefined {
  const sobran = FILTROS.filter(([campo, , columna]) => f[campo] !== undefined && filtrables[columna] === undefined).map(([, publico]) => publico)
  return sobran.length ? `${nombre} no publica «${sobran.join('», «')}»: no se consultó. Quita ese filtro para consultarla.` : undefined
}

/** Las palabras que acortan la búsqueda por el índice de texto del portal; sin él, algunas consultas agotan el plazo. */
export const indiceDe = (...filtros: ReadonlyArray<FiltroIdentidad | undefined>): ReadonlyArray<string> =>
  filtros.flatMap((x) => (!x ? [] : x.clase === 'nombre' ? palabrasDeNombre(x.nombre) : [baseDeNit(x.nit)]))

type Suelta = Pick<DescriptorFuente, 'nombre' | 'cobertura' | 'limitaciones'> & {
  readonly clave: DescriptorFuente['clave']
  readonly recurso: string
  readonly que: string
  readonly columnas: string
  readonly agrupar?: string
  readonly orden: string
  readonly filtrables: Filtrables
  /** Las cláusulas que no salen de una columna filtrable. */
  readonly propias?: (f: FiltroContratos) => ReadonlyArray<string | false | undefined>
  readonly registroDe: (fila: Fila) => Registro
  /** Sin ficha, el registro está completo en el listado. */
  readonly ficha?: { readonly ejemploId: string; readonly forma: RegExp; readonly leer: (id: string) => Promise<Registro | undefined> }
}

/** Un conjunto de datos.gov.co que se busca suelto: solo cambian sus columnas, sus filtros y cómo se escribe una fila. */
export function busquedaSuelta({ clave, nombre, cobertura, limitaciones, recurso, que, filtrables, propias, registroDe, ficha, ...c }: Suelta): PortalContratacion {
  return {
    descriptor: { clave, dominio: 'contratacion', nombre, portal: conjuntoDe(recurso), cobertura, limitaciones, capacidades: ficha ? ['buscar', 'ficha'] : ['buscar'] },
    ejemploId: ficha?.ejemploId ?? '',
    esId: (id) => ficha?.forma.test(id) ?? false,
    noAplica: (f) => motivoDeOmision(nombre, f, filtrables),
    async buscar(f, tramo) {
      const donde = [f.entidad && filtrables.entidad?.(f.entidad), f.contratista && filtrables.contratista?.(f.contratista), ...clausulasDeFiltros(f, filtrables), ...(propias?.(f) ?? [])]
      const consulta = consultaPaginada({ ...c, donde, texto: [f.palabras, ...indiceDe(f.entidad, f.contratista)] }, tramo)
      return paginaDe(await filasDe(recurso, consulta, que), tramo.cuantos, registroDe)
    },
    leer: async (id) => ficha?.leer(id),
  }
}

const TOPE_RELACIONADOS = 15

export type Seccion = {
  readonly etiqueta: string
  readonly recurso: string
  readonly renglones: () => Promise<ReadonlyArray<string>>
}

/** Las filas de un conjunto de datos.gov.co que nombran a un contrato; pide una de más para saber si hay más. */
export const filasDelContrato = (recurso: string, consulta: Readonly<Record<string, string>>): Promise<ReadonlyArray<Fila>> =>
  filasDe(recurso, { $limit: String(TOPE_RELACIONADOS + 1), ...consulta }, `datos.gov.co (recurso ${recurso})`)

// Las tablas repiten filas que difieren solo en la hora: el renglón escrito es el mismo.
const valorDe = ({ recurso }: Seccion, todos: ReadonlyArray<string>): string => {
  const renglones = [...new Set(todos)]
  if (!renglones.length) return 'sin registros en datos.gov.co (no prueba que no existan)'
  const mas = renglones.length > TOPE_RELACIONADOS ? [`… y más: ${conjuntoDe(recurso)}`] : []
  return [...renglones.slice(0, TOPE_RELACIONADOS), ...mas].join('\n')
}

async function leer(s: Seccion): Promise<{ readonly campo?: Campo; readonly aviso?: string }> {
  try {
    return { campo: [s.etiqueta, valorDe(s, await s.renglones())] }
  } catch (e) {
    if (e instanceof CanarioError) throw e
    return { aviso: `No se pudo leer «${s.etiqueta}»: ${mensajeDe(e)} No es un vacío.` }
  }
}

/** Cada sección falla sola: la que no responde queda como aviso, sin tumbar la ficha. */
export async function relacionadosDe(secciones: ReadonlyArray<Seccion>): Promise<Relacionados> {
  const leidas = await Promise.all(secciones.map(leer))
  return { campos: leidas.flatMap((l) => (l.campo ? [l.campo] : [])), avisos: leidas.flatMap((l) => l.aviso ?? []) }
}
