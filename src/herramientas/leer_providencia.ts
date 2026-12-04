import { ArgumentoInvalidoError } from '../nucleo/parse/errores.ts'
import { cargarProvidencia } from './leer_providencia/cargada.ts'
import { porCorte, type Parametros, type Resueltas } from './leer_providencia/esquema.ts'
import { vista } from './leer_providencia/vista.ts'

export { TITULO, DESCRIPCION, ANOTACIONES, schema } from './leer_providencia/esquema.ts'

function reanudar(r: Resueltas, desde: number): string {
  const args = [`corte="${r.corte}"`]
  if (r.corte === 'constitucional') {
    if (r.cita) args.push(`cita="${r.cita}"`)
    if (r.ruta) args.push(`ruta="${r.ruta}"`)
  }
  if (r.corte === 'suprema') args.push(`ruta="${r.ruta}"`, `sala="${r.sala}"`)
  if (r.corte === 'consejo_estado') args.push(`id="${r.id}"`)
  if (r.corte === 'sic') args.push(`id="${r.id}"`)
  if (r.seccion && !r.buscar) args.push(`seccion="${r.seccion}"`)
  if (r.buscar) args.push(`buscar="${r.buscar}"`)
  return `leer_providencia con ${args.join(', ')}, desde=${desde}`
}

function ignorados(r: Resueltas): string[] {
  const avisos: string[] = []
  if (r.buscar && r.seccion) {
    avisos.push(`Se ignoró seccion="${r.seccion}": buscar recorre la providencia entera y cada bloque va rotulado con su parte.`)
  }
  if (r.corte === 'constitucional' && r.ruta && r.cita) avisos.push(`Se usó ruta y se ignoró cita="${r.cita}".`)
  return avisos
}

function validada(p: Parametros): Resueltas {
  const r = porCorte.safeParse(p)
  if (r.success) return r.data
  throw new ArgumentoInvalidoError(r.error.issues.map((i) => i.message).join(' '))
}

export async function escribir(p: Parametros): Promise<string> {
  const r = validada(p)
  const destino = await cargarProvidencia(r)
  if (destino.clase === 'respuesta') return destino.texto
  const sobran = ignorados(r)
  const aviso = sobran.length ? `${sobran.join(' ')}\n\n` : ''
  return (
    aviso +
    vista(destino.prov, {
      seccion: r.seccion,
      buscar: r.buscar,
      desde: r.desde,
      limite: r.limite_caracteres,
      reanudar: (desde) => reanudar(r, desde),
    })
  )
}
