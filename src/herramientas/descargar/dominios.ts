import { PORTALES_COMERCIO } from '../../fuentes/comercio/catalogo.ts'
import { BUSQUEDAS_SUELTAS, FUENTES_CONTRATACION, PORTALES_CON_FICHA } from '../../fuentes/contratacion/catalogo.ts'
import { PORTALES_DATOS } from '../../fuentes/datos/catalogo.ts'
import { BASE, descargarEdicion } from '../../fuentes/diario_oficial/index.ts'
import { PORTALES_EMPRESA } from '../../fuentes/empresa/catalogo.ts'
import { GENERALES, POR_INSTITUCION, RESPALDOS } from '../../fuentes/normas/registro.ts'
import { PORTALES_PERSONA } from '../../fuentes/persona/catalogo.ts'
import { DESCRIPTORES_PROYECTOS } from '../../fuentes/proyectos/index.ts'
import * as comercio from '../comercio_exterior/index.ts'
import * as contratacion from '../contratacion/index.ts'
import * as datos from '../datos/index.ts'
import * as empresa from '../empresa/index.ts'
import * as persona from '../persona/index.ts'
import { omisionDe } from '../../nucleo/dominios/controles.ts'
import type { Dominio } from '../../nucleo/dominios/portal.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { type Documento, documentoDeBytes, documentoDeTexto, type Pedido } from './documento.ts'
import { documentoDeProvidencia, RELATORIAS } from './jurisprudencia.ts'
import { documentoDeNorma } from './norma.ts'

type Descarga = {
  /** Las claves de fuente que sabe descargar. */
  readonly fuentes: ReadonlySet<string>
  /** Las que no dan ref: su listado ya es todo lo que publican. */
  readonly sinRef?: ReadonlySet<string>
  /** Con qué empiezan sus ref; lo que nadie reclama es de una norma. */
  readonly prefijos: ReadonlySet<string>
  obtener(p: Pedido): Promise<Documento>
}

const prefijoDe = (ref: string): string => ref.trim().split(':')[0]!.toLowerCase()
const claves = (portales: ReadonlyArray<{ readonly descriptor: { readonly clave: string } }>): ReadonlySet<string> => new Set(portales.map((p) => p.descriptor.clave))

const ENLACE = /^\s*Enlace(?: oficial)?:\s*(https?:\/\/\S+)/m
const INCOMPLETA = 'Alguna fuente no respondió: la ficha guardada lo dice y está incompleta.'

/** Una ficha se guarda como la escribe su herramienta, con sus mismas omisiones y advertencias. */
function documentoDeFicha(nombre: string, titulo: string, texto: string): Documento {
  return documentoDeTexto({ nombre, titulo, url: ENLACE.exec(texto)?.[1] ?? 'el que cita la ficha', cuerpo: texto, aviso: texto.includes(' FALLÓ: ') ? INCOMPLETA : undefined })
}

const refDe = (p: Pedido): string => {
  exigir(p.ref, 'Este documento solo se pide con la ref de un listado.')
  return p.ref.trim()
}

/** El identificador de una ref «fuente:identificador:control». */
const idDe = (ref: string): string => ref.slice(ref.indexOf(':') + 1, ref.lastIndexOf(':'))

async function deContratacion(p: Pedido): Promise<Documento> {
  const ref = refDe(p)
  const texto = await contratacion.escribir(contratacion.schema.parse({ ref }), 'fallar')
  return documentoDeFicha(`contrato-${prefijoDe(ref)}-${idDe(ref)}`, 'Contratación pública', texto)
}

async function deEmpresa(p: Pedido): Promise<Documento> {
  const ref = refDe(p)
  const texto = await empresa.escribir(empresa.schema.parse({ ref, anio: p.anio }), 'fallar')
  return documentoDeFicha(`empresa-${prefijoDe(ref)}-${idDe(ref)}${p.anio ? `-${p.anio}` : ''}`, 'Ficha de empresa', texto)
}

// El nombre del fichero no lleva el identificador: en algunos registros es el número de la persona.
async function dePersona(p: Pedido): Promise<Documento> {
  const ref = refDe(p)
  const texto = await persona.escribir(persona.schema.parse({ ref }), 'fallar')
  return documentoDeFicha(`persona-${prefijoDe(ref)}-${ref.slice(ref.lastIndexOf(':') + 1)}`, 'Registro público de una persona', texto)
}

async function deDatos(p: Pedido): Promise<Documento> {
  const ref = refDe(p)
  const texto = await datos.escribir(datos.schema.parse({ ref, limite: 10 }), 'fallar')
  return documentoDeFicha(`datos-${prefijoDe(ref)}-${idDe(ref)}`, 'Datos abiertos', texto)
}

async function deComercio(p: Pedido): Promise<Documento> {
  const ref = refDe(p)
  // El id termina en la página, que aquí no cuenta: se guarda la consulta entera.
  const partes = idDe(ref).split('.').slice(0, -1).filter((x) => x !== '-')
  return documentoDeFicha(`comercio-${partes.join('-')}`, 'Comercio exterior', await comercio.escribirCompleto(ref))
}

async function delDiario(p: Pedido): Promise<Documento> {
  const numero = (p.ref === undefined ? p.numero : p.ref.slice(p.ref.indexOf(':') + 1))?.replaceAll('.', '').trim()
  exigir(numero && /^\d{1,6}$/.test(numero), 'Una edición del Diario Oficial se pide por su número: {tipo:"diario oficial", numero:"53160"}.')
  const edicion = await descargarEdicion(numero)
  if (!edicion) throw new Error(`La consulta del Diario Oficial no lista la edición ${numero}. Eso no prueba que no exista.`)
  return documentoDeBytes(`diario-oficial-${numero}`, edicion.datos, BASE)
}

const SUELTAS = [...BUSQUEDAS_SUELTAS.values()].flat()
const CONTRATOS = [...FUENTES_CONTRATACION, ...PORTALES_CON_FICHA]

/** Cómo se descarga cada dominio: el tipo obliga a declarar uno nuevo y scripts/catalogo.ts, cada fuente. */
export const DESCARGA_DE: Readonly<Record<Dominio, Descarga>> = {
  norma: { fuentes: new Set([...GENERALES, ...RESPALDOS, ...POR_INSTITUCION.values(), ...Object.values(DESCRIPTORES_PROYECTOS)].map((f) => f.clave)), prefijos: new Set(), obtener: documentoDeNorma },
  jurisprudencia: { fuentes: new Set(Object.values(RELATORIAS).map((r) => r.fuente)), prefijos: new Set(Object.keys(RELATORIAS)), obtener: (p) => documentoDeProvidencia(refDe(p)) },
  diario: { fuentes: new Set(['diario']), prefijos: new Set(['diario']), obtener: delDiario },
  contratacion: {
    fuentes: claves(CONTRATOS),
    sinRef: claves(SUELTAS.filter((s) => !PORTALES_CON_FICHA.includes(s))),
    prefijos: claves(CONTRATOS),
    obtener: deContratacion,
  },
  empresa: { fuentes: claves(PORTALES_EMPRESA), prefijos: claves(PORTALES_EMPRESA), obtener: deEmpresa },
  persona: { fuentes: claves(PORTALES_PERSONA), prefijos: claves(PORTALES_PERSONA), obtener: dePersona },
  datos: { fuentes: claves(PORTALES_DATOS), prefijos: claves(PORTALES_DATOS), obtener: deDatos },
  comercio: { fuentes: claves(Object.values(PORTALES_COMERCIO)), prefijos: new Set(['comercio']), obtener: deComercio },
}

const DIARIO = /^diario(?:\s+oficial)?$/i

function dominioDe(p: Pedido): Dominio {
  if (p.ref === undefined) return DIARIO.test(p.tipo?.trim() ?? '') ? 'diario' : 'norma'
  const prefijo = prefijoDe(p.ref)
  const dueno = (Object.keys(DESCARGA_DE) as Dominio[]).find((d) => DESCARGA_DE[d].prefijos.has(prefijo))
  return dueno ?? 'norma'
}

/** El documento pedido; un dominio o una fuente apagados siguen apagados y no salen peticiones. */
export async function obtener(p: Pedido): Promise<Documento> {
  const dominio = dominioDe(p)
  const { fuentes, prefijos, obtener: traer } = DESCARGA_DE[dominio]
  const clave = p.ref === undefined ? undefined : prefijoDe(p.ref)
  // En contratación, empresa, persona y datos el prefijo de la ref es la clave de la fuente.
  if (clave && prefijos.has(clave) && fuentes.has(clave) && !activa(clave)) throw new Error(avisoApagada(clave))
  const omitido = omisionDe(dominio, [...fuentes])
  if (omitido) throw new Error(`No se consultó: ${omitido}.`)
  return traer(p)
}
