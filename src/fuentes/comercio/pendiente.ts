import { noCubierto, type Mercado, type PortalMercado } from './tipos.ts'

type Sin = {
  readonly mercado: Mercado
  readonly clave: string
  readonly nombre: string
  readonly portal: string
}

/** Un mercado sin adaptador: todos sus bloques se declaran no cubiertos, con el enlace para mirarlo a mano. */
export function pendiente({ mercado, clave, nombre, portal }: Sin): PortalMercado {
  const sin = async () => noCubierto('Este mercado todavía no tiene consulta automática en esta versión.', portal)
  return {
    descriptor: { clave, dominio: 'comercio', nombre, portal, cobertura: 'Sin consulta automática todavía.', limitaciones: 'No se consulta ningún portal.', capacidades: ['ficha'] },
    mercado,
    idioma: 'el de la fuente',
    arancel: sin,
    impuestos: sin,
    requisitos: sin,
    sanciones: sin,
  }
}
