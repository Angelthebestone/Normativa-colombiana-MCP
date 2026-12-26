import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { leerHtml, type Nodo } from '../../../nucleo/html/index.ts'
import { formulario, pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { textoONada } from '../../../nucleo/parse/texto.ts'
import { portalPorNumero } from '../seleccion.ts'

const PAGINA = 'https://tramites.copnia.gov.co/Copnia_Microsite/CertificateOfGoodStanding/CertificateOfGoodStandingStart'
const QUE = 'COPNIA (registro profesional)'
const SIN_DATOS = 'No hay información de la matrícula'

/** El formulario da un token y una cookie anónimos; sin copia en disco porque la respuesta trae la cédula. */
async function consultar(matricula: string): Promise<Nodo> {
  const inicio = await pedirOk(QUE, PAGINA, { abreSesion: true })
  const token = leerHtml(inicio.cuerpo).find('input[name="__RequestVerificationToken"]').attr('value')
  if (!token) throw new CanarioError(`${QUE}: el formulario ya no trae "__RequestVerificationToken"`)
  // ActionCode 1 y SearchWithCode 2 buscan por matrícula; el certificado solo se genera con otra petición, que no se hace.
  const campos = { __RequestVerificationToken: token, ActionCode: '1', SearchWithCode: '2', DocumentType: '0', DocumentNumber: '', CertificateNumber: matricula, ConsecutiveNumber: '' }
  const r = await pedirOk(QUE, PAGINA, { ...formulario(campos, inicio.cookies, { Referer: PAGINA }), abreSesion: true })
  return leerHtml(r.cuerpo)
}

// Solo se piden por su id los campos permitidos: el documento de identidad de la página no se lee.
function campo(pagina: Nodo, id: string): string | undefined {
  const entrada = pagina.find(`input#${id}[type="hidden"]`)
  if (!entrada.length) throw new CanarioError(`${QUE}: el resultado ya no trae el campo "${id}"`)
  return textoONada(entrada.attr('value'))
}

// El portal escribe mes/día/año con hora.
function fecha(valor: string | undefined): string | undefined {
  if (valor === undefined) return undefined
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(valor)
  if (!m) throw new CanarioError(`${QUE}: "ResolutionDate" llegó con otra forma`)
  return `${m[3]}-${m[1]?.padStart(2, '0')}-${m[2]?.padStart(2, '0')}`
}

async function leer(matricula: string): Promise<Registro | undefined> {
  const pagina = await consultar(matricula)
  if (pagina.find('body').text().includes(SIN_DATOS)) return undefined
  const nombre = campo(pagina, 'Name')
  if (!nombre) throw new CanarioError(`${QUE}: el resultado llegó sin "Name" y sin el aviso «${SIN_DATOS}»`)
  return {
    id: matricula,
    titulo: nombre,
    datos: [
      ['Profesión', campo(pagina, 'Profession')],
      ['Matrícula', matricula],
      ['Tipo de matrícula', campo(pagina, 'CertificateType')],
      ['Estado de la matrícula', campo(pagina, 'CertificateStatus')],
      ['Resolución nacional', campo(pagina, 'ResolutionNumber')],
      ['Fecha de la resolución', fecha(campo(pagina, 'ResolutionDate'))],
      ['Entidad', 'Consejo Profesional Nacional de Ingeniería (COPNIA)'],
    ],
    enlace: PAGINA,
  }
}

export const COPNIA = portalPorNumero({
  descriptor: {
    clave: 'copnia',
    dominio: 'persona',
    nombre: 'COPNIA (registro de ingeniería)',
    portal: PAGINA,
    cobertura: 'Matriculados en ingeniería, profesiones afines y auxiliares: nombre, profesión, estado de la matrícula y resolución, por número de matrícula.',
    limitaciones: 'Solo por número de matrícula con guion: no busca por nombre. El estado es el publicado; los antecedentes van en el certificado, que no se genera. No cubre los consejos de otras ingenierías.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '25202-100000',
  profesiones: /ingenier|tecnic|tecnolog|maestro de obra/,
  numero: 'número de matrícula con guion (ej. 25202-100000)',
  // Las siglas del departamento que se escriben tras el número no van en la consulta.
  cola: /[A-Za-z]{2,4}$/,
  // El guion es obligatorio en el portal (medido el 2026-12-24).
  forma: /^\d{4,6}-\d{1,8}$/,
  leer,
})
