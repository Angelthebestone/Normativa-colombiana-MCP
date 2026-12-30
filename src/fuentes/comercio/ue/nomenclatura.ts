import { pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { listaJson } from '../../../nucleo/parse/json.ts'
import { textoDeFragmento } from '../../../nucleo/parse/texto.ts'

export const API = 'https://trade.ec.europa.eu/access-to-markets/api'
export const QUIEN = 'Access2Markets'

export async function lista<T>(ruta: string): Promise<ReadonlyArray<T>> {
  const { cuerpo } = await pedirOk(QUIEN, `${API}/${ruta}`, { accept: 'application/json' })
  return listaJson<T>(cuerpo, `la respuesta de ${QUIEN}`)
}

export type Hoja = { readonly codigo: string; readonly descripcion: string }

type Nodo = { readonly id: number; readonly code: string | null; readonly description: string; readonly hasChildren: boolean; readonly children?: ReadonlyArray<Nodo> }

const compatible = (nodo: string, buscado: string): boolean => nodo.startsWith(buscado) || buscado.startsWith(nodo)

// El capítulo (2 dígitos) y los encabezados de subcapítulo en romanos se omiten: de la partida hacia abajo cada nivel distingue la línea.
const nivelDe = (n: Nodo): string => {
  const texto = textoDeFragmento(n.description).replace(/^[-\s]+|:$/g, '')
  return n.code?.length === 2 || (n.code === null && /^[IVX]+\.\s/.test(texto)) ? '' : texto
}

type Recorrido = { readonly buscado: string; readonly destino: string; readonly hojas: Hoja[] }

async function recorrer(nodos: ReadonlyArray<Nodo>, ruta: ReadonlyArray<string>, r: Recorrido): Promise<void> {
  for (const n of nodos) {
    if (typeof n.id !== 'number' || typeof n.hasChildren !== 'boolean') throw new CanarioError(`${QUIEN}: la nomenclatura ya no trae id y hasChildren`)
    if (n.code !== null && !compatible(n.code, r.buscado)) continue
    const niveles = [...ruta, nivelDe(n)].filter(Boolean)
    if (!n.hasChildren) {
      if (n.code) r.hojas.push({ codigo: n.code, descripcion: niveles.join(' › ') })
      continue
    }
    const hijos = n.children?.length ? n.children : await lista<Nodo>(`v2/nomenclature/products?lang=EN&country=${r.destino}&parent=${n.id}`)
    await recorrer(hijos, niveles, r)
  }
}

/** Las líneas de la nomenclatura bajo (o sobre) el código; vacío si el código no existe. */
export async function hojasDe(codigo: string, destino: string): Promise<ReadonlyArray<Hoja>> {
  const raiz = await lista<Nodo>(`v2/nomenclature/productsByCode?lang=EN&code=${codigo.slice(0, 4)}&country=${destino}`)
  const hojas: Hoja[] = []
  await recorrer(raiz, [], { buscado: codigo, destino, hojas })
  return hojas
}
