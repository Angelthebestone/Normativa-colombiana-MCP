/**
 * Las llamadas que fijan el contrato del servidor. Corren en orden en UN proceso:
 * las que leen una norma ya leída prueban que se sirve de la caché.
 */
export type Escenario = { readonly nombre: string; readonly herramienta: string; readonly argumentos: Record<string, unknown> }

export const ESCENARIOS: ReadonlyArray<Escenario> = [
  { nombre: 'creg-174-buscar', herramienta: 'buscar_normas', argumentos: { tipo: 'resolución', numero: '174', anio: '2021', institucion: 'creg' } },
  { nombre: 'creg-174-leer', herramienta: 'leer_norma', argumentos: { cita: 'Resolución CREG 174 de 2021' } },
  { nombre: 'creg-174-buscar-en-texto', herramienta: 'leer_norma', argumentos: { cita: 'Resolución CREG 174 de 2021', buscar: 'excedentes' } },
  { nombre: 'ley-909-art-5', herramienta: 'leer_norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', articulo: '5' } },
  { nombre: 'ley-909-historial', herramienta: 'leer_norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', seccion: 'historial' } },
  { nombre: 'codigo-comercio-191', herramienta: 'leer_norma', argumentos: { cita: 'art. 191 del Código de Comercio' } },
  { nombre: 'teletrabajo', herramienta: 'buscar_normas', argumentos: { palabras: 'teletrabajo' } },
  { nombre: 'mintrabajo-teletrabajo', herramienta: 'buscar_normas', argumentos: { institucion: 'mintrabajo', palabras: 'teletrabajo' } },
  { nombre: 'mintrabajo-circular-listado', herramienta: 'buscar_normas', argumentos: { institucion: 'mintrabajo', tipo: 'circular' } },
  { nombre: 'decreto-1625-2016', herramienta: 'buscar_normas', argumentos: { tipo: 'decreto', numero: '1625', anio: '2016' } },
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
  { nombre: 'mintic-resolucion-227', herramienta: 'buscar_normas', argumentos: { institucion: 'mintic', palabras: 'resolución 227', limite: 3 } },
  { nombre: 'cancilleria-pasaporte', herramienta: 'buscar_normas', argumentos: { institucion: 'cancilleria', palabras: 'pasaporte', limite: 3 } },
  { nombre: 'cancilleria-leer-bloqueada', herramienta: 'leer_norma', argumentos: { ref: 'sectorial:cancilleria:https://www.cancilleria.gov.co/normograma/compilacion/docs/resolucion_minrelaciones_3959_2020.htm' } },
  { nombre: 'minciencias-resolucion-0698', herramienta: 'buscar_normas', argumentos: { institucion: 'minciencias', palabras: 'resolución 0698', limite: 3 } },
  { nombre: 'ansv-resolucion-912', herramienta: 'buscar_normas', argumentos: { institucion: 'ansv', palabras: 'resolución 912', limite: 3 } },
  { nombre: 'ansv-resoluciones-listado', herramienta: 'buscar_normas', argumentos: { institucion: 'ansv', tipo: 'resolución', limite: 3 } },
  { nombre: 'dian-circular-factura', herramienta: 'buscar_normas', argumentos: { institucion: 'dian', tipo: 'circular', palabras: 'factura', limite: 3 } },
  { nombre: 'unidadvictimas-informe', herramienta: 'buscar_normas', argumentos: { institucion: 'unidadvictimas', tipo: 'informe', limite: 3 } },
  { nombre: 'mineducacion-sin-palabras', herramienta: 'buscar_normas', argumentos: { institucion: 'mineducacion' } },
  { nombre: 'mintrabajo-palabras-vacias', herramienta: 'buscar_normas', argumentos: { institucion: 'mintrabajo', palabras: 'de la', limite: 3 } },
]
