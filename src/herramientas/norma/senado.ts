import { articulo, BASE_SENADO } from '../../fuentes/senado/index.ts'
import * as suin from '../../fuentes/suin/index.ts'
import { equivalencia, referencia, type Codigo } from '../../nucleo/norma/codigos.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'

const CIERRE = [
  'Las notas de vigencia, modificaciones y jurisprudencia del artículo están en el enlace (son de su editor y no se reproducen).',
  'La Secretaría del Senado solo sirve HTTP sin cifrar: este texto viajó sin autenticar. Contrástalo en el enlace antes de citarlo.',
]
const TACHADOS = 'Lo que va entre ~~ ~~ está tachado en el portal (inexequible o derogado): no lo cites como vigente.'

async function vigencia(c: Codigo): Promise<string> {
  if (c.tipo === 'constitucion') return 'Estado de vigencia: no consta en SUIN-Juriscol (la Constitución Política no tiene ficha en ese índice).'
  if (!activa('suin')) return `Estado de vigencia: ${avisoApagada('suin')}`
  const f = await suin.ficha(c.tipo, c.numero, c.anio)
  if (f.ok) return `Estado de vigencia de la norma según SUIN-Juriscol (ficha consultada hoy): ${f.ficha.estado || 'no lo publica'} — ${f.ficha.url}`
  return `Estado de vigencia: no consta (${f.razon === 'no-consta' ? 'SUIN-Juriscol no tiene ficha' : `SUIN-Juriscol no respondió: ${f.detalle}`}).`
}

/** Un código que se lee del Senado, artículo por artículo. */
export async function leerDelSenado(codigo: Codigo & { readonly senado: string }, articulos: ReadonlyArray<string>): Promise<string> {
  const indice = `${BASE_SENADO}/${codigo.senado}.html`
  const cita = referencia(codigo)
  const cabecera = codigo.tipo === 'constitucion' ? cita : `${cita} — ${codigo.nombre}\n${equivalencia(codigo, cita)}`
  if (!activa('senado')) return `${cabecera}\n${avisoApagada('senado')} Consúltalo en la edición oficial.`
  if (!articulos.length) return `${cabecera}\n«${codigo.nombre}» se lee artículo por artículo: indica articulos, por ejemplo articulos=["946"].\nURL: ${indice}`
  // Dos portales: la ficha de SUIN no espera a los artículos ni al revés.
  const pendiente = vigencia(codigo)
  const partes: string[] = []
  let leidos = 0
  let fuentePrevia = ''
  for (const numero of articulos) {
    const r = await articulo(codigo.senado, numero)
    if (!r.ok) {
      partes.push(
        r.razon === 'no-existe'
          ? `No encontré el artículo ${numero} (${r.detalle}). ${codigo.tipo === 'constitucion' && /transitorio/i.test(numero) ? `Los transitorios se leen del Gestor: ref="gestor:4125", articulos=["${numero}"]` : `El texto está en ${indice}`}.`
          : `No pude leer el artículo ${numero}: ${r.detalle}. Esto NO significa que no exista; léelo en ${indice}.`,
      )
      continue
    }
    leidos++
    const fuente = `Fuente: Secretaría del Senado${r.actualizacion ? `. Última actualización: ${r.actualizacion}` : ''}`
    partes.push(`${fuente === fuentePrevia ? '' : `${fuente}\n`}URL: ${r.url}\n\n${r.texto}`)
    fuentePrevia = fuente
  }
  const cuerpo = partes.join('\n\n')
  if (!leidos) return `${cabecera}\n${cuerpo}`
  return `${cabecera}\n${await pendiente}\n${cuerpo}\n\n${[...(cuerpo.includes('~~') ? [TACHADOS] : []), ...CIERRE].join('\n')}`
}
