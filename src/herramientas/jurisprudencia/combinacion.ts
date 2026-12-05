import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { comprobarLote, elementoDe, type Lote } from '../lote.ts'
import { pedidoConsejo } from './consejo.ts'
import { pedidoConstitucional } from './constitucional.ts'
import { EJEMPLO_LOTE, schema, type Crudo, type ElementoPublicado, type Parametros } from './esquema.ts'
import { etiquetaDe } from './etiqueta.ts'
import type { Consulta, Corte, Pedido } from './pedido.ts'
import { pedidoSic } from './sic.ts'
import { pedidoSuprema } from './suprema.ts'

export type { Parametros } from './esquema.ts'

// Los parámetros sueltos no se reparten entre los elementos: o van dentro de cada uno o no van.
const FUERA_DEL_LOTE = [
  'corte',
  'tipo',
  'numero',
  'anio',
  'ruta',
  'sala',
  'radicado',
  'id',
  'expediente',
  'palabras',
  'tema',
  'tipo_proceso',
  'magistrado',
  'exacto',
  'seccion',
  'buscar',
  'desde',
  'hasta',
  'pagina',
] as const

const FALTA_CORTE =
  'Falta «corte»: di de qué corte es la providencia ("constitucional", "suprema", "consejo_estado" o "sic"), o ' +
  'pide varias en una llamada con providencias, cada una con su corte. Ejemplo: {corte:"constitucional", ' +
  'tipo:"C", numero:"337", anio:"2011"} o ' +
  EJEMPLO_LOTE +
  '.'

// El esquema publicado es plano porque el SDK no publica uniones; la combinación se decide aquí, antes de
// salir a la red, con el ejemplo que sí funciona pegado al motivo. `corte` llega ya resuelta para que la
// variante de cada corte no pueda quedarse sin ella.
function pedidoDe(r: Crudo, corte: Corte): Pedido {
  if (r.seccion === 'citada_por' && corte !== 'constitucional') {
    throw new ArgumentoInvalidoError(
      '«seccion»="citada_por" solo existe en la Corte Constitucional: es la relación de citantes que mantiene su ' +
        `relatoría. Para leer una providencia de corte="${corte}" usa su identificación con seccion o buscar.`,
    )
  }
  switch (corte) {
    case 'constitucional':
      return pedidoConstitucional(r)
    case 'suprema':
      return pedidoSuprema(r)
    case 'consejo_estado':
      return pedidoConsejo(r)
    case 'sic':
      return pedidoSic(r)
    default: {
      const imposible: never = corte
      return imposible
    }
  }
}

function loteDe(providencias: ReadonlyArray<ElementoPublicado>, r: Crudo): Lote<Pedido> {
  const elementos = providencias.map((providencia) => {
    const conTope = {
      ...providencia,
      ...(r.limite === undefined ? {} : { limite: r.limite }),
      ...(r.limite_caracteres === undefined ? {} : { limite_caracteres: r.limite_caracteres }),
    }
    // El elemento llega del esquema publicado, que deja pasar sus valores sin juzgarlos: `schema` los
    // valida aquí, para que el error salga en su elemento y no tumbe el lote.
    return elementoDe(etiquetaDe(providencia), () => {
      const p = schema.parse(conTope)
      if (p.corte === undefined) throw new ArgumentoInvalidoError(FALTA_CORTE)
      return pedidoDe(p, p.corte)
    })
  })
  return { clase: 'lote', elementos }
}

const sobranDelLote = (p: Parametros): ReadonlyArray<string> => FUERA_DEL_LOTE.filter((k) => p[k] !== undefined)

export function validada(p: Parametros): Consulta {
  comprobarLote({ que: 'providencias', elementos: p.providencias, sobran: sobranDelLote(p), ejemplo: EJEMPLO_LOTE })
  // Los elementos no se validan en el parseo de arriba: cada uno tiene su `elementoDe`.
  const { providencias, ...resto } = p
  const r = schema.parse({ ...resto, providencias: undefined })
  if (providencias !== undefined) return loteDe(providencias, r)
  if (r.corte === undefined) throw new ArgumentoInvalidoError(FALTA_CORTE)
  return pedidoDe(r, r.corte)
}
