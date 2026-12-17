// Lo que se pidió, no lo que se encontró; la corte va siempre porque decide qué identificación aplica.
type DatosDeLaProvidencia = {
  /** El texto crudo: un `corte` inválido es un error del elemento y la etiqueta lo repite tal cual. */
  readonly corte?: string | undefined
  readonly tipo?: string | undefined
  readonly numero?: string | undefined
  readonly anio?: string | undefined
  readonly ruta?: string | undefined
  readonly sala?: string | undefined
  readonly radicado?: string | undefined
  readonly id?: string | undefined
  readonly expediente?: string | undefined
  readonly seccion?: string | undefined
  readonly buscar?: string | undefined
}

const CORTE: Readonly<Record<string, string>> = {
  constitucional: 'Constitucional',
  suprema: 'Corte Suprema',
  consejo_estado: 'Consejo de Estado',
  sic: 'SIC',
}

function identificacion(p: DatosDeLaProvidencia): string {
  const tipo = p.tipo?.trim()
  const numero = p.numero?.trim()
  const anio = p.anio?.trim()
  if (tipo && numero) return `${tipo}-${numero}${anio ? ` de ${anio}` : ''}`
  const radicado = p.radicado?.trim()
  if (radicado) return `radicado ${radicado}`
  const id = p.id?.trim()
  if (id) return `id ${id}`
  const expediente = p.expediente?.trim()
  if (expediente) return `expediente ${expediente}`
  const ruta = p.ruta?.trim()
  if (ruta) return `ruta "${ruta}"`
  if (numero) return `providencia ${numero}`
  return 'providencia sin identificar'
}

function matices(p: DatosDeLaProvidencia): ReadonlyArray<string> {
  const partes: string[] = []
  const sala = p.sala?.trim()
  if (sala) partes.push(`sala ${sala}`)
  const seccion = p.seccion?.trim()
  if (seccion) partes.push(`seccion "${seccion}"`)
  const buscar = p.buscar?.trim()
  if (buscar) partes.push(`buscar "${buscar}"`)
  return partes
}

export function etiquetaDe(p: DatosDeLaProvidencia): string {
  const cruda = p.corte?.trim() ?? ''
  const corte = Object.hasOwn(CORTE, cruda) ? CORTE[cruda] : cruda
  return [corte || 'corte sin identificar', identificacion(p), ...matices(p)].join(', ')
}
