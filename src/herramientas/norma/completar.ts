import { articulo as articuloDelSenado } from '../../fuentes/senado/index.ts'
import { codigoDe } from '../../nucleo/norma/codigos.ts'
import { articuloPorNumero, numeralesQueFaltan, type Bloque } from '../../nucleo/norma/documento.ts'
import type { Cargada } from './cargada.ts'

// La Constitución tiene dos artículos con hueco en el Gestor (40 y 135, medido el 2026-12-15): el tope solo evita
// que un código con muchos huecos dispare decenas de peticiones al Senado en una lectura.
const MAXIMO_COMPLETADOS = 5

const numeroDe = (rotulo: string): string => rotulo.replace(/^Art[ií]culo\s+/i, '')

/**
 * Medido el 2026-12-15: el Gestor publica el artículo 40 de la Constitución sin «1. Elegir y ser elegido» (lo perdió
 * al intercalar dos incisos) y la Secretaría del Senado lo trae. Quien lee no puede corregir el portal: si la norma
 * tiene copia en el Senado, el artículo incompleto se sustituye por esa copia y la respuesta lo dice. Se miran los
 * artículos pedidos o, sin `articulos`, todos (para que `buscar` encuentre el texto recuperado).
 */
export async function completarDelSenado(
  c: Cargada,
  articulos: ReadonlyArray<string>,
): Promise<{ readonly cargada: Cargada; readonly nota: string }> {
  const i = c.identidad
  const archivo = i ? codigoDe(i.tipo, i.numero, i.anio)?.senado : undefined
  if (!archivo) return { cargada: c, nota: '' }
  const candidatos = articulos.length
    ? articulos.flatMap((n) => articuloPorNumero(c.documento.bloques, n) ?? [])
    : c.documento.bloques
  const incompletos = candidatos.filter((b) => numeralesQueFaltan(b.texto).length).slice(0, MAXIMO_COMPLETADOS)
  if (!incompletos.length) return { cargada: c, nota: '' }

  const sustitutos = new Map<string, { texto: string; url: string; faltan: number[] }>()
  for (const b of incompletos) {
    const r = await articuloDelSenado(archivo, numeroDe(b.rotulo))
    if (r.ok) sustitutos.set(b.rotulo, { texto: r.texto, url: r.url, faltan: numeralesQueFaltan(b.texto) })
  }
  if (!sustitutos.size) return { cargada: c, nota: '' }

  const bloques: Bloque[] = c.documento.bloques.map((b) => {
    const s = sustitutos.get(b.rotulo)
    return s ? { rotulo: b.rotulo, texto: s.texto } : b
  })
  const nota = [...sustitutos].map(
    ([rotulo, s]) =>
      `${c.fuente} publica el ${rotulo} sin su numeral ${s.faltan.join(', ')}; ese artículo se tomó de la ` +
      `Secretaría del Senado, que lo trae completo (${s.url}). Sus notas de vigencia están en ese enlace.`,
  )
  return { cargada: { ...c, documento: { ...c.documento, bloques } }, nota: nota.join('\n') }
}
