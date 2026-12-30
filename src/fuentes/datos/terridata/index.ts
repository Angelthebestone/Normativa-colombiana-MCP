import { z } from 'zod'
import type { Dato, Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { anioBogota } from '../../../nucleo/fecha.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma, TEXTO_OPCIONAL } from '../../../nucleo/parse/json.ts'
import { textoONada } from '../../../nucleo/parse/texto.ts'
import { escribirFilas, recortar, ventanaDe } from '../celdas.ts'
import { candidatasDe, type ConsultaDatos, type FiltroDatos, JSON_ACEPTADO } from '../filtros.ts'
import { elegirTerritorio, type Candidato } from '../territorio.ts'

const PORTAL = 'https://terridata.dnp.gov.co'
const QUE = 'TerriData (DNP)'
const MAX_DESCRIPCION = 320
// «4» compara municipios, y admite también el código de un departamento o del país (medido el 2026-12-25).
const TODOS_LOS_NIVELES = 4
const NACIONAL = '01001'
// Bogotá figura también como departamento, sin un solo dato: sus cifras están en el municipio (medido el 2026-12-25).
const BOGOTA = { departamento: '11000', municipio: '11001' }
const DEPARTAMENTO = 3
const PAIS = 42
// El catálogo conserva 1.061 variables retiradas sin marcarlas; cada resultado se comprueba y se deja de insistir a las tantas.
const RETIRADAS_TOLERADAS = 5

const VARIABLE = z.object({ id: z.number(), nombre: z.string(), descripcion: TEXTO_OPCIONAL, fuente: TEXTO_OPCIONAL, unidadMedida: TEXTO_OPCIONAL, periodicidad: TEXTO_OPCIONAL })
type Variable = z.output<typeof VARIABLE>
const ENTIDAD = z.object({ id: z.number(), nombre: z.string(), codigoDepartamento: z.string(), codigoTerridata: z.string(), idTipoEntidad: z.number() })
type Entidad = z.output<typeof ENTIDAD>
const SERIE = z.object({ datos: z.array(z.object({ anio: z.number(), mes: z.number().nullish(), valor: z.union([z.number(), z.string()]).nullish() })) })
const FILA_RANKING = z.object({
  posicion: z.number(),
  nombreDepartamento: TEXTO_OPCIONAL,
  nombreEntidad: z.string(),
  codigoDepartamento: z.string(),
  codigoMunicipio: TEXTO_OPCIONAL,
  anio: z.number(),
  mes: z.number().nullish(),
  valor: z.union([z.number(), z.string()]).nullish(),
})
const RANKING = z.object({ datos: z.array(FILA_RANKING) })
const PEDIDO_RANKING = /^ranking(?:\s+(?:de\s+)?(municipios?|departamentos?))?$/i


async function listaDe<F extends z.ZodTypeAny>(forma: F, ruta: string): Promise<ReadonlyArray<z.output<F>>> {
  const lista = jsonConForma(z.array(forma), cuerpoOk(await pedir(`${PORTAL}/api/${ruta}`, JSON_ACEPTADO), QUE, `pedir ${ruta}`), QUE)
  if (!lista.length) throw new CanarioError(`${QUE}: ${ruta} llegó vacío`)
  return lista
}

/** Los años con datos de una variable; `undefined` si está retirada (404). */
async function aniosDe(id: number, tipoFiltro = TODOS_LOS_NIVELES): Promise<ReadonlyArray<number> | undefined> {
  const r = await pedir(`${PORTAL}/api/comparaciones/variables/${id}/anios?tipoFiltro=${tipoFiltro}`, JSON_ACEPTADO)
  return r.status === 404 ? undefined : jsonConForma(z.array(z.number()), cuerpoOk(r, QUE, `pedir los años de la variable ${id}`), QUE)
}

function registroDe(v: Variable, anios: ReadonlyArray<number>, filas: ReadonlyArray<Dato> = []): Registro {
  const [descripcion, titulo] = [textoONada(v.descripcion), textoONada(v.nombre) ?? `Variable ${v.id}`]
  return {
    id: String(v.id),
    titulo,
    datos: [
      ['Fuente del dato', textoONada(v.fuente)],
      ['Unidad', textoONada(v.unidadMedida)],
      ['Periodicidad', textoONada(v.periodicidad)],
      ['Años', anios.length ? `${Math.min(...anios)} a ${Math.max(...anios)}` : undefined],
      ...(descripcion && descripcion !== titulo ? [['Descripción', recortar(descripcion, MAX_DESCRIPCION)] as const] : []),
      ...filas,
    ],
    enlace: `${PORTAL}/`,
  }
}

async function buscar(filtro: FiltroDatos, { desde, cuantos }: Tramo): Promise<Pagina> {
  const vivas: Registro[] = []
  let retiradas = 0
  for (const v of candidatasDe(await listaDe(VARIABLE, 'variables'), filtro, { nombre: (x) => x.nombre, descripcion: (x) => x.descripcion })) {
    if (vivas.length === desde + cuantos) return { registros: vivas.slice(desde), hayMas: true }
    const anios = await aniosDe(v.id)
    if (anios) vivas.push(registroDe(v, anios))
    else if (++retiradas > RETIRADAS_TOLERADAS + desde + cuantos) return { registros: vivas.slice(desde), hayMas: false, nota: `Dejé de mirar tras ${retiradas} variables retiradas por el DNP: precisa las palabras para ver otras.` }
  }
  return { registros: vivas.slice(desde), hayMas: false }
}

type EntidadUbicada = Entidad & { readonly departamento?: string }

/** La entidad pedida por código DANE o nombre, con el departamento si es un municipio; sin pedir ninguna, el país. */
async function entidadDe(territorio: string | undefined): Promise<EntidadUbicada> {
  const entidades = await listaDe(ENTIDAD, 'entidades')
  const departamentos = new Map(entidades.filter((e) => e.idTipoEntidad === DEPARTAMENTO).map((e) => [e.codigoDepartamento, e.nombre]))
  const porCodigo = (codigo: string): EntidadUbicada => {
    const completo = codigo.length <= 2 ? `${codigo.padStart(2, '0')}000` : codigo.padStart(5, '0')
    const hallada = entidades.find((e) => e.codigoTerridata === (completo === BOGOTA.departamento ? BOGOTA.municipio : completo))
    if (!hallada) throw new ArgumentoInvalidoError(`TerriData no tiene el territorio «${codigo}»: usa el código DANE (2 dígitos el departamento, 5 el municipio) o el nombre oficial. No se consultaron filas.`)
    const departamento = departamentos.get(hallada.codigoDepartamento)
    // Bogotá es municipio y departamento a la vez: no se repite su nombre.
    return { ...hallada, departamento: hallada.idTipoEntidad === DEPARTAMENTO || departamento === hallada.nombre ? undefined : departamento }
  }
  const pedido = territorio?.trim() ?? NACIONAL
  if (/^\d{1,5}$/.test(pedido)) return porCodigo(pedido)
  const candidatos = entidades.flatMap(({ nombre, codigoDepartamento, codigoTerridata, idTipoEntidad }): ReadonlyArray<Candidato> => {
    if (idTipoEntidad === PAIS) return []
    if (idTipoEntidad === DEPARTAMENTO) return [{ nivel: 'departamento', nombre, codigo: codigoDepartamento }]
    return [{ nivel: 'municipio', nombre, codigo: codigoTerridata, departamento: departamentos.get(codigoDepartamento) }]
  })
  return porCodigo(elegirTerritorio(candidatos, pedido, ['las entidades de TerriData']).codigo ?? pedido)
}

async function serieDe(id: number, entidad: Entidad): Promise<z.output<typeof SERIE>['datos']> {
  const cuerpo = JSON.stringify({ idVariable: id, idsEntidades: [entidad.id], tipoFiltro: TODOS_LOS_NIVELES })
  const r = await pedir(`${PORTAL}/api/comparaciones/datos`, { ...JSON_ACEPTADO, cabeceras: { 'Content-Type': 'application/json' }, cuerpo })
  return jsonConForma(SERIE, cuerpoOk(r, QUE, `pedir la serie de la variable ${id}`), QUE).datos
}

function anioDeRanking(anios: ReadonlyArray<number>, { desde, hasta }: ConsultaDatos): number {
  const hoy = anioBogota()
  if (!desde && !hasta) {
    const ocurridos = anios.filter((a) => a <= hoy)
    return Math.max(...(ocurridos.length ? ocurridos : anios))
  }
  const [primero, ultimo] = [Number(desde?.slice(0, 4) ?? hasta?.slice(0, 4)), Number(hasta?.slice(0, 4) ?? desde?.slice(0, 4))]
  const enRango = anios.filter((a) => a >= primero && a <= ultimo)
  if (enRango.length) return Math.max(...enRango)
  throw new ArgumentoInvalidoError(`TerriData no tiene ranking para el rango ${primero}–${ultimo}. Años disponibles: ${Math.min(...anios)} a ${Math.max(...anios)}.`)
}

function celdasDeRanking(d: z.output<typeof FILA_RANKING>): ReadonlyArray<readonly [string, unknown]> {
  const { codigoMunicipio } = d
  const esDpto = !codigoMunicipio
  const dpto = d.codigoDepartamento.padStart(2, '0')
  // El ranking municipal del DNP mezcla los departamentos, que llegan sin código de municipio (medido el 2026-12-26).
  const codigo = !codigoMunicipio ? dpto : `${dpto}${codigoMunicipio.padStart(3, '0')}`
  const entidad = esDpto || !d.nombreDepartamento ? d.nombreEntidad : `${d.nombreEntidad} (${d.nombreDepartamento})`
  return [['Posición', d.posicion], [esDpto ? 'Departamento' : 'Municipio', entidad], ['Código', codigo], ['Año', d.anio], ...(d.mes && d.mes !== 12 ? [['Mes', d.mes] as const] : []), ['Valor', d.valor]]
}

async function leerRanking(variable: Variable, pedido: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  const esDpto = /^d/i.test(pedido)
  const tipoFiltro = esDpto ? DEPARTAMENTO : TODOS_LOS_NIVELES
  const anios = await aniosDe(variable.id, tipoFiltro)
  if (!anios?.length) return undefined
  const anio = anioDeRanking(anios, extra)
  const cuerpo = JSON.stringify({ idVariable: variable.id, anio, tipoFiltro })
  const r = await pedir(`${PORTAL}/api/comparaciones/ranking`, { ...JSON_ACEPTADO, cabeceras: { 'Content-Type': 'application/json' }, cuerpo })
  const ordenadas = [...jsonConForma(RANKING, cuerpoOk(r, QUE, `pedir el ranking de la variable ${variable.id} (${anio})`), QUE).datos].sort((a, b) => a.posicion - b.posicion)
  const { vistas, nota } = ventanaDe(ordenadas, extra.tramo)
  const municipios = ordenadas.filter((d) => d.codigoMunicipio).length
  const cuantos = [municipios && `${municipios} municipio(s)`, ordenadas.length > municipios && `${ordenadas.length - municipios} departamento(s)`].filter(Boolean).join(' y ')
  const variosAnios = extra.desde && extra.hasta && extra.desde.slice(0, 4) !== extra.hasta.slice(0, 4)
  const filas = escribirFilas(vistas, extra.tramo, celdasDeRanking)
  return {
    ...registroDe(variable, anios, [['Filtros admitidos', 'territorio ("ranking", "ranking municipios" o "ranking departamentos") y año vía desde/hasta'], ...filas]),
    notas: [
      nota,
      `Ranking de ${anio}: ${cuantos}.${variosAnios ? ' Cada ranking es de un solo año: se muestra el más reciente del rango pedido.' : ''}${anio > anioBogota() ? ` ${anio} es una proyección.` : ''}`,
    ],
  }
}

/** Los años pedidos que el indicador publica para otros territorios y no para este. */
function sinFila(anios: ReadonlyArray<number>, serie: ReadonlyArray<{ readonly anio: number }>, { primero, ultimo }: { readonly primero: number; readonly ultimo: number }): ReadonlyArray<number> {
  const con = new Set(serie.map((d) => d.anio))
  return anios.filter((a) => a >= primero && a <= ultimo && !con.has(a)).sort((a, b) => a - b)
}

async function leer(id: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  const { desde, hasta, territorio, palabras, tramo } = extra
  if (palabras) throw new ArgumentoInvalidoError('TerriData no admite «palabras» junto con ref: busca el indicador por palabras sin ref y luego consulta su ref con territorio y desde/hasta.')
  const variable = (await listaDe(VARIABLE, 'variables')).find((v) => String(v.id) === id)
  if (!variable) return undefined
  const ranking = territorio ? PEDIDO_RANKING.exec(territorio.trim()) : null
  if (ranking) return leerRanking(variable, ranking[1] ?? '', extra)
  const anios = await aniosDe(variable.id)
  if (!anios) return undefined
  const entidad = await entidadDe(territorio)
  const [primero, ultimo, hoy] = [Number(desde?.slice(0, 4) ?? 0), Number(hasta?.slice(0, 4) ?? Infinity), anioBogota()]
  // Muchas series son proyecciones hasta 2070: lo ya ocurrido va antes, de lo más reciente a lo más antiguo.
  const serie = (await serieDe(variable.id, entidad))
    .filter((d) => d.anio >= primero && d.anio <= ultimo)
    .sort((a, b) => Number(a.anio > hoy) - Number(b.anio > hoy) || (a.anio > hoy ? a.anio - b.anio : b.anio - a.anio) || (b.mes ?? 0) - (a.mes ?? 0))
  const conDepartamento = entidad.departamento ? `${entidad.nombre}, ${entidad.departamento}` : entidad.nombre
  const lugar = `${conDepartamento} (${entidad.codigoTerridata === NACIONAL ? 'total nacional' : `código ${entidad.codigoTerridata}`})`
  const { vistas, nota } = ventanaDe(serie, tramo)
  const filas = escribirFilas(vistas, tramo, (d) => [['Año', d.anio], ...(d.mes && d.mes !== 12 ? [['Mes', d.mes] as const] : []), ['Valor', d.valor]])
  const faltan = desde || hasta ? sinFila(anios, serie, { primero, ultimo }) : []
  return {
    ...registroDe(variable, anios, [['Filtros admitidos', 'territorio (código DANE o nombre) y desde/hasta por años enteros'], ['Territorio de las filas', lugar], ...filas]),
    notas: [
      nota,
      ...(faltan.length && serie.length ? [`Sin fila publicada para ${faltan.join(', ')}: no significa cero.`] : []),
      ...(territorio ? [] : ['Pide territorio para un departamento o municipio; hay variables sin total nacional.']),
      ...(vistas.some((d) => d.anio > hoy) ? [`Los años posteriores a ${hoy} son proyecciones.`] : []),
    ],
  }
}

export const TERRIDATA: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'terridata',
    dominio: 'datos',
    nombre: 'TerriData (DNP)',
    portal: `${PORTAL}/`,
    cobertura: 'Cerca de 1.700 indicadores territoriales que reúne el DNP para el país, los departamentos y los municipios: población, pobreza, educación, salud, finanzas públicas, economía, ambiente, seguridad y desempeño municipal, por año.',
    limitaciones: 'El DNP compila cifras de otras entidades: la fuente de cada una consta en su ficha. No todas cubren todos los territorios ni años, y varias son proyecciones.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '244',
  unaPeticionPorFila: true,
  esId: (id) => /^\d{1,6}$/.test(id),
  buscar,
  leer,
}
