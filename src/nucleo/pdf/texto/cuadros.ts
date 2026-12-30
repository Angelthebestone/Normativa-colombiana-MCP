/** Un renglón con el tramo horizontal que ocupa y su altura en la página. */
export type Renglon = { readonly texto: string; readonly x: number; readonly xFin: number; readonly y: number }

/** Cómo va impresa la página: la Gaceta del Congreso lleva dos por hoja. */
export type Composicion = 'hoja' | 'gaceta'
type PaginaCompuesta = { readonly texto: string; readonly renglones: ReadonlyArray<Renglon>; readonly ancho: number }

type Intervalo = { readonly x: number; readonly xFin: number }
type Celda = Intervalo & { readonly renglones: ReadonlyArray<Renglon>; readonly arriba: number; readonly abajo: number }

// Una celda con menos renglones es de una tabla de datos: solo la prosa en paralelo se confunde al leerla seguida.
const RENGLONES_DE_PROSA = 4
const ANCHO_DE_UNA = 1.3
const ANCHO_DE_NOTA = 2.5
const SOLAPE_TOLERADO = 0.35
const RE_ARTICULO = /^["“]?(?:ART[IÍ]CULO|Art[ií]culo)\s+(?:\d|nuevo)/

const seCruzan = (a: Intervalo, b: Intervalo): boolean => a.x < b.xFin && b.x < a.xFin
// Dos filas del cuadro no caen al milímetro: una columna puede pisar un poco a la vecina.
const seSolapan = (a: Intervalo, b: Intervalo): boolean => Math.min(a.xFin, b.xFin) - Math.max(a.x, b.x) > Math.min(a.xFin - a.x, b.xFin - b.x) * SOLAPE_TOLERADO
const alLado = (a: Celda, b: Celda): boolean => !seCruzan(a, b) && a.arriba > b.abajo && b.arriba > a.abajo
const centroDe = ({ x, xFin }: Intervalo): number => (x + xFin) / 2

function celdaDe(renglones: ReadonlyArray<Renglon>): Celda {
  const [ys, xs, fines] = [renglones.map((r) => r.y), renglones.map((r) => r.x), renglones.map((r) => r.xFin)]
  return { renglones, x: Math.min(...xs), xFin: Math.max(...fines), arriba: Math.max(...ys), abajo: Math.min(...ys) }
}

// Un renglón mucho más ancho que los de encima ya no es de su celda: es la nota al pie o el texto que sigue.
function ensancha(grupo: ReadonlyArray<Renglon>, r: Renglon): boolean {
  const { x, xFin } = celdaDe(grupo)
  return r.xFin - r.x > (xFin - x) * (grupo.length >= RENGLONES_DE_PROSA ? ANCHO_DE_UNA : ANCHO_DE_NOTA)
}

/** Los renglones seguidos que bajan por el mismo sitio. */
function celdasDe(renglones: ReadonlyArray<Renglon>): ReadonlyArray<Celda> {
  const grupos: Renglon[][] = []
  for (const r of renglones) {
    const grupo = grupos.at(-1)
    const previo = grupo?.at(-1)
    if (grupo && previo && r.y < previo.y && grupo.some((g) => seCruzan(g, r)) && !ensancha(grupo, r)) grupo.push(r)
    else grupos.push([r])
  }
  return grupos.map(celdaDe)
}

/** Los tramos horizontales de las celdas, unidos los que se pisan. */
function columnasDe(celdas: ReadonlyArray<Celda>): ReadonlyArray<Intervalo> {
  const columnas: Intervalo[] = []
  for (const c of [...celdas].sort((a, b) => a.x - b.x)) {
    const ultima = columnas.at(-1)
    if (ultima && seSolapan(ultima, c)) columnas[columnas.length - 1] = { x: ultima.x, xFin: Math.max(ultima.xFin, c.xFin) }
    else columnas.push({ x: c.x, xFin: c.xFin })
  }
  return columnas
}

type Zona = { readonly columnas: ReadonlyArray<Intervalo>; readonly arriba: number; readonly abajo: number }

// Dos columnas que no vuelven a empezar abajo son la composición de la página, no un cuadro; en la Gaceta esas dos son las mitades.
function zonaDe(celdas: ReadonlyArray<Celda>, composicion: Composicion): Zona | undefined {
  const prosa = celdas.filter((c) => c.renglones.length >= RENGLONES_DE_PROSA)
  const dentro = prosa.filter((p) => prosa.some((o) => alLado(p, o)))
  const columnas = columnasDe(dentro)
  if (columnas.length < 2) return undefined
  const vuelve = dentro.some((c, i) => i > 0 && c.x < dentro[i - 1]!.x && c.arriba < dentro[i - 1]!.arriba)
  if (composicion === 'hoja' && columnas.length < 3 && !vuelve) return undefined
  return { columnas, arriba: Math.max(...dentro.map((c) => c.arriba)), abajo: Math.min(...dentro.map((c) => c.abajo)) }
}

/** La columna de la reja que le toca a una celda; ninguna si ocupa más de una o cae lejos de todas. */
function columnaDe(celda: Celda, reja: ReadonlyArray<Intervalo>): number | undefined {
  if (!reja.length) return undefined
  const lejos = reja.map((col) => Math.abs(centroDe(col) - centroDe(celda)))
  const cual = lejos.indexOf(Math.min(...lejos))
  const ancho = reja[cual]!.xFin - reja[cual]!.x
  return lejos[cual]! <= ancho / 2 && celda.xFin - celda.x <= ancho * ANCHO_DE_UNA ? cual : undefined
}

/** Las columnas de cada página de un lado: las del cuadro más completo del documento en que casan las suyas, porque alguna puede venir vacía; sin cuadro propio, las de la más cercana. O(páginas²). */
function rejasDe(zonas: ReadonlyArray<Zona | undefined>): ReadonlyArray<ReadonlyArray<Intervalo>> {
  const casan = (suyas: ReadonlyArray<Intervalo>, reja: ReadonlyArray<Intervalo>): boolean =>
    new Set(suyas.map((x) => columnaDe({ ...x, renglones: [], arriba: 0, abajo: 0 }, reja)).filter((x) => x !== undefined)).size === suyas.length
  const completas = zonas.map((z) => zonas.reduce<ReadonlyArray<Intervalo>>((mayor, o) => (z && o && o.columnas.length > mayor.length && casan(z.columnas, o.columnas) ? o.columnas : mayor), z?.columnas ?? []))
  return completas.map((propia, i) => {
    if (propia.length) return propia
    const cercana = completas.reduce((mejor, r, k) => (r.length && (mejor < 0 || Math.abs(k - i) < Math.abs(mejor - i)) ? k : mejor), -1)
    return completas[cercana] ?? []
  })
}

const FUERA = '[Fuera del cuadro]'
const DUDOSA = '[Cuadro, columna sin identificar]'

type Rotulada = { readonly rotulo: string; readonly renglones: ReadonlyArray<Renglon> }

function rotulada(celda: Celda, cual: number | undefined, reja: ReadonlyArray<Intervalo>): Rotulada {
  const { renglones } = celda
  if (cual !== undefined) return { renglones, rotulo: `[Cuadro, columna ${cual + 1} de ${reja.length}]` }
  const estrecha = renglones.length >= RENGLONES_DE_PROSA && celda.xFin - celda.x <= Math.max(...reja.map((col) => col.xFin - col.x)) * ANCHO_DE_UNA
  return { renglones, rotulo: estrecha ? DUDOSA : '' }
}

// El rótulo se repite al cambiar de columna y en cada artículo, que es donde se corta el texto al leerlo.
function escribir(celdas: ReadonlyArray<Rotulada>): string {
  let puesto = ''
  return celdas
    .flatMap(({ rotulo, renglones }) => {
      const cambia = rotulo !== puesto && (rotulo || renglones.length >= RENGLONES_DE_PROSA)
      const marca = cambia ? [rotulo || FUERA] : []
      if (cambia) puesto = rotulo
      return [...marca, ...renglones.flatMap(({ texto }, i) => (rotulo && RE_ARTICULO.test(texto) && !(cambia && i === 0) ? [rotulo, texto] : [texto]))]
    })
    .join('\n')
}

/** El texto de cada página con las celdas de los cuadros de prosa rotuladas con su columna; las demás páginas, tal cual. O(celdas²) por página. */
export function conColumnas(paginas: ReadonlyArray<PaginaCompuesta>, composicion: Composicion): ReadonlyArray<string> {
  // La Gaceta imprime dos páginas por hoja: cada mitad lleva su propio cuadro.
  const partes = composicion === 'gaceta' ? 2 : 1
  const ladoDe = ({ x, xFin }: Intervalo, ancho: number): number => Math.min(partes - 1, Math.floor((centroDe({ x, xFin }) * partes) / ancho))
  const celdas = paginas.map((p) => celdasDe(p.renglones))
  const zonas = Array.from({ length: partes }, (_, lado) => paginas.map((p, i) => zonaDe(celdas[i]!.filter((c) => ladoDe(c, p.ancho) === lado), composicion)))
  const rejas = zonas.map(rejasDe)
  const columnaEn = (c: Celda, i: number): number | undefined => columnaDe(c, rejas[ladoDe(c, paginas[i]!.ancho)]![i]!)
  const conCuadro = paginas.map((_, i) => zonas.some((z) => z[i]))
  // La página donde solo sigue una celda no tiene dos columnas, pero continúa el cuadro de la de al lado.
  const continua = (i: number): boolean => celdas[i]!.some((c) => c.renglones.length >= RENGLONES_DE_PROSA && columnaEn(c, i) !== undefined)
  for (let i = 1; i < paginas.length; i++) conCuadro[i] ||= conCuadro[i - 1]! && continua(i)
  for (let i = paginas.length - 2; i >= 0; i--) conCuadro[i] ||= conCuadro[i + 1]! && continua(i)
  return paginas.map((p, i) => {
    if (!conCuadro[i]) return p.texto
    return escribir(
      celdas[i]!.map((c) => {
        const lado = ladoDe(c, p.ancho)
        const zona = zonas[lado]![i]
        // Una celda que sigue de la página anterior no tiene otra al lado: por su ancho se sabe la columna. Lo corto puede ser la cabecera de la página.
        const cabe = c.renglones.length >= RENGLONES_DE_PROSA || (zona && c.arriba >= zona.abajo && (c.arriba <= zona.arriba || celdas[i]!.some((o) => alLado(c, o))))
        return rotulada(c, cabe ? columnaEn(c, i) : undefined, rejas[lado]![i]!)
      }),
    )
  })
}
