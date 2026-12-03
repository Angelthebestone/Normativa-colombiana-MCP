const HORA_MS = 3600 * 1000
const DIA_MS = 24 * HORA_MS

export type ClaseNorma = 'constitucion' | 'antigua' | 'media' | 'reciente' | 'actual' | 'desconocida'

// No se importa `sinTildes` de parse.ts: este módulo lo carga el transporte y
// parse.ts arrastra cheerio.
const plano = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export function claseDeNorma(tipo: string, anio: number | string | undefined, ahora = Date.now()): ClaseNorma {
  if (/constitucion/.test(plano(tipo ?? ''))) return 'constitucion'
  const a = Number(String(anio ?? '').replace(/\D/g, '').slice(0, 4))
  if (!a || a < 1900 || a > 2200) return 'desconocida'
  const actual = new Date(ahora).getUTCFullYear()
  if (a === actual) return 'actual'
  if (a === actual - 1) return 'reciente'
  if (a >= actual - 4) return 'media'
  return 'antigua'
}

/** No mide cuánto tarda en cambiar (no se puede) sino cuánto se tolera la copia. */
export function ttlDeNorma(tipo: string, anio: number | string | undefined, ahora = Date.now()): number {
  switch (claseDeNorma(tipo, anio, ahora)) {
    case 'constitucion':
      return 30 * DIA_MS
    case 'antigua':
      return 7 * DIA_MS
    case 'media':
      return 48 * HORA_MS
    case 'reciente':
      return 12 * HORA_MS
    case 'actual':
      return HORA_MS
    case 'desconocida':
      return 6 * HORA_MS
  }
}

export type Identidad = { tipo: string; anio: string }

/** Del nombre del archivo o de una muestra del encabezado, no del cuerpo entero. */
export function identidadDeNorma(url: string, muestra = ''): Identidad {
  const nombre = plano(url.split(/[?#]/)[0]!.split('/').pop() ?? '')
  const enUrl = /(ley|decreto|resolucion|acuerdo|circular)[-_]?(\d{1,6})[-_]((?:19|20)\d{2})/.exec(nombre)
  if (enUrl) return { tipo: enUrl[1]!, anio: enUrl[3]! }

  // Manda el título: el cuerpo cita otras leyes y la primera que nombra es ajena
  // (norma.php?i=31431 es la Ley 1221 de 2008 y su primera mención era otra).
  const titulo = /titulo-norma[^>]*>\s*([^<]{3,200})/i.exec(muestra)?.[1] ?? ''
  for (const texto of [titulo, muestra]) {
    if (!texto) continue
    const t = plano(texto)
    if (/constitucion politica/.test(t)) return { tipo: 'constitucion', anio: '' }
    const m = /(ley|decreto|resolucion|acuerdo|circular|acto legislativo)\s+(\d{1,6})\s+de\s+((?:19|20)\d{2})/.exec(t)
    if (m) return { tipo: m[1]!, anio: m[3]! }
  }
  return { tipo: '', anio: '' }
}
