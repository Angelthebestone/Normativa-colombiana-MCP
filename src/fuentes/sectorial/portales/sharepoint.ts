import { exigirOrigen, type Origen, pedirOk } from '../../../nucleo/http/index.ts'
import { normalizarNumero, tipoCompatible } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { primerAnio } from '../../../nucleo/fecha.ts'
import { regulador, type ActoSectorial, type Adaptador, type Metadatos, acto, identificar, porAnio, porTexto, segunTipo } from '../adaptador.ts'

type Fila = Readonly<Record<string, string | number | boolean | null | undefined>> & { readonly File?: { readonly Name?: string; readonly ServerRelativeUrl?: string } }

type ListaOData = Metadatos & {
  readonly api: string
  readonly lista: string
  readonly campos: string
  readonly registros: string
  filtro(o: { anio?: string; tipo?: string }): ReadonlyArray<string | undefined>
  acto(f: Fila, ruta: string): Omit<Partial<ActoSectorial>, 'url'> & { readonly epigrafe: string } | null
}

const TOPE = 300
// Con anio y palabras se recorre el año entero, hasta este número de páginas de TOPE filas.
const PAGINAS_POR_ANIO = 5
const texto = (v: Fila[string]): string => colapsarEspacios(typeof v === 'string' ? v : '')

type PaginaOData = { readonly d?: { readonly results?: Fila[]; readonly __next?: string } }

type Recorrido = { readonly origen: Origen; readonly api: string; readonly paginas: number }

/** Las filas de la consulta y, si `paginas` lo permite, las que siguen; `quedan` si el portal tiene más. */
async function filasDe(url: string, { origen, api, paginas }: Recorrido): Promise<{ filas: Fila[]; quedan: boolean }> {
  const filas: Fila[] = []
  let siguiente: string | undefined = url
  for (let p = 0; siguiente && p < paginas; p++) {
    const { cuerpo }: { cuerpo: string } = await pedirOk(`El portal de ${origen.nombre}`, exigirOrigen(origen, siguiente), { accept: 'application/json;odata=verbose' })
    const d: PaginaOData['d'] = jsonDe<PaginaOData>(cuerpo, api).d
    if (!Array.isArray(d?.results)) throw new CanarioError(`${api} no trae el campo d.results`)
    filas.push(...d.results)
    siguiente = d.__next
  }
  return { filas, quedan: siguiente !== undefined }
}

/** Una biblioteca SharePoint por OData: filtra año y tipo en el servidor y las palabras en local. */
const biblioteca = (f: ListaOData): Adaptador =>
  regulador({
    ...f,
    async buscar(o) {
      const params = new URLSearchParams({
        $top: String(o.texto ? TOPE : Math.min(Math.max(o.limite * 5, 50), TOPE)),
        $select: f.campos,
        $expand: 'File',
        $orderby: 'Id desc',
      })
      const filtro = f.filtro(o).filter(Boolean).join(' and ')
      if (filtro) params.set('$filter', filtro)
      const base = new URL(f.portal).origin
      const recorrer = o.anio && o.texto ? PAGINAS_POR_ANIO : 1
      const origen = { nombre: f.nombre, dominios: [base] }
      const { filas, quedan } = await filasDe(`${base}/_api/web/lists/GetByTitle(%27${f.lista}%27)/items?${params}`, { origen, api: f.api, paginas: recorrer })
      const actos = filas.flatMap((fila) => {
        const ruta = fila.File?.ServerRelativeUrl?.trim()
        const datos = ruta ? f.acto(fila, ruta) : null
        return ruta && datos ? [acto({ ...datos, url: new URL(encodeURI(ruta), base).toString() })] : []
      })
      if (filas.length && !filas.some((f) => f.File?.ServerRelativeUrl)) throw new CanarioError(`${f.api} devolvió filas sin File.ServerRelativeUrl legible`)
      const items = porAnio(porTexto(actos, o.texto), o.anio)
      const parcial = quedan && recorrer > 1 ? `Se revisaron ${filas.length} actos de ${o.anio} y el portal tiene más: que uno no aparezca no prueba que no esté.` : undefined
      return { items: items.slice(0, o.limite), total: items.length, nota: o.anio ? parcial : `Sin año se consultaron los ${filas.length} ${f.registros}.` }
    },
  })

const MARCA = new Map<unknown, string>([[true, ' [Marca del portal: Vigente]'], [false, ' [Marca del portal: No vigente]']])

export const jep = biblioteca({
  id: 'jep',
  nombre: 'Jurisdicción Especial para la Paz (JEP)',
  cobertura: 'Consulta los acuerdos del Órgano de Gobierno de la JEP publicados en su biblioteca oficial SharePoint en PDF, trasladando la marca «Vigente / No vigente» declarada por el portal.',
  limitaciones: 'No consulta la relatoría jurisprudencial (SPA relatoria.jep.gov.co) ni el Normograma externo; sin año ni palabras consulta los 50 acuerdos más recientes; con palabras revisa hasta los 300 más recientes y varios PDF son escaneados (se entregan como imágenes).',
  portal: 'https://www.jep.gov.co/',
  api: 'la API SharePoint de la JEP',
  lista: 'Organo%20de%20Gobierno',
  registros: 'registros más recientes',
  campos: 'Id,Title,Resumen,A_x00f1_o,No,Fecha_x0020_de_x0020_expedici_x00f3_n,Vigente,File/ServerRelativeUrl',
  filtro: ({ anio }) => [anio && `A_x00f1_o eq ${Number(anio)}`],
  acto(f, ruta) {
    const titulo = texto(f['Title'])
    const epigrafe = [titulo, texto(f['Resumen'])].filter(Boolean).join(' — ')
    if (!/\.pdf$/i.test(ruta) || !epigrafe) return null
    return {
      tipo: 'Acuerdo',
      numero: normalizarNumero(texto(f['No']) || (/\b(?:No\.?\s*)(\d+(?:-\d+)?)\b/i.exec(titulo)?.[1] ?? '')),
      anio: String(f['A_x00f1_o'] || primerAnio(titulo)),
      fecha: texto(f['Fecha_x0020_de_x0020_expedici_x00f3_n']).slice(0, 10),
      epigrafe: `${epigrafe}${MARCA.get(f['Vigente']) ?? ''}`,
    }
  },
})

const TIPOS_MINSALUD = ['Proyecto Resolución', 'Proyecto Decreto', 'Proyecto Circular', 'Boletines Jurídicos', 'Resolución', 'Decreto', 'Circular', 'Acuerdo', 'Concepto', 'Ley']

const bibliotecaMinsalud = biblioteca({
  id: 'minsalud',
  nombre: 'Ministerio de Salud y Protección Social',
  cobertura: 'Consulta la biblioteca pública Normatividad_Nuevo del Ministerio de Salud y Protección Social (resoluciones, decretos, circulares, acuerdos, conceptos y boletines jurídicos en PDF).',
  limitaciones: 'Sin año ni palabras consulta solo los 50 actos más recientes; con palabras revisa hasta 300 actos recientes y filtra el texto en local (OData no permite buscar texto libre en servidor); con año y palabras recorre el año, hasta 1.500 actos, y avisa si no alcanza. Algunos PDF son escaneados y se entregan como imágenes; no publica estado de vigencia.',
  portal: 'https://www.minsalud.gov.co/Normativa/Paginas/actos-administrativos.aspx',
  api: 'la API de Normatividad_Nuevo de MinSalud',
  lista: 'Normatividad_Nuevo',
  registros: 'actos más recientes',
  campos: 'Id,Title,Tipo_x0020_de_x0020_Norma,A_x00f1_o,Descripci_x00f3_n,Publicaci_x00f3_n,File/ServerRelativeUrl',
  filtro({ anio, tipo }) {
    const valor = tipo && TIPOS_MINSALUD.find((t) => tipoCompatible(tipo, t))
    return [anio && `A_x00f1_o eq '${anio}'`, valor && `Tipo_x0020_de_x0020_Norma eq '${valor}'`]
  },
  acto(f) {
    const titulo = texto(f['Title'])
    const id = identificar(titulo, 'resoluci[oó]n|decreto|circular(?:\\s+externa)?|acuerdo|concepto|ley')
    return {
      tipo: texto(f['Tipo_x0020_de_x0020_Norma']) || id.tipo,
      numero: id.numero,
      anio: texto(f['A_x00f1_o']) || id.anio,
      fecha: texto(f['Publicaci_x00f3_n']).slice(0, 10),
      epigrafe: [titulo, texto(f['Descripci_x00f3_n'])].filter(Boolean).join(' — '),
    }
  },
})
export const minsalud = bibliotecaMinsalud

const conPrefijo = (nombre: string): string => `(substringof('${nombre.toUpperCase()}',FileRef) or substringof('${nombre}',FileRef))`
const ACTOS_PGN: ReadonlyArray<readonly [string, string]> = [['directiva', 'Directiva'], ['circular', 'Circular'], ['resolucion', 'Resolucion']]

export const procuraduria = biblioteca({
  id: 'procuraduria',
  nombre: 'Procuraduría General de la Nación',
  cobertura: 'Consulta las directivas, circulares y resoluciones publicadas en el repositorio oficial Documents de la Procuraduría General de la Nación vía SharePoint OData.',
  limitaciones: 'El portal de Relatoría de la PGN exige Google reCAPTCHA; este adaptador cubre los actos publicados en la biblioteca SharePoint (los 50 más recientes sin palabras; hasta 300 registros recientes con palabras) y los PDF suelen ser escaneados (se devuelven como imágenes). No afirma estado de vigencia.',
  portal: 'https://www.procuraduria.gov.co/',
  api: 'la API SharePoint de la Procuraduría',
  lista: 'Documents',
  registros: 'registros más recientes de Documents',
  campos: 'Id,Created,File/Name,File/ServerRelativeUrl',
  filtro: ({ anio, tipo }) => [
    segunTipo(tipo, ACTOS_PGN.map(([clave, nombre]) => [clave, conPrefijo(nombre)]), `(${ACTOS_PGN.map(([, nombre]) => conPrefijo(nombre)).join(' or ')})`),
    anio && `substringof('${anio}',FileRef)`,
  ],
  acto(f) {
    const nombre = f.File?.Name?.trim() ?? ''
    if (!/^(directiva|circular|resoluci[oó]n).*\.pdf$/i.test(nombre)) return null
    const epigrafe = colapsarEspacios(nombre.replace(/\.pdf$/i, '').replace(/_/g, ' '))
    const creado = texto(f['Created'])
    const { crudo, tipo, numero, anio } = identificar(epigrafe.replace(/^(\p{L}+) PGN\b/iu, '$1'), 'directiva|circular|resoluci[oó]n')
    return { tipo: segunTipo(crudo, [['directiva', 'Directiva'], ['circular', 'Circular'], ['resolucion', 'Resolución']], tipo ?? ''), numero, anio: anio || creado.slice(0, 4), fecha: creado.slice(0, 10), epigrafe }
  },
})
