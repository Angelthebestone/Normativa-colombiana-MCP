/** Adaptador de normatividad aeronáutica de la Aerocivil (buscador Nexura). */
import { pedir } from '../../../nucleo/http/index.ts'
import { identidadDeTitulo } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial } from '../adaptador.ts'
import { porAnio } from '../listado.ts'

const BASE = 'https://www.aerocivil.gov.co'
const PORTAL = `${BASE}/normatividad`
const RESULTADOS = `${BASE}/normatividad/resultados/3D`

const TIPOS_NEXURA: Readonly<Record<string, string>> = {
  acuerdo: '31',
  anexo: '39',
  circular: '30',
  conpes: '40',
  convenio: '26',
  decision: '29',
  decreto: '2',
  guia: '35',
  ley: '1',
  norma: '38',
  protocolo: '32',
  rac: '13',
  resolucion: '43',
  sentencia: '28',
}

function tipoNexuraDe(tipo: string | undefined): string {
  if (!tipo) return ''
  const t = sinTildes(tipo).trim().toLowerCase()
  return TIPOS_NEXURA[t] ?? ''
}

function extraerAerocivil(html: string): ActoSectorial[] {
  const $ = cargar(html)
  if (!$('form[action*="resultados"]').length) {
    throw new CanarioError('el buscador de normatividad de Aerocivil ya no trae el formulario resultados')
  }
  const filas = $('table tr').filter((_, tr) => $(tr).find('td').length >= 6)
  const items: ActoSectorial[] = []
  filas.each((_, tr) => {
    const celdas = $(tr).find('td')
    const tipoCelda = colapsarEspacios(celdas.eq(0).text())
    const ident = colapsarEspacios(celdas.eq(1).text())
    const fechaTxt = colapsarEspacios(celdas.eq(2).text())
    const epigrafe = colapsarEspacios(celdas.eq(3).text())
    const entidad = colapsarEspacios(celdas.eq(4).text())
    const href = celdas.eq(5).find('a[href*="descargar"], a[href*="visorpdf"]').first().attr('href')?.trim() ?? ''
    if (!ident || !href) return

    const id = identidadDeTitulo(`${tipoCelda} ${ident}`) ?? identidadDeTitulo(ident)
    const fechaMatch = fechaTxt.match(/(\d{2})\/(\d{2})\/(\d{4})/)
    const fecha = fechaMatch ? `${fechaMatch[3]}-${fechaMatch[2]}-${fechaMatch[1]}` : ''
    const anio = id?.anio || fecha.slice(0, 4) || ident.match(/\b((?:19|20)\d{2})\b/)?.[1] || ''

    items.push({
      tipo: tipoCelda || id?.tipo || 'Norma',
      numero: id?.numero ?? '',
      anio,
      fecha: fecha || anio,
      epigrafe: [ident, entidad ? `(${entidad})` : '', epigrafe].filter(Boolean).join(' '),
      url: new URL(href, BASE).toString(),
    })
  })
  if (filas.length > 0 && !items.length) {
    throw new CanarioError('la tabla de resultados de Aerocivil trae filas pero ninguna con identificación y enlace descargable')
  }
  return items
}

export default regulador({
  id: 'aerocivil',
  nombre: 'Aeronáutica Civil (Aerocivil)',
  sector: 'aviación civil, Reglamentos Aeronáuticos de Colombia (RAC) y transporte aéreo',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'RAC', 'Circular', 'Decreto', 'Ley', 'Directiva'],
  areas: ['Derecho Aeronáutico'],
  cobertura:
    'Consulta el buscador público de normatividad aeronáutica de la Aerocivil (RAC, resoluciones, circulares, ' +
    'directivas, decretos y leyes aplicables al sector aéreo) con fecha de entrada en vigencia y epígrafe.',
  limitaciones:
    'La búsqueda devuelve la primera página de resultados y filtra el año en local. El portal redirige las descargas ' +
    'de PDF (loader.php?lFuncion=validar) a una validación interactiva que responde 403 en peticiones automáticas ' +
    '(medido el 2026-12-15): norma entrega los metadatos y el enlace oficial para abrir en el navegador.',
  advertencia:
    'Cubre el buscador de normatividad de Aerocivil (primera página); la descarga directa de PDF exige validación en navegador.',
  canario: 'institucion="aerocivil", palabras="aeronautica", limite=3',
  lectura: {
    modo: 'bloqueada',
    razon: 'el portal redirige la descarga de PDF (lFuncion=validar) a una validación interactiva que devuelve 403 (medido el 2026-12-15).',
    sugerencia: 'Abre el enlace oficial en el navegador o busca leyes y decretos nacionales por tipo, número y año sin institución.',
  },
  async buscar(opts) {
    const r1 = await pedir(PORTAL, 30_000)
    if (r1.status !== 200) throw new Error(`El portal de Aerocivil respondió ${r1.status}.`)
    const $1 = cargar(r1.cuerpo)
    const token = $1('input[name="sxToken"]').attr('value')?.trim() ?? ''
    if (!token) throw new CanarioError('el formulario de Aerocivil ya no entrega el campo sxToken')

    const form = new URLSearchParams({
      sxToken: token,
      'busqueda[epigrafe]': opts.texto?.trim() ?? '',
      'busqueda[tipoNorma]': tipoNexuraDe(opts.tipo),
    })
    const cabeceras: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(r1.cookies ? { Cookie: r1.cookies } : {}),
    }
    const r2 = await pedir(RESULTADOS, 30_000, 'text/html,*/*', cabeceras, form.toString())
    if (r2.status !== 200) throw new Error(`El buscador de Aerocivil respondió ${r2.status}.`)

    const items = porAnio(extraerAerocivil(r2.cuerpo), opts.anio)
    const limite = opts.limite ?? 10
    return {
      items: items.slice(0, limite),
      total: items.length,
      url: RESULTADOS,
    }
  },
})
