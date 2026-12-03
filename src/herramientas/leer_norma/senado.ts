/**
 * El Código Civil, artículo por artículo, de la Secretaría del Senado.
 *
 * Tres advertencias viajan siempre, porque cada una evita un error que no se ve:
 * el portal solo habla HTTP plano (medido el 2026-09-28), los apartes tachados
 * son inexequibles o derogados, y las notas de vigencia de cada artículo son de
 * su editor y no se reproducen.
 */
import { articulo as articuloDelSenado, BASE_SENADO } from '../../fuentes/senado.ts'
import * as suin from '../../fuentes/suin/index.ts'
import { activa, avisoApagada } from '../../nucleo/alcance.ts'
import { equivalencia, referencia, type Codigo } from '../../nucleo/codigos.ts'

const SIN_CIFRAR =
  'La Secretaría del Senado solo sirve HTTP sin cifrar: este texto viajó sin autenticar. Contrástalo en el enlace antes de citarlo.'
const NOTAS =
  'Las notas de vigencia, modificaciones y jurisprudencia del artículo están en el enlace (son de su editor y no se reproducen).'
const TACHADOS = 'Lo que va entre ~~ ~~ está tachado en el portal (inexequible o derogado): no lo cites como vigente.'

async function vigencia(c: Codigo): Promise<string> {
  if (!activa('suin')) return `Estado de vigencia: ${avisoApagada('suin')}`
  const f = await suin.ficha(c.tipo, c.numero, c.anio)
  return f.ok
    ? `Estado de vigencia de la norma según SUIN-Juriscol (ficha consultada hoy): ${f.ficha.estado || 'no lo publica'} — ${f.ficha.url}`
    : `Estado de vigencia: no consta (${f.detalle ?? 'SUIN-Juriscol no tiene ficha'}).`
}

export async function leerDelSenado(codigo: Codigo, numero: string | undefined): Promise<string> {
  const archivo = codigo.senado
  if (!archivo) throw new Error(`El ${codigo.nombre} no se lee de la Secretaría del Senado.`)
  const indice = `${BASE_SENADO}/${archivo}.html`
  const cabecera = `${referencia(codigo)} — ${codigo.nombre}\n${equivalencia(codigo, referencia(codigo))}`
  if (!activa('senado')) return `${cabecera}\n${avisoApagada('senado')} Consúltalo en la edición oficial.`
  if (!numero) {
    return `${cabecera}\nEl ${codigo.nombre} se lee artículo por artículo: indica articulo (o "art. 946 del ${codigo.nombre}").\nURL: ${indice}`
  }
  const r = await articuloDelSenado(archivo, numero)
  if (!r.ok) {
    return r.razon === 'no-existe'
      ? `${cabecera}\nNo encontré el artículo ${numero} (${r.detalle}). El texto está en ${indice}.`
      : `${cabecera}\nNo pude leer el artículo ${numero}: ${r.detalle}. Esto NO significa que no exista; léelo en ${indice}.`
  }
  return [
    cabecera,
    `Fuente: Secretaría del Senado${r.actualizacion ? `. Última actualización: ${r.actualizacion}` : ''}`,
    await vigencia(codigo),
    `URL: ${r.url}`,
    '',
    r.texto,
    '',
    ...(r.tachados ? [TACHADOS] : []),
    NOTAS,
    SIN_CIFRAR,
  ].join('\n')
}
