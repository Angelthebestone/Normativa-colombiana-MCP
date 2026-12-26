import { esNitDeSociedad, esPersonaJuridica, tieneFormaDeSociedad } from '../../nucleo/dominios/nit.ts'
import { textoLibre, texto } from './valores.ts'

/** El NIT de un proponente o contratista solo si es de una sociedad, por su número o por su nombre: el de una persona natural es su cédula. */
export const nitVisible = (v: unknown, nombre: unknown): string | undefined => {
  const nit = texto(v)
  if (!nit) return undefined
  return esNitDeSociedad(nit) || (tieneFormaDeSociedad(nit) && esPersonaJuridica(texto(nombre) ?? '')) ? nit : undefined
}

export const nombreConNit = (nombre: unknown, nit: unknown): string => {
  const quien = textoLibre(nombre) ?? 'sin nombre publicado'
  const visible = nitVisible(nit, nombre)
  return visible ? `${quien} (NIT ${visible})` : quien
}

const JURIDICA_SECOP_I = /^nit de persona jur/i

/** El nombre de un proponente de SECOP I; el tipo de documento dice si su número es un NIT de sociedad. */
export const nombreDeProponenteI = (fila: Readonly<Record<string, unknown>>): string =>
  nombreConNit(fila['proponente'], JURIDICA_SECOP_I.test(texto(fila['tipo_doc_proponente']) ?? '') ? fila['num_doc_proponente'] : undefined)

export const proponenteSecopI = (fila: Readonly<Record<string, unknown>>): string =>
  [nombreDeProponenteI(fila), texto(fila['calificacion']) && `calificación publicada ${texto(fila['calificacion'])}`, texto(fila['adjudicado']) && `adjudicado: ${texto(fila['adjudicado'])}`]
    .filter(Boolean)
    .join(' — ')
