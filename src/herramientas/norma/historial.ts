/** `seccion="historial"`: las reformas que el Gestor anota, citadas tal cual, con el artículo al que afectan. */
import { articuloPorNumero } from '../../nucleo/norma/documento.ts'
import { historial, type Cambio } from '../../nucleo/parse/historial.ts'
import type { Cargada } from './cargada.ts'

// `en` es el artículo de esta norma que la nota reforma; sin él, «artículo 1» sería solo el de la norma que reforma.
type Anotado = { readonly cambio: Cambio; readonly en?: string }

const lineaDe = ({ cambio: x, en }: Anotado): string =>
  `- ${en ? `${en}: ` : ''}${x.accion.toUpperCase()}${x.norma ? ` por ${x.norma} de ${x.anio}` : ''}` +
  `${x.articulo ? `, artículo ${x.articulo}` : ''}\n  Nota literal: «${x.literal}»`

const CIERRE = 'Son las notas del propio portal, citadas tal cual; no se deduce cuál rige hoy.'

/** Las líneas que caben en `limite` y, si no caben todas, cuántas quedaron fuera y cómo pedirlas. O(n). */
function acotadas(anotados: ReadonlyArray<Anotado>, p: Pedido): string {
  const lineas: string[] = []
  let usados = 0
  for (const a of anotados) {
    const l = lineaDe(a)
    if (lineas.length && usados + l.length > p.limite) break
    lineas.push(l)
    usados += l.length + 1
  }
  const quedan = anotados.length - lineas.length
  const aviso = quedan
    ? `\n(Se muestran ${lineas.length} de ${anotados.length} para no pasar de limite_caracteres=${p.limite}; las ${quedan} restantes, con ${p.pista}.)`
    : ''
  return `${lineas.join('\n')}${aviso}`
}

// `pista` dice cómo pedir lo que no cupo: por artículo solo queda acotar por año.
type Pedido = { readonly donde: string; readonly desde: number | undefined; readonly limite: number; readonly pista: string }

// Las notas sin año se cuentan aparte: no se pueden situar antes ni después de un año dado.
function cambiosDesde(anotados: ReadonlyArray<Anotado>, p: Pedido & { readonly desde: number }): string {
  const conAnio = anotados.filter((a) => a.cambio.anio !== '' && Number(a.cambio.anio) >= p.desde)
  const sinAnio = anotados.filter((a) => a.cambio.anio === '').length
  const aviso = sinAnio ? `\n\n${sinAnio} nota(s) no traen año y no se pueden situar: no se descartan como si fueran anteriores.` : ''
  if (!conAnio.length) {
    return (
      `El Gestor anota ${anotados.length} cambio(s) sobre ${p.donde} y ninguno es de ${p.desde} o después. Eso NO ` +
      `equivale a que siga intacto: el portal no siempre anota las reformas.${aviso}`
    )
  }
  return (
    `${conAnio.length} de ${anotados.length} cambio(s) anotados sobre ${p.donde} son de ${p.desde} o después, en el ` +
    `orden del documento:\n${acotadas(conAnio, p)}${aviso}\n\n${CIERRE}`
  )
}

function cambiosDe(anotados: ReadonlyArray<Anotado>, p: Pedido): string {
  if (!anotados.length) {
    return `Las notas del Gestor no registran cambios sobre ${p.donde}. Eso NO equivale a que siga intacto: el portal no siempre anota las reformas.`
  }
  if (p.desde !== undefined) return cambiosDesde(anotados, { ...p, desde: p.desde })
  return `${anotados.length} cambio(s) anotados sobre ${p.donde}, en el orden del documento:\n${acotadas(anotados, p)}\n\n${CIERRE}`
}

const anotadosDe = (texto: string, en?: string): Anotado[] => historial(texto).map((cambio) => (en ? { cambio, en } : { cambio }))

// Toda la norma: cada nota con el artículo en que aparece; las del encabezado van como «Encabezado».
function deLaNorma(c: Cargada): Anotado[] {
  const { epigrafe, considerandos, bloques } = c.documento
  return [...anotadosDe(`${epigrafe}\n${considerandos}`, 'Encabezado'), ...bloques.flatMap((b) => anotadosDe(b.texto, b.rotulo))]
}

type PedidoHistorial = {
  readonly ref: string
  readonly articulos: ReadonlyArray<string>
  readonly historialDesde?: number | undefined
  readonly limite: number
}

export function notasDeHistorial(c: Cargada, v: PedidoHistorial): string {
  if (!v.ref.startsWith('gestor:')) return 'El historial de notas solo se lee de normas del Gestor Normativo (ref gestor:<id>).'
  if (!v.articulos.length) return cambiosDe(deLaNorma(c), { donde: 'esta norma', desde: v.historialDesde, limite: v.limite, pista: 'articulos=[…] o historial_desde=AAAA' })
  return v.articulos
    .map((numero) => {
      const bloque = articuloPorNumero(c.documento.bloques, numero)
      if (!bloque) return `No encontré el artículo ${numero}.`
      return cambiosDe(anotadosDe(bloque.texto), { donde: `el ${bloque.rotulo}`, desde: v.historialDesde, limite: v.limite, pista: 'historial_desde=AAAA o un limite_caracteres mayor' })
    })
    .join('\n\n')
}
