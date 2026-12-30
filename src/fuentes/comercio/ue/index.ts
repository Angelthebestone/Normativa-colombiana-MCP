import type { Dato } from '../../../nucleo/dominios/portal.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { decodificarEntidades, recortado, textoDeFragmento } from '../../../nucleo/parse/texto.ts'
import { pedirOk } from '../../../nucleo/http/index.ts'
import { hallado, type Linea, type Pedido, type PortalMercado, type Respuesta } from '../tipos.ts'
import { articulo42, COMPILACION, URL_CAU } from './cau.ts'
import { API, type Hoja, hojasDe, lista, QUIEN } from './nomenclatura.ts'

const PORTAL = 'https://trade.ec.europa.eu/access-to-markets/en/home'
const ORIGEN = 'CO'
const LARGO_TARIC = 10
const DETALLE_REQUISITO = 1_200

const resultados = (codigo: string, destino: string): string => `https://trade.ec.europa.eu/access-to-markets/en/results?product=${codigo}&origin=${ORIGEN}&destination=${destino}`

type Condicion = { readonly certificateDescription?: string | null; readonly tariffFormula?: string | null }

type Medida = {
  readonly origin: string
  readonly type: string
  readonly tariffFormula: string | null
  readonly startDate: string | null
  readonly endDate: string | null
  readonly regulationId: string
  readonly exclusions: string | null
  readonly additionalCodeText: string | null
  readonly footnotes: ReadonlyArray<{ readonly text: string }>
  readonly conditions: ReadonlyArray<Condicion>
}

type Impuesto = { readonly taxType: string; readonly taxLabel: string | null; readonly taxRate: string | null; readonly noteFileContent: string | null; readonly revisionDate: string | null }

type Documento = { readonly code: string; readonly label?: string; readonly type: string }

type Lineas = { readonly pedidas: ReadonlyArray<Hoja>; readonly total: number; readonly codigo: string; readonly avisos: ReadonlyArray<string> }

async function lineasDe(p: Pedido): Promise<Lineas | Respuesta> {
  const destino = p.destino!
  const hojas = await hojasDe(p.codigo, destino)
  const [primera] = hojas
  if (!primera) {
    return { tipo: 'codigo_inexistente', detalle: `La nomenclatura de Access2Markets no tiene ${p.codigo}.`, enlace: PORTAL }
  }
  // Más largo que la línea solo vale si son ceros de relleno; si no, se dice que no hay más desglose.
  const sobra = p.codigo.length > primera.codigo.length && p.codigo !== primera.codigo.padEnd(p.codigo.length, '0')
  const avisos = sobra ? [`Access2Markets no tiene ${p.codigo}: no desglosa más allá de ${primera.codigo}, que es la línea que se muestra.`] : []
  return { pedidas: hojas.slice(p.desde, p.desde + p.cuantos), total: hojas.length, codigo: sobra ? primera.codigo : p.codigo, avisos }
}

const completo = (codigo: string): string => codigo.padEnd(LARGO_TARIC, '0')

const formulaDeCondiciones = (condiciones: ReadonlyArray<Condicion>): string | undefined => {
  const conFormula = condiciones.filter((c) => c.tariffFormula)
  if (!conFormula.length) return undefined
  return conFormula.map((c) => `${c.tariffFormula}${c.certificateDescription ? ` (${recortado(c.certificateDescription, 120)})` : ' (demás casos)'}`).join(' / ')
}

function datoDeMedida(m: Medida): Dato {
  if (typeof m.type !== 'string' || typeof m.regulationId !== 'string' || !Array.isArray(m.footnotes)) throw new CanarioError(`${QUIEN}: una medida ya no trae type, regulationId y footnotes`)
  // «01/01/3000» es el fin abierto de la fuente.
  const fin = m.endDate && !m.endDate.endsWith('/3000') ? m.endDate : 'sin fin publicado'
  const periodo = `${m.startDate ?? 'sin inicio publicado'} a ${fin}`
  const formula = m.tariffFormula ?? formulaDeCondiciones(m.conditions)
  const partes = [
    formula ?? 'sin fórmula publicada (ver condiciones en el enlace)',
    `período ${periodo}`,
    `acto ${m.regulationId}`,
    ...(m.conditions.length ? ['con condiciones (ver enlace)'] : []),
    ...(m.exclusions ? [`excluye: ${m.exclusions}`] : []),
    ...(m.additionalCodeText ? [`código adicional: ${m.additionalCodeText}`] : []),
    ...(!formula && m.footnotes[0] ? [`nota: ${recortado(textoDeFragmento(m.footnotes[0].text), 200)}`] : []),
  ]
  return [`${m.type} (${m.origin})`, partes.join(' · ')]
}

async function lineaArancel(h: Hoja, destino: string): Promise<Linea> {
  const filas = await lista<{ readonly measures: ReadonlyArray<Medida> }>(`tariffs/get/${completo(h.codigo)}/${ORIGEN}/${destino}`)
  const medidas = filas.flatMap((f) => f.measures ?? [])
  const datos: ReadonlyArray<Dato> = medidas.length ? medidas.map(datoDeMedida) : [['Medidas', 'Access2Markets no publica ninguna para este código: no significa arancel cero']]
  return { titulo: `${h.codigo} — ${h.descripcion}`, datos, enlace: resultados(h.codigo, destino) }
}

// La nota del IVA de España mide 2.000 caracteres y la regla del producto va al final (medido el 2026-12-29).
const textoDeNota = (html: string | null): string | undefined => (html ? recortado(textoDeFragmento(html), 2_500) : undefined)

const sinRepetirNotas = (lineas: ReadonlyArray<Linea>): ReadonlyArray<Linea> => {
  const vistas = new Set<string>()
  return lineas.map((l) => ({
    ...l,
    datos: l.datos.map(([etiqueta, valor]): Dato => {
      if (!etiqueta.startsWith('Nota del ') || valor === undefined) return [etiqueta, valor]
      if (vistas.has(valor)) return [etiqueta, 'la misma de una línea anterior']
      vistas.add(valor)
      return [etiqueta, valor]
    }),
  }))
}

async function lineaImpuestos(h: Hoja, destino: string): Promise<Linea> {
  const impuestos = await lista<Impuesto>(`taxes/get/${completo(h.codigo)}/${ORIGEN}/${destino}`)
  const datos = impuestos.flatMap((i): ReadonlyArray<Dato> => {
    if (typeof i.taxType !== 'string' || !('revisionDate' in i)) throw new CanarioError(`${QUIEN}: un impuesto ya no trae taxType y revisionDate`)
    const nombre = i.taxType === 'VAT' ? 'IVA' : i.taxType === 'EXC' ? 'Impuesto especial' : i.taxType
    return [
      // Access2Markets marca con «-» y sin fecha el impuesto que no publica (medido el 2026-12-29).
      [`${nombre}${i.taxLabel ? ` (${i.taxLabel})` : ''}`, `${!i.taxRate || i.taxRate === '-' ? 'sin tasa publicada' : i.taxRate}${i.revisionDate ? ` · revisado por la fuente el ${i.revisionDate}` : ''}`],
      [`Nota del ${nombre}`, textoDeNota(i.noteFileContent)],
    ]
  })
  const sinDatos: ReadonlyArray<Dato> = [['Impuestos', 'Access2Markets no publica IVA ni especiales para este código: no significa que no haya']]
  return { titulo: `${h.codigo} — ${h.descripcion}`, datos: datos.length ? datos : sinDatos, enlace: resultados(h.codigo, destino) }
}

async function porLineas(p: Pedido, lineaDe: (h: Hoja, destino: string) => Promise<Linea>): Promise<Respuesta> {
  const lineas = await lineasDe(p)
  if ('tipo' in lineas) return lineas
  const escritas: Linea[] = []
  for (const h of lineas.pedidas) escritas.push(await lineaDe(h, p.destino!))
  const notas = [`Códigos de la nomenclatura combinada de la UE para ${lineas.codigo}; las tasas son las que publica Access2Markets hoy.`]
  return { tipo: 'hallado', estado: { tipo: 'cubierto' }, lineas: sinRepetirNotas(escritas), total: lineas.total, notas: [...notas, ...lineas.avisos] }
}

async function textoDeRequisito(d: Documento, p: Pedido): Promise<string> {
  const ruta = `${API}/v2/document/content?destinationCountry=${p.destino}&code=${encodeURIComponent(d.code)}&locale=EN&originCountry=${ORIGEN}&product=${p.codigo}`
  const { cuerpo } = await pedirOk(QUIEN, ruta, { accept: 'text/html' })
  const texto = textoDeFragmento(decodificarEntidades(cuerpo))
  // Cada ficha abre con su índice y la fecha de revisión: el extracto empieza después.
  return recortado(texto.replace(/^.*?Latest revision date of the information: /, 'Revisado por la fuente el '), DETALLE_REQUISITO)
}

async function requisitos(p: Pedido): Promise<Respuesta> {
  const lineas = await lineasDe(p)
  if ('tipo' in lineas) return lineas
  const documentos = await lista<Documento>(`v2/document/list?destinationCountry=${p.destino}&originCountry=${ORIGEN}&product=${lineas.codigo}&lang=EN`)
  // Los propios del producto van antes que los generales de cualquier importación.
  const ordenados = documentos.filter((d) => d.label).sort((a, b) => Number(b.type === 's') - Number(a.type === 's'))
  if (!ordenados.length) throw new CanarioError(`${QUIEN}: la lista de documentos para ${lineas.codigo} llegó sin ninguno`)
  const enlace = resultados(lineas.codigo, p.destino!)
  const escritas: Linea[] = []
  for (const d of ordenados.slice(p.desde, p.desde + p.cuantos)) {
    const texto = d.type === 's' ? await textoDeRequisito(d, { ...p, codigo: lineas.codigo }) : undefined
    escritas.push({ titulo: d.label!, datos: [['Tipo', d.type === 's' ? 'propio del producto' : 'general de importación'], ['Extracto', texto]], enlace })
  }
  const notas = ['Los generales aplican a cualquier importación; el extracto está recortado: lee el texto completo en el enlace.', ...lineas.avisos]
  return { tipo: 'hallado', estado: { tipo: 'cubierto' }, lineas: escritas, total: ordenados.length, notas }
}

async function sanciones(p: Pick<Pedido, 'desde' | 'cuantos'>): Promise<Respuesta> {
  const linea: Linea = {
    titulo: 'Reglamento (UE) n.º 952/2013, Código Aduanero de la Unión — artículo 42',
    datos: [['Texto', await articulo42()], ['Versión', `compilación del ${COMPILACION}, en español; puede haber reformas posteriores`]],
    enlace: URL_CAU,
  }
  const estado = { tipo: 'parcial', motivo: 'La cuantía y las infracciones las fija cada Estado miembro y aquí no se consultan sus leyes.', enlace: URL_CAU } as const
  return hallado(estado, [linea], p, ['No se calcula ninguna multa.'])
}

export const UE: PortalMercado = {
  descriptor: {
    clave: 'a2m',
    dominio: 'comercio',
    nombre: 'Comisión Europea — Access2Markets',
    portal: PORTAL,
    cobertura: 'Arancel para Colombia y terceros, IVA e impuestos especiales por Estado de destino, documentos y requisitos de importación y el artículo 42 del Código Aduanero de la Unión.',
    limitaciones: 'API interna sin contrato. Las sanciones nacionales, las reglas de origen y el antidumping no se consultan.',
    capacidades: ['ficha'],
  },
  mercado: 'ue',
  idioma: 'inglés (el Código Aduanero, en español)',
  arancel: (p) => porLineas(p, lineaArancel),
  impuestos: (p) => porLineas(p, lineaImpuestos),
  requisitos,
  sanciones,
}
