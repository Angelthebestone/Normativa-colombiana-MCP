/** Adaptador de Posiciones y Conceptos Jurídicos Internos de la Superservicios (SIJ). */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { deListado, porAnio, porTexto, todosLosCampos, type Pagina } from '../listado.ts'

const BASE = 'https://normograma.superservicios.gov.co/sij/'
const PORTAL = 'https://normograma.superservicios.gov.co/'
const LISTADO = `${BASE}posiciones_listado_sij.html`

function extraerSuperservicios(p: Pagina): ActoSectorial[] {
  const tarjetas = p.$('.contenedor-documento')
  if (!tarjetas.length) {
    throw new CanarioError('el SIJ de Superservicios ya no trae tarjetas .contenedor-documento en posiciones_listado_sij.html')
  }
  const items: ActoSectorial[] = []
  tarjetas.each((_, el) => {
    const $c = p.$(el)
    const onclick = $c.attr('onclick') ?? ''
    const rel = onclick.match(/'([^']+\.(?:pdf|htm|html))'/i)?.[1]
    const titulo = colapsarEspacios($c.find('.id-documento').text())
    const epigrafe = colapsarEspacios($c.find('.epigrafe-documento').text())
    if (!rel || !titulo) return

    const m = titulo.match(/^([A-Za-zÁÉÍÓÚáéíóúñÑ]+)\s+(\d[\d-]*)\s+de\s+(\d{4})/i)
    const anio = m?.[3] ?? titulo.match(/\b((?:19|20)\d{2})\b/)?.[1] ?? ''
    items.push({
      tipo: m?.[1] ?? 'Concepto',
      numero: m?.[2] ?? '',
      anio,
      fecha: anio,
      epigrafe: epigrafe ? `${titulo} — ${epigrafe}` : titulo,
      url: new URL(rel, BASE).toString(),
    })
  })
  if (!items.length) {
    throw new CanarioError('las tarjetas del SIJ de Superservicios ya no contienen enlaces onclick legibles')
  }
  return items
}

export const superservicios = deListado({
  id: 'superservicios',
  nombre: 'Superintendencia de Servicios Públicos Domiciliarios',
  sector: 'servicios públicos domiciliarios (acueducto, alcantarillado, aseo, energía y gas)',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Memorando', 'Concepto'],
  areas: ['Derecho de los Servicios Públicos Domiciliarios'],
  cobertura:
    'Consulta las 676 Posiciones y Conceptos Jurídicos Internos publicados en el Sistema de Información Jurídica ' +
    '(SIJ) de la Superservicios en PDF.',
  limitaciones:
    'El portal principal www.superservicios.gov.co bloquea peticiones automáticas con Incapsula WAF y el compilado ' +
    'externo de conceptos unificados en normograma.info responde HTTP 500 (medido el 2026-12-15), por lo que esta ' +
    'fuente solo consulta los memorandos/posiciones en PDF alojados en normograma.superservicios.gov.co/sij/. ' +
    'Algunos PDF son escaneados (se entregan como imágenes) y la vigencia declarada en el epígrafe es literal del portal.',
  advertencia:
    'Cubre las posiciones jurídicas internas del SIJ de Superservicios en PDF; no incluye el portal principal bloqueado por WAF ni afirma vigencia.',
  canario: 'institucion="superservicios", palabras="acueducto", limite=3',
  paginas: () => [{ url: LISTADO }],
  leer: extraerSuperservicios,
  filtrar: (xs, o) => porAnio(porTexto(xs, o.texto, todosLosCampos), o.anio),
  recorte: 'local',
  aviso: 'limite',
})
