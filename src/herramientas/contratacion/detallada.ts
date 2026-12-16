/** Ficha ampliada de `contratacion` con el expediente original de SECOP II cuando `detallado: true`. */
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'
import type { Ficha } from '../../nucleo/respuesta/dominio.ts'
import type {
  Contrato,
  DetalleContrato,
  ItemProceso,
  Monto,
  TransaccionContrato,
} from '../../fuentes/contratacion/catalogo.ts'
import { camposBase, enlaceDe, pieBase, separarCampos, valorLegible } from './vista.ts'

// La capa ampliada sale del expediente original (OCDS/ficha pública), no de datos.gov.co: su procedencia y sus límites se dicen aparte.
const ADVERTENCIA_AMPLIADA =
  'Expediente original de SECOP II (API OCDS y ficha pública): puede estar incompleto o cambiar después de esta lectura; ' +
  'no es certificado ni prueba por sí solo el estado, la vigencia o la ejecución del contrato. Las rutas de documentos son descargas directas oficiales.'

type CampoCrudo = readonly [string, string | undefined]
type Campo = readonly [string, string]

function montoTexto(m: Monto | undefined): string | undefined {
  if (!m || !m.valor) return undefined
  const numero = valorLegible(m.valor)
  return m.moneda ? `${numero} ${m.moneda}` : numero
}

// La capa original puede traer cadenas vacías donde no hay dato; la base ya las normaliza en el adaptador.
function definidos(campos: ReadonlyArray<CampoCrudo>): Campo[] {
  return campos.filter((e): e is Campo => e[1] !== undefined && e[1].trim() !== '')
}

function planeacionDe(p: DetalleContrato['planeacion']): Campo[] {
  if (!p) return []
  return definidos([
    ['Planeación — justificación', p.justificacion],
    ['Planeación — presupuesto', montoTexto(p.presupuesto)],
    ['Planeación — portafolio', p.portafolio],
    ['Planeación — fuente de financiación', p.fuente],
    ['Planeación — meta', p.meta],
    ['Planeación — CDP asignado', montoTexto(p.asignado)],
    ['Planeación — CDP vigente', montoTexto(p.vigente)],
  ])
}

function itemsCampo(items: ReadonlyArray<ItemProceso>): Campo {
  const lineas = items.map((it) => {
    const cantidad = [it.cantidad, it.unidad].filter((x): x is string => !!x && x.trim() !== '').join(' ')
    const partes = [it.descripcion?.trim() || 'Ítem', cantidad, montoTexto(it.valorUnitario)].filter(
      (x): x is string => !!x && x.trim() !== '',
    )
    return partes.join(' — ')
  })
  return ['Proceso — ítems', lineas.filter((l) => l !== '').join('\n')]
}

function procesoDe(pr: DetalleContrato['proceso']): Campo[] {
  if (!pr) return []
  const estado = [pr.estado, pr.estadoDetalle].filter((x): x is string => !!x && x.trim() !== '').join(' — ')
  const items = pr.items?.length ? [itemsCampo(pr.items)] : []
  return [
    ...definidos([
      ['Proceso — estado', estado],
      ['Proceso — modalidad', pr.modalidad],
      ['Proceso — categoría', pr.categoria],
      ['Proceso — justificación de la modalidad', pr.justificacionModalidad],
      ['Proceso — valor del proceso', montoTexto(pr.valor)],
      ['Proceso — presentación desde', pr.presentacionDesde],
      ['Proceso — presentación hasta', pr.presentacionHasta],
      ['Proceso — periodo del contrato desde', pr.contratoDesde],
      ['Proceso — periodo del contrato hasta', pr.contratoHasta],
      ['Proceso — oferentes', pr.oferentes],
      ['Proceso — descripción', pr.descripcion],
    ]),
    ...items,
  ]
}

function condicionesDe(co: DetalleContrato['condiciones']): Campo[] {
  if (!co) return []
  return definidos([
    ['Condiciones — pago anticipado', co.pagoAnticipado],
    ['Condiciones — valor del anticipo', montoTexto(co.valorAnticipo)],
    ['Condiciones — obligaciones ambientales', co.obligacionesAmbientales],
    ['Condiciones — obligaciones poscontractuales', co.obligacionesPoscontractuales],
    ['Condiciones — otras', co.otras],
  ])
}

function adjudicacionDe(ad: DetalleContrato['adjudicacion']): Campo[] {
  if (!ad) return []
  return definidos([
    ['Adjudicación — estado', ad.estado],
    ['Adjudicación — fecha', ad.fecha],
    ['Adjudicación — valor', montoTexto(ad.valor)],
    ['Adjudicación — proveedores', ad.proveedores],
  ])
}

function contratoDe(c: Contrato, co: DetalleContrato['contrato']): Campo[] {
  if (!co) return []
  // Las fechas del original solo aportan si la base no las tenía o si difieren; si son iguales, la ficha base ya las muestra.
  const fechaFirma =
    co.fechaFirma && (c.fechaFirma === undefined || c.fechaFirma !== co.fechaFirma) ? co.fechaFirma : undefined
  const inicio = co.inicio && (c.fechaInicio === undefined || c.fechaInicio !== co.inicio) ? co.inicio : undefined
  const fin = co.fin && (c.fechaFin === undefined || c.fechaFin !== co.fin) ? co.fin : undefined
  return definidos([
    ['Contrato — referencia en SECOP II original', co.referencia],
    ['Contrato — estado OCDS', co.estado],
    ['Contrato — fecha de firma en SECOP II original', fechaFirma],
    ['Contrato — inicio en SECOP II original', inicio],
    ['Contrato — fin en SECOP II original', fin],
    ['Contrato — valor en SECOP II original', montoTexto(co.valor)],
  ])
}

function transaccionesCampo(trans: ReadonlyArray<TransaccionContrato>): Campo {
  const lineas = trans
    .map((t) =>
      [t.fecha, montoTexto(t.valor), t.pagador]
        .filter((x): x is string => !!x && x.trim() !== '')
        .join(' — '),
    )
    .filter((l) => l !== '')
  return ['Ejecución — transacciones', lineas.join('\n')]
}

function ejecucionDe(ej: DetalleContrato['ejecucion']): Campo[] {
  if (!ej) return []
  const medidas = (ej.medidas ?? [])
    .map(([nombre, m]): Campo | undefined => {
      const valor = montoTexto(m)
      return valor ? [`Ejecución — ${nombre}`, valor] : undefined
    })
    .filter((x): x is Campo => x !== undefined)
  const transacciones = ej.transacciones?.length ? [transaccionesCampo(ej.transacciones)] : []
  return [
    ...definidos([
      ['Ejecución — inicio', ej.inicio],
      ['Ejecución — fin', ej.fin],
    ]),
    ...medidas,
    ...transacciones,
  ]
}

function entidadDe(en: DetalleContrato['entidad']): Campo[] {
  if (!en) return []
  const partes = [
    en.dependencia ? `Dependencia: ${en.dependencia}` : undefined,
    en.sector ? `Sector: ${en.sector}` : undefined,
    en.orden ? `Orden: ${en.orden}` : undefined,
    en.nivel ? `Nivel: ${en.nivel}` : undefined,
    en.rama ? `Rama: ${en.rama}` : undefined,
  ].filter((x): x is string => !!x && x.trim() !== '')
  return definidos([['Entidad — caracterización', partes.length ? partes.join(' · ') : undefined]])
}

// El adaptador solo agrega avisos cuando no pudo leer la lista de documentos; el texto lo confirma sin ambigüedad.
function esAvisoDeDocumentos(avisos: ReadonlyArray<string>): boolean {
  return avisos.some((a) => /documento|anexo|adjunto|archivo|descarga/i.test(a))
}

function documentosDe(d: DetalleContrato): Campo[] {
  if (d.documentos.length > 0) {
    const lineas = d.documentos.map((doc) => `${doc.nombre} — ${doc.ruta}`)
    return [[`Documentos y rutas de descarga (${d.documentos.length})`, lineas.join('\n')]]
  }
  // Si la lectura falló, el aviso va al pie: nunca se presenta un fallo como «no hay documentos».
  if (esAvisoDeDocumentos(d.avisos)) return []
  return [['Documentos y rutas de descarga', 'La ficha original no lista documentos descargables.']]
}

function enlacesDe(d: DetalleContrato, enlaceBase: string): Campo[] {
  // El original puede repetir el mismo enlace de la ficha base: esa duplicación exacta se omite.
  const fichaOriginal = d.fichaOriginal && d.fichaOriginal !== enlaceBase ? d.fichaOriginal : undefined
  const expediente = d.expediente && d.expediente !== enlaceBase ? d.expediente : undefined
  return definidos([
    ['Ficha original del contrato', fichaOriginal],
    ['Expediente SECOP II', expediente],
    ['Identificador OCDS', d.ocid],
  ])
}

export function fichaDetalladaDe(
  c: Contrato,
  d: DetalleContrato,
  descriptor: DescriptorFuente,
  conjunto: string,
): Ficha {
  const { publicados, ausentes } = separarCampos(camposBase(c, descriptor, conjunto))
  const enlaceBase = enlaceDe(c, conjunto)
  const ampliados = [
    ...planeacionDe(d.planeacion),
    ...procesoDe(d.proceso),
    ...condicionesDe(d.condiciones),
    ...adjudicacionDe(d.adjudicacion),
    ...contratoDe(c, d.contrato),
    ...ejecucionDe(d.ejecucion),
    ...entidadDe(d.entidad),
    ...documentosDe(d),
    ...enlacesDe(d, enlaceBase),
  ]
  const avisos = d.avisos.map((a) => `Aviso de la capa ampliada: ${a}`)
  return {
    fuente: { clave: descriptor.clave, nombre: descriptor.nombre },
    titulo: `Contrato ${c.referencia ?? c.id} — ${c.entidad}`,
    campos: [...publicados, ...ampliados],
    pie: [...pieBase(ausentes, descriptor), ...avisos, ADVERTENCIA_AMPLIADA],
  }
}
