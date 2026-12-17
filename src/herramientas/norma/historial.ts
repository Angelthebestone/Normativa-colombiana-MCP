/** `seccion="historial"`: las reformas que el Gestor anota, citadas tal cual. */
import { articuloPorNumero } from '../../nucleo/norma/documento.ts'
import { historial, type Cambio } from '../../nucleo/parse/historial.ts'
import type { Cargada } from './cargada.ts'

const lineaDeCambio = (x: Cambio): string =>
  `- ${x.accion.toUpperCase()}${x.norma ? ` por ${x.norma} de ${x.anio}` : ''}${x.articulo ? `, artículo ${x.articulo}` : ''}\n  Nota literal: «${x.literal}»`

// Las notas sin año se cuentan aparte: no se pueden situar antes ni después de un año dado.
function cambiosDesde(cambios: ReadonlyArray<Cambio>, donde: string, desde: number): string {
  const conAnio = cambios.filter((x) => x.anio !== '' && Number(x.anio) >= desde)
  const sinAnio = cambios.filter((x) => x.anio === '').length
  const aviso = sinAnio
    ? `\n\n${sinAnio} nota(s) no traen año y no se pueden situar: no se descartan como si fueran anteriores.`
    : ''
  if (!conAnio.length) {
    return (
      `El Gestor anota ${cambios.length} cambio(s) sobre ${donde} y ninguno es de ${desde} o después. Eso NO ` +
      `equivale a que siga intacto: el portal no siempre anota las reformas.${aviso}`
    )
  }
  return (
    `${conAnio.length} de ${cambios.length} cambio(s) anotados sobre ${donde} son de ${desde} o después, en el ` +
    `orden del documento:\n${conAnio.map(lineaDeCambio).join('\n')}${aviso}\n\n` +
    'Son las notas del propio portal, citadas tal cual; no se deduce cuál rige hoy.'
  )
}

function cambiosDe(texto: string, donde: string, desde: number | undefined): string {
  const cambios = historial(texto)
  if (!cambios.length) {
    return `Las notas del Gestor no registran cambios sobre ${donde}. Eso NO equivale a que siga intacto: el portal no siempre anota las reformas.`
  }
  if (desde !== undefined) return cambiosDesde(cambios, donde, desde)
  return (
    `${cambios.length} cambio(s) anotados sobre ${donde}, en el orden del documento:\n${cambios.map(lineaDeCambio).join('\n')}\n\n` +
    'Son las notas del propio portal, citadas tal cual; no se deduce cuál rige hoy.'
  )
}

type PedidoHistorial = { readonly ref: string; readonly articulos: ReadonlyArray<string>; readonly historialDesde?: number | undefined }

export function notasDeHistorial(c: Cargada, v: PedidoHistorial): string {
  if (!v.ref.startsWith('gestor:')) return 'El historial de notas solo se lee de normas del Gestor Normativo (ref gestor:<id>).'
  if (!v.articulos.length) return cambiosDe(c.lectura.texto, 'esta norma', v.historialDesde)
  return v.articulos
    .map((numero) => {
      const bloque = articuloPorNumero(c.documento.bloques, numero)
      return bloque ? cambiosDe(bloque.texto, `el ${bloque.rotulo}`, v.historialDesde) : `No encontré el artículo ${numero}.`
    })
    .join('\n\n')
}
