import { leerHtml, type Nodo } from '../html/index.ts'

export const IMAGEN_NO_REPRODUCIDA = '[Imagen no reproducida en texto'

const RESTO_DE_WORD = /mso-|MsoNormal|X-NONE|Style[ \t\u00a0]Definitions/i
const ESPACIOS_RAROS = /[\t\u00a0]/
const ESPACIOS_JUNTOS = /[\t\u00a0 ]{2,}|[\t\u00a0]/g
const LINEA_SUELTA =
  /^\s*\d{4}-\d{2}-\d{2}T[\d:]{8}Z|^\s*<!\[endif\]|^(Clean|false|true|Normal|ES-CO|MicrosoftInternetExplorer\d*)$|^[\d.,]+( pto)?$|^[a-z-]+:[^;]{0,60};$/i
const LINEA_BASURA = new RegExp(`${RESTO_DE_WORD.source}|${LINEA_SUELTA.source}`, 'i')
const INICIO_REAL =
  /^(LEY|DECRETO|RESOLUCI[ÓO]N|CIRCULAR|ACUERDO|SENTENCIA|CONCEPTO|AUTO|DIRECTIVA|CONSTITUCI[ÓO]N|ACTO|ART[ÍI]CULO|CORTE|SALA|RADICACI[ÓO]N|EL |LA |LOS |POR |REP[ÚU]BLICA|MINISTERIO|DEPARTAMENTO)/i
const DESCARGO = /Los datos publicados tienen prop[óo]sitos exclusivamente informativos[^.]*\./i
const MAXIMO_DE_PREAMBULO = 40

function sinPreambuloDeWord(lineas: ReadonlyArray<string>): ReadonlyArray<string> {
  const utiles = lineas.flatMap((l, i) => (l ? [i] : [])).slice(0, MAXIMO_DE_PREAMBULO + 1)
  const primera = utiles.findIndex((i, n) => n === MAXIMO_DE_PREAMBULO || INICIO_REAL.test(lineas[i]!) || lineas[i]!.length >= 40)
  return primera > 0 ? lineas.slice(utiles[primera]) : lineas
}

// Tabuladores y espacios duros valen como espacio; se normalizan por línea para no copiar el texto entero.
function lineaLimpia(cruda: string, hayRaros: boolean): string {
  const linea = cruda.trim()
  return linea.includes('  ') || (hayRaros && ESPACIOS_RAROS.test(linea)) ? linea.replace(ESPACIOS_JUNTOS, ' ') : linea
}

function limpiarTexto(bruto: string): string {
  const basura = RESTO_DE_WORD.test(bruto) ? LINEA_BASURA : LINEA_SUELTA
  const hayRaros = ESPACIOS_RAROS.test(bruto)
  const lineas: string[] = []
  for (let i = 0, fin = 0; fin >= 0; i = fin + 1) {
    fin = bruto.indexOf('\n', i)
    const linea = lineaLimpia(bruto.slice(i, fin < 0 ? undefined : fin), hayRaros)
    if (linea ? !basura.test(linea) : lineas.at(-1) !== '') lineas.push(linea)
  }
  const t = sinPreambuloDeWord(lineas).join('\n').trim()
  const m = DESCARGO.exec(t.slice(0, 3000))
  return m && m.index < 400 ? t.slice(m.index + m[0].length).trim() : t
}

/** La página sin guiones, comentarios, restos de Word ni nombres de iconos. */
export function cargar(html: string): Nodo {
  const pagina = leerHtml(html)
  if (html.includes('material-symbols-outlined')) pagina.find('.material-symbols-outlined').reemplazar()
  return pagina
}

/** El texto del primer elemento, con un salto de línea tras cada bloque. */
export const textoDe = (n: Nodo): string => limpiarTexto(n.textoConSaltos())
