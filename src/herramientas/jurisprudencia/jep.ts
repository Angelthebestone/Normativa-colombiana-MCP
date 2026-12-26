import * as jep from '../../fuentes/jurisprudencia/jep/index.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import type { Crudo } from './esquema.ts'
import { lectura, type Destino } from './lectura.ts'
import { recortado } from '../../nucleo/parse/texto.ts'
import { CAMPOS_DE_LECTURA, conAvisos, soloAdmite, type Pedido } from './pedido.ts'
import { busquedaDe, cargadaOSinTexto, escribirPagina } from './relatoria.ts'
import { VENTANA_MAXIMA } from '../../nucleo/http/elastic.ts'

const CLAVES_MAXIMO = 240

function destinoDe(ruta: string): Destino {
  return {
    args: `corte="jep", ruta="${ruta}"`,
    async cargar() {
      const l = await jep.leer(ruta)
      const cabecera = ['Jurisdicción Especial para la Paz (JEP)', 'Fuente: Relatoría de la JEP', `URL: ${l.url}`]
      return cargadaOSinTexto(cabecera, l.texto, `${l.sinTexto ?? 'El documento no trae texto.'} Que aquí no haya texto NO significa que la providencia no diga nada.`)
    },
  }
}

function fichaDe(p: jep.Providencia): string {
  return [
    `- ${p.tipo} ${p.radicado}${p.fecha ? ` del ${p.fecha}` : ''}`,
    p.sala && `  Sala o sección: ${p.sala}`,
    p.expediente && `  Expediente: ${p.expediente}`,
    p.claves && `  Palabras clave: ${recortado(p.claves, CLAVES_MAXIMO)}`,
    p.url ? `  ${p.url}` : '  (sin documento publicado)',
    p.ruta && `  Texto completo: jurisprudencia con corte="jep" y ruta="${p.ruta}"`,
  ].filter(Boolean).join('\n')
}

export function pedidoJep(r: Crudo): Pedido {
  if (r.ruta !== undefined) {
    soloAdmite(r, { corte: 'jep', modo: 'una lectura', permitidos: ['ruta', ...CAMPOS_DE_LECTURA], alternativa: 'La JEP se lee con la ruta que da una lista; para listar quita ruta y usa palabras.' })
    return lectura(r, destinoDe(r.ruta.trim()))
  }
  soloAdmite(r, { corte: 'jep', modo: 'una lista', permitidos: ['palabras', 'tema', 'pagina', 'limite'], alternativa: 'La relatoría de la JEP busca por palabras del texto y recorre con pagina y limite; para leer usa la ruta de la lista.' })
  const { texto, pagina, limite } = busquedaDe(r, { nombre: 'la JEP', ventana: { quien: 'La relatoría de la JEP', maxima: VENTANA_MAXIMA } })
  exigir(texto !== undefined, 'La relatoría de la JEP exige palabras: por ejemplo {corte:"jep", palabras:"amnistía"}.')
  const avisos = r.tema === undefined ? [] : [`La JEP no clasifica por tema en esta búsqueda: se buscó «${texto}» como palabras.`]
  const lista = {
    clave: 'jep_relatoria',
    unidad: 'providencia(s)',
    criterio: ' con esas palabras en su texto',
    buscado: `providencias de la JEP con "${texto}"`,
    consejo: 'Prueba un término más general.',
    fichaDe,
  }
  return { clase: 'lista', escribir: async () => conAvisos(avisos, escribirPagina(await jep.buscar(texto, pagina, limite), { ...lista, pagina, limite })) }
}
