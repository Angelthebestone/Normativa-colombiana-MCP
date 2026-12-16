import { articulo as articuloDelSenado } from '../../fuentes/senado/index.ts'
import { codigoDe } from '../../nucleo/norma/codigos.ts'
import { articuloPorNumero, numeralesQueFaltan, numeroDeRotulo, type Bloque } from '../../nucleo/norma/documento.ts'
import type { Cargada } from './cargada.ts'

// La Constitución tiene 2 artículos con hueco en el Gestor (medido el 2026-12-15); el tope evita decenas de peticiones al Senado.
const MAXIMO_COMPLETADOS = 5

/** El Gestor publica el art. 40 de la Constitución sin su numeral 1 y el Senado lo trae (medido el 2026-12-15): se sustituye y se dice. */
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
    const r = await articuloDelSenado(archivo, numeroDeRotulo(b.rotulo))
    if (r.ok && !numeralesQueFaltan(r.texto).length) sustitutos.set(b.rotulo, { texto: r.texto, url: r.url, faltan: numeralesQueFaltan(b.texto) })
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
