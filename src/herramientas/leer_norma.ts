/**
 * `leer_norma`: de una ref o una cita al texto, en el orden en que se lee.
 *
 * Ejemplo: `{ "cita": "art. 5 de la Ley 1221 de 2008" }`.
 */
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

import { refATexto } from '../nucleo/consulta.ts'
import { estricto, numeroDeArticulo } from '../nucleo/normalizar.ts'
import { fechasDeFicha, vacanciaDe } from '../nucleo/vacancia.ts'
import { identificacion } from './buscar_normas.ts'
import { cargarNorma, type Cargada } from './leer_norma/cargada.ts'
import { destinoDe, type Destino } from './leer_norma/destino.ts'
import { leerDelSenado } from './leer_norma/senado.ts'
import { vista } from './leer_norma/vista.ts'

export const TITULO = 'Leer una norma'

export const DESCRIPCION =
  'Lee una norma por su ref, por una cita o por tipo, numero y anio. La cita es texto libre (Ley 909 de 2004; ' +
  'art. 5 de la Ley 1221 de 2008; Resolución CREG 174 de 2021; art. 191 del Código de Comercio). Devuelve el ' +
  'epígrafe y artículos enteros desde "desde". articulo da uno solo; buscar, los artículos que contienen todos ' +
  'los términos; seccion="considerandos" o "historial" (reformas anotadas, solo Gestor). Si varias normas ' +
  'coinciden, las lista y no elige. La vigencia que muestre es la que publica la fuente. Las sentencias no se ' +
  'leen aquí.'

export const ANOTACIONES: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
}

export const schema = estricto({
  ref: z.string().optional().describe('La ref que devuelve buscar_normas, copiada tal cual'),
  cita: z.string().optional().describe('Cita en texto libre'),
  ...identificacion,
  articulo: z.preprocess(numeroDeArticulo, z.string().optional()).describe('Número de artículo: "5", "2.2.1.3.1"'),
  buscar: z.string().optional().describe('Solo los artículos que contienen todas estas palabras'),
  seccion: z.enum(['considerandos', 'historial']).optional(),
  desde: z.coerce.number().int().min(0).default(0).describe('Índice del bloque donde empezar'),
  limite_caracteres: z.coerce
    .number()
    .int()
    .positive()
    .default(8000)
    .describe('Tope orientativo: un artículo nunca se corta'),
})

type Params = z.input<typeof schema>

const NOMBRE_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «2017-01-29» → «29 de enero de 2017». */
const fechaLarga = (iso: string): string => {
  const [a = '', m = '', d = ''] = iso.split('-')
  return `${Number(d)} de ${NOMBRE_MES[Number(m) - 1] ?? ''} de ${a}`
}

/**
 * La entrada en vigor diferida, si su cláusula la fija para después de hoy: se
 * traslada la cláusula literal y la fecha que resulta, nada más. Cuando la norma
 * entra por tramos se avisa solo del tramo pendiente.
 */
function avisoDeVacancia(c: Cargada): string {
  const v = vacanciaDe(c.lectura.texto, fechasDeFicha(c.lectura.ficha))
  if (v.tipo !== 'aun_no_rige' && v.tipo !== 'aun_no_rige_en_parte') return ''
  const aviso = `AÚN NO RIGE según su cláusula de vigencia: «${v.clausula}» (desde el ${fechaLarga(v.desde)}).`
  return v.tipo === 'aun_no_rige' ? aviso : `PARTE DE ESTA NORMA ${aviso}`
}

/** La identificación de la norma: lo que se muestra antes del texto. */
function cabecera(c: Cargada, d: Extract<Destino, { clase: 'ref' }>): string {
  return [
    d.hallazgo?.titulo ?? c.lectura.titulo,
    `Fuente: ${c.fuente}`,
    `URL: ${c.lectura.url}`,
    `ref: ${refATexto(d.ref)}`,
    c.estado ? `Estado: ${c.estado}` : '',
    c.vigencia ?? '',
    ...c.lectura.ficha,
    avisoDeVacancia(c),
    ...d.avisos,
  ]
    .filter(Boolean)
    .join('\n')
}

export async function escribir(p: Params): Promise<string> {
  const r = schema.parse(p)
  const destino = await destinoDe(r)
  if (destino.clase === 'respuesta') return destino.texto
  if (destino.clase === 'senado') {
    const sobran = [r.buscar ? 'buscar' : '', r.seccion ? 'seccion' : '', r.desde ? 'desde' : ''].filter(Boolean)
    const aviso = sobran.length ? `Se ignoró ${sobran.join(', ')}: este código se lee artículo por artículo.\n\n` : ''
    return `${aviso}${await leerDelSenado(destino.codigo, destino.articulo)}`
  }
  const cargada = await cargarNorma(destino.ref, destino.hallazgo?.estado)
  const cab = cabecera(cargada, destino)
  if (cargada.lectura.sinTexto) return `${cab}\n\n${cargada.lectura.sinTexto}`
  const cuerpo = vista(cargada, {
    articulo: destino.articulo,
    buscar: r.buscar,
    seccion: r.seccion,
    desde: r.desde,
    limite: Math.min(Math.max(r.limite_caracteres, 200), 40_000),
    ref: refATexto(destino.ref),
  })
  return `${cab}\n\n${cuerpo}`
}
