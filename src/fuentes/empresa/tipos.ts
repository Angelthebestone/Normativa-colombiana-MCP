export type FiltroEmpresa = { readonly nombre: string; readonly anio?: number }

/** Lo que admite una ficha además del NIT: el año, en las fuentes que publican por año. */
export type ExtraEmpresa = { readonly anio?: number } | undefined
