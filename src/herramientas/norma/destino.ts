import { enCascada, type Cascada } from '../../fuentes/normas/cascada.ts'
import { claveDeRef } from '../../fuentes/normas/registro.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { equivalencia, type Codigo } from '../../nucleo/norma/codigos.ts'
import { refATexto, refDeTexto, type ConsultaNorma, type Hallazgo, type Ref } from '../../nucleo/norma/consulta.ts'
import { recorrido } from './listado.ts'
import type { PedidoLectura } from './pedido.ts'

export type Destino =
  | {
      readonly clase: 'ref'
      readonly ref: Ref
      readonly hallazgo?: Hallazgo
      readonly avisos: ReadonlyArray<string>
    }
  | { readonly clase: 'senado'; readonly codigo: Codigo }
  | { readonly clase: 'candidatas'; readonly texto: string }
  | { readonly clase: 'vacio'; readonly texto: string }

const CANDIDATAS = 10

const unicasDe = (hallazgos: ReadonlyArray<Hallazgo>): Hallazgo[] => [
  ...new Map(hallazgos.map((h) => [refATexto(h.ref), h])).values(),
]

function candidatas(r: Cascada, unicas: ReadonlyArray<Hallazgo>, limite: number): string {
  const mostradas = unicas.slice(0, limite)
  const resto =
    mostradas.length < unicas.length ? `\n(Se muestran ${mostradas.length}; sube limite para ver más.)` : ''
  return (
    `${recorrido(r)}\n\nHay ${unicas.length} normas que coinciden; no elijo por ti. Repite con la ref de la que buscas:\n` +
    mostradas.map((h) => `- ${h.titulo}\n  ref: ${refATexto(h.ref)}\n  ${h.url}`).join('\n') +
    resto
  )
}

// «la ley 57 de 1887 (dian)»: lo que se pidió en palabras, no como JSON.
const descripcionDe = (c: ConsultaNorma): string =>
  [c.tipo ? `la ${c.tipo}` : 'la norma', c.numero, c.anio ? `de ${c.anio}` : '', c.institucion ? `(${c.institucion})` : '']
    .filter(Boolean)
    .join(' ')

export async function destinoDe(p: PedidoLectura): Promise<Destino> {
  if (p.via.clase === 'ref') {
    const ref = refDeTexto(p.via.ref)
    const clave = claveDeRef(ref)
    if (!activa(clave)) {
      return {
        clase: 'vacio',
        texto: `${avisoApagada(clave)}\n\nNo se consultó la fuente de la ref ${p.via.ref}.`,
      }
    }
    return { clase: 'ref', ref, avisos: p.avisos }
  }
  const { consulta, codigo } = p.via
  if (codigo?.senado) return { clase: 'senado', codigo }
  const r = await enCascada(consulta, CANDIDATAS)
  const unicas = unicasDe(r.hallazgos)
  const [primera, ...otras] = unicas
  if (!primera) {
    return {
      clase: 'vacio',
      texto:
        `No encontré ${descripcionDe(consulta)}.\n${recorrido(r)}\n\n` +
        'Esto no prueba que no exista: revisa número y año, o indica institucion.',
    }
  }
  if (otras.length) return { clase: 'candidatas', texto: candidatas(r, unicas, p.limite) }
  return {
    clase: 'ref',
    ref: primera.ref,
    hallazgo: primera,
    avisos: [
      ...(codigo ? [equivalencia(codigo, primera.titulo)] : []),
      ...r.notas,
      ...r.fallos.map((f) => `No se pudo consultar: ${f}`),
    ],
  }
}
