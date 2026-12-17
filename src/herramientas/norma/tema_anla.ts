import { paginaEureka, type EntradaEureka } from '../../fuentes/normas/actos.ts'
import { identidadDeTitulo } from '../../nucleo/norma/identidad.ts'
import type { PedidoAnla, Respuesta } from './pedido.ts'
import { filtroTexto, pasaElFiltro } from './tematica.ts'

const RESUMEN_MAXIMO = 260

const identidad = (e: EntradaEureka) => identidadDeTitulo(e.cita)

// Escrita para poder copiarla: quien lee esto no debería traducir la cita a parámetros.
function comoPedirla(e: EntradaEureka): string {
  const i = identidad(e)
  if (!i) return 'léela con norma por su tipo, número y año'
  return `léela con norma: {tipo:"${i.tipo}", numero:"${i.numero}", anio:"${i.anio}"}`
}

function bloque(e: EntradaEureka): string {
  const resumen = e.resumen.length > RESUMEN_MAXIMO ? `${e.resumen.slice(0, RESUMEN_MAXIMO)}…` : e.resumen
  return [
    `- ${e.titulo}`,
    e.desmentida
      ? `  OJO, EL NÚMERO NO CUADRA: el título dice «${e.cita}» y el resumen de la propia ANLA cita ` +
        `«${e.desmentida}». Comprueba las dos con norma antes de citar ninguna.`
      : e.cita
        ? `  Cita leída del título, sin comprobar: ${comoPedirla(e)}`
        : '',
    resumen ? `  ${resumen}` : '',
    `  ${e.url}`,
  ]
    .filter(Boolean)
    .join('\n')
}

function cabecera(p: PedidoAnla, entradas: ReadonlyArray<EntradaEureka>, filtradas: ReadonlyArray<EntradaEureka>): string[] {
  const lineas = [
    'Fuente: ANLA (Eureka)',
    `Clasificación temática «${p.clave}» de Eureka: ${entradas.length} entrada(s) en esta página. Eureka agrupa ` +
      'temas relacionados con el licenciamiento ambiental —normas, jurisprudencia y cartillas—, no la normativa ' +
      'propia de la ANLA.',
    'Eureka pagina por su cuenta: «limite» no recorta esta lista y su salto es el único que se puede pedir.',
  ]
  if (p.tipo === undefined && p.anio === undefined) return lineas
  lineas.push(
    `Se filtró en local por ${filtroTexto(p)}: ` +
      `${filtradas.length} de ${entradas.length} entrada(s) de esta página.`,
  )
  const sinIdentidad = entradas.filter((e) => identidad(e) === undefined).length
  if (sinIdentidad) {
    lineas.push(`El filtro deja fuera ${sinIdentidad} entrada(s) que no declaran tipo y año en el título.`)
  }
  return lineas
}

// La continuación repite el filtro: sin tipo ni anio, la página siguiente salía sin filtrar (2026-12-16).
function siguientePagina(p: PedidoAnla, desde: number): string {
  const filtro = [p.tipo === undefined ? '' : `, tipo="${p.tipo}"`, p.anio === undefined ? '' : `, anio="${p.anio}"`].join('')
  return `repite con institucion="anla", tema="${p.tema}"${filtro} y desde=${desde}.`
}

export async function escribirTemaAnla(p: PedidoAnla): Promise<Respuesta> {
  const pagina = await paginaEureka(p.clave, p.desde)
  const entradas = pagina.entradas
  const filtradas = entradas.filter((e) => pasaElFiltro({ titulo: e.cita }, p))
  const lineas = cabecera(p, entradas, filtradas)
  if (!filtradas.length) {
    lineas.push(
      entradas.length
        ? 'Ninguna entrada de esta página entra en el filtro; Eureka no filtra por tipo ni año, así que quita el filtro' +
            (pagina.siguiente === null ? '.' : ` o ${siguientePagina(p, pagina.siguiente)}`)
        : 'Eureka no devolvió entradas para ese salto de página. Es un vacío, no una prueba de que el tema no exista.',
    )
    return { clase: 'lista', texto: lineas.join('\n') }
  }
  const sigue =
    pagina.siguiente === null
      ? 'No hay más páginas en esta sección.'
      : `Hay más: ${siguientePagina(p, pagina.siguiente)}`
  return {
    clase: 'lista',
    texto:
      `${lineas.join('\n')}\n\n${filtradas.map(bloque).join('\n')}\n\n${sigue}\n\n` +
      'Esto es la clasificación temática de la ANLA, no su normativa propia: para el texto y la vigencia de cada ' +
      'norma, pídela con norma.',
  }
}
