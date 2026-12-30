import * as consejo from '../../fuentes/jurisprudencia/consejoestado/index.ts'
import { radicadoOMuere } from '../../nucleo/citas/index.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { avisoSinTexto, CARACTERES_MINIMOS_DE_TEXTO } from '../../nucleo/parse/pdf.ts'
import { avisoPaginasSinTexto } from '../../nucleo/pdf/ilegibles.ts'
import { ROTULO_SECCION, SECCIONES } from '../../nucleo/parse/secciones.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { vacio } from '../../nucleo/respuesta/contenido.ts'
import { type Crudo, CAMPOS_DE_LECTURA, conAvisos, palabrasDe, soloAdmite, type Pedido } from './pedido.ts'
import { cargada, lectura, noHallada, type Cargada, type Destino } from './lectura.ts'
import { recortado } from '../../nucleo/parse/texto.ts'

const POR_PAGINA = 10
const PARA_LEER = 'Para leer una: jurisprudencia con corte="consejo_estado" e id=<el de la entrada>. El id no caduca.'

// SAMAI publica cada voto como documento propio («…ACLARACIONDEV….pdf»); un auto que aclara una sentencia no lleva «DEV».
const VOTO_EN_FICHERO = /(ACLARACION|SALVAMENTO)(?:PARCIAL)?DEV/i
// En mayúscula inicial y en un documento que no resuelve: una sentencia cita votos y relaciona a quienes los firman.
const VOTO_AL_ABRIR = /^[ \t]*(Aclaraci[óo]n|ACLARACI[ÓO]N|Salvamento|SALVAMENTO)(?:[ \t]+(?:parcial|PARCIAL))?[ \t]+(?:de|DE)[ \t]+(?:voto|VOTO)[ \t]+(?:del|de la|de los|DEL|DE LA|DE LOS)[ \t]+(?:[Mm]agistrad|[Cc]onsejer|MAGISTRAD|CONSEJER)/m
const ARRANQUE = 1_500

/** Si el documento es un voto particular y no la providencia: su sección y el aviso que lo dice. */
export function votoAparte({ texto, fichero }: { readonly texto: string; readonly fichero: string }): { readonly clave: 'salvamentos' | 'aclaraciones'; readonly aviso: string } | undefined {
  const voto = VOTO_EN_FICHERO.exec(fichero)?.[1] ?? (SECCIONES.decision.test(texto) ? undefined : VOTO_AL_ABRIR.exec(texto.slice(0, ARRANQUE))?.[1])
  if (!voto) return undefined
  const clave = /^salvamento/i.test(voto) ? 'salvamentos' : 'aclaraciones'
  return { clave, aviso: `ATENCIÓN: este documento es ${clave === 'salvamentos' ? 'un salvamento' : 'una aclaración'} de voto publicado aparte, no la providencia ni la doctrina de la Sala.` }
}

function vistaDe(cabecera: ReadonlyArray<string>, doc: consejo.Documento): Cargada {
  const { texto } = doc
  const voto = votoAparte(doc)
  if (!voto) return cargada(cabecera, texto)
  const { clave, aviso } = voto
  return { cabecera: [...cabecera, aviso], texto, tramos: [{ clave, etiqueta: ROTULO_SECCION[clave], desde: 0, hasta: texto.length }] }
}

export function destinoDe(id: consejo.IdProvidencia): Destino {
  return {
    args: `corte="consejo_estado", id="${id}"`,
    async cargar() {
      const hallada = await consejo.leer(id)
      if (!hallada) return noHallada(`No se pudo volver a localizar la providencia ${id}: el buscador por radicado de SAMAI no la devolvió, lo que no prueba que no exista. Repite la lista que la dio, o jurisprudencia con corte="consejo_estado" y ese radicado, y usa un id de los que salgan.`)
      const { prov, doc } = hallada
      if (!doc) return noHallada(`SAMAI lista la providencia ${id} pero su visor no entregó el documento. Ficha: ${prov.url}`)
      const cabecera = [
        `Consejo de Estado — radicado ${prov.radicado}${doc.fichero ? ` — ${doc.fichero}` : ''}`,
        'Fuente: Consejo de Estado (SAMAI)',
        `Ficha del proceso: ${prov.url}`,
        avisoPaginasSinTexto(doc.ilegibles, () => prov.url),
      ].filter(Boolean)
      if (doc.texto.length >= CARACTERES_MINIMOS_DE_TEXTO) return vistaDe(cabecera, doc)
      const motivo = doc.texto
        ? avisoSinTexto(doc.texto.length, prov.url)
        : 'Esta actuación no se sirve como PDF (viene comprimida o en otro formato), así que aquí no hay texto que extraer. Ábrela desde la ficha de arriba. Que no haya texto NO dice nada sobre lo que resuelve.'
      return `${cabecera.join('\n')}\n\n${motivo}`
    },
  }
}

function lineasDeTitulaciones(ts: ReadonlyArray<consejo.Titulacion>): string[] {
  return ts.flatMap((t, i) => {
    const previo = ts[i - 1]
    const repetida = previo?.problema === t.problema && previo.respuesta === t.respuesta
    return [
      repetida ? '' : `  · Problema jurídico: ${recortado(t.problema, 400)}`,
      repetida || !t.respuesta ? '' : `    Respuesta: ${t.respuesta}`,
      t.nota && `    Nota de relatoría: ${recortado(t.nota, 300)}`,
    ]
  })
}

/** Una ficha por radicado, con sus documentos dentro. */
function fichasDe(items: ReadonlyArray<consejo.Providencia>): string[] {
  const grupos = new Map<string, consejo.Providencia[]>()
  for (const p of items) grupos.set(p.radicado, [...(grupos.get(p.radicado) ?? []), p])
  return [...grupos.values()].map((suyos) => {
    const p = suyos[0]!
    return [
      `- ${p.radicado}${p.clase ? ` (${p.clase})` : ''}`,
      p.fecha && `  Fecha del proceso: ${p.fecha}`,
      p.sala && `  Sala: ${p.sala}`,
      p.ponente && `  Ponente: ${p.ponente}`,
      p.actor || p.demandado ? `  ${p.actor} contra ${p.demandado || '(sin demandado)'}` : '',
      `  Ficha del proceso: ${p.url}`,
      ...suyos.flatMap((d) => [d.id ? `  id: ${d.id}` : '', ...lineasDeTitulaciones(d.titulaciones)]),
    ].filter(Boolean).join('\n')
  })
}

const paraLeer = (items: ReadonlyArray<consejo.Providencia>): string[] => (items.some((x) => x.id) ? [PARA_LEER] : [])

// Una página puede quedar vacía por el filtro local de términos, no solo por pasarse del final.
function sinEnEstaPagina(paginas: number, o: { readonly limite: number; readonly pagina: number }): string {
  if (!paginas) return 'Prueba con un término más general.'
  const tiene = `La búsqueda tiene unas ${paginas} página(s) de ${o.limite}`
  if (o.pagina > paginas) return `${tiene}: pide una anterior.`
  const sigue = o.pagina < paginas ? ` prueba pagina=${o.pagina + 1} o` : ''
  return `${tiene}, pero ninguna de esta trae todos los términos en su problema jurídico, respuesta o nota:${sigue} repite con exacto=false.`
}

async function escribirLista(texto: string, o: { readonly limite: number; readonly pagina: number; readonly exacto: boolean }): Promise<string> {
  const { pagina } = o
  const { items, paginas, ampliada, nota } = await consejo.buscar(texto, o)
  if (!items.length) {
    return vacio(`providencias del Consejo de Estado sobre "${texto}" en la página ${pagina}`, sinEnEstaPagina(paginas, o), alcance('consejo', '0 providencias'))
  }
  const fichas = fichasDe(items)
  const cuantas = items.length === fichas.length ? `${items.length} providencia(s)` : `${items.length} documento(s) de ${fichas.length} radicado(s)`
  return [
    alcance('consejo', `${items.length} providencia(s)`),
    `Página ${pagina} de ${paginas > 1 ? 'unas ' : ''}${paginas}${o.exacto && !ampliada ? ' (con la frase exacta)' : ''} en el Consejo de Estado; se muestran ${cuantas}.${nota ? `\n${nota}` : ''}`,
    ...fichas,
    ...(pagina < paginas ? [`Hay más: repite con pagina=${pagina + 1}.`] : []),
    `${items.some((x) => x.id) ? `${PARA_LEER} ` : ''}La fecha es la del PROCESO; la de la providencia se lee en su texto. Cita por el radicado, que se busca en ${consejo.BUSCADOR}.${paginas > 1 ? ' SAMAI pagina por problema jurídico: un radicado puede repetirse entre páginas.' : ''}`,
  ].join('\n\n')
}

async function escribirRadicado(pedido: string): Promise<string> {
  const r = radicadoOMuere(pedido)
  const cabecera = `Radicado ${r.formateado}\n${r.componentes}`
  if (r.corporacion === 'corte-suprema') {
    return `${alcance()}\n\n${cabecera}\n\nLa Corte Suprema NO permite buscar por radicado: su buscador no expone ese campo (el radicado solo aparece dentro del texto). Búscalo por materia con jurisprudencia con corte="suprema" y localízalo dentro del texto con buscar.`
  }
  const items = await consejo.porRadicado(r.formateado)
  const comun = [
    alcance('consejo', `${items.length} titulada(s)`),
    cabecera,
    'Con radicado se devuelven TODAS las providencias tituladas del proceso: exacto, pagina y limite no aplican.',
  ]
  if (!items.length) {
    const falta = `SAMAI no tiene ninguna providencia TITULADA de este radicado. Tres cosas, juntas: solo titula una PARTE de sus providencias; que no aparezca NO significa que el proceso no exista; y el estado del proceso no está en este MCP: consúltalo en ${consejo.BUSCADOR} o en la Consulta de Procesos de la Rama Judicial.`
    return [...comun, falta].join('\n\n')
  }
  const noFijan = 'Los dígitos no fijan una alta corte: lo encontrado está en el buscador del Consejo, que conoce procesos nacidos en tribunales; eso no lo hace asunto suyo.'
  return [
    ...comun,
    ...(r.corporacion === 'desconocida' ? [noFijan] : []),
    ...fichasDe(items),
    'SAMAI titula una PARTE de sus providencias: que falte un documento aquí no dice que el proceso no lo tenga.',
    ...paraLeer(items),
  ].join('\n\n')
}

function porRadicado(r: Crudo, radicado: string): Pedido {
  soloAdmite(r, { corte: 'consejo_estado', modo: 'una lista por radicado', permitidos: ['radicado'], alternativa: 'Con radicado se devuelven TODAS las providencias tituladas del proceso: no lleva palabras, exacto, pagina ni limite. Quita esos campos.' })
  return { clase: 'lista', escribir: () => escribirRadicado(radicado) }
}

export function pedidoConsejo(r: Crudo): Pedido {
  if (r.id !== undefined) {
    const destino = destinoDe(consejo.idDeTexto(r.id))
    soloAdmite(r, {
      corte: 'consejo_estado',
      modo: 'una lectura',
      permitidos: ['id', 'radicado', ...CAMPOS_DE_LECTURA],
      alternativa: 'Con el Consejo se lee con el id de una lista (o el radicado, que devuelve las providencias del proceso); para buscar por texto, usa palabras sin id.',
    })
    return lectura(r, destino, r.radicado === undefined ? [] : ['Se usó id y se ignoró radicado: el id ya identifica la providencia dentro del proceso.'])
  }
  if (r.radicado !== undefined) return porRadicado(r, r.radicado)
  exigir(r.desde === undefined && r.hasta === undefined, 'El buscador del Consejo de Estado no expone filtro por fecha: quita desde/hasta y acota con palabras; para un proceso usa su radicado.')
  soloAdmite(r, { corte: 'consejo_estado', modo: 'una lista', permitidos: ['palabras', 'tema', 'exacto', 'pagina', 'limite'], alternativa: 'Busca con palabras o tema, y recorre con pagina y limite; para leer una providencia usa su id o el radicado del proceso.' })
  exigir(r.palabras === undefined || r.tema === undefined, '«palabras» y «tema» listan de dos formas; el Consejo no tiene tesauro, así que usa una sola: palabras="nulidad electoral".')
  const crudo = r.palabras ?? r.tema
  exigir(
    crudo !== undefined,
    'Indica qué buscar con palabras o tema, un radicado de 23 dígitos o el id de una providencia, por ejemplo {corte:"consejo_estado", palabras:"nulidad electoral"} o {corte:"consejo_estado", radicado:"11001-03-28-000-2022-00132-00"}.',
  )
  const { texto } = palabrasDe(crudo)
  const limite = r.limite ?? 5
  exigir(limite <= POR_PAGINA, `«limite» en el Consejo de Estado llega a ${POR_PAGINA} por llamada: recibí ${limite}. SAMAI pagina en bloques de ~10: para ver más, avanza con pagina.`)
  const avisos = r.tema === undefined ? [] : [`El Consejo de Estado no clasifica por tema: se buscó «${texto}» como palabras.`]
  return { clase: 'lista', escribir: async () => conAvisos(avisos, await escribirLista(texto, { limite, pagina: r.pagina ?? 1, exacto: r.exacto ?? true })) }
}
