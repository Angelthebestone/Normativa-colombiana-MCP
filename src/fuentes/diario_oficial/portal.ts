export const BASE = 'https://svrpubindc.imprenta.gov.co/diario/index.xhtml'

// Valores de <select name="tipoNorma_input"> leídos del portal el 2026-09-28.
export const TIPOS = {
  ACTA: '10',
  ACUERDO: '16',
  AUTO: '17',
  AVISO: '15',
  CIRCULAR: '13',
  CONCEPTO: '08',
  CONTRATOS: '33',
  DECRETO: '02',
  DIRECTIVA: '07',
  EDICTO: '05',
  EXTRACTOS: '47',
  LEY: '01',
  'LICITACIÓN': '11',
  'OBJECIÓN': '06',
  OTROS: '9999',
  PROYECTO: '2708',
  'PROYECTO DE ACTO LEGISLATIVO': '39',
  'RESOLUCIÓN': '03',
  'RESOLUCIÓN EJECUTIVA': '04',
} as const
export type TipoNorma = keyof typeof TIPOS

export type Diario = {
  numero: string
  tipoEdicion: string
  fecha: string
}

export type Opciones = {
  numero?: string | undefined
  desde?: string | undefined
  hasta?: string | undefined
  /** Solo filtra acompañado de `numeroNorma` (medido el 2026-09-28). */
  tipo?: TipoNorma | undefined
  numeroNorma?: string | undefined
  limite?: number | undefined
}

export type Resultado = { items: Diario[]; total: number }

/** Filas por página del portal (medido el 2026-09-28). */
export const POR_PAGINA = 10
export const MAXIMO = 50
