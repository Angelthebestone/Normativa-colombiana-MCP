import { NOMBRES_DE_MES } from '../../nucleo/fecha.ts'
import { refATexto } from '../../nucleo/norma/consulta.ts'
import { lineaDeNivel } from '../../nucleo/norma/jerarquia.ts'
import { nombreCanonico } from '../../nucleo/norma/cita_oficial.ts'
import { completarDelSenado } from './completar.ts'
import { publicacionIncoherente } from '../../nucleo/norma/identidad.ts'
import { avisoPaginasSinTexto } from '../../nucleo/pdf/ilegibles.ts'
import { providenciasSobre } from './jurisprudencia_suin.ts'
import { cargarNorma, VIGENCIA_SIN_SUIN, type Cargada } from './cargada.ts'
import { destinoDe, type Destino } from './destino.ts'
import type { PedidoLectura, Respuesta } from './pedido.ts'
import { leerEscaneo } from './escaneo.ts'
import { leerDelSenado } from './senado.ts'
import { vista } from './vista.ts'
import { fechasDeFicha, vacanciaDe } from './vacancia.ts'

const fechaLarga = (iso: string): string => {
  const [a = '', m = '', d = ''] = iso.split('-')
  return `${Number(d)} de ${NOMBRES_DE_MES[Number(m) - 1] ?? ''} de ${a}`
}

function avisoDeVacancia(c: Cargada): string {
  const v = vacanciaDe(c.lectura.texto, fechasDeFicha(c.lectura.ficha))
  if (v.tipo !== 'aun_no_rige' && v.tipo !== 'aun_no_rige_en_parte') return ''
  const aviso = `AÚN NO RIGE según su cláusula de vigencia: «${v.clausula}» (desde el ${fechaLarga(v.desde)}).`
  return v.tipo === 'aun_no_rige' ? aviso : `PARTE DE ESTA NORMA ${aviso}`
}

function citaOficial(c: Cargada): string {
  const cita = c.lectura.cita
  if (!cita) return ''
  const faltan = cita.faltan.length ? ` (no consta en la ficha: ${cita.faltan.join(', ')})` : ''
  return `Cita oficial: ${cita.cita}${faltan}`
}

type DestinoRef = Extract<Destino, { clase: 'ref' }>

const avisoDeFechas = (c: Cargada): string => publicacionIncoherente(c.identidad?.anio, c.lectura.ficha, c.lectura.texto)

function cabeceraCompleta(c: Cargada, d: DestinoRef): string {
  return [
    nombreCanonico(d.hallazgo?.titulo ?? c.lectura.titulo),
    `Fuente: ${c.fuente}`,
    `URL: ${c.lectura.url}`,
    `ref: ${refATexto(d.ref)}`,
    citaOficial(c),
    lineaDeNivel(c.identidad?.tipo ?? d.hallazgo?.identidad?.tipo),
    c.estado ? `Estado: ${c.estado}` : '',
    c.vigencia?.completa ?? '',
    ...c.lectura.ficha,
    avisoDeVacancia(c),
    avisoDeFechas(c),
    ...d.avisos,
  ]
    .filter(Boolean)
    .join('\n')
}

// El detalle del disyuntor es ruido en la lectura compacta y no se repite si la vigencia ya dice que SUIN no está.
function avisoCompacto(aviso: string, vigencia: string | undefined): string {
  const fallo = /^No se pudo consultar: ([^(]+?)\s*\(/.exec(aviso)
  if (!fallo) return aviso
  if (vigencia === VIGENCIA_SIN_SUIN && /SUIN/.test(fallo[1]!)) return ''
  return `No se pudo consultar: ${fallo[1]}.`
}

/** Lo que no puede faltar aunque no se pida la cabecera: vacancia, vigencia publicada, estado y fallos. */
function avisosCriticos(c: Cargada, d: DestinoRef): string {
  const vigencia = c.vigencia?.compacta
  return [avisoDeVacancia(c), avisoDeFechas(c), c.estado ? `Estado: ${c.estado}` : '', vigencia ?? '', ...d.avisos.map((a) => avisoCompacto(a, vigencia))]
    .filter(Boolean)
    .join('\n')
}

const procedencia = (c: Cargada, d: DestinoRef): string =>
  `${nombreCanonico(d.hallazgo?.titulo ?? c.lectura.titulo)} — ${c.fuente} — ${c.lectura.url} — ref: ${refATexto(d.ref)}`

function componer(c: Cargada, d: DestinoRef, completa: boolean, partes: ReadonlyArray<string>): string {
  const cuerpo = partes.filter(Boolean).join('\n')
  if (completa) return `${cabeceraCompleta(c, d)}\n${cuerpo}`
  return [avisosCriticos(c, d), cuerpo, procedencia(c, d)].filter(Boolean).join('\n')
}

function ignoradosEnSenado(p: PedidoLectura): string {
  const sobran = [
    p.buscar ? 'buscar' : '',
    p.seccion ? 'seccion' : '',
    p.desde > 0 ? 'desde' : '',
    p.cabecera ? 'cabecera' : '',
    p.exacto ? 'exacto' : '',
    p.paragrafos.clase === 'todos' ? '' : 'paragrafos',
    p.notas === 'resumen' ? '' : 'notas',
  ].filter(Boolean)
  return sobran.length ? `Se ignoró ${sobran.join(', ')}: este código se lee del Senado artículo por artículo, tal como lo publica.\n\n` : ''
}

/** Solo un PDF puede paginarse; manda `urlPdf`, porque la URL no siempre acaba en «.pdf» (`norma_pdf.php?i=…`). */
const hayPdfQuePaginar = (c: Cargada): boolean =>
  c.lectura.urlPdf !== undefined || /\.pdf($|[?#])/i.test(c.lectura.url)

function ignoradosEnEscaneo(p: PedidoLectura): string {
  const sobran = [p.articulos.length ? 'articulos' : '', p.buscar ? 'buscar' : '', p.seccion ? 'seccion' : '', p.paragrafos.clase === 'todos' ? '' : 'paragrafos'].filter(Boolean)
  return sobran.length
    ? `Se ignoró ${sobran.join(', ')}: un PDF escaneado se entrega por páginas y no se puede buscar ni recortar por artículo.`
    : ''
}

const SIN_PAGINAS = { clase: 'sin_texto' } as const

export async function escribirLectura(p: PedidoLectura): Promise<Respuesta> {
  const destino = await destinoDe(p)
  if (destino.clase === 'candidatas') return { clase: 'lista', texto: destino.texto }
  if (destino.clase === 'vacio') return { clase: 'lectura', texto: destino.texto }
  if (destino.clase === 'senado') {
    const nivel = lineaDeNivel(destino.codigo.tipo)
    const texto = await leerDelSenado(destino.codigo, p.articulos)
    return { clase: 'lectura', texto: `${ignoradosEnSenado(p)}${nivel ? `${nivel}\n` : ''}${texto}` }
  }
  const cargada = await cargarNorma(destino.ref, destino.hallazgo)
  const armar = (partes: ReadonlyArray<string>): string => componer(cargada, destino, p.cabecera, partes)
  if (p.seccion === 'jurisprudencia') {
    const sobra = [p.articulos.length ? 'articulos' : '', p.buscar ? 'buscar' : '', p.desde > 0 ? 'desde' : '']
    const ignorado = sobra.some(Boolean)
      ? `Se ignoró ${sobra.filter(Boolean).join(', ')}: seccion="jurisprudencia" lista lo que SUIN registra y no lee el texto.`
      : ''
    const providencias = await providenciasSobre(cargada.identidad ?? destino.hallazgo?.identidad)
    return { clase: 'lectura', texto: armar([ignorado, providencias]) }
  }
  // El texto pudo salir de un PDF distinto de la URL de la lectura (Gestor, Minenergia).
  const urlPdf = cargada.lectura.urlPdf ?? cargada.lectura.url
  const sinTexto = cargada.lectura.sinTexto
  if (sinTexto) {
    const ignorado = ignoradosEnEscaneo(p)
    const escaneo = hayPdfQuePaginar(cargada) ? await leerEscaneo(urlPdf, p.desde, refATexto(destino.ref)) : SIN_PAGINAS
    if (escaneo.clase === 'paginas') {
      return { clase: 'lectura', texto: armar([ignorado, escaneo.contenido.texto]), imagenes: escaneo.contenido.imagenes }
    }
    const motivo = escaneo.clase === 'fallo' ? `\n(Las páginas no se pudieron entregar como imágenes: ${escaneo.motivo}.)` : ''
    return { clase: 'lectura', texto: armar([ignorado, `${sinTexto}${motivo}`]) }
  }
  // El PDF pudo leer solo parte de sus páginas: decirlo antes del texto, no después.
  const sinLeer = cargada.lectura.ilegibles
  const aviso = sinLeer ? avisoPaginasSinTexto(sinLeer, (pagina) => `${urlPdf}#page=${pagina}`) : ''
  const completo = p.seccion ? { cargada, nota: '' } : await completarDelSenado(cargada, p.articulos)
  const cuerpo = vista(completo.cargada, {
    articulos: p.articulos,
    buscar: p.buscar,
    seccion: p.seccion,
    historialDesde: p.historialDesde,
    desde: p.desde,
    limite: p.limiteCaracteres,
    ref: refATexto(destino.ref),
    notas: p.notas,
    cabecera: p.cabecera,
    exacto: p.exacto,
    paragrafos: p.paragrafos,
  })
  return { clase: 'lectura', texto: armar([aviso, completo.nota, cuerpo]) }
}
