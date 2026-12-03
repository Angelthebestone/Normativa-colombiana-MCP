/**
 * La providencia, ya pedida y lista para trocear: una por documento en memoria.
 * Pedir otro trozo o buscar dentro de ella no vuelve a salir a la red, que es
 * donde está el costo de esta herramienta (un PDF de 36 páginas son 120 s de
 * portal). El texto de una providencia publicada no cambia mientras el proceso
 * vive; lo que cambia es el token del Consejo, que se pide de nuevo.
 */
import * as consejo from '../../fuentes/jurisprudencia/consejoestado/index.ts'
import * as corte from '../../fuentes/jurisprudencia/corte/index.ts'
import * as suprema from '../../fuentes/jurisprudencia/cortesuprema.ts'
import { activa, avisoApagada } from '../../nucleo/alcance.ts'
import { parsearCita, rutaDeSentencia } from '../../nucleo/citas/index.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { avisoSinTexto } from '../../nucleo/parse/pdf.ts'
import { ENCABEZADO_PROVIDENCIA, ROTULO_SECCION } from '../../nucleo/parse/secciones.ts'
import type { Resueltas } from './esquema.ts'

export type Cargada = {
  /** Identificación: qué providencia es, de qué fuente y dónde se lee. */
  readonly cabecera: ReadonlyArray<string>
  readonly texto: string
  /** Cómo se rotula lo que va antes del primer encabezado: en la Corte Constitucional lo pone su relatoría. */
  readonly encabezado: string
}

/** O la providencia para trocear, o el texto que se le devuelve a quien llamó (sin texto, no existe, apagada). */
export type Destino = { readonly clase: 'cargada'; readonly prov: Cargada } | { readonly clase: 'respuesta'; readonly texto: string }

// Ocho providencias: la mayor medida ronda los 400.000 caracteres, así que el
// tope son unos pocos MiB, y buscar en la misma ya está pagado.
const MAXIMO = 8
// Estado deliberado de proceso; el orden de inserción del Map hace de LRU.
const guardadas = new Map<string, Cargada>()

/** Por debajo de esto lo que llegó no es la providencia: es el armazón de la página o una ficha. */
const TEXTO_MINIMO = 200

/** La fuente de `FUENTES` que hay detrás de cada corte. */
const FUENTE: Record<Resueltas['corte'], string> = {
  constitucional: 'corte',
  suprema: 'suprema',
  consejo_estado: 'consejo',
}

const respuesta = (texto: string): Destino => ({ clase: 'respuesta', texto })

/** La ruta de la relatoría y el rótulo de la sentencia para la cabecera (la propia ruta si vino literal). */
function rutaDeCorte(p: Extract<Resueltas, { corte: 'constitucional' }>): { ruta: string; rotulo: string } {
  // La relatoría nombra el fichero con la sentencia («2011/C-337-11.htm»): es el rótulo que se lee.
  if (p.ruta) return { ruta: p.ruta, rotulo: p.ruta.split('/').at(-1)?.replace(/\.htm$/i, '') || p.ruta }
  const texto = p.cita ?? ''
  const cita = parsearCita(texto)
  const ruta = rutaDeSentencia(texto)
  if (!ruta || !cita?.sentencia || !cita.anio) {
    throw new ArgumentoInvalidoError(
      `No reconocí «${texto}» como una sentencia de la Corte Constitucional. Escribe la cita en corto ` +
        '(C-337/11, T-099 de 2024, SU-214/16) o la ruta tal como la da buscar_jurisprudencia (2024/T-099-24.htm).',
    )
  }
  return { ruta, rotulo: cita.sentencia }
}

async function deCorte(pedido: { ruta: string; rotulo: string }): Promise<Destino> {
  const { ruta, rotulo } = pedido
  let doc: Awaited<ReturnType<typeof corte.obtenerTexto>>
  try {
    doc = await corte.obtenerTexto(ruta)
  } catch (e) {
    if (e instanceof corte.NoExisteProvidencia) return respuesta(e.message)
    throw e
  }
  const cabecera = [`Sentencia ${rotulo}`, 'Fuente: Corte Constitucional', `URL: ${doc.url}`]
  if (doc.texto.length < TEXTO_MINIMO) return respuesta(`${cabecera.join('\n')}\n\n${avisoSinTexto(doc.texto.length, doc.url)}`)
  return {
    clase: 'cargada',
    prov: {
      cabecera,
      texto: doc.texto,
      encabezado: ROTULO_SECCION.encabezado,
    },
  }
}

async function deSuprema(p: Extract<Resueltas, { corte: 'suprema' }>): Promise<Destino> {
  const doc = await suprema.obtenerTexto(p.ruta, p.sala)
  if (!doc) {
    return respuesta(
      `No encontré una providencia en la ruta "${p.ruta}" dentro de la sala ${p.sala}. Comprueba que la ruta salga ` +
        'de buscar_jurisprudencia_suprema y que la sala sea la misma con la que apareció.',
    )
  }
  // La Corte Suprema no publica una URL por providencia: se llega al texto por su
  // índice, y su backend no es navegable. Se da la ruta, que es lo que la identifica.
  const cabecera = [`Corte Suprema de Justicia, sala ${p.sala}`, 'Fuente: Corte Suprema de Justicia', `Ruta: ${doc.ruta}`]
  if (doc.texto.length < TEXTO_MINIMO) {
    return respuesta(
      `${cabecera.join('\n')}\n\nLa Corte Suprema registra esta providencia pero devolvió ${doc.texto.length} ` +
        'caracteres de texto: NO significa que no diga nada. Búscala otra vez en su buscador y ábrela desde ahí.',
    )
  }
  return { clase: 'cargada', prov: { cabecera, texto: doc.texto, encabezado: ENCABEZADO_PROVIDENCIA } }
}

async function deConsejo(p: Extract<Resueltas, { corte: 'consejo_estado' }>): Promise<Destino> {
  const doc = await consejo.obtenerTexto(p.token)
  if (!doc) {
    return respuesta(
      'No encontré una providencia para ese token. Los tokens caducan en una hora: repite ' +
        'buscar_jurisprudencia_consejo_estado y usa el que venga ahora.',
    )
  }
  const cabecera = [
    `Consejo de Estado${doc.fichero ? ` — ${doc.fichero}` : ''}`,
    'Fuente: Consejo de Estado (SAMAI)',
    // El visor lleva el token dentro: escrito entero son 600 caracteres y el token ya
    // viaja en la llamada. Con el marcador, la línea sirve y se puede abrir a mano.
    `Visor: ${consejo.enlaceProvidencia('<token>')}`,
    'El visor y el token caducan en una hora: para citar usa el radicado.',
  ]
  if (!doc.texto.trim()) {
    return respuesta(
      `${cabecera.join('\n')}\n\nEsta actuación no se sirve como PDF (viene comprimida o en otro formato), así ` +
        'que aquí no hay texto que extraer. Ábrela en el visor de arriba. Que no haya texto NO dice nada sobre lo que resuelve.',
    )
  }
  if (doc.texto.length < TEXTO_MINIMO) {
    return respuesta(`${cabecera.join('\n')}\n\n${avisoSinTexto(doc.texto.length, doc.urlVisor)}`)
  }
  return { clase: 'cargada', prov: { cabecera, texto: doc.texto, encabezado: ENCABEZADO_PROVIDENCIA } }
}

/** Guarda en `clave`, o sirve lo guardado y lo mueve al final de la cola. */
function recordar(clave: string, prov: Cargada): Cargada {
  guardadas.delete(clave)
  guardadas.set(clave, prov)
  const masVieja = guardadas.keys().next().value
  if (guardadas.size > MAXIMO && masVieja !== undefined) guardadas.delete(masVieja)
  return prov
}

async function conCache(clave: string, pedir: () => Promise<Destino>): Promise<Destino> {
  const previa = guardadas.get(clave)
  if (previa) return { clase: 'cargada', prov: recordar(clave, previa) }
  const destino = await pedir()
  // Solo se recuerda lo leído: un «no existe» o un token caducado pueden cambiar
  // con la siguiente búsqueda, y guardarlos convertiría un fallo pasajero en permanente.
  if (destino.clase === 'cargada') recordar(clave, destino.prov)
  return destino
}

/** La providencia que pide la llamada, pedida una sola vez por proceso y documento. */
export async function cargarProvidencia(p: Resueltas): Promise<Destino> {
  const fuente = FUENTE[p.corte]
  if (!activa(fuente)) return respuesta(avisoApagada(fuente))
  switch (p.corte) {
    case 'constitucional': {
      const pedido = rutaDeCorte(p)
      return conCache(`corte:${pedido.ruta}`, () => deCorte(pedido))
    }
    case 'suprema':
      return conCache(`suprema:${p.sala}:${p.ruta}`, () => deSuprema(p))
    case 'consejo_estado':
      return conCache(`consejo:${p.token}`, () => deConsejo(p))
    default: {
      const olvidada: never = p
      throw new Error(`No hay lector para la corte ${JSON.stringify(olvidada)}`)
    }
  }
}
