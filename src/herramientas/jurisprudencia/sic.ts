import * as sic from '../../fuentes/jurisprudencia/sic/index.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import type { Tramo } from '../../nucleo/parse/secciones.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { vacio } from '../../nucleo/respuesta/contenido.ts'
import { type Crudo, anioDe, CAMPOS_DE_LECTURA, palabrasDe, soloAdmite, type Pedido } from './pedido.ts'
import { cargada, lectura, noHallada, type Destino } from './lectura.ts'
import { loQueQueda } from './relatorias.ts'
import { VENTANA_MAXIMA } from '../../nucleo/http/elastic.ts'

const TOPE = 20
const TEMAS_VISIBLES = 4
const [ANIO_MINIMO, ANIO_MAXIMO] = [1900, 2100]
const ENTRE_ARCHIVOS = '\n\n'

export function destinoDe(idCrudo: string): Destino {
  const id = idCrudo.trim().replace(/^sic:/i, '').trim()
  return {
    args: `corte="sic", id="${idCrudo}"`,
    async cargar() {
      const doc = await sic.leer(id)
      if (!doc) return noHallada(`No existe una providencia con el id "${id}" en la relatoría de la SIC. El id sale de una búsqueda previa y distingue mayúsculas de minúsculas.`)
      const cabecera = [
        'Superintendencia de Industria y Comercio — Delegatura para Asuntos Jurisdiccionales',
        `${doc.tipoProvidencia} del ${doc.fecha}, expediente ${doc.expediente}`,
        'Fuente: relatoría de la SIC',
        `Visor: ${doc.url}`,
      ]
      const [primero, ...otros] = doc.archivos.filter((a) => a.texto)
      if (!primero) {
        return `${cabecera.join('\n')}\n\nLa relatoría no publica el texto de esta providencia: ábrela en el visor ${doc.url}. Que aquí no haya texto NO significa que la providencia no diga nada.`
      }
      const mudos = doc.archivos.length - otros.length - 1
      if (mudos) cabecera.push(`La relatoría no publica el texto de ${mudos} de los ${doc.archivos.length} archivos.`)
      if (!otros.length) return cargada(cabecera, primero.texto)
      const tramos: Tramo[] = []
      let texto = ''
      for (const a of [primero, ...otros]) {
        const inicio = texto ? texto.length + ENTRE_ARCHIVOS.length : 0
        tramos.push(...cargada([], a.texto).tramos.map((t) => ({ ...t, etiqueta: `${a.nombre} · ${t.etiqueta}`, desde: t.desde + inicio, hasta: t.hasta + inicio })))
        texto += `${texto ? ENTRE_ARCHIVOS : ''}${a.texto}`
      }
      return { cabecera, texto, tramos }
    },
  }
}

function tipoDe(valor: string | undefined): sic.TipoProvidencia | undefined {
  if (valor === undefined) return undefined
  const tipo = ({ sentencia: 'Sentencia', auto: 'Auto' } as const)[valor.trim().toLowerCase()]
  exigir(tipo, `«tipo» en la SIC es "sentencia" o "auto": recibí «${valor}».`)
  return tipo
}

function anioSic(valor: string | undefined, campo: string): number | undefined {
  if (valor === undefined) return undefined
  const anio = Number(anioDe(valor, campo))
  exigir(anio >= ANIO_MINIMO && anio <= ANIO_MAXIMO, `«${campo}» en la SIC va entre ${ANIO_MINIMO} y ${ANIO_MAXIMO}: recibí ${anio}.`)
  return anio
}

function filtrosComunes(r: Crudo): sic.Filtros {
  const { limite = 10, pagina = 1 } = r
  exigir(limite <= TOPE, `«limite» en la SIC llega a ${TOPE} por llamada: recibí ${limite}. El índice pagina con from/size: usa pagina para avanzar.`)
  const ultima = sic.paginaMaxima(limite)
  exigir(pagina <= ultima, `La página ${pagina} con limite ${limite} pide resultados más allá de los ${VENTANA_MAXIMA} que la SIC deja recorrer: con limite ${limite}, la página máxima es ${ultima}.`)
  return { tipoProvidencia: tipoDe(r.tipo), tipoProceso: r.tipo_proceso && sic.PROCESOS[r.tipo_proceso], pagina, limite }
}

const fichaDe = (p: sic.Providencia): string => {
  const resto = p.temas.length - TEMAS_VISIBLES
  return [
    `- ${p.tipoProvidencia} del ${p.fecha}, expediente ${p.expediente} — ${p.tipoProceso}`,
    p.temas.length > 0 && `  Temas: ${p.temas.slice(0, TEMAS_VISIBLES).join(' · ')}${resto > 0 ? ` · … y ${resto} más` : ''}`,
    `  Visor: ${p.url}`,
    `  ref: sic:${p.id}`,
  ].filter(Boolean).join('\n')
}

function filtrosDichos(f: sic.Filtros): string {
  const dichos = [
    f.tipoProceso && `proceso «${f.tipoProceso}»`,
    f.tipoProvidencia && `providencia «${f.tipoProvidencia}»`,
    (f.desde || f.hasta) && `años ${f.desde ?? '…'}–${f.hasta ?? '…'}`,
    f.tema && `tesauro «${f.tema}»`,
    f.expediente && `expediente «${f.expediente.anio}-${f.expediente.numero}»`,
  ].filter(Boolean)
  return dichos.length ? `\nFiltros aplicados: ${dichos.join('; ')}.` : ''
}

function escribirLista(f: sic.Filtros, { total, items }: Awaited<ReturnType<typeof sic.buscar>>, r: Crudo): string {
  const uso = alcance('sic_relatoria', `${items.length} providencia(s)`)
  const paginas = Math.ceil(total / f.limite)
  const expediente = f.expediente && `${f.expediente.anio}-${f.expediente.numero}`
  if (!items.length && total) return `${uso}\n\nLa búsqueda tiene ${total} providencia(s) y ${paginas} página(s), así que la ${f.pagina} no existe: repite con pagina entre 1 y ${paginas}.`
  if (!items.length) {
    const de = expediente ? ` con el expediente "${expediente}"` : f.tema ? ` en el tesauro "${f.tema}"` : f.texto ? ` sobre "${f.texto}"` : ''
    return vacio(`providencias de la SIC${de}`, 'Prueba un término más general, otro tipo de proceso o quita el rango de años: la búsqueda mira el texto completo y el tesauro.', uso)
  }
  const inicio = (f.pagina - 1) * f.limite + 1
  const fin = inicio + items.length - 1
  return [
    uso,
    `${total} providencia(s) en total; se muestran ${inicio}–${fin} (página ${f.pagina} de ${paginas}).${filtrosDichos(f)}${f.texto || f.tema ? '' : ' Sin texto, van de la más reciente a la más antigua.'}`,
    expediente && `El expediente ${expediente} tiene ${total} providencia(s): no elijo por ti; lee la que busques con su id.`,
    items.map(fichaDe).join('\n'),
    expediente && (r.seccion ?? r.buscar ?? r.limite_caracteres) && 'Se ignoraron seccion/buscar/limite_caracteres: el expediente tiene varias providencias y esos campos necesitan el id de una.',
    loQueQueda(total, fin, f.pagina),
    'Para leer una: jurisprudencia con corte="sic" e id=<la ref sin el prefijo «sic:»> o la ref entera. Acepta seccion, buscar, desde y limite_caracteres.',
    'Que un fallo aparezca aquí NO lo convierte en precedente ni dice si su doctrina sigue vigente: eso se lee en su texto.',
  ].filter(Boolean).join('\n\n')
}

function porExpediente(r: Crudo, valor: string): Pedido {
  exigir(r.palabras === undefined && r.tema === undefined, '«expediente» identifica un proceso y no se combina con palabras o tema: quita la búsqueda para ver sus providencias, o quita el expediente para buscar por texto.')
  exigir(r.desde === undefined && r.hasta === undefined, 'Con «expediente» el año ya va dentro de él (21-266213): quita desde/hasta y, si buscas por años, usa palabras con desde/hasta.')
  soloAdmite(
    r,
    {
      corte: 'sic',
      modo: 'una lista por expediente',
      permitidos: ['expediente', 'tipo', 'tipo_proceso', 'pagina', 'limite', 'seccion', 'buscar', 'limite_caracteres', 'notas', 'cabecera', 'exacto'],
      alternativa: 'El expediente solo admite tipo, tipo_proceso, pagina, limite y, si hay una sola providencia, seccion, buscar, exacto, limite_caracteres, notas y cabecera.',
    },
  )
  const [, anio, numero] = /^(\d{2})-(\d+)$/.exec(valor.trim()) ?? []
  exigir(anio && numero, `«expediente» de la SIC va como lo publica la relatoría: "21-266213" (dos dígitos de año, guion y número): recibí «${valor}».`)
  const f = { ...filtrosComunes(r), expediente: { anio, numero } }
  return {
    clase: 'lista',
    async escribir() {
      const hallado = await sic.buscar(f)
      const [unica] = hallado.items
      if (!unica || hallado.total !== 1) return escribirLista(f, hallado, r)
      const leida = await lectura({ seccion: r.seccion, buscar: r.buscar, limite_caracteres: r.limite_caracteres, notas: r.notas, cabecera: r.cabecera, exacto: r.exacto }, destinoDe(unica.id)).escribir()
      return { lectura: String(leida) }
    },
  }
}

function listaDe(r: Crudo): Pedido {
  soloAdmite(
    r,
    {
      corte: 'sic',
      modo: 'una lista',
      permitidos: ['palabras', 'tema', 'tipo', 'tipo_proceso', 'desde', 'hasta', 'pagina', 'limite'],
      alternativa: 'Busca con palabras o tema, filtra con tipo, tipo_proceso y los años de desde/hasta, y recorre con pagina y limite; para leer una providencia usa su id o su expediente.',
    },
  )
  exigir(r.palabras === undefined || r.tema === undefined, '«palabras» y «tema» listan de dos formas: «tema» usa el tesauro oficial de la SIC y «palabras», el texto completo. Usa una sola.')
  const [desde, hasta] = [anioSic(r.desde, 'desde'), anioSic(r.hasta, 'hasta')]
  exigir(!desde || !hasta || desde <= hasta, `El rango de años está invertido: desde ${desde} es posterior a hasta ${hasta}.`)
  const f = { ...filtrosComunes(r), texto: r.palabras && palabrasDe(r.palabras).texto, tema: r.tema && palabrasDe(r.tema).texto, desde, hasta }
  return { clase: 'lista', escribir: async () => escribirLista(f, await sic.buscar(f), r) }
}

export function pedidoSic(r: Crudo): Pedido {
  if (r.id === undefined) return r.expediente === undefined ? listaDe(r) : porExpediente(r, r.expediente)
  exigir(r.id.trim(), '«id» necesita el de una lista de la SIC (por ejemplo "QkS5IYIBRbWQiLjBLMIU"); con el expediente también se puede identificar: expediente="21-266213".')
  soloAdmite(r, { corte: 'sic', modo: 'una lectura', permitidos: ['id', 'expediente', ...CAMPOS_DE_LECTURA], alternativa: 'Con la SIC se lee con el id o el expediente; para listar quita la identificación y usa palabras, tema o tipo_proceso.' })
  return lectura(r, destinoDe(r.id), r.expediente === undefined ? [] : ['Se usó id y se ignoró expediente: el id ya identifica la providencia.'])
}
