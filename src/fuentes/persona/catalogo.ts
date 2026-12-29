import type { Portal } from '../../nucleo/dominios/portal.ts'
import { CONALPE } from './conalpe/index.ts'
import { COPNIA } from './copnia/index.ts'
import { CVLAC } from './cvlac/index.ts'
import { JCC } from './jcc/index.ts'
import { PEP } from './pep/index.ts'
import { SIGEP } from './sigep/index.ts'
import { SIRNA } from './sirna/index.ts'
import type { FiltroPersona } from './seleccion.ts'

export type { FiltroPersona } from './seleccion.ts'

export const PORTALES_PERSONA: ReadonlyArray<Portal<FiltroPersona>> = [JCC, PEP, SIGEP, CVLAC, SIRNA, COPNIA, CONALPE]
