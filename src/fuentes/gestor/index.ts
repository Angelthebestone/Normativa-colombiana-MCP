import { idTipo } from '../../nucleo/citas/index.ts'
import { cuerpoPdf, textoDeWord } from '../../nucleo/documento/lectura.ts'
import { pedirBytes } from '../../nucleo/http/index.ts'
import { primerAnio } from '../../nucleo/fecha.ts'
import { citaNorma } from '../../nucleo/norma/cita_oficial.ts'
import { refATexto, type ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import { hallazgoDe, refDe, type Busqueda, type FuenteNorma, type Lectura } from '../../nucleo/norma/fuente.ts'
import { identidadDeTitulo, normalizarTipo } from '../../nucleo/norma/identidad.ts'
import { avisoSinTexto, CARACTERES_MINIMOS_DE_TEXTO, pdfEsEscaneo } from '../../nucleo/parse/pdf.ts'
import * as portal from './busqueda.ts'
import { leerNorma, type Norma } from './norma.ts'
import { BASE_GESTOR, traer } from './portal.ts'

export { tematica, type DocumentoTematico, type Tematica } from './tematica.ts'

const NOMBRE = 'Gestor Normativo de Función Pública'
const ORIGEN = { nombre: NOMBRE, dominios: [BASE_GESTOR] }

// Un decreto con número se busca sin tipo: el portal separa los decretos leyes y los reglamentarios.
const tipoParaElPortal = ({ tipo, numero }: ConsultaNorma): string | undefined =>
  !tipo || (numero && normalizarTipo(tipo).startsWith('decreto')) ? undefined : String(idTipo(tipo) ?? tipo)

async function buscar(c: ConsultaNorma): Promise<Busqueda> {
  const { items, nota, omitida } = await portal.buscar({ ...c, tipo: tipoParaElPortal(c), institucion: c.numero ? undefined : c.institucion })
  const deEntidad = c.numero ? undefined : c.institucion
  return { hallazgos: items.map(({ id, ...r }) => hallazgoDe({ fuente: 'gestor', id }, { ...r, emisor: deEntidad ?? r.titulo })), nota, omitida }
}

function fichaDe({ titulo, fechas }: Norma): string[] {
  const anio = identidadDeTitulo(titulo)?.anio
  const vigencia = primerAnio(Object.entries(fechas).find(([k]) => /entrada\s+en\s+vigencia/i.test(k))?.[1] ?? '')
  const lineas = Object.entries(fechas).map(([k, v]) => `${k}: ${v || '(vacío en el portal)'}`)
  if (anio && vigencia && anio !== vigencia) {
    lineas.push(`OJO: el portal fecha la entrada en vigencia en ${vigencia} para una norma de ${anio}. Es su dato; no lo cites como fecha de expedición ni como prueba de que rige.`)
  }
  return lineas
}

async function pdfEscaneado(url: string): Promise<boolean> {
  try {
    return pdfEsEscaneo((await pedirBytes(url)).datos)
  } catch {
    // Sin el PDF no se sabe si es un escaneo: el aviso queda en «no trae texto publicado».
    return false
  }
}

async function leer(id: string): Promise<Lectura> {
  const url = `${BASE_GESTOR}/norma.php?i=${id}`
  const urlPdf = `${BASE_GESTOR}/norma_pdf.php?i=${id}`
  const n = leerNorma(await traer(url, `El Gestor Normativo no tiene una norma con id ${id}. Vuelve a buscarla con norma.`))
  const anexos = n.anexos.map(({ articulo, rotulo, ruta }) => ({
    articulo,
    nota: `Anexo enlazado «${rotulo}»: léelo con norma y ref="${refATexto({ fuente: 'gestor_anexo', id, ruta })}" (${BASE_GESTOR}/${ruta})`,
  }))
  const notas = anexos.filter((a) => a.articulo)
  const base = {
    titulo: n.titulo,
    url,
    urlPdf,
    ficha: [...fichaDe(n), `PDF: ${urlPdf}`, ...anexos.filter((a) => !a.articulo).map((a) => a.nota)],
    notas: notas.length ? notas : undefined,
    cita: citaNorma(n),
  }
  if (n.texto.length >= CARACTERES_MINIMOS_DE_TEXTO) return { ...base, texto: n.texto }
  return { ...base, texto: '', sinTexto: avisoSinTexto(n.texto.length, urlPdf, await pdfEscaneado(urlPdf)) }
}

async function leerAnexo(id: string, ruta: string): Promise<Lectura> {
  const url = `${BASE_GESTOR}/${ruta}`
  const base = {
    titulo: `Anexo ${decodeURIComponent(ruta.slice('documentos/'.length))} de la norma gestor:${id}`,
    url,
    ficha: [`Anexo enlazado por el Gestor Normativo en ${BASE_GESTOR}/norma.php?i=${id}`],
  }
  if (/\.pdf$/i.test(ruta)) return { ...base, ...(await cuerpoPdf(ORIGEN, url)), ficha: base.ficha }
  const texto = await textoDeWord(ORIGEN, url)
  return texto ? { ...base, texto } : { ...base, texto: '', sinTexto: avisoSinTexto(0, url) }
}

export const GESTOR: FuenteNorma = {
  clave: 'gestor',
  nombre: NOMBRE,
  buscar,
  leer: (ref) => (ref.fuente === 'gestor_anexo' ? leerAnexo(ref.id, ref.ruta) : leer(refDe(ref, 'gestor').id)),
}
