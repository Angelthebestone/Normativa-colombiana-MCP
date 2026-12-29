import { leerPdf } from '../../../nucleo/documento/lectura.ts'
import { exigirOrigen, formulario, pedirOk } from '../../../nucleo/http/index.ts'
import { fechaEscrita } from '../../../nucleo/fecha.ts'
import { identidadDeTitulo } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { Nodo } from '../../../nucleo/html/index.ts'
import { regulador, type ActoSectorial, acto, limpio, tipoAdmitido } from '../adaptador.ts'

const SIDN = 'https://sidn.ramajudicial.gov.co'
const BUSQUEDA = `${SIDN}/Legislacion/BusquedaExtendidaFuenteNormativa`
const DE_RESERVA = 10
const VACIO = 'No se encontraron registros para la consulta'

// Los ids de «Tipo norma» del formulario del SIDN (medido el 2026-12-25).
const TIPOS_SIDN: ReadonlyArray<readonly [string, string]> = [
  ['acto legislativo', '3'], ['acuerdo', '15'], ['circular externa', '12'], ['circular', '11'], ['constitucion', '1'],
  ['decreto ley', '25'], ['decreto', '7'], ['ley', '14'], ['resolucion', '4'],
]
const ROTULOS = /(Expedido en:|Título:|Publicado en:|Fecha Publicación:|Entidad Generadora:|Observaciones:)/
const SECCIONES = ['Antecedentes Legislativos', 'Desarrollo Normativo']

type Consulta = { readonly tipo?: string; readonly numero?: string; readonly anio?: string; readonly texto?: string; readonly limite: number }
type Registro = { readonly acto: ActoSectorial; readonly ficha: ReadonlyArray<string> }

function camposDe(item: Nodo): Readonly<Record<string, string>> {
  const [, ...trozos] = colapsarEspacios(item.find('.textoMaterial').first().text()).split(ROTULOS)
  return Object.fromEntries(trozos.flatMap((t, i) => (i % 2 === 0 ? [[t.slice(0, -1), (trozos[i + 1] ?? '').trim()]] : [])))
}

/** Las líneas de «Antecedentes Legislativos» y «Desarrollo Normativo», con el PDF de la gaceta cuando el SIDN lo enlaza. */
function seccionesDe(item: Nodo): string[] {
  const bloques = item.find('.textoMaterial').mapa((b) => b)
  return bloques.flatMap((bloque, i) => {
    const titulo = SECCIONES.find((s) => limpio(bloque) === s)
    const cuerpo = titulo ? bloques[i + 1] : undefined
    if (!cuerpo) return []
    const enlaces = new Map(cuerpo.find('a').mapa((a) => [limpio(a), new URL(a.attr('href') ?? '', SIDN).toString()]))
    const lineas = cuerpo.find('span').mapa((s) => limpio(s) || undefined).map((l) => `- ${l}${enlaces.has(l) ? ` ${enlaces.get(l)}` : ''}`)
    return lineas.length ? [`${titulo} (según el SIDN):`, ...lineas] : []
  })
}

function registroDe(item: Nodo): Registro | null {
  const titulo = limpio(item.find('h6 b').first())
  const href = item.find('.img-busquedaMaterial a').first().attr('href')?.trim()
  if (!titulo || !href) return null
  const campos = camposDe(item)
  const id = identidadDeTitulo(titulo)
  const publicado = campos['Publicado en'] ?? ''
  const fecha = fechaEscrita(campos['Expedido en'] ?? '')
  const epigrafe = [campos['Título'], publicado && `Publicado en ${publicado}`].filter(Boolean).join(' — ') || titulo
  const url = new URL(href, SIDN).toString()
  return {
    acto: acto({ tipo: id?.tipo, numero: id?.numero, anio: id?.anio, fecha, epigrafe, url, titulo }),
    ficha: [
      ...Object.entries(campos).flatMap(([k, v]) => (v ? [`${k}: ${v}`] : [])),
      ...seccionesDe(item),
    ],
  }
}

async function consultar({ tipo, numero, anio, texto, limite }: Consulta): Promise<{ total: number; registros: Registro[]; sinPdf: number }> {
  const envio = formulario({
    TipoNorma_Id: tipoAdmitido('El SIDN', tipo, TIPOS_SIDN),
    NumeroNorma: numero ?? '',
    Anno: anio ?? '',
    Titulo: texto && texto !== numero ? texto : '',
    NumeroResultados: String(limite),
    ...(texto || numero ? {} : { OrderBy: 'FechaExpedicion', OrderType: 'Descendente' }),
  })
  const { cuerpo: html } = await pedirOk('El SIDN de la Rama Judicial', BUSQUEDA, envio)
  const items = cargar(html).find('div.busquedaMaterial')
  const total = Number(/Registros Totales (\d+)/.exec(html)?.[1] ?? Number.NaN)
  if (!items.length) {
    if (html.includes(VACIO) || total === 0) return { total: 0, registros: [], sinPdf: 0 }
    throw new CanarioError('el SIDN ya no trae ni resultados ni el aviso de vacío')
  }
  const registros = items.mapa(registroDe)
  if (!registros.length || Number.isNaN(total)) throw new CanarioError('las fichas del SIDN ya no traen título, PDF y total de registros')
  return { total, registros, sinPdf: items.length - registros.length }
}

export const sidn = regulador({
  id: 'sidn',
  nombre: 'SIDN de la Rama Judicial',
  cobertura: 'Consulta el Sistema de Información Doctrinario y Normativo de la Biblioteca de la Rama Judicial: ficha de leyes, decretos y otros actos con su Diario Oficial, antecedentes legislativos (gacetas del Congreso), desarrollo normativo y el PDF del texto.',
  limitaciones: 'Es un catálogo bibliográfico: no publica estado de vigencia y su desarrollo normativo no es un listado completo de modificaciones. El PDF es la página del Diario Oficial y puede traer el final de otra norma: comprueba que el artículo citado sea de esta. Los antecedentes y el desarrollo salen al leer con cabecera:true. Solo se listan las fichas con PDF.',
  portal: `${SIDN}/Legislacion/BusquedaNormatividades`,
  sola: true,
  async buscar(o) {
    // Se piden de más porque las fichas sin PDF no se listan.
    const { total, registros, sinPdf } = await consultar({ ...o, limite: o.limite + DE_RESERVA })
    return { items: registros.slice(0, o.limite).map((r) => r.acto), total, nota: sinPdf ? `${sinPdf} ficha(s) sin PDF no se listan.` : undefined }
  },
  async leer(pedida) {
    const url = exigirOrigen(sidn, pedida)
    const nombre = decodeURIComponent(new URL(url).pathname.split('/').at(-1) ?? '').replace(/\.pdf$/i, '')
    const lectura = await leerPdf(sidn, { titulo: nombre, url })
    // El OCR del Diario Oficial deja el membrete en la primera línea (Ley 23 de 1981, medido el 2026-12-29).
    const texto = lectura.texto.replace(/^[^\n]*D\s*M?\s*A\s*R\s*I\s*O\s+O\s*F\s*I\s*C\s*I\s*A\s*L[^\n]*\n?/i, '')
    const id = identidadDeTitulo(nombre)
    if (!id) return { ...lectura, texto }
    const { registros } = await consultar({ tipo: id.tipo, numero: id.numero, anio: id.anio, limite: 20 })
    const ficha = registros.find((r) => r.acto.url === url)
    return ficha ? { ...lectura, texto, titulo: ficha.acto.titulo ?? nombre, ficha: ficha.ficha } : { ...lectura, texto }
  },
})
