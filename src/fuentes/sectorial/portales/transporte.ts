import { leerActo } from '../../../nucleo/documento/lectura.ts'
import { fechaDmy, primerAnio } from '../../../nucleo/fecha.ts'
import { formulario, pedir, pedirOk } from '../../../nucleo/http/index.ts'
import type { Lectura } from '../../../nucleo/norma/fuente.ts'
import { identidadDeTitulo, normalizarNumero, tipoCompatible, filtrarPorTipo } from '../../../nucleo/norma/identidad.ts'
import { ArgumentoInvalidoError, CanarioError, LecturaBloqueadaError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { paraComparar } from '../../../nucleo/parse/texto.ts'
import { esActoDePersonal, regulador, actosDe, celdasDe, conTexto, deListado, delAnioPedido, identificar, indiceAnual, limpio, porAnio, porTexto, type ResultadoSectorial } from '../adaptador.ts'
import { actosCompilados, conOtrasVias } from '../compilacion.ts'
import { cancilleria, comoCancilleria } from './normogramas.ts'

const SUPER = 'https://www.supertransporte.gov.co/index.php'

export const supertransporte = deListado({
  id: 'supertransporte',
  nombre: 'Superintendencia de Transporte',
  cobertura: 'transporte, tránsito e infraestructura; tipos: Resolución, Circular.',
  advertencia: 'Cubre las resoluciones y circulares que la Supertransporte publica por año en su portal (resoluciones generales y circulares). NO cubre la Biblioteca Jurídica (un iframe a una aplicación con backend de acceso restringido), ni las circulares conjuntas con otras entidades, ni documentos sin listado anual. Los enlaces son PDF: con la ref se lee su texto o, si es un escaneo, sus páginas como imagen.',
  portal: `${SUPER}/transparencia-normatividad/`,
  async paginas({ anio }) {
    const publicadas = await indiceAnual('la Supertransporte', `${SUPER}/resoluciones-generales/`, 'a[href*="/resoluciones-generales/"]')
    return delAnioPedido('La Supertransporte', publicadas, anio).map(({ url }) => ({ url, plazo: 60_000 }))
  },
  extraer: (p) =>
    actosDe(p, {
      filas: '.tab-resolutions .resolution',
      base: SUPER,
      falta: 'no se encontró el listado de resoluciones (.tab-resolutions .resolution)',
      ninguna: 'el listado de resoluciones no trajo ninguna fila con enlace',
      enlace: 'a.boton-enlace-activo[href*="/documentos/"]',
      repetidos: true,
      leer(fila) {
        const titulo = limpio(fila.find('a.boton-enlace-activo[href*="/documentos/"]').first())
        const parrafos = fila.find('p').mapa((x) => limpio(x)).filter(Boolean)
        const fecha = parrafos.find((t) => /\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/i.test(t)) ?? ''
        return {
          tipo: /\b(resoluci[oó]n|circular|decreto|ley)\b/i.exec(titulo)?.[1] ?? 'Resolución',
          numero: /(?:resoluci[oó]n|circular|decreto|ley)\s*(?:n[°o]\.?|no\.?)?\s*([\d]{2,6})/i.exec(titulo)?.[1],
          anio: primerAnio(`${titulo} ${fecha}`),
          fecha: fecha.replace(/^Fecha de resoluci[oó]n:\s*/i, ''),
          epigrafe: parrafos.find((t) => t !== fecha) ?? '',
        }
      },
    }),
  filtrar: (xs, { texto, tipo }) => filtrarPorTipo(porTexto(xs, texto), tipo),
  enOrdenDelPortal: true,
})

const DIMAR = 'https://www.dimar.mil.co'
const PORTAL_DIMAR = `${DIMAR}/normatividad/Resoluci%C3%B3n`

export const dimar = deListado({
  id: 'dimar',
  nombre: 'Dirección General Marítima (DIMAR)',
  cobertura: 'Consulta las resoluciones generales de la Dirección General Marítima (DIMAR), incluidas las incorporaciones y modificaciones al Reglamento Marítimo Colombiano (REMAC), en PDF con texto seleccionable.',
  limitaciones: 'Cubre únicamente resoluciones publicadas en /normatividad/Resolución (de 20 en 20 por página, filtrando en servidor por año y palabra clave combine); leyes y decretos marítimos externos no figuran aquí y no afirma vigencia.',
  portal: PORTAL_DIMAR,
  paginas: ({ texto, anio }) => [{ url: conTexto(PORTAL_DIMAR, { combine: texto, ano: anio }) }],
  extraer: (p) =>
    actosDe(p, {
      filas: '.card-normative',
      base: DIMAR,
      falta: p.url === PORTAL_DIMAR ? `la página de normatividad de DIMAR (${p.url}) ya no contiene tarjetas .card-normative` : undefined,
      enlace: 'a.button[href$=".pdf"], a[href*="/sites/default/files/"]',
      leer(fila) {
        const encabezado = limpio(fila.find('.card-normative__header'))
        const resumen = limpio(fila.find('.card-normative__paragraph'))
        const epigrafe = [encabezado, resumen].filter(Boolean).join(' — ')
        const { numero, anio } = identificar(encabezado, 'resoluci[oó]n')
        return epigrafe ? { tipo: 'Resolución', numero: normalizarNumero(numero), anio: anio || primerAnio(resumen), epigrafe } : null
      },
    }),
  filtrar: (xs, { anio }) => porAnio(xs, anio),
  enOrdenDelPortal: true,
})

const AEROCIVIL = 'https://www.aerocivil.gov.co'
const PORTAL_AEROCIVIL = `${AEROCIVIL}/normatividad/`
const TIPOS_AEROCIVIL: Readonly<Record<string, string>> = {
  acuerdo: '31', anexo: '39', circular: '30', conpes: '40', convenio: '26', decision: '29', decreto: '2', guia: '35', ley: '1', norma: '38', protocolo: '32', rac: '13', resolucion: '43', sentencia: '28',
}

/** La página de resultados; con dos búsquedas seguidas el portal a veces redirige a la portada (302): se repite una vez con otra sesión. */
async function resultadosDeAerocivil(campos: Readonly<Record<string, string>>, queda = 1): Promise<string> {
  const inicio = await pedirOk('El portal de Aerocivil', PORTAL_AEROCIVIL, { abreSesion: true })
  const token = cargar(inicio.cuerpo).find('input[name="sxToken"]').attr('value')?.trim()
  if (!token) throw new CanarioError('el formulario de Aerocivil ya no entrega el campo sxToken')
  const url = `${PORTAL_AEROCIVIL}resultados/3D`
  const r = await pedir(url, formulario({ sxToken: token, ...campos }, inicio.cookies))
  if (r.status === 302 && queda) return resultadosDeAerocivil(campos, queda - 1)
  if (r.status !== 200) throw new Error(`El buscador de Aerocivil respondió ${r.status} al pedir ${url}.`)
  return r.cuerpo
}

async function buscarEnAerocivil({ texto = '', tipo = '', anio, limite }: { texto?: string; tipo?: string; anio?: string; limite: number }): Promise<ResultadoSectorial> {
  const pagina = cargar(await resultadosDeAerocivil({ 'busqueda[epigrafe]': texto, 'busqueda[tipoNorma]': TIPOS_AEROCIVIL[paraComparar(tipo)] ?? '' }))
  if (!pagina.find('form[action*="resultados"]').length) throw new CanarioError('el buscador de normatividad de Aerocivil ya no trae el formulario resultados')
  const actos = actosDe({ raiz: pagina }, {
    filas: pagina.find('table tr').filter((tr) => tr.find('td').length >= 6),
    base: AEROCIVIL,
    ninguna: 'la tabla de resultados de Aerocivil trae filas pero ninguna con identificación y enlace descargable',
    enlace: (tr) => tr.find('td').eq(5).find('a[href*="descargar"], a[href*="visorpdf"]').attr('href'),
    repetidos: true,
    leer(tr) {
      const [rotulo = '', ident = '', dia = '', resumen, entidad] = celdasDe(tr)
      if (!ident) return null
      const id = identidadDeTitulo(`${rotulo} ${ident}`) ?? identidadDeTitulo(ident)
      const numero = id?.numero || /^\s*([A-Z0-9-]+)\b/i.exec(ident)?.[1]
      const fecha = fechaDmy(dia)
      return { tipo: rotulo || id?.tipo, numero, anio: id?.anio || fecha.slice(0, 4) || primerAnio(ident), fecha, epigrafe: [ident, entidad && `(${entidad})`, resumen].filter(Boolean).join(' ') }
    },
  })
  const items = porAnio(actos, anio)
  return { items: items.slice(0, limite), total: items.length }
}

async function leerAerocivil(pedida: string): Promise<Lectura> {
  if (/cancilleria\.gov\.co/i.test(pedida) && cancilleria.leer) return cancilleria.leer(comoCancilleria(pedida))
  if (/lServicio=Tools2\b/i.test(pedida) || /lFuncion=validar\b/i.test(pedida)) {
    throw new LecturaBloqueadaError(
      `Aerocivil redirige la descarga de PDF a una validación interactiva y su robots.txt prohíbe lServicio=Tools2 (medido el 2026-12-30). Abre el enlace oficial en el navegador: ${pedida}. Si el acto está en la compilación jurídica de la Cancillería, búscalo por número y año con institucion="aerocivil".`,
    )
  }
  return leerActo({ nombre: 'Aeronáutica Civil (Aerocivil)', dominios: [AEROCIVIL, 'https://cancilleria.gov.co', 'https://www.cancilleria.gov.co'] }, pedida)
}

export const aerocivil = regulador({
  id: 'aerocivil',
  nombre: 'Aeronáutica Civil (Aerocivil)',
  cobertura: 'Consulta el buscador público de normatividad aeronáutica de la Aerocivil (RAC, resoluciones, circulares, directivas, decretos y leyes aplicables al sector aéreo) con fecha de entrada en vigencia y epígrafe.',
  limitaciones: 'La búsqueda devuelve la primera página de resultados y filtra el año en local. El PDF del portal redirige a validación y robots.txt prohíbe lServicio=Tools2 (medido el 2026-12-30): no se pide esa ruta. Si el mismo acto está en la compilación jurídica de la Cancillería, la ref apunta a ese texto; si no está, la lectura informa el bloqueo y el enlace oficial. La búsqueda usa /normatividad/resultados/3D.',
  portal: PORTAL_AEROCIVIL,
  dominiosDocumento: [AEROCIVIL, 'https://cancilleria.gov.co', 'https://www.cancilleria.gov.co'],
  async buscar(o) {
    const base = await buscarEnAerocivil(o)
    return o.texto ? conOtrasVias(base, o, [() => actosCompilados({ nombre: 'Aerocivil', patron: /aeron/i }, o)]) : base
  },
  leer: leerAerocivil,
})

const ANSV = 'https://ansv.gov.co'
const LISTADOS_ANSV: ReadonlyArray<readonly [string, string]> = [['Ley', 'leyes'], ['Decreto', 'decretos'], ['Resolución', 'resoluciones'], ['Acuerdo', 'acuerdos']]

function listadosAnsv(tipo: string | undefined): typeof LISTADOS_ANSV {
  if (!tipo) return LISTADOS_ANSV
  const uno = LISTADOS_ANSV.find(([t]) => tipoCompatible(tipo, t))
  if (!uno) throw new ArgumentoInvalidoError(`La ANSV no publica el tipo "${tipo}" en esta fuente. Usa uno de: ${LISTADOS_ANSV.map(([t]) => t).join(', ')}.`)
  return [uno]
}

export const ansv = deListado({
  id: 'ansv',
  nombre: 'Agencia Nacional de Seguridad Vial',
  cobertura: 'seguridad vial: tránsito, transporte y siniestralidad; tipos: Ley, Decreto, Resolución, Acuerdo.',
  advertencia: 'Solo cubre los cuatro listados por tipo del portal (leyes, decretos, resoluciones y acuerdos); quedan fuera sus circulares, conceptos, manuales, proyectos y el normograma consolidado. Los actos de personal (nombramientos, encargos, licencias) se omiten y la respuesta dice cuántos. Los documentos son PDF o ZIP; cuando una fila enlaza varios archivos se usa el primero y los anexos no se descargan. El tipo, el número y la fecha son los del portal; el año sale de la fecha de expedición. El texto se busca con el filtro del portal y el año se filtra en local: el selector de año del portal solo llega a 2023 aunque publica actos de 2026 (medido el 2026-12-04). Cada página del portal trae 10 filas por listado. No publica vigencia.',
  portal: `${ANSV}/normativa/normograma`,
  paginas: ({ texto, tipo }) => listadosAnsv(tipo).map(([t, ruta]) => ({ url: conTexto(`${ANSV}/normativa/${ruta}`, { combine: texto }), tipo: t })),
  extraer(p) {
    if (!p.raiz.find('#normativas-list').length && p.html.includes('views-exposed-form-normativas')) return []
    return actosDe(p, {
      filas: '#normativas-list',
      base: ANSV,
      falta: `el listado de ${p.tipo} de la ANSV (${new URL(p.url).pathname}) ya no trae sus filas (#normativas-list)`,
      enlace: (f) => f.find('.normativa-field-archivo a[href]').attr('href')?.split(',')[0] || f.find('.normativa-field-path a[href]').attr('href') || p.url,
      repetidos: true,
      leer(f) {
        const numero = limpio(f.find('.normativa-field-numero').first())
        const titulo = limpio(f.find('.normativa-field-title').first())
        if (!numero && !titulo) return null
        const fecha = (f.find('.normativa-field-expedicion time').attr('datetime') ?? '').slice(0, 10)
        const [cabecera = '', ...resto] = titulo.split(':')
        const epigrafe = (numero && cabecera.includes(numero) && resto.join(':').trim()) || titulo
        return { tipo: limpio(f.find('.normativa-field-tipo').first()) || p.tipo, numero, anio: fecha.slice(0, 4), fecha, epigrafe }
      },
    })
  },
  filtrar: (xs, { anio }) => porAnio(xs, anio),
  descartar: (a) => esActoDePersonal(a.epigrafe),
  fusionar: true,
  declara: (p) => Number(/Resultados \d+\s*-\s*\d+ de (\d+)/.exec(p.html)?.[1] ?? 0),
  total: ({ declarado }) => declarado.reduce<number>((a, b = 0) => a + b, 0) || undefined,
  nota({ fusionadas, descartados }, { texto, anio, tipo }) {
    const listados = listadosAnsv(tipo)
    return [
      `Se consultaron ${listados.length === 1 ? `el listado de ${listados[0]![1]}` : 'los listados de leyes, decretos, resoluciones y acuerdos'}.`,
      'El portal pagina de 10 en 10 y se leyó la página 1 de cada listado: el total es el del portal; afina las palabras, el tipo o el año para llegar al resto.',
      texto && 'El texto se busca con el filtro del portal (combine).',
      anio && 'El año se filtra en local sobre las filas descargadas.',
      descartados && `${descartados} acto(s) de personal omitido(s).`,
      fusionadas && `${fusionadas} duplicado(s) fusionado(s).`,
    ].filter(Boolean).join(' ')
  },
})
