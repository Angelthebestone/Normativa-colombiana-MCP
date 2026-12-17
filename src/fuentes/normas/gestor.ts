import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { idTipo } from '../../nucleo/citas/index.ts'
import { citaNorma } from '../../nucleo/norma/cita_oficial.ts'
import { identidadDeTitulo, normalizarTipo } from '../../nucleo/norma/identidad.ts'
import { NoExisteError } from '../../nucleo/parse/errores.ts'
import { BASE_GESTOR, type Norma, type Resultado } from '../../nucleo/parse/gestor.ts'
import { avisoSinTexto, CARACTERES_MINIMOS_DE_TEXTO } from '../../nucleo/parse/pdf.ts'
import * as gestor from '../gestor/index.ts'
import { avisoEscaneo, textoDePdfSectorial } from '../sectorial/documentos/pdf.ts'
import { extraerTextoWord } from '../sectorial/documentos/word.ts'
import { refATexto } from '../../nucleo/norma/consulta.ts'
import { refDe, hallazgoDe, type Busqueda, type FuenteNorma, type Lectura, type NotaDeArticulo } from './tipos.ts'


// Con número no se filtra por «decreto»: «Decreto Ley» comparte numeración y perdería el Estatuto Tributario.
function tipoParaElPortal(c: ConsultaNorma): string | number | undefined {
  if (!c.tipo || (c.numero && normalizarTipo(c.tipo).startsWith('decreto'))) return undefined
  return idTipo(c.tipo) ?? c.tipo
}

function hallazgo(r: Resultado, emisor: string): Hallazgo {
  return hallazgoDe({ fuente: 'gestor', id: r.id }, { titulo: r.titulo, resumen: r.resumen, url: r.url, emisor })
}

async function buscar(c: ConsultaNorma): Promise<Busqueda> {
  const r = await gestor.buscar({
    palabras: c.palabras,
    tipo: tipoParaElPortal(c),
    numero: c.numero,
    anio: c.anio,
    // Con numero manda la numeración nacional: la Ley 909 pedida con institucion tiene que salir.
    institucion: c.numero ? undefined : c.institucion,
  })
  if (r.omitido) return { hallazgos: [], omitida: r.omitido }
  // El Gestor ya filtró por entidad; decírselo a `esDeLaInstitucion` evita que descarte, p. ej., sus resoluciones.
  return { hallazgos: r.items.map((x) => hallazgo(x, r.institucion ?? x.titulo)), ...(r.nota ? { nota: r.nota } : {}) }
}

function ficha(n: Norma): string[] {
  const fechas = Object.entries(n.fechas).map(([k, v]) => `${k}: ${v || '(vacío en el portal)'}`)
  const anio = identidadDeTitulo(n.titulo)?.anio
  const vigencia = Object.entries(n.fechas)
    .find(([k]) => /entrada\s+en\s+vigencia/i.test(k))?.[1]
    ?.match(/\b((?:19|20)\d{2})\b/)?.[1]
  const desajuste =
    anio && vigencia && anio !== vigencia
      ? [
          `OJO: el portal fecha la entrada en vigencia en ${vigencia} para una norma de ${anio}. Es su dato; ` +
            `no lo cites como fecha de expedición ni como prueba de que rige.`,
        ]
      : []
  return [...fechas, ...desajuste, `PDF: ${n.urlPdf}`]
}

// Se dice dónde está cada archivo y cómo leerlo; no se descargan hasta que se piden (cada uno es una petición más al portal).
function notasDeAnexos(n: Norma): { notas: NotaDeArticulo[]; ficha: string[] } {
  const notas: NotaDeArticulo[] = []
  const ficha: string[] = []
  for (const a of n.anexos) {
    const ref = refATexto({ fuente: 'gestor_anexo', id: n.id, ruta: a.ruta })
    const texto = `Anexo enlazado «${a.rotulo}»: léelo con norma y ref="${ref}" (${BASE_GESTOR}/${a.ruta})`
    if (a.articulo) notas.push({ articulo: a.articulo, nota: texto })
    else ficha.push(texto)
  }
  return { notas, ficha }
}

async function leer(id: string): Promise<Lectura> {
  let n: Norma
  try {
    n = await gestor.obtenerNorma(id)
  } catch (e) {
    if (!(e instanceof NoExisteError)) throw e
    throw new Error(`El Gestor Normativo no tiene una norma con id ${id}. Vuelve a buscarla con norma.`)
  }
  const cita = citaNorma({ titulo: n.titulo, fechas: n.fechas })
  const anexos = notasDeAnexos(n)
  const base = {
    titulo: n.titulo,
    url: n.url,
    urlPdf: n.urlPdf,
    ficha: [...ficha(n), ...anexos.ficha],
    ...(anexos.notas.length ? { notas: anexos.notas } : {}),
    ...(cita ? { cita } : {}),
  }
  if (n.texto.length >= CARACTERES_MINIMOS_DE_TEXTO) return { ...base, texto: n.texto }
  const sinTexto = avisoSinTexto(n.texto.length, n.urlPdf, await gestor.pdfEscaneado(n.id))
  return { ...base, texto: '', sinTexto }
}

const ORIGEN_DEL_GESTOR = { nombre: 'Gestor Normativo de Función Pública', dominioPermitido: BASE_GESTOR } as const

// Un anexo es un PDF o un Word que el portal sirve junto a la norma; si es un escaneo se dice y no se inventa su contenido.
async function leerAnexo(id: string, ruta: string): Promise<Lectura> {
  const url = `${BASE_GESTOR}/${ruta}`
  const titulo = `Anexo ${decodeURIComponent(ruta.slice('documentos/'.length))} de la norma gestor:${id}`
  const base = { titulo, url, ficha: [`Anexo enlazado por el Gestor Normativo en ${BASE_GESTOR}/norma.php?i=${id}`] }
  if (/\.pdf$/i.test(ruta)) {
    const r = await textoDePdfSectorial(ORIGEN_DEL_GESTOR, url)
    if ('escaneo' in r) return { ...base, texto: '', sinTexto: avisoEscaneo(url), urlPdf: url }
    return { ...base, texto: r.texto, ilegibles: r.ilegibles, urlPdf: url }
  }
  const w = await extraerTextoWord(ORIGEN_DEL_GESTOR, url)
  if ('sinTexto' in w) return { ...base, texto: '', sinTexto: avisoSinTexto(0, url) }
  return { ...base, texto: w.texto }
}

export const GESTOR: FuenteNorma = {
  clave: 'gestor',
  nombre: 'Gestor Normativo de Función Pública',
  buscar,
  leer: (ref) => (ref.fuente === 'gestor_anexo' ? leerAnexo(ref.id, ref.ruta) : leer(refDe(ref, 'gestor').id)),
}
