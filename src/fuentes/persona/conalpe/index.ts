import { z } from 'zod'
import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { diaDe } from '../../../nucleo/fecha.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios, textoONada } from '../../../nucleo/parse/texto.ts'
import { portalPorNumero } from '../seleccion.ts'

// La ruta del portal que consulta por matrícula sin captcha; su formulario general sí lo pide.
const PAGINA = 'https://conalpe.gov.co/tramitesyservicios/Consulta-Inscritos'
const API = 'https://conalpe.gov.co/api/ConsultarInscrito/estado'
const QUE = 'CONALPE (consulta de matrícula)'

const nulo = z.string().nullable()
// z.object descarta lo demás que trae, incluido el documento de identidad.
const RESPUESTA = z.object({
  idMatricula: z.number(),
  primerNombre: z.string(),
  segundoNombre: nulo,
  primerApellido: z.string(),
  segundoApellido: nulo,
  estadoSolicitud1: z.string(),
  nombreUniversidad: nulo,
  matricula: z.array(z.object({ fechaMatricula: nulo, idEstadoMatricula: z.number(), fechaInicialSuspMatricula: nulo, fechaFinalSuspMatricula: nulo })),
})

function fecha(valor: string | null | undefined, campo: string): string | undefined {
  if (!valor) return undefined
  const dia = diaDe(valor)
  if (!dia) throw new CanarioError(`${QUE}: "${campo}" llegó con otra forma`)
  return dia
}

async function leer(numero: string): Promise<Registro | undefined> {
  // Con abreSesion la respuesta, que trae el documento, no queda copiada en disco.
  const r = await pedir(`${API}?matricula=${numero}`, { accept: 'application/json', abreSesion: true, plazo: 40_000 })
  // Matrícula inexistente: 404 vacío; ruta inexistente: 500 (medido el 2026-12-24).
  if (r.status === 404 && !r.cuerpo) return undefined
  const d = jsonConForma(RESPUESTA, cuerpoOk(r, QUE), QUE)
  if (d.idMatricula !== Number(numero)) throw new CanarioError(`${QUE}: "idMatricula" no es la matrícula pedida`)
  const [m] = d.matricula
  const desde = fecha(m?.fechaInicialSuspMatricula, 'fechaInicialSuspMatricula')
  const hasta = fecha(m?.fechaFinalSuspMatricula, 'fechaFinalSuspMatricula')
  // La misma traducción que hace la página: solo una solicitud aprobada tiene matrícula vigente o suspendida.
  const estado = d.estadoSolicitud1 === 'Aprobado' && m ? (m.idEstadoMatricula === 0 ? 'Matriculado' : 'Suspendido') : d.estadoSolicitud1
  return {
    id: numero,
    titulo: colapsarEspacios([d.primerNombre, d.segundoNombre, d.primerApellido, d.segundoApellido].filter(Boolean).join(' ')),
    datos: [
      ['Profesión', 'Economía'],
      ['Matrícula', numero],
      ['Estado de la matrícula', textoONada(estado)],
      ['Fecha de la matrícula', fecha(m?.fechaMatricula, 'fechaMatricula')],
      ['Universidad', textoONada(d.nombreUniversidad)],
      ...(desde ? [['Suspendida desde', desde] as const] : []),
      ...(hasta ? [['Suspendida hasta', hasta] as const] : []),
      ['Entidad', 'Consejo Nacional Profesional de Economía (CONALPE)'],
    ],
    enlace: `${PAGINA}/${numero}`,
  }
}

export const CONALPE = portalPorNumero({
  descriptor: {
    clave: 'conalpe',
    dominio: 'persona',
    nombre: 'CONALPE (registro de economistas)',
    portal: PAGINA,
    cobertura: 'Economistas con matrícula profesional: nombre publicado, estado, fecha y universidad, por número de matrícula.',
    limitaciones: 'Solo por número de matrícula: no busca por nombre. No traslada el motivo de una suspensión ni genera certificados. El estado es el que publica CONALPE.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '10000',
  profesiones: /econom/,
  numero: 'número de matrícula de economista (hasta 6 cifras)',
  forma: /^\d{1,6}$/,
  leer,
})
