import * as ccb from '../../fuentes/jurisprudencia/ccb/index.ts'
import type { Crudo } from './esquema.ts'
import { lectura, type Destino } from './lectura.ts'
import { CAMPOS_DE_LECTURA, conAvisos, rangoDe, soloAdmite, type Pedido } from './pedido.ts'
import { busquedaDe, cargadaOSinTexto, escribirPagina } from './relatoria.ts'

const TEMAS_VISIBLES = 5

function destinoDe(id: string): Destino {
  return {
    args: `corte="ccb", id="${id}"`,
    async cargar() {
      const l = await ccb.leer(id)
      if (!l) return `No hay un laudo con el id "${id}" en la biblioteca de la CCB. El id sale de una lista de jurisprudencia con corte="ccb".`
      const cabecera = ['Laudo arbitral — Centro de Arbitraje y Conciliación de la Cámara de Comercio de Bogotá', l.titulo, `Fecha: ${l.fecha}`, 'Fuente: Biblioteca digital de la CCB', `URL: ${l.url}`, ...(l.cortado ? ['ATENCIÓN: la biblioteca corta este texto en 100.000 caracteres y el laudo sigue, a menudo con la decisión, en el PDF del enlace.'] : [])]
      return cargadaOSinTexto(cabecera, l.texto, `La biblioteca no publica el texto extraído de este laudo: abre el fichero en ${l.url}. Que aquí no haya texto NO significa que el laudo no diga nada.`)
    },
  }
}

const fichaDe = (l: ccb.Laudo): string =>
  [
    `- ${l.titulo} (${l.fecha})`,
    l.contrato && `  Contrato: ${l.contrato}`,
    l.temas.length > 0 && `  Temas: ${l.temas.slice(0, TEMAS_VISIBLES).join(' · ')}`,
    `  ${l.url}`,
    `  Texto completo: jurisprudencia con corte="ccb" e id="${l.id}"`,
  ].filter(Boolean).join('\n')

export function pedidoCcb(r: Crudo): Pedido {
  if (r.id !== undefined) {
    soloAdmite(r, { corte: 'ccb', modo: 'una lectura', permitidos: ['id', ...CAMPOS_DE_LECTURA], alternativa: 'Un laudo se lee con el id de una lista; para listar quita id y usa palabras.' })
    return lectura(r, destinoDe(r.id.trim()))
  }
  soloAdmite(r, { corte: 'ccb', modo: 'una lista', permitidos: ['palabras', 'tema', 'desde', 'hasta', 'pagina', 'limite'], alternativa: 'Los laudos de la CCB se buscan con palabras, desde/hasta, pagina y limite; para leer usa el id de la lista.' })
  const f = { ...busquedaDe(r, { nombre: 'la CCB' }), ...rangoDe(r) }
  const avisos = r.tema === undefined ? [] : [`La biblioteca de la CCB no clasifica por tema en esta búsqueda: se buscó «${f.texto}» como palabras.`]
  const lista = {
    clave: 'ccb_laudos',
    unidad: 'laudo(s)',
    criterio: f.texto ? ', por relevancia' : ', del más reciente al más antiguo',
    buscado: `laudos de la CCB${f.texto ? ` con "${f.texto}"` : ''}`,
    consejo: 'Prueba un término más general o quita las fechas.',
    fichaDe,
    pie: 'Un laudo decide el caso de sus partes: no es precedente obligatorio ni dice si su criterio se sostiene.',
  }
  return { clase: 'lista', escribir: async () => conAvisos(avisos, escribirPagina(await ccb.buscar(f), { ...lista, ...f })) }
}
