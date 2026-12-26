import { leerActo } from '../../nucleo/documento/lectura.ts'
import type { Hallazgo } from '../../nucleo/norma/consulta.ts'
import { refDe, type FuenteNorma } from '../../nucleo/norma/fuente.ts'
import { filtrarPorTipo, normalizarNumero, normalizarTipo, presentarTipo } from '../../nucleo/norma/identidad.ts'
import { LecturaBloqueadaError } from '../../nucleo/parse/errores.ts'
import type { ActoSectorial, Adaptador } from '../sectorial/adaptador.ts'

const CUANTOS_CON_NUMERO = 50

function hallazgo(entidad: string, emisor: string, a: ActoSectorial): Hallazgo {
  const rotulo = a.titulo ?? [presentarTipo(a.tipo), a.numero, a.anio ? `de ${a.anio}` : ''].filter(Boolean).join(' ')
  return {
    ref: { fuente: 'sectorial', entidad, url: a.url },
    titulo: `${rotulo} — ${emisor}`,
    resumen: a.epigrafe,
    url: a.url,
    emisor,
    identidad: a.numero && a.anio ? { tipo: normalizarTipo(a.tipo), numero: normalizarNumero(a.numero), anio: a.anio } : undefined,
    anio: a.anio || undefined,
  }
}

/** Un regulador del registro sectorial como fuente de la cascada de normas. */
export function deSectorial(a: Adaptador): FuenteNorma {
  const nombre = a.emisor ?? a.nombre
  return {
    clave: a.id,
    nombre,
    sola: a.sola,
    async buscar(c, pedidos) {
      const limite = c.numero && !a.limiteExacto ? CUANTOS_CON_NUMERO : pedidos
      const r = await a.buscar({ texto: c.numero ?? c.palabras, numero: c.numero, anio: c.anio, tipo: c.tipo, limite })
      const actos = filtrarPorTipo(r.items, c.tipo)
      const utiles = actos.some((x) => !c.anio || !x.anio || x.anio === c.anio)
      const hayMas = !c.numero && utiles && (r.total ?? 0) > r.items.length && actos.length === r.items.length && !r.nota?.includes('se muestran')
      const recorte = hayMas ? `Coinciden ${r.total}; se muestran ${r.items.length}. ${r.items.length < CUANTOS_CON_NUMERO ? 'Sube limite para ver más' : 'Afina las palabras, el tipo o el año'}.` : ''
      return {
        hallazgos: actos.filter((x) => x.url).map((x) => hallazgo(a.id, nombre, x)),
        cobertura: a.notaDeBusqueda ?? ('advertencia' in a ? a.advertencia : a.cobertura),
        limitaciones: 'limitaciones' in a && !a.notaDeBusqueda ? a.limitaciones : undefined,
        nota: [r.nota, recorte].filter(Boolean).join(' ') || undefined,
      }
    },
    async leer(ref) {
      const { url } = refDe(ref, 'sectorial')
      if (a.bloqueada) {
        const { razon, sugerencia } = a.bloqueada
        throw new LecturaBloqueadaError(`${a.nombre} bloquea la lectura automática de sus documentos: ${razon} Abre el enlace oficial en el navegador: ${url}. ${sugerencia}`)
      }
      return a.leer ? a.leer(url) : leerActo({ nombre, dominios: a.dominios }, url)
    },
  }
}

export { listarEureka, temaAnlaDe, TEMAS_ANLA, type EntradaAnla, type SeccionAnla } from '../sectorial/portales/energia.ts'
