import { argumentosDeReanudacion } from '../../nucleo/respuesta/lectura.ts'
import { cargarProvidencia } from './cargada.ts'
import type { ParamsLectura, Respuesta, ViaLectura } from './pedido.ts'
import { vista } from './vista.ts'

function argsDe(via: ViaLectura): string {
  switch (via.corte) {
    case 'constitucional':
      return via.identidad
        ? `corte="constitucional", tipo="${via.identidad.tipo}", numero="${via.identidad.numero}", anio="${via.identidad.anio}"`
        : `corte="constitucional", ruta="${via.ruta}"`
    case 'suprema':
      return `corte="suprema", ruta="${via.ruta}", sala="${via.sala}"`
    case 'consejo_estado':
      return `corte="consejo_estado", id="${via.id}"`
    case 'sic':
      return `corte="sic", id="${via.id}"`
    default: {
      const olvidada: never = via
      throw new Error(`No hay reanudación para la corte ${JSON.stringify(olvidada)}`)
    }
  }
}

function reanudar(via: ViaLectura, p: ParamsLectura, desde: number): string {
  const args = [argsDe(via)]
  if (p.seccion && !p.buscar) args.push(`seccion="${p.seccion}"`)
  const ajustes = { buscar: p.buscar, exacto: p.exacto, notas: p.notas, cabecera: p.cabecera, limite: p.limiteCaracteres }
  return `jurisprudencia con ${[...args, ...argumentosDeReanudacion(ajustes)].join(', ')}, desde=${desde}`
}

export async function escribirLectura(via: ViaLectura, p: ParamsLectura): Promise<Respuesta> {
  const destino = await cargarProvidencia(via)
  if (destino.clase === 'respuesta') return { clase: 'lectura', texto: destino.texto }
  const aviso = p.avisos.length ? `${p.avisos.join(' ')}\n` : ''
  return {
    clase: 'lectura',
    texto:
      aviso +
      vista(destino.prov, {
        seccion: p.seccion,
        buscar: p.buscar,
        desde: p.desde,
        limite: p.limiteCaracteres,
        notas: p.notas,
        cabecera: p.cabecera,
        exacto: p.exacto,
        reanudar: (desde) => reanudar(via, p, desde),
      }),
  }
}
