import { NOMBRE_FUENTE } from '../../nucleo/respuesta/alcance.ts'
import type { ConsultaNorma, Hallazgo, Identidad } from '../../nucleo/norma/consulta.ts'
import {
  esDelAnio,
  filtrarPorTipo,
  identidadDeTitulo,
  normalizarNumero,
  normalizarTipo,
  presentarTipo,
} from '../../nucleo/norma/identidad.ts'
import { primerAnio } from '../../nucleo/fecha.ts'
import { LecturaBloqueadaError } from '../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import type { PaginasSinTexto } from '../../nucleo/pdf/ilegibles.ts'
import { avisoSinTexto, CARACTERES_MINIMOS_DE_TEXTO } from '../../nucleo/parse/pdf.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http/index.ts'
import * as anh from '../sectorial/propios/anh.ts'
import type { SeccionAnla } from '../sectorial/propios/anla.ts'
import * as anla from '../sectorial/propios/anla.ts'
import * as upme from '../sectorial/propios/upme.ts'
import { exigirOrigen, type Adaptador, type Origen } from '../sectorial/adaptador.ts'
import { esActoDePersonal } from '../sectorial/actos_personal.ts'
import { leerDocumentoAvance } from '../sectorial/documentos/avance.ts'
import { avisoEscaneo, textoDePdfSectorial } from '../sectorial/documentos/pdf.ts'
import { extraerTextoWord } from '../sectorial/documentos/word.ts'
import { refDe, type Busqueda, type FuenteNorma, type Lectura, type NotaDeArticulo } from './tipos.ts'

const CUANTOS_CON_NUMERO = 50

type Acto = {
  readonly tipo: string
  readonly numero: string
  readonly anio: string
  readonly epigrafe: string
  readonly url: string
  readonly titulo?: string
}

function identidad(a: Acto): Identidad | undefined {
  if (!a.numero || !a.anio) return undefined
  return { tipo: normalizarTipo(a.tipo), numero: normalizarNumero(a.numero), anio: a.anio }
}

function hallazgos(entidad: string, nombre: string, actos: ReadonlyArray<Acto>): Hallazgo[] {
  return actos
    .filter((a) => a.url)
    .map((a) => {
      const i = identidad(a)
      const rotulo = a.titulo ?? [presentarTipo(a.tipo), a.numero, a.anio ? `de ${a.anio}` : ''].filter(Boolean).join(' ')
      return {
        ref: { fuente: 'sectorial', entidad, url: a.url },
        titulo: `${rotulo} — ${nombre}`,
        resumen: a.epigrafe,
        url: a.url,
        emisor: nombre,
        ...(i ? { identidad: i } : {}),
      }
    })
}

type TextoDelEnlace = {
  texto: string
  sinTexto?: string
  ilegibles?: PaginasSinTexto
  urlPdf?: string
  ficha?: ReadonlyArray<string>
  notas?: ReadonlyArray<NotaDeArticulo>
}

async function textoDelEnlace(origen: Origen, url: string): Promise<TextoDelEnlace> {
  exigirOrigen(origen, url)
  const ruta = url.split(/[?#]/)[0]!.toLowerCase()
  if (/\.pdf(?:$|\/)/i.test(ruta)) {
    const r = await textoDePdfSectorial(origen, url)
    return 'escaneo' in r
      ? { texto: '', sinTexto: avisoEscaneo(url), urlPdf: url }
      : { texto: r.texto, ilegibles: r.ilegibles, urlPdf: url }
  }
  if (/\.(docx?|zip)$/.test(ruta)) {
    const r = await extraerTextoWord(origen, url)
    return 'sinTexto' in r
      ? { texto: '', sinTexto: `${avisoSinTexto(0, url)} (los .doc binarios de Office no se pueden leer aquí).` }
      : { texto: r.texto }
  }
  const r = await pedir(url, 90_000)
  if (r.status !== 200) throw new Error(`El enlace respondió ${r.status}: no se pudo leer ${url}.`)
  const avance = await leerDocumentoAvance(url, r.cuerpo)
  const texto = avance ? avance.texto : textoDe(cargar(r.cuerpo), 'body')
  if (avance && texto.length >= CARACTERES_MINIMOS_DE_TEXTO) return { texto, ficha: avance.ficha, notas: avance.notas }
  return texto.length < CARACTERES_MINIMOS_DE_TEXTO ? { texto: '', sinTexto: avisoSinTexto(texto.length, url) } : { texto }
}

async function leerActo(nombre: string, origenes: ReadonlyArray<string>, url: string): Promise<Lectura> {
  const permitido = origenes.find((o) => url.startsWith(`${o}/`)) ?? origenes[0]!
  const cuerpo = await textoDelEnlace({ nombre, dominioPermitido: permitido }, url)
  return { titulo: `Acto de ${nombre}`, url, ficha: [], ...cuerpo }
}

type Definicion = {
  readonly clave: string
  readonly entidad: string
  readonly nombre: string
  readonly origenes: ReadonlyArray<string>
  buscar(c: ConsultaNorma, limite: number): Promise<{ actos: ReadonlyArray<Acto>; nota?: string }>
  readonly cobertura: string
  readonly limitaciones?: string
}

function fuente(d: Definicion): FuenteNorma {
  return {
    clave: d.clave,
    nombre: d.nombre,
    async buscar(c, limite): Promise<Busqueda> {
      const r = await d.buscar(c, c.numero ? CUANTOS_CON_NUMERO : limite)
      return {
        hallazgos: hallazgos(d.entidad, d.nombre, r.actos),
        cobertura: d.cobertura,
        ...(d.limitaciones ? { limitaciones: d.limitaciones } : {}),
        ...(r.nota ? { nota: r.nota } : {}),
      }
    },
    leer: (ref) => leerActo(d.nombre, d.origenes, refDe(ref, 'sectorial').url),
  }
}

export const UPME = fuente({
  clave: 'upme',
  entidad: 'upme',
  nombre: 'UPME',
  origenes: ['https://docs.upme.gov.co', 'https://www.upme.gov.co'],
  cobertura: 'La UPME publica circulares y resoluciones como PDF, sin estado de vigencia.',
  async buscar(c, limite) {
    // El portal no filtra por tipo y pagina: con tipo hay que pedir su tope y recortar aquí.
    const r = await upme.buscar({ texto: c.palabras ?? c.numero, limite: c.tipo ? upme.TOPE : limite })
    // Nombramientos y encargos van mezclados con la regulación.
    const actos = filtrarPorTipo(
      r.items.filter((d) => !esActoDePersonal(d.epigrafe)),
      c.tipo,
    )
    return { actos: actos.slice(0, limite) }
  },
})

export const ANH = fuente({
  clave: 'anh',
  entidad: 'anh',
  nombre: 'Agencia Nacional de Hidrocarburos',
  origenes: ['https://www.anh.gov.co'],
  cobertura: 'La ANH publica su normativa como PDF, sin estado de vigencia.',
  async buscar(c) {
    const tipo = anh.tipoDe(c.tipo)
    const r = await anh.buscar({ texto: c.palabras, numero: c.numero, ...(tipo ? { tipo } : {}) })
    // Dos de cada tres filas de la ANH son actos de personal (categoría «Administrativo»).
    const actos = r.items.filter((d) => !anh.ES_ADMINISTRATIVO(d.categoria)).map((d) => ({
      tipo: d.tipo,
      numero: d.numero,
      anio: primerAnio(d.fecha),
      epigrafe: d.epigrafe,
      url: d.urlPdf || d.urlFicha,
    }))
    return { actos: filtrarPorTipo(actos, c.tipo) }
  },
})

function actoDeEureka(e: anla.EntradaAnla) {
  const i = identidadDeTitulo(e.cita)
  const aviso = e.desmentida ? `El título dice «${e.cita}» y su resumen «${e.desmentida}». ` : ''
  return { tipo: i?.tipo ?? '', numero: i?.numero ?? '', anio: i?.anio ?? '', titulo: e.titulo, epigrafe: `${aviso}${e.resumen}`, url: e.url }
}

const NOTA_DEL_RECORRIDO: Readonly<Record<anla.FinDelRecorrido, (leidas: number) => string>> = {
  completo: (n) => `se leyeron las ${n} páginas del listado de leyes.`,
  limite: (n) => `se leyeron ${n} página(s) del listado de leyes; hay más: sube limite o afina las palabras.`,
  paginas: (n) => `consulta parcial: se leyeron ${n} páginas, el tope del recorrido; afina las palabras.`,
  plazo: (n) => `consulta parcial: el portal tardó y se agotó el plazo tras ${n} página(s); repite la consulta o afina las palabras.`,
}

export const ANLA = fuente({
  clave: 'anla',
  entidad: 'anla',
  nombre: 'ANLA (Eureka)',
  origenes: ['https://www.anla.gov.co'],
  cobertura: 'Eureka solo agrupa la normativa de licenciamiento ambiental; se recorre su listado de leyes página a página.',
  async buscar(c, limite) {
    const texto = c.palabras ?? c.numero ?? ''
    // Tipo y año se filtran mientras se recorre: filtrados después del corte por `limite`, se perdían los de páginas siguientes (Capy, PR #32).
    const acepta = (e: anla.EntradaAnla): boolean => filtrarPorTipo([actoDeEureka(e)], c.tipo).length > 0 && esDelAnio(identidadDeTitulo(e.cita), c)
    const r = texto || c.tipo || c.anio ? await anla.buscarEnLeyes({ texto, limite, acepta }) : { items: (await anla.listar('leyes')).items, leidas: 1, fin: 'limite' as const }
    return { actos: r.items.map(actoDeEureka), nota: NOTA_DEL_RECORRIDO[r.fin](r.leidas) }
  },
})

// Eureka agrupa la normativa de licenciamiento por tema; `leyes` es su cajón general y la única clasificación temática.
export type { SeccionAnla }

export const TEMAS_ANLA: ReadonlyArray<SeccionAnla> = Object.keys(anla.SECCIONES) as SeccionAnla[]

export const temaAnlaDe = (tema: string): SeccionAnla | undefined => {
  const clave = sinTildes(tema).toLowerCase().trim().replace(/[\s_]+/g, '-')
  return TEMAS_ANLA.find((x) => x === clave)
}

export type EntradaEureka = {
  readonly titulo: string
  readonly cita: string
  readonly desmentida: string
  readonly resumen: string
  readonly url: string
}

type PaginaEureka = {
  readonly entradas: ReadonlyArray<EntradaEureka>
  readonly desde: number
  readonly siguiente: number | null
}

/** Una página de una sección de Eureka. El salto lo da el portal: no se calcula. */
export async function paginaEureka(clave: SeccionAnla, desde: number): Promise<PaginaEureka> {
  const r = await anla.listar(clave, desde)
  return { entradas: r.items, desde: r.desde, siguiente: r.siguiente }
}

export const deSectorial = (a: Adaptador): FuenteNorma => {
  const f = fuente({
    clave: a.id in NOMBRE_FUENTE ? a.id : 'sectorial',
    entidad: a.id,
    nombre: a.nombre,
    origenes: a.dominiosDocumento,
    cobertura: a.cobertura ?? a.advertencia,
    ...(a.limitaciones ? { limitaciones: a.limitaciones } : {}),
    async buscar(c, limite) {
      const r = await a.buscar({ texto: c.numero ?? c.palabras, anio: c.anio, tipo: c.tipo, limite, pagina: 1 })
      const actos = filtrarPorTipo(r.items, c.tipo)
      const recorte =
        r.total !== undefined &&
        r.total > r.items.length &&
        actos.length === r.items.length &&
        !r.nota?.includes('se muestran')
          ? `Coinciden ${r.total}; se muestran ${r.items.length}. Sube limite para ver más.`
          : undefined
      const nota = [r.nota, recorte].filter(Boolean).join(' ') || undefined
      return { actos, ...(nota ? { nota } : {}) }
    },
  })
  if (a.lectura.modo === 'enlace') return f
  const { razon, sugerencia } = a.lectura
  return {
    ...f,
    leer: async (ref) => {
      throw new LecturaBloqueadaError(
        `${a.nombre} bloquea la lectura automática de sus documentos: ${razon} ` +
          `Abre el enlace oficial en el navegador: ${refDe(ref, 'sectorial').url}. ${sugerencia}`,
      )
    },
  }
}
