import * as corte from '../../fuentes/jurisprudencia/corte/index.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import type { Crudo } from './esquema.ts'
import { recortado } from '../../nucleo/parse/texto.ts'
import { anioDe, soloAdmite, type Pedido } from './pedido.ts'
import { numeroDeSentencia, tiposDe } from './sentencia.ts'

const TOPE_PORTAL = 100
const TEMA_MAXIMO = 220

const ADVERTENCIAS =
  'Advertencias (siempre, léelas antes de concluir):\n- Que una providencia la mencione o la cite NO es que la reitere ni que la respete: se cita también para apartarse de ella, criticarla o distinguirla, y esta lista no dice qué hizo ninguna.\n- La relación es la que mantiene la propia relatoría en su ficha; puede estar incompleta y no incluye todo lo que menciona la sentencia.\n- Que una SU posterior sobre la misma materia la haya reiterado o superado NO se puede deducir de esta lista: hay que leer la providencia.'

const rango = (s: string): number => (/^SU/i.test(s) ? 0 : /^C/i.test(s) ? 1 : 2)

async function escribir(sentencia: string, limite: number): Promise<string> {
  const v = await corte.verificar(sentencia)
  if (v.estado === 'no-medido') {
    return `${alcance('corte', 'falló')}\n\nNo pude medir si «${sentencia}» está en la relatoría: ${v.motivo.replace(/\.?$/, '.')} Es un FALLO de la fuente, no una negativa: vuelve a intentarlo.`
  }
  if (v.estado === 'no-existe') {
    return `${alcance('corte', `${v.sondeos.length} sondeo(s)`)}\n\nNo encontré «${sentencia}» en la relatoría (probé: ${v.sondeos.join(', ')}). No significa que no exista: puede estar sin indexar o citarse de otra forma; búscala con jurisprudencia con corte="constitucional".`
  }
  const base = v.providencia
  const { total, items } = await corte.citantes(base.id)
  const cabecera = [
    `${alcance('corte', `${total} citante(s)`)}\n`,
    `${base.sentencia} — ${base.tipo || '(sin tipo)'}, ${base.fecha || '(sin fecha)'}`,
    `Ponente(s): ${base.magistrados.join('; ') || '(la relatoría no los lista en la ficha)'}`,
    base.tema && `Tema: ${recortado(base.tema, TEMA_MAXIMO)}`,
    base.ruta && `ruta: ${base.ruta}`,
    base.url,
  ].filter(Boolean).join('\n')
  if (!items.length) {
    return `${cabecera}\n\nLa relatoría no registra providencias que la citen: su relación de citaciones está vacía (conteo del portal: ${total}). Eso no prueba que nadie la haya mencionado, solo que su relación no lo registra.\n\n${ADVERTENCIAS}`
  }
  const mostradas = [...items]
    .sort((a, b) => rango(a.sentencia) - rango(b.sentencia) || b.fecha.localeCompare(a.fecha) || a.sentencia.localeCompare(b.sentencia))
    .slice(0, limite)
  const faltan = total - mostradas.length
  const tope =
    total > TOPE_PORTAL
      ? ` ${total} es el total que cuenta la relatoría; ${TOPE_PORTAL} es lo máximo que entrega su relación, así que ${total - TOPE_PORTAL} citante(s) no se pueden listar aquí.`
      : total === TOPE_PORTAL
        ? ` ${TOPE_PORTAL} es también lo máximo que entrega la relación del portal: puede haber más citantes que no cuenta.`
        : ''
  const recuento = `La relatoría registra ${total} providencia(s) que la citan; se muestran ${mostradas.length}, con las SU y las C en cabeza y, dentro de cada grupo, la más reciente primero.${faltan > 0 ? ` Quedan ${faltan}: repite con limite=${Math.min(total, TOPE_PORTAL)}.` : ''}${tope}`
  const lista = mostradas.map((c) =>
    [`- ${c.sentencia} (${c.tipo || 'sin tipo'}, ${c.fecha || 'sin fecha'})`, c.tema && `  ${recortado(c.tema, TEMA_MAXIMO)}`, c.url ? `  ${c.url}` : '  (sin ruta en la ficha)'].filter(Boolean).join('\n'),
  )
  return `${cabecera}\n\n${recuento}\n\n${lista.join('\n')}\n\n${ADVERTENCIAS}\n\nPara leer cualquiera de ellas usa jurisprudencia con corte="constitucional" y su URL como ruta.`
}

export function citadaPor(r: Crudo): Pedido {
  exigir(r.ruta === undefined, '«seccion»="citada_por" necesita la sentencia por su tipo, numero y anio (tipo="C", numero="337", anio="2011"): la ruta no dice quién la cita.')
  soloAdmite(r, { corte: 'constitucional', modo: 'la línea de citantes', permitidos: ['tipo', 'numero', 'anio', 'seccion', 'limite'], alternativa: 'Solo se identifica la sentencia con tipo+numero+anio: no lee texto, así que no lleva buscar, desde, hasta ni pagina.' })
  const { tipo, numero, anio } = r
  exigir(tipo !== undefined && numero !== undefined && anio !== undefined, '«seccion»="citada_por" necesita tipo, numero y anio de la sentencia: por ejemplo tipo="C", numero="337", anio="2011" lista quién cita la C-337/11.')
  const tipos = tiposDe(tipo)
  exigir(tipos.length === 1, 'Una lista de tipos no identifica una sentencia: deja uno solo, por ejemplo tipo="C".')
  const sentencia = `${tipos[0]}-${numeroDeSentencia(numero)}/${anioDe(anio, 'anio').slice(2)}`
  return { clase: 'citada_por', escribir: () => escribir(sentencia, r.limite ?? 20) }
}
