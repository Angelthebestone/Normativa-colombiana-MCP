import * as tesauro from '../../fuentes/jurisprudencia/supersociedades/index.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import type { Crudo } from './esquema.ts'
import { lectura, type Destino } from './lectura.ts'
import { recortado } from '../../nucleo/parse/texto.ts'
import { CAMPOS_DE_LECTURA, conAvisos, rangoDe, soloAdmite, type Pedido } from './pedido.ts'
import { busquedaDe, cargadaOSinTexto, escribirPagina } from './relatoria.ts'
import { VENTANA_MAXIMA } from '../../nucleo/http/elastic.ts'

const DESCRIPTORES_VISIBLES = 3
const TEMA_MAXIMO = 200
const NO_ES_JURISPRUDENCIA = 'Un concepto (oficio) es la opinión de la Superintendencia ante una consulta: no es una sentencia ni obliga como precedente.'

function destinoDe(id: string): Destino {
  return {
    args: `corte="supersociedades", id="${id}"`,
    async cargar() {
      const d = await tesauro.leer(id)
      if (!d) return `No hay un documento con el id "${id}" en el tesauro de la Supersociedades. El id sale de una lista de jurisprudencia con corte="supersociedades".`
      const cabecera = ['Superintendencia de Sociedades', `${d.clase} ${d.numero} del ${d.fecha}${d.proceso ? `, proceso ${d.proceso}` : ''}`, d.titulo, 'Fuente: Tesauro de la Supersociedades', `URL: ${d.url}`]
      return cargadaOSinTexto(cabecera, d.texto, `El tesauro no publica el texto de este documento: ábrelo en ${d.url}. Que aquí no haya texto NO significa que no diga nada.`)
    },
  }
}

const fichaDe = (d: tesauro.Documento): string =>
  [
    `- ${d.clase} ${d.numero} del ${d.fecha}${d.proceso ? `, proceso ${d.proceso}` : ''}`,
    `  ${d.titulo}`,
    d.tema && d.tema.trim().toLowerCase() !== d.titulo.trim().toLowerCase() && `  Tema: ${recortado(d.tema, TEMA_MAXIMO)}`,
    d.descriptores.length > 0 && `  Descriptores: ${d.descriptores.slice(0, DESCRIPTORES_VISIBLES).join(' · ')}`,
    `  ${d.url}`,
    `  Texto completo: jurisprudencia con corte="supersociedades" e id="${d.id}"`,
  ].filter(Boolean).join('\n')

function tipoDe(valor: string | undefined): tesauro.Tipo {
  const tipo = (valor ?? 'sentencia').trim().toLowerCase()
  const clave = (['sentencia', 'concepto'] as const).find((t) => tipo === t || tipo === `${t}s`)
  exigir(clave, `«tipo» en la Supersociedades es "sentencia" (defecto) o "concepto": recibí «${valor}».`)
  return clave
}

export function pedidoSupersociedades(r: Crudo): Pedido {
  if (r.id !== undefined) {
    soloAdmite(r, { corte: 'supersociedades', modo: 'una lectura', permitidos: ['id', ...CAMPOS_DE_LECTURA], alternativa: 'Un documento se lee con el id de una lista; para listar quita id y usa palabras.' })
    return lectura(r, destinoDe(r.id.trim()))
  }
  soloAdmite(r, { corte: 'supersociedades', modo: 'una lista', permitidos: ['palabras', 'tema', 'tipo', 'desde', 'hasta', 'pagina', 'limite'], alternativa: 'Se busca con palabras, tipo ("sentencia" o "concepto"), desde/hasta, pagina y limite; para leer usa el id de la lista.' })
  const buscador = { nombre: 'la Supersociedades', ventana: { quien: 'El tesauro', maxima: VENTANA_MAXIMA } }
  const f = { ...busquedaDe(r, buscador), tipo: tipoDe(r.tipo), ...rangoDe(r) }
  const avisos = r.tema === undefined ? [] : [`La búsqueda de la Supersociedades va por palabras: se buscó «${f.texto}» en título, tema y texto.`]
  const unidad = f.tipo === 'concepto' ? 'concepto(s)' : 'sentencia(s)'
  const lista = {
    clave: 'supersociedades_relatoria',
    unidad,
    criterio: f.texto ? ', por relevancia' : ', de lo más reciente a lo más antiguo',
    buscado: `${unidad} de la Supersociedades${f.texto ? ` con "${f.texto}"` : ''}`,
    consejo: 'Prueba un término más general, quita las fechas o cambia tipo entre "sentencia" y "concepto".',
    fichaDe,
    pie: f.tipo === 'concepto' && NO_ES_JURISPRUDENCIA,
  }
  return { clase: 'lista', escribir: async () => conAvisos(avisos, escribirPagina(await tesauro.buscar(f), { ...lista, ...f })) }
}
