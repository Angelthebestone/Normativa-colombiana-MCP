import type { Tramo } from '../../nucleo/dominios/portal.ts'

/** Un objeto JSON de un portal: esos campos pueden venir y ninguno trae tipo hasta que se comprueba. */
export type Campos<K extends string> = Readonly<Partial<Record<K, unknown>>>

/** `fuente` es la pedida; sin ella se busca en todas y una fuente de índice lento puede no aplicar. */
export type FiltroDatos = { readonly palabras?: string; readonly tema?: string; readonly fuente?: string }

/** Lo que admite la consulta de un dataset además de su id. */
export type ConsultaDatos = { readonly desde?: string; readonly hasta?: string; readonly territorio?: string; readonly palabras?: string; readonly tramo: Tramo }
