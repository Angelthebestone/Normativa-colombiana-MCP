/** Búsqueda y lectura en las colecciones parlamentarias de la Secretaría del Senado. */
import { primerAnio } from '../../nucleo/fecha.ts'
import { pedir } from '../../nucleo/http/index.ts'
import { esDeLaConsulta, identidadDeTitulo, normalizarNumero } from '../../nucleo/norma/identidad.ts'
import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../nucleo/parse/texto.ts'
import { BASE_SENADO, documento } from '../senado/index.ts'
import { refDe, type Busqueda, type FuenteNorma, type Lectura } from './tipos.ts'

const ARBOL = `${BASE_SENADO}/arbol`
const INDICES = [
  { url: `${ARBOL}/7835.html`, rama: 'Códigos y estatutos' },
  { url: `${ARBOL}/18204.html`, rama: 'Estatutos generales' },
  { url: `${ARBOL}/1001.html`, rama: 'Constitución Política' },
  { url: `${ARBOL}/1183.html`, rama: 'Leyes' },
] as const

const FIJAS: ReadonlyArray<{ archivo: string; tipo: string; numero: string; anio: string; titulo: string }> = [
  {
    archivo: 'ley_0005_1992',
    tipo: 'Ley',
    numero: '5',
    anio: '1992',
    titulo: 'Ley 5 de 1992 — Reglamento del Congreso (Senado y Cámara)',
  },
  {
    archivo: 'ley_1801_2016',
    tipo: 'Ley',
    numero: '1801',
    anio: '2016',
    titulo: 'Ley 1801 de 2016 — Código Nacional de Seguridad y Convivencia Ciudadana',
  },
  {
    archivo: 'constitucion_politica_1991',
    tipo: 'Constitución',
    numero: '1',
    anio: '1991',
    titulo: 'Constitución Política de Colombia de 1991',
  },
]

function hallazgoDe(archivo: string, titulo: string, tipoDef = 'Ley', descripcion?: string): Hallazgo {
  const limpio = colapsarEspacios(titulo)
  const id = identidadDeTitulo(limpio)
  const m = /\b(ley|decreto|codigo|estatuto|constitucion|acto legislativo)\s*(?:no\.?\s*)?(\d+)\s+de\s+(\d{4})/i.exec(
    sinTildes(limpio),
  )
  const anio = id?.anio || m?.[3] || primerAnio(archivo) || primerAnio(limpio)
  const numero = id?.numero ?? (m?.[2] ? normalizarNumero(m[2]) : '')
  const tipo = id?.tipo ?? (m?.[1] ? m[1] : tipoDef)
  const resumen = descripcion ? colapsarEspacios(descripcion).replace(/^[-–—\s]+/, '') : ''
  return {
    ref: { fuente: 'senado', archivo },
    titulo: limpio,
    resumen: resumen || 'Secretaría del Senado (HTML sin cifrar)',
    url: `${BASE_SENADO}/${archivo}.html`,
    emisor: 'Secretaría del Senado',
    ...(numero && anio ? { identidad: { tipo: tipo.toLowerCase(), numero, anio } } : {}),
  }
}

async function listarRama(url: string): Promise<Hallazgo[]> {
  const r = await pedir(url, 25_000)
  if (r.status !== 200) throw new Error(`El índice del Senado (${url}) respondió ${r.status}.`)
  const $ = cargar(r.cuerpo)
  const salida: Hallazgo[] = []
  $('a[href*="../"]').each((_, a) => {
    const href = $(a).attr('href')?.trim() ?? ''
    const m = /^\.\.\/([a-z0-9_]+)\.html$/i.exec(href)
    if (!m) return
    const titulo = colapsarEspacios($(a).text())
    if (!titulo) return
    const descripcion = colapsarEspacios(
      $(a).next('.arbol_doc').text() || $(a).parent().find('.arbol_doc').first().text(),
    )
    salida.push(hallazgoDe(m[1]!, titulo, 'Ley', descripcion))
  })
  return salida
}

function ramasPara(c: ConsultaNorma): ReadonlyArray<string> {
  const t = sinTildes(c.tipo ?? '').trim().toLowerCase()
  if (t.includes('constitucion')) return [`${ARBOL}/1001.html`]
  if (t.includes('estatuto')) return [`${ARBOL}/18204.html`, `${ARBOL}/7835.html`]
  if (t.includes('codigo')) return [`${ARBOL}/7835.html`]
  if (t.includes('ley')) return [`${ARBOL}/1183.html`, `${ARBOL}/7835.html`]
  return INDICES.map((i) => i.url)
}

async function buscar(c: ConsultaNorma, limite: number): Promise<Busqueda> {
  const listas = await Promise.all(ramasPara(c).map(listarRama))
  const crudos: Hallazgo[] = [
    ...FIJAS.map((f) => ({
      ref: { fuente: 'senado' as const, archivo: f.archivo },
      titulo: f.titulo,
      resumen: 'Secretaría del Senado (articulado en HTML sin cifrar)',
      url: `${BASE_SENADO}/${f.archivo}.html`,
      emisor: 'Secretaría del Senado',
      identidad: { tipo: f.tipo.toLowerCase(), numero: f.numero, anio: f.anio },
    })),
    ...listas.flat(),
  ]
  if (crudos.length <= FIJAS.length) {
    throw new CanarioError('el árbol normativo de la Secretaría del Senado ya no devuelve enlaces ../<norma>.html')
  }

  const unicos = [...new Map(crudos.map((h) => [h.url, h])).values()]
  const aguja = sinTildes((c.palabras ?? '').trim()).toLowerCase()
  const coincidencias = unicos
    .filter((h) => esDeLaConsulta(h, c))
    .filter((h) => !aguja || sinTildes(`${h.titulo} ${h.resumen ?? ''} ${h.url}`).toLowerCase().includes(aguja))

  return {
    hallazgos: coincidencias.slice(0, limite),
    cobertura:
      'Consulta la Constitución Política de 1991, el Reglamento del Congreso (Ley 5 de 1992), el Código Nacional ' +
      'de Seguridad y Convivencia (Ley 1801 de 2016), códigos, estatutos generales y leyes en SecretariadelSenado.',
    limitaciones:
      'Sirve únicamente HTML HTTP sin cifrar (sin TLS; no incluye leyes recientes ausentes del índice estático). ' +
      'No afirma vigencia propia; para lectura por artículo usa tipo+numero+anio o el nombre del código.',
  }
}

async function leer(archivo: string): Promise<Lectura> {
  const r = await documento(archivo)
  if (!r.ok) throw new Error(`No se pudo leer "${archivo}" en la Secretaría del Senado: ${r.detalle}`)
  return {
    titulo: `Norma ${archivo} — Secretaría del Senado`,
    url: r.url,
    ficha: r.actualizacion ? [`Última actualización: ${r.actualizacion}`] : [],
    texto:
      'Aviso: Secretaría del Senado sirve texto en HTTP sin cifrar.\n\n' + r.texto,
  }
}

export const SENADO: FuenteNorma = {
  clave: 'senado',
  nombre: 'Secretaría del Senado',
  buscar,
  leer: (ref) => leer(refDe(ref, 'senado').archivo),
}
