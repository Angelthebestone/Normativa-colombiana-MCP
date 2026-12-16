import * as corte from '../../fuentes/jurisprudencia/corte/index.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { anioDe, limiteDe, noAplica, numeroDeSentencia, sobrantes, tiposDe } from './comun.ts'
import type { Crudo } from './esquema.ts'
import type { Pedido, Respuesta } from './pedido.ts'

// Medido en C-055/22: el portal topa citaciones en 100.
const TOPE_PORTAL = 100

const ADVERTENCIAS =
  'Advertencias (siempre, léelas antes de concluir):\n' +
  '- Que una providencia la mencione o la cite NO es que la reitere ni que la respete: se cita también para ' +
  'apartarse de ella, criticarla o distinguirla, y esta lista no dice qué hizo ninguna.\n' +
  '- La relación es la que mantiene la propia relatoría en su ficha; puede estar incompleta y no incluye todo lo ' +
  'que menciona la sentencia.\n' +
  '- Que una SU posterior sobre la misma materia la haya reiterado o superado NO se puede deducir de esta lista: ' +
  'hay que leer la providencia.'

export function pedidoCitadaPor(r: Crudo): Pedido {
  if (r.ruta !== undefined) {
    throw new ArgumentoInvalidoError(
      '«seccion»="citada_por" necesita la sentencia por su tipo, numero y anio (tipo="C", numero="337", ' +
        'anio="2011"): la ruta no dice quién la cita.',
    )
  }
  const sueltos = sobrantes(r, ['corte', 'tipo', 'numero', 'anio', 'seccion', 'limite'])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'la línea de citantes',
      'constitucional',
      'solo identifica la sentencia con tipo+numero+anio: no lee texto, así que no lleva buscar, desde, hasta ni pagina.',
    )
  }
  if (r.tipo === undefined || r.numero === undefined || r.anio === undefined) {
    throw new ArgumentoInvalidoError(
      '«seccion»="citada_por" necesita tipo, numero y anio de la sentencia: por ejemplo tipo="C", numero="337", ' +
        'anio="2011" lista quién cita la C-337/11.',
    )
  }
  const tipos = tiposDe(r.tipo)
  const tipo = tipos[0]
  if (tipos.length !== 1 || tipo === undefined) {
    throw new ArgumentoInvalidoError('Una lista de tipos no identifica una sentencia: deja uno solo, por ejemplo tipo="C".')
  }
  const numero = numeroDeSentencia(r.numero)
  const anio = anioDe(r.anio, 'anio')
  return {
    clase: 'citada_por',
    sentencia: `${tipo}-${numero}/${anio.slice(2)}`,
    limite: limiteDe({
      valor: r.limite,
      defecto: 20,
      maximo: TOPE_PORTAL,
      corte: 'constitucional',
      aviso: 'La relatoría topa su relación de citantes en 100 y no pagina.',
    }),
  }
}

type Citaciones = Awaited<ReturnType<typeof corte.citantes>>

function ordenarCitantes(items: corte.Citacion[]): corte.Citacion[] {
  const rango = (s: string): number => (/^SU/i.test(s) ? 0 : /^C/i.test(s) ? 1 : 2)
  return [...items].sort(
    (a, b) => rango(a.sentencia) - rango(b.sentencia) || b.fecha.localeCompare(a.fecha) || a.sentencia.localeCompare(b.sentencia),
  )
}

function identificacion(base: corte.Providencia): string {
  return [
    `${base.sentencia} — ${base.tipo || '(sin tipo)'}, ${base.fecha || '(sin fecha)'}`,
    `Ponente(s): ${base.magistrados.length ? base.magistrados.join('; ') : '(la relatoría no los lista en la ficha)'}`,
    base.tema ? `Tema: ${base.tema.slice(0, 220)}${base.tema.length > 220 ? '…' : ''}` : '',
    base.ruta ? `ruta: ${base.ruta}` : '',
    base.url,
  ]
    .filter(Boolean)
    .join('\n')
}

function formatearLinea(base: corte.Providencia, cit: Citaciones, limite: number): string {
  const cab = identificacion(base)
  if (!cit.items.length) {
    return (
      `${cab}\n\n` +
      `La relatoría no registra providencias que la citen: su relación de citaciones está vacía (conteo del ` +
      `portal: ${cit.total}). Eso no prueba que nadie la haya mencionado, solo que su relación no lo registra.\n\n` +
      ADVERTENCIAS
    )
  }

  const mostradas = ordenarCitantes(cit.items).slice(0, limite)
  const faltan = Math.max(0, cit.total - mostradas.length)
  const recorte = faltan > 0 ? ` Quedan ${faltan}: repite con limite=${Math.min(cit.total, TOPE_PORTAL)}.` : ''
  // Dos cifras distintas: lo que cuenta la relatoría y lo máximo que el portal entrega en una relación.
  const tope =
    cit.total > TOPE_PORTAL
      ? ` ${cit.total} es el total que cuenta la relatoría; ${TOPE_PORTAL} es lo máximo que entrega su relación, así que ` +
        `${cit.total - TOPE_PORTAL} citante(s) no se pueden listar aquí.`
      : cit.total === TOPE_PORTAL
        ? ` ${TOPE_PORTAL} es también lo máximo que entrega la relación del portal: puede haber más citantes que no cuenta.`
        : ''
  const recuento =
    `La relatoría registra ${cit.total} providencia(s) que la citan; se muestran ${mostradas.length}, con las SU y ` +
    `las C en cabeza y, dentro de cada grupo, la más reciente primero.${recorte}${tope}`

  const lista = mostradas
    .map((c) => {
      const tema = c.tema ? `\n  ${c.tema.slice(0, 220)}${c.tema.length > 220 ? '…' : ''}` : ''
      return `- ${c.sentencia} (${c.tipo || 'sin tipo'}, ${c.fecha || 'sin fecha'})${tema}\n  ruta: ${c.ruta || '(sin ruta en la ficha)'}\n  ${c.url}`
    })
    .join('\n')

  return (
    `${cab}\n\n${recuento}\n\n${lista}\n\n${ADVERTENCIAS}\n\n` +
    'Para leer cualquiera de ellas usa jurisprudencia con corte="constitucional" y su ruta.'
  )
}

export async function escribirCitadaPor(p: Extract<Pedido, { clase: 'citada_por' }>): Promise<Respuesta> {
  const v = await corte.verificar(p.sentencia)
  if (v.estado === 'no-medido') {
    const motivo = (v.motivo ?? 'la fuente no respondió').trim()
    return {
      clase: 'citada_por',
      texto:
        `${alcance([{ clave: 'corte', detalle: 'falló' }])}\n\n` +
        `No pude medir si «${p.sentencia}» está en la relatoría: ${motivo.endsWith('.') ? motivo : `${motivo}.`} ` +
        'Es un FALLO de la fuente, no una negativa: vuelve a intentarlo.',
    }
  }
  if (v.estado === 'no-existe' || !v.providencia) {
    return {
      clase: 'citada_por',
      texto:
        `${alcance([{ clave: 'corte', detalle: `${v.sondeos.length} sondeo(s)` }])}\n\n` +
        `No encontré «${p.sentencia}» en la relatoría (probé: ${v.sondeos.join(', ')}). No significa que no exista: ` +
        'puede estar sin indexar o citarse de otra forma; búscala con jurisprudencia con corte="constitucional".',
    }
  }
  const base = v.providencia
  const cit = await corte.citantes(base.id)
  return {
    clase: 'citada_por',
    texto: `${alcance([{ clave: 'corte', detalle: `${cit.total} citante(s)` }])}\n\n${formatearLinea(base, cit, p.limite)}`,
  }
}
