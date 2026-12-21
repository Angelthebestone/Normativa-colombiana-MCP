import { recordando } from '../../nucleo/cache/memoria.ts'
import type { Nodo } from '../../nucleo/html/index.ts'
import { segmentar } from '../../nucleo/norma/documento.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar, IMAGEN_NO_REPRODUCIDA, textoDe } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'
import { BASE_GESTOR } from './portal.ts'

type Enlace = { readonly rotulo: string; readonly ruta: string }

export type Norma = {
  readonly titulo: string
  readonly fechas: Readonly<Record<string, string>>
  readonly texto: string
  readonly anexos: ReadonlyArray<Enlace & { readonly articulo: string }>
}

// Cada anexo deja una marca en el texto: el artículo donde cae es su dueño.
function marcarAnexos(pagina: Nodo): Enlace[] {
  const enlaces: Enlace[] = []
  pagina.find('div.descripcion-contenido a[href^="documentos/"]').cada((a) => {
    const ruta = a.attr('href') ?? ''
    if (!/^documentos\/[A-Za-z0-9_.%()+-]+\.(?:pdf|docx?)$/i.test(ruta)) return
    const texto = colapsarEspacios(a.text())
    a.insertar(` ⟦ANEXO ${enlaces.length}⟧`, 'detras')
    enlaces.push({ rotulo: /^https?:/i.test(texto) || !texto ? ruta.slice('documentos/'.length) : texto, ruta })
  })
  return enlaces
}

function anexosPorArticulo(texto: string, enlaces: ReadonlyArray<Enlace>): Norma['anexos'] {
  if (!enlaces.length) return []
  const dueno = new Map(segmentar(texto).bloques.flatMap((b) => [...b.texto.matchAll(/⟦ANEXO (\d+)⟧/g)].map((m) => [Number(m[1]), b.rotulo] as const)))
  const unicos = new Map<string, Enlace & { articulo: string }>()
  enlaces.forEach((e, i) => {
    const articulo = dueno.get(i) ?? ''
    const clave = `${articulo}|${e.ruta}`
    if (!unicos.has(clave)) unicos.set(clave, { articulo, ...e })
  })
  return [...unicos.values()]
}

// El portal guarda el texto anterior y la jurisprudencia de cada artículo tras un botón.
function aplanarPestanas(pagina: Nodo): void {
  pagina.find('button[onclick*="mostrar_ocultar_jurisprudencia"]').cada((boton) => {
    const tarjeta = pagina.find(`#juris${/\((\d+)\)/.exec(boton.attr('onclick') ?? '')?.[1] ?? ''}`)
    tarjeta.children('.card-header').reemplazar()
    if (/norma anterior/i.test(boton.text())) {
      const primero = tarjeta.find('p').first()
      ;(primero.length ? primero : tarjeta).insertar('TEXTO ANTERIOR: ', 'dentro')
    }
    boton.reemplazar()
  })
}

export const leerNorma = recordando((html): Norma => {
  const pagina = cargar(html)
  const titulo = pagina.find('h2.titulo-norma').text().trim()
  if (!titulo) throw new CanarioError('no se encontró h2.titulo-norma')
  const fechas = pagina.find('#collapseOne p').mapa((p) => /^([^:]+):([\s\S]*)$/.exec(p.text().trim()))
  const enlaces = marcarAnexos(pagina)
  pagina.find('div.descripcion-contenido img, div.col-lg-9 img').cada((img) => {
    const src = img.attr('src')
    if (src) img.reemplazar(`${IMAGEN_NO_REPRODUCIDA} (tabla, fórmula o gráfico): ${new URL(src, `${BASE_GESTOR}/`)}]`)
  })
  aplanarPestanas(pagina)
  const marcado = textoDe(pagina.find('div.descripcion-contenido')) || textoDe(pagina.find('div.col-lg-9'))
  return {
    titulo,
    fechas: Object.fromEntries(fechas.map(([, campo, valor]) => [campo!.trim(), valor!.trim()])),
    texto: marcado.replace(/ ?⟦ANEXO \d+⟧/g, ''),
    anexos: anexosPorArticulo(marcado, enlaces),
  }
})
