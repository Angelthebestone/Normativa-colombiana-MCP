// Medido el 2026-09-28: Senado solo habla HTTP plano; apartes tachados son inexequibles/derogados.
import { articulo as articuloDelSenado, BASE_SENADO } from '../../fuentes/senado/index.ts'
import * as suin from '../../fuentes/suin/index.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { equivalencia, referencia, type Codigo } from '../../nucleo/norma/codigos.ts'

const SIN_CIFRAR =
  'La Secretaría del Senado solo sirve HTTP sin cifrar: este texto viajó sin autenticar. Contrástalo en el enlace antes de citarlo.'
const NOTAS =
  'Las notas de vigencia, modificaciones y jurisprudencia del artículo están en el enlace (son de su editor y no se reproducen).'
const TACHADOS = 'Lo que va entre ~~ ~~ está tachado en el portal (inexequible o derogado): no lo cites como vigente.'

const esConstitucion = (c: Codigo): boolean => c.tipo === 'constitucion'

async function vigencia(c: Codigo): Promise<string> {
  if (esConstitucion(c)) {
    return 'Estado de vigencia: no consta en SUIN-Juriscol (la Constitución Política no tiene ficha en ese índice).'
  }
  if (!activa('suin')) return `Estado de vigencia: ${avisoApagada('suin')}`
  const f = await suin.ficha(c.tipo, c.numero, c.anio)
  return f.ok
    ? `Estado de vigencia de la norma según SUIN-Juriscol (ficha consultada hoy): ${f.ficha.estado || 'no lo publica'} — ${f.ficha.url}`
    : `Estado de vigencia: no consta (${f.detalle ?? 'SUIN-Juriscol no tiene ficha'}).`
}

export async function leerDelSenado(codigo: Codigo, articulos: ReadonlyArray<string>): Promise<string> {
  const archivo = codigo.senado
  if (!archivo) throw new Error(`El ${codigo.nombre} no se lee de la Secretaría del Senado.`)
  const indice = `${BASE_SENADO}/${archivo}.html`
  const cabecera = esConstitucion(codigo)
    ? referencia(codigo)
    : `${referencia(codigo)} — ${codigo.nombre}\n${equivalencia(codigo, referencia(codigo))}`
  if (!activa('senado')) return `${cabecera}\n${avisoApagada('senado')} Consúltalo en la edición oficial.`
  if (!articulos.length) {
    return (
      `${cabecera}\n«${codigo.nombre}» se lee artículo por artículo: indica articulos, por ejemplo ` +
      `articulos=["946"].\nURL: ${indice}`
    )
  }
  const estado = await vigencia(codigo)
  const partes: string[] = []
  let leidos = 0
  let tachados = false
  let fuentePrevia = ''
  // En serie, no en paralelo: es el mismo portal y su ritmo es una petición por segundo.
  for (const numero of articulos) {
    const r = await articuloDelSenado(archivo, numero)
    if (!r.ok) {
      partes.push(
        r.razon === 'no-existe'
          ? `No encontré el artículo ${numero} (${r.detalle}). El texto está en ${indice}.`
          : `No pude leer el artículo ${numero}: ${r.detalle}. Esto NO significa que no exista; léelo en ${indice}.`,
      )
      continue
    }
    leidos++
    tachados ||= r.tachados
    // El estado es de la norma y va una vez; la fuente solo se repite si cambia la fecha de actualización.
    const fuente = `Fuente: Secretaría del Senado${r.actualizacion ? `. Última actualización: ${r.actualizacion}` : ''}`
    partes.push([...(fuente === fuentePrevia ? [] : [fuente]), `URL: ${r.url}`, '', r.texto].join('\n'))
    fuentePrevia = fuente
  }
  const avisos = [...(tachados ? [TACHADOS] : []), NOTAS, SIN_CIFRAR]
  const cierre = leidos ? `\n\n${avisos.join('\n')}` : ''
  return `${cabecera}\n${leidos ? `${estado}\n` : ''}${partes.join('\n\n')}${cierre}`
}
