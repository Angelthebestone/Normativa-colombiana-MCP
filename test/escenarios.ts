/**
 * Las llamadas que fijan el contrato del servidor. Corren en orden en UN proceso:
 * las que leen una norma ya leída prueban que se sirve de la caché.
 *
 * `creg-174-leer` va primero porque es la primera llamada que consulta SUIN: el disyuntor abre con su
 * fallo y las siguientes lo declaran degradado, igual que en la suite anterior hacía `creg-174-buscar`.
 */
export type Escenario = { readonly nombre: string; readonly herramienta: string; readonly argumentos: Record<string, unknown> }

export const ESCENARIOS: ReadonlyArray<Escenario> = [
  { nombre: 'creg-174-leer', herramienta: 'norma', argumentos: { tipo: 'resolución', numero: '174', anio: '2021', institucion: 'creg' } },
  { nombre: 'creg-resoluciones-2021', herramienta: 'norma', argumentos: { institucion: 'creg', tipo: 'resolución', anio: '2021' } },
  { nombre: 'creg-174-buscar-en-texto', herramienta: 'norma', argumentos: { tipo: 'resolución', numero: '174', anio: '2021', institucion: 'creg', buscar: 'excedentes' } },
  { nombre: 'ley-909-art-5', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', articulos: ['5'] } },
  { nombre: 'ley-909-articulos', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', articulos: ['5', '6', '999'] } },
  { nombre: 'ley-909-historial', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', seccion: 'historial' } },
  { nombre: 'codigo-comercio-191', herramienta: 'norma', argumentos: { tipo: 'código de comercio', articulos: ['191'] } },
  { nombre: 'teletrabajo', herramienta: 'norma', argumentos: { palabras: 'teletrabajo' } },
  { nombre: 'tema-teletrabajo', herramienta: 'norma', argumentos: { tema: 'teletrabajo', limite: 5 } },
  { nombre: 'tema-teletrabajo-tipo', herramienta: 'norma', argumentos: { tema: 'teletrabajo', tipo: 'ley', limite: 5 } },
  { nombre: 'tema-con-institucion', herramienta: 'norma', argumentos: { tema: 'teletrabajo', institucion: 'mintrabajo' } },
  { nombre: 'tema-sin-resultados', herramienta: 'norma', argumentos: { tema: 'qwertyzzz' } },
  { nombre: 'mintrabajo-teletrabajo', herramienta: 'norma', argumentos: { institucion: 'mintrabajo', palabras: 'teletrabajo' } },
  { nombre: 'mintrabajo-circular-listado', herramienta: 'norma', argumentos: { institucion: 'mintrabajo', tipo: 'circular' } },
  { nombre: 'constitucional-tutela', herramienta: 'buscar_jurisprudencia', argumentos: { termino: 'teletrabajo', limite: 5 } },
  { nombre: 'c-337-11-decision', herramienta: 'leer_providencia', argumentos: { corte: 'constitucional', cita: 'C-337/11', seccion: 'decision' } },
  { nombre: 't-099-24-buscar', herramienta: 'leer_providencia', argumentos: { corte: 'constitucional', cita: 'T-099/24', buscar: 'debido proceso' } },
  { nombre: 'consejo-radicado', herramienta: 'buscar_jurisprudencia_consejo_estado', argumentos: { radicado: '11001-03-28-000-2022-00132-00' } },
  { nombre: 'consejo-leer-por-id', herramienta: 'leer_providencia', argumentos: { corte: 'consejo_estado', id: '11001032800020220013200:1AD7C2BD025D4BA54240BE4138ECE4CDA497B87238B22D47211250BF7C6192A9', buscar: 'caducidad' } },
  { nombre: 'diario-oficial-ley-909', herramienta: 'buscar_diario_oficial', argumentos: { tipo: 'ley', numero: '909' } },
  { nombre: 'sic-buscar-garantia', herramienta: 'buscar_jurisprudencia_sic', argumentos: { texto: 'garantía', tipo_proceso: 'consumidor', limite: 3 } },
  { nombre: 'sic-leer-garantia', herramienta: 'leer_providencia', argumentos: { corte: 'sic', id: 'QkS5IYIBRbWQiLjBLMIU', buscar: 'garantía' } },
  { nombre: 'sic-leer-id-con-espacios', herramienta: 'leer_providencia', argumentos: { corte: 'sic', id: ' sic:QkS5IYIBRbWQiLjBLMIU' } },
  { nombre: 'sic-anio-corto', herramienta: 'buscar_jurisprudencia_sic', argumentos: { desde: 25 } },
  { nombre: 'sic-pagina-fuera', herramienta: 'buscar_jurisprudencia_sic', argumentos: { pagina: 501, limite: 20 } },
  { nombre: 'mintic-resolucion-227', herramienta: 'norma', argumentos: { institucion: 'mintic', palabras: 'resolución 227', limite: 3 } },
  { nombre: 'cancilleria-pasaporte', herramienta: 'norma', argumentos: { institucion: 'cancilleria', palabras: 'pasaporte', limite: 3 } },
  { nombre: 'cancilleria-leer-bloqueada', herramienta: 'norma', argumentos: { ref: 'sectorial:cancilleria:https://www.cancilleria.gov.co/normograma/compilacion/docs/resolucion_minrelaciones_3959_2020.htm' } },
  { nombre: 'minciencias-resolucion-0698', herramienta: 'norma', argumentos: { institucion: 'minciencias', palabras: 'resolución 0698', limite: 3 } },
  { nombre: 'ansv-resolucion-912', herramienta: 'norma', argumentos: { institucion: 'ansv', palabras: 'resolución 912', limite: 3 } },
  { nombre: 'ansv-resoluciones-listado', herramienta: 'norma', argumentos: { institucion: 'ansv', tipo: 'resolución', limite: 3 } },
  { nombre: 'dian-circular-factura', herramienta: 'norma', argumentos: { institucion: 'dian', tipo: 'circular', palabras: 'factura', limite: 3 } },
  { nombre: 'unidadvictimas-informe', herramienta: 'norma', argumentos: { institucion: 'unidadvictimas', tipo: 'informe', limite: 3 } },
  { nombre: 'mineducacion-sin-palabras', herramienta: 'norma', argumentos: { institucion: 'mineducacion' } },
  { nombre: 'mintrabajo-palabras-vacias', herramienta: 'norma', argumentos: { institucion: 'mintrabajo', palabras: 'de la', limite: 3 } },
  { nombre: 'error-tema-vacio', herramienta: 'norma', argumentos: { tema: '  ' } },
  { nombre: 'error-tema-con-numero', herramienta: 'norma', argumentos: { tema: 'teletrabajo', numero: '909' } },
  { nombre: 'error-tema-con-palabras', herramienta: 'norma', argumentos: { tema: 'teletrabajo', palabras: 'teletrabajo' } },
  { nombre: 'error-palabras-con-numero', herramienta: 'norma', argumentos: { palabras: 'teletrabajo', numero: '909' } },
  { nombre: 'error-palabras-con-ref', herramienta: 'norma', argumentos: { palabras: 'excedentes', ref: 'creg:docs/resolucion_creg_0174_2021.htm' } },
  { nombre: 'error-buscar-sin-norma', herramienta: 'norma', argumentos: { buscar: 'excedentes' } },
  { nombre: 'error-articulos-sin-norma', herramienta: 'norma', argumentos: { articulos: ['191'] } },
  { nombre: 'error-sin-nada', herramienta: 'norma', argumentos: {} },
]
