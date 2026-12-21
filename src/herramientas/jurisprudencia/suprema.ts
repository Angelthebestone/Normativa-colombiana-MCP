import * as suprema from '../../fuentes/jurisprudencia/suprema/index.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { CARACTERES_MINIMOS_DE_TEXTO } from '../../nucleo/parse/pdf.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { vacio } from '../../nucleo/respuesta/vacio.ts'
import type { Crudo } from './esquema.ts'
import { cargada, lectura, type Destino } from './lectura.ts'
import { anioDe, CAMPOS_DE_LECTURA, conAvisos, palabrasDe, soloAdmite, type Pedido } from './pedido.ts'

const POR_PAGINA = 10
const NORMAS_VISIBLES = 8
const SIN_SALA =
  'La Corte Suprema exige «sala» (Tutelas, Civil, Laboral o Penal): cada llamada mira UNA sala. Por ejemplo {corte:"suprema", palabras:"despido sin justa causa", sala:"Laboral"}.'

function destinoDe(ruta: string, sala: suprema.Sala): Destino {
  return {
    args: `corte="suprema", ruta="${ruta}", sala="${sala}"`,
    async cargar() {
      const texto = await suprema.leer(ruta, sala)
      if (!texto) return `No encontré una providencia en la ruta "${ruta}" dentro de la sala ${sala}. Comprueba que la ruta salga de una lista de jurisprudencia con corte="suprema" y que la sala sea la misma con la que apareció.`
      const cabecera = [`Corte Suprema de Justicia, sala ${sala}`, 'Fuente: Corte Suprema de Justicia', `Ruta: ${ruta}`]
      if (texto.length >= CARACTERES_MINIMOS_DE_TEXTO) return cargada(cabecera, texto)
      return `${cabecera.join('\n')}\n\nLa Corte Suprema registra esta providencia pero devolvió ${texto.length} caracteres de texto: NO significa que no diga nada. Búscala otra vez en su buscador y ábrela desde ahí.`
    },
  }
}

function lecturaDe(r: Crudo, ruta: string): Pedido {
  exigir(r.palabras === undefined, '«palabras» busca en la Suprema; para leer la providencia de esa ruta quita palabras y deja ruta y sala.')
  exigir(r.tema === undefined, '«tema» lista y no se combina con la ruta de una providencia: quita tema para leerla con ruta y sala.')
  exigir(r.sala, `Con corte="suprema" la lectura exige la sala, la misma con la que apareció. ${SIN_SALA}`)
  soloAdmite(r, 'suprema', 'una lectura', ['ruta', 'sala', ...CAMPOS_DE_LECTURA], 'Con la Suprema se lee con la ruta que devolvió una lista y su sala; sin ruta, busca con palabras o tema.')
  return lectura(r, destinoDe(ruta, r.sala))
}

function fichaDe(x: suprema.Providencia, sala: string): string {
  const resto = x.normasCitadas.length - NORMAS_VISIBLES
  return [
    `- ${x.titulo} (${x.clase || 'providencia'}, registrada el ${x.fecha})`,
    x.magistrado && `  Ponente: ${x.magistrado}`,
    x.normasCitadas.length
      ? `  Normas citadas (léelas con norma): ${x.normasCitadas.slice(0, NORMAS_VISIBLES).join(' · ')}${resto > 0 ? ` … y ${resto} más` : ''}`
      : '  (no declara normas citadas)',
    `  Texto completo: jurisprudencia con corte="suprema" y sala="${sala}" y ruta="${x.ruta}"`,
  ].filter(Boolean).join('\n')
}

async function escribirLista(f: suprema.Filtros, pagina: number): Promise<string> {
  let r = await suprema.buscar(f)
  const ampliada = !r.items.length && f.exacto && /\s/.test(f.palabras)
  if (ampliada) r = await suprema.buscar({ ...f, exacto: false })
  if (!r.items.length) {
    const probado = f.exacto ? 'Se buscó la frase exacta y también, al no haber nada, uniendo las palabras con OR. ' : ''
    return vacio(`providencias de la sala ${f.sala} sobre "${f.palabras}"`, `${probado}Prueba otra sala (Tutelas, Civil, Laboral, Penal), un término más general o quita el año.`)
  }
  const fin = f.desde + r.items.length
  const aviso = `AVISO: la frase exacta "${f.palabras}" no aparece en ninguna providencia de esta sala. Lo que sigue es una búsqueda AMPLIADA, con las palabras unidas por OR, así que puede incluir providencias que solo comparten alguna palabra suelta. Verifica la pertinencia de cada una antes de citarla.\n\n`
  const recuento = r.exacto
    ? `${r.total} providencia(s) contienen la frase exacta`
    : `~${r.total} providencia(s) con alguna de las palabras (el buscador las une con OR, así que este número NO mide pertinencia; repite con exacto=true para contar la frase)`
  const repetidas = `\n\nEsta página del buscador traía ${r.brutos} entradas y solo ${r.distintas} providencia(s) distintas: su índice guarda una entrada por ARCHIVO (.docx y .pdf, y a veces el ponente escrito de dos formas). Por eso avanzar con pagina rinde menos documentos nuevos de lo que sugiere el total.`
  return [
    `${alcance('suprema', `${r.items.length} providencia(s)`)}\n\n${ampliada ? aviso : ''}${recuento}, sala ${f.sala}; se muestran ${f.desde + 1}–${fin}.${r.brutos > r.distintas ? repetidas : ''}`,
    r.items.map((x) => fichaDe(x, f.sala)).join('\n'),
    ...(fin < r.total ? [`Quedan ${r.total - fin}: repite con pagina=${pagina + 1}.`] : []),
    'La fecha es la de REGISTRO de la providencia en el índice, no la de la providencia: esa se lee en su texto. Para citar usa el título o la referencia, no esta fecha.',
  ].join('\n\n')
}

export function pedidoSuprema(r: Crudo): Pedido {
  if (r.ruta !== undefined) return lecturaDe(r, r.ruta)
  exigir(r.desde === undefined && r.hasta === undefined, 'La Corte Suprema filtra por «anio», no por desde/hasta: usa anio="2019" y, para recorrer, pagina.')
  soloAdmite(
    r,
    'suprema',
    'una lista',
    ['palabras', 'tema', 'sala', 'anio', 'magistrado', 'exacto', 'pagina', 'limite'],
    'Busca con palabras o tema, una sala, y acota con anio, magistrado, exacto, pagina y limite; para leer una providencia usa su ruta y la misma sala.',
  )
  exigir(r.sala, SIN_SALA)
  exigir(r.palabras === undefined || r.tema === undefined, '«palabras» y «tema» listan de dos formas; la Suprema no tiene tesauro, así que usa una sola: palabras="despido sin justa causa".')
  const crudo = r.palabras ?? r.tema
  exigir(crudo !== undefined, 'Indica qué buscar con palabras o tema y en qué sala, por ejemplo {corte:"suprema", palabras:"despido sin justa causa", sala:"Laboral"}.')
  const palabras = palabrasDe(crudo).texto
  const anio = r.anio === undefined ? undefined : anioDe(r.anio, 'anio')
  const limite = r.limite ?? POR_PAGINA
  exigir(limite <= POR_PAGINA, `«limite» en la Corte Suprema llega a ${POR_PAGINA} por llamada: recibí ${limite}. Su buscador entrega páginas de 10: para ver más, avanza con pagina.`)
  const pagina = r.pagina ?? 1
  const filtros = { palabras, sala: r.sala, anio, magistrado: r.magistrado, exacto: r.exacto ?? true, desde: (pagina - 1) * limite, limite }
  const avisos = r.tema === undefined ? [] : [`La Corte Suprema no clasifica por tema: se buscó «${palabras}» como palabras.`]
  return { clase: 'lista', escribir: async () => conAvisos(avisos, await escribirLista(filtros, pagina)) }
}
