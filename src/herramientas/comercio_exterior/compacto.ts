import type { Linea } from '../../fuentes/comercio/catalogo.ts'

// Dónde se puede partir una jerarquía: el «›» del HTS y los «.- » y «:- » de la descripción de la DIAN.
const CORTE = / › |\.- |:- /g
// Un comienzo más corto no compensa sacarlo aparte.
const MINIMO_COMUN = 40
const LARGO_DE_UNA_LINEA = 600

/** El comienzo que comparten todos, hasta el último corte de jerarquía. O(total de caracteres). */
function prefijoComun(textos: ReadonlyArray<string>): string {
  const [primero = '', ...resto] = textos
  if (!resto.length) return ''
  let largo = 0
  while (largo < primero.length && resto.every((t) => t[largo] === primero[largo])) largo++
  const ultimo = [...primero.slice(0, largo).matchAll(CORTE)].at(-1)
  const hasta = ultimo ? ultimo.index + ultimo[0].length : 0
  // Nadie puede quedarse sin cola: si un texto es todo encabezado, no se saca.
  return hasta >= MINIMO_COMUN && textos.every((t) => t.length > hasta) ? primero.slice(0, hasta) : ''
}

const sinCorteFinal = (prefijo: string): string => prefijo.replace(/(?: ›|\.-|:-) $/, '')
const sinGuiones = (texto: string): string => texto.replace(/^[-\s]+/, '')

type Partido = { readonly codigo: string; readonly texto: string }

const partir = (titulo: string): Partido | undefined => {
  const i = titulo.indexOf(' — ')
  return i < 0 ? undefined : { codigo: titulo.slice(0, i), texto: titulo.slice(i + 3) }
}

function sinEncabezadoDeTitulo(lineas: ReadonlyArray<Linea>): { readonly comun: string; readonly titulos: ReadonlyArray<string> } {
  const partidos = lineas.flatMap((l) => partir(l.titulo) ?? [])
  const comun = partidos.length === lineas.length ? prefijoComun(partidos.map((p) => p.texto)) : ''
  if (!comun) return { comun: '', titulos: lineas.map((l) => l.titulo) }
  return { comun: sinCorteFinal(comun), titulos: partidos.map((p) => `${p.codigo} — ${p.texto.slice(comun.length)}`) }
}

type Datos = ReadonlyArray<readonly [string, string]>

/** Lo que todas las líneas dicen igual, o empiezan igual, sale una vez; el resto queda en cada una. */
function repartir(porLinea: ReadonlyArray<Datos>): { readonly comunes: ReadonlyArray<string>; readonly propios: ReadonlyArray<Datos> } {
  if (porLinea.length < 2) return { comunes: [], propios: porLinea }
  const comunes: string[] = []
  let propios = porLinea
  for (const [etiqueta] of porLinea[0]!) {
    const valores = propios.map((d) => d.filter(([e]) => e === etiqueta))
    if (valores.some((v) => v.length !== 1)) continue
    const textos = valores.map((v) => v[0]![1])
    if (new Set(textos).size === 1) {
      comunes.push(`${etiqueta}: ${textos[0]}`)
      propios = propios.map((d) => d.filter(([e]) => e !== etiqueta))
      continue
    }
    const prefijo = prefijoComun(textos)
    if (!prefijo) continue
    comunes.push(`${etiqueta}, comienzo común: ${sinCorteFinal(prefijo)}`)
    propios = propios.map((d) => d.map(([e, v]) => [e, e === etiqueta ? v.slice(prefijo.length) : v] as const))
  }
  return { comunes, propios }
}

type Entrada = { readonly titulo: string; readonly datos: Datos; readonly enlace: string | undefined; readonly maximo: number }

function escribirUna(numero: number, { titulo, datos, enlace, maximo }: Entrada): ReadonlyArray<string> {
  // La cola de una descripción que solo repite la designación del título no se escribe dos veces.
  const designacion = sinGuiones(partir(titulo)?.texto ?? '')
  const propios = datos.filter(([, v]) => !designacion || sinGuiones(v) !== designacion)
  const campos = [...propios.map(([e, v]) => `${e}: ${v}`), ...(enlace ? [`Enlace: ${enlace}`] : [])]
  const junta = [`${numero}. ${titulo}`, ...campos].join(' · ')
  const larga = junta.length > maximo || campos.some((c) => c.includes('\n'))
  return larga ? [`${numero}. ${titulo}`, ...campos.map((c) => `   ${c}`)] : [junta]
}

/** Las líneas de un bloque con el encabezado común una vez y, si cabe, una sola línea por código, sin perder datos. */
export function compactar(lineas: ReadonlyArray<Linea>, desde: number): ReadonlyArray<string> {
  const { comun, titulos } = sinEncabezadoDeTitulo(lineas)
  const conValor = lineas.map((l) => l.datos.flatMap(([e, v]) => (v === undefined ? [] : [[e, v] as const])))
  const { comunes, propios } = repartir(conValor)
  const mismoEnlace = lineas.length > 1 && new Set(lineas.map((l) => l.enlace)).size === 1
  // Un resultado solo no repite nada: sus campos se quedan uno por línea.
  const maximo = lineas.length > 1 ? LARGO_DE_UNA_LINEA : 0
  return [
    '',
    ...(comun ? [`Encabezado común: ${comun}`] : []),
    ...(comunes.length ? ['Común a estas líneas:', ...comunes.map((c) => `   ${c}`)] : []),
    ...(mismoEnlace ? [`Enlace de estas líneas: ${lineas[0]!.enlace}`] : []),
    ...lineas.flatMap((l, i) => escribirUna(desde + i + 1, { titulo: titulos[i]!, datos: propios[i]!, enlace: mismoEnlace ? undefined : l.enlace, maximo })),
  ]
}
