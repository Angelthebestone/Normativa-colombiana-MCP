/** De la respuesta Socrata al tipo `Contrato`: canario en la frontera, campos ausentes como `undefined`. */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { listaJson } from '../../../nucleo/parse/json.ts'
import type { Contrato } from '../tipos.ts'
import { RECURSO } from './consulta.ts'

export const ID_CONTRATO = /^CO1\.PCCNTR\.\d+$/

const QUE = `SECOP II (recurso ${RECURSO} de datos.gov.co)`

// SECOP escribe «No Definido» o «No definido» donde no hay dato: es ausencia, no un valor.
const SIN_DATO = /^no\s+definid[oa]$/i

type Fila = Readonly<Record<string, unknown>>

function texto(fila: Fila, campo: string): string | undefined {
  const v = fila[campo]
  if (typeof v !== 'string') return undefined
  const limpio = v.replace(/\s+/g, ' ').trim()
  return limpio && !SIN_DATO.test(limpio) ? limpio : undefined
}

const fecha = (fila: Fila, campo: string): string | undefined => texto(fila, campo)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0]

function obligatorio(fila: Fila, campo: string): string {
  const v = texto(fila, campo)
  if (v === undefined) throw new CanarioError(`${QUE}: una fila llegó sin el campo "${campo}"`)
  return v
}

// Solo el enlace que publica la propia plataforma SECOP: otra URL en la fila no es un enlace oficial.
function enlace(fila: Fila): string | undefined {
  const v = fila['urlproceso']
  const url = typeof v === 'object' && v !== null && 'url' in v && typeof v.url === 'string' ? v.url : undefined
  if (!url) return undefined
  try {
    const { protocol, hostname } = new URL(url)
    return protocol === 'https:' && (hostname === 'secop.gov.co' || hostname.endsWith('.secop.gov.co'))
      ? url
      : undefined
  } catch {
    return undefined
  }
}

function ubicacion(fila: Fila): string | undefined {
  const partes = [texto(fila, 'ciudad'), texto(fila, 'departamento')].filter((p) => p !== undefined)
  return partes.length ? partes.join(', ') : undefined
}

type Opcionales = Omit<Contrato, 'id' | 'entidad'>

// Cada campo de `Contrato` aparece aquí aunque falte: el tipo obliga a decidir cada columna, y lo ausente se cae.
function sinVacios(campos: { readonly [K in keyof Opcionales]-?: string | undefined }): Opcionales {
  const presentes: { -readonly [K in keyof Opcionales]?: string } = {}
  for (const clave of Object.keys(campos) as Array<keyof Opcionales>) {
    const valor = campos[clave]
    if (valor !== undefined) presentes[clave] = valor
  }
  return presentes
}

export function contratoDe(fila: Fila): Contrato {
  const id = obligatorio(fila, 'id_contrato')
  if (!ID_CONTRATO.test(id)) throw new CanarioError(`${QUE}: "id_contrato" llegó con otra forma («${id}»)`)
  const opcionales = sinVacios({
    nitEntidad: texto(fila, 'nit_entidad'),
    referencia: texto(fila, 'referencia_del_contrato'),
    contratista: texto(fila, 'proveedor_adjudicado'),
    nitContratista: texto(fila, 'tipodocproveedor') === 'NIT' ? texto(fila, 'documento_proveedor') : undefined,
    objeto: texto(fila, 'objeto_del_contrato'),
    tipo: texto(fila, 'tipo_de_contrato'),
    modalidad: texto(fila, 'modalidad_de_contratacion'),
    fechaFirma: fecha(fila, 'fecha_de_firma'),
    fechaInicio: fecha(fila, 'fecha_de_inicio_del_contrato'),
    fechaFin: fecha(fila, 'fecha_de_fin_del_contrato'),
    valor: texto(fila, 'valor_del_contrato'),
    estado: texto(fila, 'estado_contrato'),
    ubicacion: ubicacion(fila),
    proceso: texto(fila, 'proceso_de_compra'),
    enlace: enlace(fila),
    actualizado: fecha(fila, 'ultima_actualizacion'),
  })
  return { id, entidad: obligatorio(fila, 'nombre_entidad'), ...opcionales }
}

/** Un 400 por columna o un 404 por recurso es el portal que cambió; otro estado es un fallo de la fuente. */
export function filasDe(status: number, cuerpo: string): ReadonlyArray<Fila> {
  if (status === 200) {
    const filas = listaJson<unknown>(cuerpo, QUE)
    if (!filas.every((f): f is Fila => typeof f === 'object' && f !== null)) throw new CanarioError(`${QUE}: filas que no son objetos`)
    return filas
  }
  if (status === 400 && cuerpo.includes('query.soql.no-such-column')) {
    const columna = cuerpo.match(/"column"\s*:\s*"([^"]+)"/)?.[1] ?? '?'
    throw new CanarioError(`${QUE}: ya no existe la columna "${columna}"`)
  }
  if (status === 404) throw new CanarioError(`${QUE}: el recurso ya no existe en datos.gov.co`)
  throw new Error(`SECOP II no respondió bien: datos.gov.co devolvió HTTP ${status}. Reintenta más tarde.`)
}
