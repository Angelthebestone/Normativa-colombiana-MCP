/** De lo que pide el agente (ref, cita libre o identidad) a qué documento hay que leer. */
import { enCascada } from '../../fuentes/normas/cascada.ts'
import { parsearCita, rutaDeSentencia, type Cita } from '../../nucleo/citas/index.ts'
import { codigoDe, equivalencia, type Codigo } from '../../nucleo/codigos.ts'
import { refATexto, refDeTexto, type ConsultaNorma, type Hallazgo, type Ref } from '../../nucleo/consulta.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { recorrido } from '../buscar_normas.ts'

export type Pedido = {
  readonly ref?: string | undefined
  readonly cita?: string | undefined
  readonly tipo?: string | undefined
  readonly numero?: string | undefined
  readonly anio?: string | undefined
  readonly institucion?: string | undefined
  readonly articulo?: string | undefined
}

export type Destino =
  | {
      readonly clase: 'ref'
      readonly ref: Ref
      readonly articulo?: string | undefined
      readonly hallazgo?: Hallazgo
      readonly avisos: ReadonlyArray<string>
    }
  | { readonly clase: 'senado'; readonly codigo: Codigo; readonly articulo?: string | undefined }
  | { readonly clase: 'respuesta'; readonly texto: string }

const CANDIDATAS = 10
const FORMA = 'Indica ref, una cita ("Ley 909 de 2004", "art. 191 del Código de Comercio") o tipo, numero y anio.'

/** Lo explícito manda sobre lo que se lee en la cita. */
function consultaDe(p: Pedido, c: Cita | null): ConsultaNorma {
  const campos = {
    tipo: p.tipo ?? c?.tipo,
    numero: p.numero ?? c?.numero,
    anio: p.anio ?? c?.anio,
    institucion: p.institucion ?? c?.institucion,
  }
  return Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== undefined))
}

function providencia(cita: string, sentencia: string): Destino {
  const ruta = rutaDeSentencia(cita)
  return {
    clase: 'respuesta',
    texto:
      `«${sentencia}» es una providencia, no una norma: leer_norma no la lee. ` +
      (ruta ? `Pídela con leer_providencia con corte="constitucional" y ruta="${ruta}".` : 'Búscala con buscar_jurisprudencia.'),
  }
}

async function porCascada(consulta: ConsultaNorma, cita: Cita | null, articulo: string | undefined): Promise<Destino> {
  const r = await enCascada(consulta, CANDIDATAS)
  const unicas = [...new Map(r.hallazgos.map((h) => [refATexto(h.ref), h])).values()]
  const [primera, ...otras] = unicas
  if (!primera) {
    return {
      clase: 'respuesta',
      texto:
        `No encontré ${JSON.stringify(consulta)}.\n${recorrido(r)}\n\n` +
        'Esto no prueba que no exista: revisa número y año, o indica institucion.',
    }
  }
  if (otras.length) {
    return {
      clase: 'respuesta',
      texto:
        `${recorrido(r)}\n\nHay ${unicas.length} normas que coinciden; no elijo por ti. Repite con la ref de la que buscas:\n` +
        unicas.map((h) => `- ${h.titulo}\n  ref: ${refATexto(h.ref)}\n  ${h.url}`).join('\n'),
    }
  }
  const codigo = cita?.codigo ? codigoDe(cita.tipo, cita.numero, cita.anio) : undefined
  return {
    clase: 'ref',
    ref: primera.ref,
    articulo,
    hallazgo: primera,
    avisos: [
      ...(codigo ? [equivalencia(codigo, primera.titulo)] : []),
      ...r.notas,
      ...r.fallos.map((f) => `No se pudo consultar: ${f}`),
    ],
  }
}

/** Con `ref` el documento ya está elegido; de la cita solo se usa el artículo. */
function sobranteConRef(p: Pedido): string[] {
  const sobran = (['tipo', 'numero', 'anio', 'institucion'] as const).filter((k) => p[k] !== undefined)
  return sobran.length ? [`Se usó ref y se ignoró ${sobran.join(', ')}.`] : []
}

export async function destinoDe(p: Pedido): Promise<Destino> {
  const cita = p.cita ? parsearCita(p.cita) : null
  const articulo = p.articulo ?? cita?.articulo
  if (p.ref) return { clase: 'ref', ref: refDeTexto(p.ref), articulo, avisos: sobranteConRef(p) }
  if (p.cita && !cita) throw new ArgumentoInvalidoError(`No reconocí "${p.cita}" como una cita. ${FORMA}`)
  if (p.cita && cita?.sentencia) return providencia(p.cita, cita.sentencia)

  const consulta = consultaDe(p, cita)
  if (!consulta.numero) throw new ArgumentoInvalidoError(FORMA)
  const codigo = consulta.tipo ? codigoDe(consulta.tipo, consulta.numero, consulta.anio) : undefined
  // El Código Civil no está en el Gestor ni en SUIN con texto: se lee del Senado.
  if (codigo?.senado) return { clase: 'senado', codigo, articulo }
  return porCascada(consulta, cita, articulo)
}
