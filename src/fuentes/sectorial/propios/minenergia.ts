import type { PaginasSinTexto } from '../../../nucleo/pdf/ilegibles.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { tipoCompatible } from '../../../nucleo/norma/identidad.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { esActoDePersonal } from '../actos_personal.ts'
import { avisoEscaneo, textoDePdfSectorial } from '../documentos/pdf.ts'
import { exigirOrigen, regulador, type ActoSectorial, type OpcionesSectorial, type Origen, type ResultadoSectorial } from '../adaptador.ts'
import { recorteDe } from '../listado.ts'

const PORTAL = 'https://normativame.minenergia.gov.co'
const CONSULTA = `${PORTAL}/loader.php`
// Medido el 2026-12-04: `genPag` es 1-based y cada página trae 10 filas; el portal no declara el total.
const POR_PAGINA = 10
const PAGINAS_MAXIMAS = 10
const CABECERAS = ['Nombre estandar', 'Tipo de Norma', 'Vigencia', 'Resumen'] as const
const FECHA = /^\d{2}\/\d{2}\/\d{4}$/
const SIN_RESULTADOS = 'No se encontraron registros'
const NOMBRE = 'Sistema de Información Normativa del Ministerio de Minas y Energía'
const ORIGEN: Origen = { nombre: NOMBRE, dominioPermitido: new URL(PORTAL).origin }

// Ids del <select name="id_tiponorma"> de lFuncion=avanzado (medido el 2026-12-04).
const TIPOS: ReadonlyArray<{ readonly id: string; readonly nombre: string }> = [
  { id: '1', nombre: 'Resolución' },
  { id: '2', nombre: 'Decreto' },
  { id: '3', nombre: 'Circular' },
  { id: '4', nombre: 'Acuerdo' },
  { id: '5', nombre: 'Ley' },
  { id: '6', nombre: 'Concepto' },
  { id: '7', nombre: 'Sentencia Judicial' },
  { id: '8', nombre: 'Proyecto de Ley' },
  { id: '9', nombre: 'Acto Legislativo' },
  { id: '10', nombre: 'Convenio' },
  { id: '11', nombre: 'Certificación' },
  { id: '12', nombre: 'Política' },
]

const TIPOS_DOCUMENTO: ReadonlyArray<string> = TIPOS.map((t) => t.nombre)

const idDeTipo = (tipo: string): string => {
  const hallado = TIPOS.find((t) => tipoCompatible(tipo, t.nombre))
  if (!hallado) {
    throw new ArgumentoInvalidoError(
      `Minenergia no publica el tipo "${tipo}". Usa uno de: ${TIPOS_DOCUMENTO.join(', ')}.`,
    )
  }
  return hallado.id
}

const anioDe = (opciones: OpcionesSectorial): string => {
  const anio = opciones.anio?.trim() ?? ''
  if (anio && !/^\d{4}$/.test(anio)) {
    throw new ArgumentoInvalidoError(`Año inválido: "${opciones.anio}". Usa cuatro dígitos, p.ej. "2024".`)
  }
  return anio
}

// Con palabras, `avanzado` mezcla tipos (devuelve OR con el id_tiponorma); el tipo se filtra en local.
const usaAvanzado = (texto: string, tipo: string): boolean => Boolean(tipo) && !texto

type Consulta = { readonly texto: string; readonly tipo: string; readonly anio: string; readonly pagina: number }

function urlDe({ texto, tipo, anio, pagina }: Consulta): string {
  const p = new URLSearchParams({ lServicio: 'Normatividad', lTipo: 'User' })
  if (usaAvanzado(texto, tipo)) {
    p.set('lFuncion', 'avanzado')
    p.set('id_tiponorma', idDeTipo(tipo))
    if (anio) {
      p.set('vigencia_inicio', `01/01/${anio}`)
      p.set('vigencia_fin', `31/12/${anio}`)
    }
  } else {
    p.set('lFuncion', 'buscar')
    if (texto) p.set('nor_palabras', texto)
    if (anio) p.set('vigencia', anio)
  }
  if (pagina > 1) p.set('genPag', String(pagina))
  return `${CONSULTA}?${p}`
}

type Pagina = { readonly items: ActoSectorial[]; readonly hayMas: boolean }

function leerPagina(cuerpo: string, url: string): Pagina {
  const $ = cargar(cuerpo)
  const tabla = $('table#date_table')
  if (!tabla.length) {
    if (cuerpo.includes(SIN_RESULTADOS)) return { items: [], hayMas: false }
    throw new CanarioError(`la búsqueda de Minenergia (${url}) no trae la tabla #date_table ni «${SIN_RESULTADOS}»`)
  }
  const cabeceras = tabla
    .find('thead th')
    .map((_, th) => colapsarEspacios($(th).text()))
    .get()
  const cambiadas = CABECERAS.map((c, i) => (cabeceras[i] === c ? undefined : `${i}: «${cabeceras[i] ?? ''}» en vez de «${c}»`))
    .filter((x): x is string => x !== undefined)
  if (cambiadas.length) {
    throw new CanarioError(`la tabla de Minenergia cambió sus columnas (${cambiadas.join(', ')})`)
  }

  const filas = tabla.find('tbody tr')
  const items = filas
    .map((_, tr) => {
      const celdas = $(tr).find('td')
      const numero = colapsarEspacios(celdas.eq(0).text())
      const tipo = colapsarEspacios(celdas.eq(1).text())
      const fecha = colapsarEspacios(celdas.eq(2).text())
      const epigrafe = colapsarEspacios(celdas.eq(3).text())
      const href = celdas.eq(0).find('a[href]').first().attr('href') ?? ''
      if (!numero || !tipo || !href || !FECHA.test(fecha)) {
        throw new CanarioError(`una fila del listado de Minenergia (${url}) perdió su número, tipo, fecha o enlace`)
      }
      return { tipo, numero, anio: fecha.slice(-4), fecha, epigrafe, url: new URL(href, PORTAL).toString() }
    })
    .get()
  return { items, hayMas: filas.length === POR_PAGINA }
}

async function buscar(opciones: OpcionesSectorial): Promise<ResultadoSectorial> {
  const { limite } = recorteDe(opciones)
  const texto = opciones.texto?.trim() ?? ''
  const tipo = opciones.tipo?.trim() ?? ''
  const anio = anioDe(opciones)
  if (tipo) idDeTipo(tipo) // falla antes de la red si el tipo no existe

  const items: ActoSectorial[] = []
  let omitidos = 0
  let leidas = 0
  let hayMas = false
  let primeraUrl = ''
  for (let pagina = 1; pagina <= PAGINAS_MAXIMAS && items.length < limite; pagina++) {
    const url = urlDe({ texto, tipo, anio, pagina })
    if (pagina === 1) primeraUrl = url
    const r = await pedir(url, 60_000)
    if (r.status !== 200) throw new Error(`El portal de Minenergia respondió ${r.status} al pedir ${url}.`)
    const leida = leerPagina(r.cuerpo, url)
    leidas = pagina
    hayMas = leida.hayMas
    for (const acto of leida.items) {
      if (items.length >= limite) break
      if (esActoDePersonal(acto.epigrafe)) {
        omitidos++
        continue
      }
      if (texto && tipo && !tipoCompatible(tipo, acto.tipo)) continue
      items.push(acto)
    }
    if (!leida.hayMas) break
  }

  const notas = [
    !texto && !tipo && !anio ? `Sin palabras, tipo ni año se lista desde lo más reciente en el portal (${NOMBRE}).` : '',
    leidas > 1 ? `Se leyeron ${leidas} páginas de 10 filas; el portal no muestra el total de coincidencias.` : '',
    tipo && texto ? `El buscador por palabras no filtra por tipo sin mezclar tipos: se filtró "${tipo}" en local.` : '',
    omitidos > 0 ? `${omitidos} acto(s) de personal omitido(s).` : '',
    items.length >= limite && hayMas ? `El portal no publica el total; se muestran ${limite}.` : '',
  ].filter(Boolean)

  return {
    items,
    url: primeraUrl,
    ...(notas.length ? { nota: notas.join(' ') } : {}),
  }
}

export type Ficha = {
  readonly tema: string
  readonly subtema: string
  readonly entidad: string
  readonly vigencia: string
  readonly tipo: string
  readonly numero: string
  readonly estado: string
  readonly pdfUrl?: string
  readonly anexos: ReadonlyArray<{ readonly nombre: string; readonly url: string }>
}

const datoDe = ($: ReturnType<typeof cargar>, etiqueta: string): string => {
  let valor = ''
  $('div.form-group span strong').each((_, strong) => {
    if (valor) return
    const texto = colapsarEspacios($(strong).text()).replace(/:$/, '')
    if (texto === etiqueta) valor = colapsarEspacios($(strong).parent().next('span').text())
  })
  return valor
}

const pdfDe = ($: ReturnType<typeof cargar>): string | undefined => {
  const src = $('iframe[src]').first().attr('src') ?? ''
  // Medido el 2026-12-04: el src llega con el prefijo roto «public_html/».
  const ruta = src.replace(/^\/?public_html\//, '').trim()
  if (!ruta) return undefined
  const url = new URL(ruta, PORTAL).toString()
  return /\.pdf$/i.test(new URL(url).pathname) ? url : undefined
}

function fichaDe(cuerpo: string, url: string): Ficha {
  const $ = cargar(cuerpo)
  const estado = datoDe($, 'Estado')
  const tipo = datoDe($, 'Tipo')
  const numero = datoDe($, 'Nombre estandar')
  if (!estado || !tipo || !numero) {
    throw new CanarioError(`la ficha de Minenergia (${url}) ya no trae Estado, Tipo o Nombre estandar`)
  }
  const anexos = $('#tabla-anexos a[href]')
    .map((_, a) => ({ nombre: colapsarEspacios($(a).text()), url: new URL($(a).attr('href') ?? '', PORTAL).toString() }))
    .get()
  const pdfUrl = pdfDe($)
  return {
    tema: datoDe($, 'Tema'),
    subtema: datoDe($, 'Subtema'),
    entidad: datoDe($, 'Entidad'),
    vigencia: datoDe($, 'Vigencia'),
    tipo,
    numero,
    estado,
    ...(pdfUrl ? { pdfUrl } : {}),
    anexos,
  }
}

type LecturaMinenergia = {
  readonly ficha: Ficha
  readonly url: string
  readonly texto: string
  readonly sinTexto?: string
  readonly ilegibles?: PaginasSinTexto
  readonly urlPdf?: string
}

export async function leer(urlFicha: string): Promise<LecturaMinenergia> {
  const url = exigirOrigen(ORIGEN, urlFicha).toString()
  const r = await pedir(url, 60_000)
  if (r.status !== 200) throw new Error(`El portal de Minenergia respondió ${r.status} para ${url}.`)
  const ficha = fichaDe(r.cuerpo, url)
  if (!ficha.pdfUrl) {
    return {
      ficha,
      url,
      texto: '',
      sinTexto:
        'La ficha del portal no enlaza el PDF del acto (solo sus anexos, si los tiene). ' +
        `Ábrela en el navegador para leerlo: ${url}`,
    }
  }
  const pdf = await textoDePdfSectorial(ORIGEN, ficha.pdfUrl)
  if ('escaneo' in pdf) return { ficha, url, urlPdf: ficha.pdfUrl, texto: '', sinTexto: avisoEscaneo(ficha.pdfUrl) }
  return { ficha, url, urlPdf: ficha.pdfUrl, texto: pdf.texto, ilegibles: pdf.ilegibles }
}

export default regulador({
  id: 'minenergia',
  nombre: NOMBRE,
  sector: 'minas, energía, hidrocarburos y gas',
  portal: `${CONSULTA}?lServicio=Normatividad&lTipo=User&lFuncion=buscar`,
  tiposDocumento: [...TIPOS_DOCUMENTO],
  advertencia:
    'Cubre el Sistema de Información Normativa del Ministerio de Minas y Energía: los actos que el portal ' +
    'publica desde 1995 (resoluciones, decretos, circulares, leyes, acuerdos, conceptos y demás tipos de su ' +
    'formulario). El listado pagina de 10 en 10 y el portal no muestra el total de coincidencias. La columna ' +
    '«Vigencia» trae la fecha de vigencia del acto, no su estado: el «Estado» («Vigente», «Derogada»…) solo ' +
    'consta en la ficha y se traslada literal al leer la norma; esta fuente no deduce vigencia. Con palabras y ' +
    'tipo a la vez el buscador mezcla tipos (medido el 2026-12-04) y el tipo se filtra en local. Los actos de ' +
    'personal reconocibles (nombramientos, encargos, licencias) se omiten y la nota dice cuántos; los demás ' +
    'actos internos del Ministerio no se distinguen. El texto se lee del PDF ' +
    'enlazado en la ficha; si la ficha no lo enlaza o es un escaneo, se dice y se remite a la ficha. Los anexos ' +
    'no se descargan. No cubre los actos de la CREG, la ANH, la UPME ni la ANM, que tienen su fuente propia.',
  buscar,
})
