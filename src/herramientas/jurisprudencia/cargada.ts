import * as consejo from '../../fuentes/jurisprudencia/consejoestado/index.ts'
import * as corte from '../../fuentes/jurisprudencia/corte/index.ts'
import * as suprema from '../../fuentes/jurisprudencia/suprema/index.ts'
import * as sic from '../../fuentes/jurisprudencia/sic/index.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { conservar } from '../../nucleo/cache/memoria.ts'
import { parsearCita, rutaDeSentencia } from '../../nucleo/citas/index.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { avisoSinTexto } from '../../nucleo/parse/pdf.ts'
import { ENCABEZADO_PROVIDENCIA, mapaDeSecciones, ROTULO_SECCION, type Tramo } from '../../nucleo/parse/secciones.ts'
import type { Resueltas } from '../leer_providencia/esquema.ts'

export type Cargada = {
  readonly cabecera: ReadonlyArray<string>
  readonly texto: string
  readonly encabezado: string
  // Partes ya delimitadas cuando la relatoría sirve el documento en varios archivos.
  readonly tramos?: ReadonlyArray<Tramo>
}

export type Destino = { readonly clase: 'cargada'; readonly prov: Cargada } | { readonly clase: 'respuesta'; readonly texto: string }

// Medido: la mayor providencia ronda 400.000 chars; el Map en inserción hace de LRU.
const MAXIMO = 8
const guardadas = new Map<string, Cargada>()

const TEXTO_MINIMO = 200

// Cada corte tiene su interruptor en FUENTES; la relatoría de la SIC no es el normograma sectorial «sic».
const FUENTE: Record<Resueltas['corte'], string> = {
  constitucional: 'corte',
  suprema: 'suprema',
  consejo_estado: 'consejo',
  sic: 'sic_relatoria',
}

const respuesta = (texto: string): Destino => ({ clase: 'respuesta', texto })

function rutaDeCorte(p: Extract<Resueltas, { corte: 'constitucional' }>): { ruta: string; rotulo: string } {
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
  const hallada = await consejo.textoPorId(consejo.idDeTexto(p.id))
  if (!hallada) {
    return respuesta(
      `SAMAI ya no lista una providencia titulada con el id ${p.id} en su radicado. Repite ` +
        'buscar_jurisprudencia_consejo_estado con ese radicado y usa un id de los que devuelva.',
    )
  }
  const { prov, doc } = hallada
  if (!doc) return respuesta(`SAMAI lista la providencia ${p.id} pero su visor no entregó el documento. Ficha: ${prov.url}`)
  const cabecera = [
    `Consejo de Estado — radicado ${prov.radicado}${doc.fichero ? ` — ${doc.fichero}` : ''}`,
    'Fuente: Consejo de Estado (SAMAI)',
    `Ficha del proceso: ${prov.url}`,
  ]
  if (!doc.texto.trim()) {
    return respuesta(
      `${cabecera.join('\n')}\n\nEsta actuación no se sirve como PDF (viene comprimida o en otro formato), así ` +
        'que aquí no hay texto que extraer. Ábrela desde la ficha de arriba. Que no haya texto NO dice nada sobre lo que resuelve.',
    )
  }
  if (doc.texto.length < TEXTO_MINIMO) {
    return respuesta(`${cabecera.join('\n')}\n\n${avisoSinTexto(doc.texto.length, prov.url)}`)
  }
  return { clase: 'cargada', prov: { cabecera, texto: doc.texto, encabezado: ENCABEZADO_PROVIDENCIA } }
}

const SEPARADOR_ARCHIVOS = '\n\n'

// Cada archivo se rotula con su nombre: sin eso, dos escritos distintos se leen como uno solo.
function partesPorArchivo(archivos: ReadonlyArray<sic.ArchivoSic>): { texto: string; tramos: Tramo[] } {
  const tramos: Tramo[] = []
  let desplazamiento = 0
  for (const archivo of archivos) {
    for (const tramo of mapaDeSecciones(archivo.texto, ENCABEZADO_PROVIDENCIA)) {
      tramos.push({
        ...tramo,
        etiqueta: `${archivo.nombre} · ${tramo.etiqueta}`,
        desde: tramo.desde + desplazamiento,
        hasta: tramo.hasta + desplazamiento,
      })
    }
    desplazamiento += archivo.texto.length + SEPARADOR_ARCHIVOS.length
  }
  return { texto: archivos.map((a) => a.texto).join(SEPARADOR_ARCHIVOS), tramos }
}

async function deSic(pedido: string): Promise<Destino> {
  let doc: sic.TextoSic
  try {
    doc = await sic.leerPorId(pedido)
  } catch (e) {
    if (e instanceof sic.NoExisteProvidenciaSic) return respuesta(e.message)
    throw e
  }
  const url = sic.enlaceVisor(doc.id)
  const cabecera = [
    'Superintendencia de Industria y Comercio — Delegatura para Asuntos Jurisdiccionales',
    `${doc.tipoProvidencia} del ${doc.fecha}, expediente ${doc.expediente}`,
    'Fuente: relatoría de la SIC',
    `Visor: ${url}`,
  ]
  const conTexto = doc.archivos.filter((a) => a.texto.trim())
  if (!conTexto.length) {
    return respuesta(
      `${cabecera.join('\n')}\n\nLa relatoría no publica el texto de esta providencia: ábrela en el visor ${url}. ` +
        'Que aquí no haya texto NO significa que la providencia no diga nada.',
    )
  }
  const mudos = doc.archivos.length - conTexto.length
  const partes = conTexto.length > 1 ? partesPorArchivo(conTexto) : { texto: conTexto[0]?.texto ?? '', tramos: undefined }
  return {
    clase: 'cargada',
    prov: {
      cabecera:
        mudos > 0
          ? [...cabecera, `La relatoría no publica el texto de ${mudos} de los ${doc.archivos.length} archivos.`]
          : cabecera,
      texto: partes.texto,
      encabezado: ENCABEZADO_PROVIDENCIA,
      ...(partes.tramos ? { tramos: partes.tramos } : {}),
    },
  }
}

const recordar = (clave: string, prov: Cargada): Cargada => conservar(guardadas, clave, prov, { entradas: MAXIMO })

async function conCache(clave: string, pedir: () => Promise<Destino>): Promise<Destino> {
  const previa = guardadas.get(clave)
  if (previa) return { clase: 'cargada', prov: recordar(clave, previa) }
  const destino = await pedir()
  // Solo se recuerda lo leído: un fallo de SAMAI puede no repetirse en la siguiente llamada.
  if (destino.clase === 'cargada') recordar(clave, destino.prov)
  return destino
}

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
      return conCache(`consejo:${p.id}`, () => deConsejo(p))
    case 'sic': {
      // El id llega copiado de la respuesta: puede traer espacios alrededor y el prefijo de la ref.
      const pedido = p.id.trim().replace(/^sic:/i, '').trim()
      return conCache(`sic:${pedido}`, () => deSic(pedido))
    }
    default: {
      const olvidada: never = p
      throw new Error(`No hay lector para la corte ${JSON.stringify(olvidada)}`)
    }
  }
}
