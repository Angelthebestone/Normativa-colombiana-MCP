import type { Dato, Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { esPersonaJuridica, tieneFormaDeSociedad } from '../../../nucleo/dominios/nit.ts'
import { sinConsultarCedula } from '../identidad.ts'
import type { FiltroEmpresa } from '../tipos.ts'
import { CLASES, type Clase } from './clases.ts'
import { PORTAL_SIPI, porCampo, porTitular } from './navegacion.ts'
import type { Expediente, Resultados } from './tabla.ts'

const LINEAS_EN_FICHA = 25
// El identificador de un expediente lleva prefijo para no confundirse con un NIT (los radicados anteriores a 1992 son solo cifras).
const ID_EXPEDIENTE = /^exp-((?:\d{8,10})|(?:[A-Z]{2}\d{4}\/\d{7}))$/

/** Los titulares que son sin duda personas jurídicas; de los demás solo se dice cuántos son. */
function titularesDe({ titulares }: Expediente): string | undefined {
  const juridicas = titulares.filter(esPersonaJuridica)
  if (!juridicas.length) return undefined
  const otros = titulares.length - juridicas.length
  return `${juridicas.join('; ')}${otros ? ` y ${otros} titular(es) no mostrado(s), que pueden ser personas naturales` : ''}`
}

const registroDe = (e: Expediente, titulares: string): Registro => ({
  id: `exp-${e.numero}`,
  titulo: e.titulo || '(sin denominación: signo figurativo)',
  datos: [['Expediente', e.numero], ['Estado', e.estado], ['Titular', titulares], ...e.otros],
  enlace: PORTAL_SIPI,
})

const lineaDe = (e: Expediente): string => [e.numero, e.titulo || '(figurativa)', e.estado, ...e.otros.map(([r, v]) => `${r} ${v}`)].join(' · ')

function fichaDeTitular(clase: Clase, nit: string, { total, filas }: Resultados): Registro {
  const nombres = [...new Set(filas.flatMap((f) => f.titulares).filter(esPersonaJuridica))]
  const vistas = filas.slice(0, LINEAS_EN_FICHA)
  const titulo = nombres[0] ?? `Titular con NIT ${nit}`
  const lista: Dato = [`${vistas.length} de ${total} (${clase.rotuloOrden})`, total ? `\n${vistas.map(lineaDe).join('\n')}` : `SIPI no lista ${clase.plural} de este titular.`]
  return { id: nit, titulo, datos: [['NIT', nit], [`Total de ${clase.plural}`, String(total)], lista], enlace: PORTAL_SIPI, notas: total > vistas.length ? [`Faltan ${total - vistas.length}: búscalos por denominación o en el portal.`] : undefined }
}

async function buscarEn(clase: Clase, { nombre }: FiltroEmpresa, { desde, cuantos }: Tramo): Promise<Pagina> {
  const porPagina = 50
  const pagina = Math.floor(desde / porPagina) + 1
  const { total, filas } = await porCampo(clase, { campo: clase.campoTexto, valor: nombre, pagina })
  const tramo = filas.slice(desde % porPagina, (desde % porPagina) + cuantos)
  const registros = tramo.flatMap((e) => {
    const titulares = titularesDe(e)
    return titulares ? [registroDe(e, titulares)] : []
  })
  const omitidos = tramo.length - registros.length
  const nota = `SIPI halla ${total} con esa denominación o título.${omitidos ? ` Se omiten ${omitidos} de esta página: su titular puede ser una persona natural.` : ''}`
  return { registros, hayMas: total > desde + cuantos, nota }
}

async function leerEn(clase: Clase, id: string): Promise<Registro | undefined> {
  const expediente = ID_EXPEDIENTE.exec(id)?.[1]
  if (expediente !== undefined) {
    const { filas } = await porCampo(clase, { campo: 'txtAppNr', valor: expediente })
    const hallado = filas.find((f) => f.numero === expediente)
    const titulares = hallado && titularesDe(hallado)
    return hallado && titulares ? registroDe(hallado, titulares) : undefined
  }
  if (!tieneFormaDeSociedad(id)) return sinConsultarCedula(id, PORTAL_SIPI)
  const resultados = await porTitular(clase, id)
  return resultados && fichaDeTitular(clase, id, resultados)
}

const portalDe = (clase: Clase): Portal<FiltroEmpresa> => ({
  descriptor: {
    clave: clase.clave,
    dominio: 'empresa',
    nombre: clase.nombre,
    portal: PORTAL_SIPI,
    cobertura: `Los ${clase.plural} de la base de propiedad industrial de la SIC: por NIT, los del titular (total y los ${LINEAS_EN_FICHA} primeros); por nombre, los que lleven esas palabras en la denominación o el título, con titular, estado y fechas.`,
    limitaciones: `Se consulta solo con fuente="${clase.clave}". Los titulares que pueden ser personas naturales no se muestran; son de la base SIPI y no certifican vigencia ni titularidad: verifica en el expediente.`,
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '860005224',
  esId: (id) => tieneFormaDeSociedad(id) || ID_EXPEDIENTE.test(id),
  buscar: (filtro, tramo) => buscarEn(clase, filtro, tramo),
  leer: (id) => leerEn(clase, id),
})

export const PORTALES_SIPI: ReadonlyArray<Portal<FiltroEmpresa>> = CLASES.map(portalDe)
