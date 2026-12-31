import { z } from 'zod'
import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios, textoONada } from '../../../nucleo/parse/texto.ts'
import { portalPorNumero } from '../seleccion.ts'

const PAGINA = 'https://sirna.ramajudicial.gov.co/Paginas/Estado.aspx'
const SERVICIO = 'https://sirna.ramajudicial.gov.co/STS/Servicio/ConsultaDisciplinaria.svc/json/ConsultarEstadoDocumento'
const QUE = 'SIRNA (consulta de estado de la tarjeta)'

// z.object descarta lo demás que trae la fila (plástico, identificador interno).
const RESPUESTA = z.object({
  ConsultarEstadoDocumentoResult: z.object({
    EstadoDocumento: z.array(z.object({ Nombres: z.string(), Apellidos: z.string(), NumeroTarjeta: z.string(), EstadoTarjeta: z.string() })).nullable(),
    Mensaje: z.object({ Respuesta: z.string() }),
  }),
})

async function leer(tarjeta: string): Promise<Registro | undefined> {
  // Sin Referer el servicio responde 403 (medido el 2026-12-24); con abreSesion no queda copia en disco.
  const r = await pedirOk(QUE, SERVICIO, { cuerpo: JSON.stringify({ parametros: { NumeroPlastico: '', NumeroTarjeta: tarjeta } }), accept: 'application/json', cabeceras: { Referer: PAGINA }, abreSesion: true })
  const { EstadoDocumento: filas, Mensaje } = jsonConForma(RESPUESTA, r.cuerpo, QUE).ConsultarEstadoDocumentoResult
  // Falla a ratos: la misma consulta alterna «Exitoso» y «Se ha presentado un error.» con la lista en null (medido el 2026-12-30).
  if (Mensaje.Respuesta !== 'Exitoso') throw new Error(`${QUE} respondió «${colapsarEspacios(Mensaje.Respuesta)}»: es un fallo del portal.`)
  if (!filas) throw new CanarioError(`${QUE} dice «Exitoso» y no trae la lista EstadoDocumento`)
  const [fila] = filas
  if (!fila) return undefined
  return {
    id: tarjeta,
    titulo: colapsarEspacios(`${fila.Nombres} ${fila.Apellidos}`),
    datos: [
      ['Profesión', 'Abogacía'],
      ['Tarjeta profesional', textoONada(fila.NumeroTarjeta)],
      ['Estado de la tarjeta', textoONada(fila.EstadoTarjeta)],
      ['Entidad', 'Consejo Superior de la Judicatura (Registro Nacional de Abogados)'],
    ],
    enlace: PAGINA,
    notas: filas.length > 1 ? [`SIRNA devolvió ${filas.length} filas para este número y se muestra la primera: mira las demás en el enlace.`] : [],
  }
}

export const SIRNA = portalPorNumero({
  descriptor: {
    clave: 'sirna',
    dominio: 'persona',
    nombre: 'SIRNA (Registro Nacional de Abogados)',
    portal: PAGINA,
    cobertura: 'Abogados con tarjeta profesional: nombre publicado y estado de la tarjeta, por número de tarjeta.',
    limitaciones: 'Solo por número de tarjeta: no busca por nombre. No trae sanciones ni certificado de vigencia (SIRNA los pide por cédula). No cubre jueces de paz ni licencias temporales.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '100000',
  profesiones: /abogad|derecho|jurist/,
  numero: 'número de tarjeta profesional de abogado (hasta 6 cifras)',
  // Las tarjetas van por las 6 cifras (medido el 2026-12-24).
  forma: /^\d{1,6}$/,
  leer,
})
