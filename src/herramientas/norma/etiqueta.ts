import { codigoPorNombre } from '../../nucleo/norma/codigos.ts'

// Lo que se pidió, no lo que se encontró: un elemento que falla o que devuelve candidatas también dice
// qué se le pidió. Se compone solo con la identificación y los artículos, que es lo que distingue una
// petición de otra dentro de un lote.
type DatosDeLaNorma = {
  readonly tipo?: string | undefined
  readonly numero?: string | undefined
  readonly anio?: string | undefined
  readonly institucion?: string | undefined
  readonly ref?: string | undefined
  readonly articulos?: ReadonlyArray<string> | undefined
}

const mayuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1)

function listaDeArticulos(articulos: ReadonlyArray<string>): string {
  if (articulos.length === 0) return ''
  if (articulos.length === 1) return `, art. ${articulos[0] ?? ''}`
  return `, arts. ${articulos.slice(0, -1).join(', ')} y ${articulos[articulos.length - 1] ?? ''}`
}

function identificacion(p: DatosDeLaNorma): string {
  const ref = p.ref?.trim()
  if (ref) return `ref "${ref}"`
  const tipo = p.tipo?.trim()
  const codigo = tipo ? codigoPorNombre(tipo) : undefined
  if (codigo) return codigo.nombre
  const numero = p.numero?.trim()
  const anio = p.anio?.trim()
  const institucion = p.institucion?.trim()
  const quien = tipo ? mayuscula(tipo) : 'Norma'
  if (numero) {
    return `${quien} ${numero}${anio ? ` de ${anio}` : ''}${institucion ? ` (${institucion})` : ''}`
  }
  if (tipo && anio) return `${quien} de ${anio}`
  if (tipo) return `${quien}${institucion ? ` (${institucion})` : ''}`
  if (institucion) return `Normas de ${institucion}`
  return 'norma sin identificar'
}

export function etiquetaDe(p: DatosDeLaNorma): string {
  return `${identificacion(p)}${listaDeArticulos(p.articulos ?? [])}`
}
