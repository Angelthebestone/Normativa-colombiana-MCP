/**
 * Las llamadas que fijan el contrato del servidor. Corren en orden en UN proceso:
 * las que leen una norma ya leída prueban que se sirve de la caché.
 *
 * `creg-174-leer` va primero porque es la primera llamada que consulta SUIN: el disyuntor abre con su
 * fallo y las siguientes lo declaran degradado, igual que en la suite anterior hacía `creg-174-buscar`.
 */
// `soloGrabacion`: el escenario reproduce un portal averiado con una respuesta grabada a mano
// (JSON sin `data.hits`, página de mantenimiento con 200). Contra el portal sano no puede
// reproducirse, así que `test:red` lo omite.
export type Escenario = {
  readonly nombre: string
  readonly herramienta: string
  readonly argumentos: Record<string, unknown>
  readonly soloGrabacion?: true
}

export const ESCENARIOS: ReadonlyArray<Escenario> = [
  { nombre: 'creg-174-leer', herramienta: 'norma', argumentos: { tipo: 'resolución', numero: '174', anio: '2021', institucion: 'creg' } },
  { nombre: 'creg-resoluciones-2021', herramienta: 'norma', argumentos: { institucion: 'creg', tipo: 'resolución', anio: '2021' } },
  { nombre: 'creg-174-buscar-en-texto', herramienta: 'norma', argumentos: { tipo: 'resolución', numero: '174', anio: '2021', institucion: 'creg', buscar: 'excedentes' } },
  { nombre: 'ley-909-art-5', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', articulos: ['5'] } },
  { nombre: 'ley-909-art-5-desde', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', articulos: ['5'], desde: 5 } },
  { nombre: 'ley-909-articulos', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', articulos: ['5', '6', '999'] } },
  { nombre: 'ley-909-historial', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', seccion: 'historial' } },
  { nombre: 'ley-909-historial-desde', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', seccion: 'historial', historial_desde: 2019 } },
  { nombre: 'error-historial-desde-sin-seccion', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', historial_desde: 2019 } },
  { nombre: 'ley-909-historial-sin-cambios-desde', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', seccion: 'historial', historial_desde: 2030 } },
  { nombre: 'ley-909-jurisprudencia', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', seccion: 'jurisprudencia' } },
  { nombre: 'ley-909-jurisprudencia-con-articulos', herramienta: 'norma', argumentos: { tipo: 'ley', numero: '909', anio: '2004', seccion: 'jurisprudencia', articulos: ['5'] } },
  { nombre: 'codigo-comercio-191', herramienta: 'norma', argumentos: { tipo: 'código de comercio', articulos: ['191'] } },
  { nombre: 'teletrabajo', herramienta: 'norma', argumentos: { palabras: 'teletrabajo' } },
  { nombre: 'tema-teletrabajo', herramienta: 'norma', argumentos: { tema: 'teletrabajo', limite: 5 } },
  { nombre: 'tema-prueba-tipo', herramienta: 'norma', argumentos: { tema: 'prueba', tipo: 'ley' } },
  { nombre: 'tema-teletrabajo-tipo', herramienta: 'norma', argumentos: { tema: 'teletrabajo', tipo: 'ley', limite: 5 } },
  { nombre: 'tema-teletrabajo-concepto', herramienta: 'norma', argumentos: { tema: 'teletrabajo', tipo: 'concepto', limite: 6 } },
  { nombre: 'tema-con-institucion', herramienta: 'norma', argumentos: { tema: 'teletrabajo', institucion: 'mintrabajo' } },
  { nombre: 'tema-sin-resultados', herramienta: 'norma', argumentos: { tema: 'qwertyzzz' } },
  { nombre: 'mintrabajo-teletrabajo', herramienta: 'norma', argumentos: { institucion: 'mintrabajo', palabras: 'teletrabajo' } },
  { nombre: 'mintrabajo-circular-listado', herramienta: 'norma', argumentos: { institucion: 'mintrabajo', tipo: 'circular' } },
  { nombre: 'constitucional-tutela', herramienta: 'jurisprudencia', argumentos: { corte: 'constitucional', palabras: 'teletrabajo', limite: 5 } },
  { nombre: 'constitucional-tema-teletrabajo', herramienta: 'jurisprudencia', argumentos: { corte: 'constitucional', tema: 'teletrabajo', limite: 5 } },
  { nombre: 'constitucional-json-roto', herramienta: 'jurisprudencia', argumentos: { corte: 'constitucional', palabras: 'esquemaroto', limite: 5 }, soloGrabacion: true },
  { nombre: 'constitucional-nucleos', herramienta: 'jurisprudencia', argumentos: { corte: 'constitucional', palabras: 'proceso zzz', limite: 5 } },
  { nombre: 'constitucional-pagina-2', herramienta: 'jurisprudencia', argumentos: { corte: 'constitucional', palabras: 'teletrabajo', pagina: 2, limite: 5 } },
  { nombre: 'c-337-11-decision', herramienta: 'jurisprudencia', argumentos: { corte: 'constitucional', tipo: 'C', numero: '337', anio: '2011', seccion: 'decision' } },
  { nombre: 't-099-24-buscar', herramienta: 'jurisprudencia', argumentos: { corte: 'constitucional', tipo: 'T', numero: '099', anio: '2024', buscar: 'debido proceso' } },
  { nombre: 'constitucional-citada-por', herramienta: 'jurisprudencia', argumentos: { corte: 'constitucional', tipo: 'C', numero: '337', anio: '2011', seccion: 'citada_por', limite: 5 } },
  { nombre: 'suprema-tutelas-teletrabajo', herramienta: 'jurisprudencia', argumentos: { corte: 'suprema', palabras: 'teletrabajo', sala: 'Tutelas', limite: 3 } },
  { nombre: 'suprema-tema-teletrabajo', herramienta: 'jurisprudencia', argumentos: { corte: 'suprema', tema: 'teletrabajo', sala: 'Tutelas', limite: 3 } },
  { nombre: 'suprema-leer-ruta', herramienta: 'jurisprudencia', argumentos: { corte: 'suprema', ruta: '/var/www/html/Index/TUTELAS/PENAL/2024/Dra. Myriam Ávila Roldán/Sentencias/STP8730-2024.docx', sala: 'Tutelas' } },
  { nombre: 'consejo-texto', herramienta: 'jurisprudencia', argumentos: { corte: 'consejo_estado', palabras: 'nulidad electoral', limite: 5 } },
  { nombre: 'consejo-radicado', herramienta: 'jurisprudencia', argumentos: { corte: 'consejo_estado', radicado: '11001-03-28-000-2022-00132-00' } },
  { nombre: 'consejo-leer-por-id', herramienta: 'jurisprudencia', argumentos: { corte: 'consejo_estado', id: '11001032800020220013200:1AD7C2BD025D4BA54240BE4138ECE4CDA497B87238B22D47211250BF7C6192A9', buscar: 'caducidad' } },
  { nombre: 'diario-oficial-ley-909', herramienta: 'buscar_diario_oficial', argumentos: { tipo: 'ley', numero: '909' } },
  { nombre: 'sic-buscar-garantia', herramienta: 'jurisprudencia', argumentos: { corte: 'sic', palabras: 'garantía', tipo_proceso: 'consumidor', limite: 3 } },
  { nombre: 'sic-tema-garantia', herramienta: 'jurisprudencia', argumentos: { corte: 'sic', tema: 'garantía legal', limite: 3 } },
  { nombre: 'sic-expediente-buscar-seccion', herramienta: 'jurisprudencia', argumentos: { corte: 'sic', expediente: '21-266213', seccion: 'decision', buscar: 'garantía' } },
  { nombre: 'sic-expediente', herramienta: 'jurisprudencia', argumentos: { corte: 'sic', expediente: '21-266213' } },
  { nombre: 'sic-leer-garantia', herramienta: 'jurisprudencia', argumentos: { corte: 'sic', id: 'QkS5IYIBRbWQiLjBLMIU', buscar: 'garantía' } },
  { nombre: 'sic-leer-id-con-espacios', herramienta: 'jurisprudencia', argumentos: { corte: 'sic', id: ' sic:QkS5IYIBRbWQiLjBLMIU' } },
  { nombre: 'sic-anio-corto', herramienta: 'jurisprudencia', argumentos: { corte: 'sic', desde: 25 } },
  { nombre: 'sic-pagina-fuera', herramienta: 'jurisprudencia', argumentos: { corte: 'sic', pagina: 501, limite: 20 } },
  { nombre: 'error-palabras-con-identificacion', herramienta: 'jurisprudencia', argumentos: { corte: 'constitucional', tipo: 'C', numero: '337', anio: '2011', palabras: 'teletrabajo' } },
  { nombre: 'error-citada-por-fuera', herramienta: 'jurisprudencia', argumentos: { corte: 'suprema', palabras: 'despido', sala: 'Tutelas', seccion: 'citada_por' } },
  { nombre: 'error-suprema-sin-sala', herramienta: 'jurisprudencia', argumentos: { corte: 'suprema', palabras: 'despido' } },
  { nombre: 'mintic-resolucion-227', herramienta: 'norma', argumentos: { institucion: 'mintic', palabras: 'resolución 227', limite: 3 } },
  { nombre: 'cancilleria-pasaporte', herramienta: 'norma', argumentos: { institucion: 'cancilleria', palabras: 'pasaporte', limite: 3 } },
  { nombre: 'cancilleria-leer-bloqueada', herramienta: 'norma', argumentos: { ref: 'sectorial:cancilleria:https://www.cancilleria.gov.co/normograma/compilacion/docs/resolucion_minrelaciones_3959_2020.htm' } },
  { nombre: 'minciencias-resolucion-0698', herramienta: 'norma', argumentos: { institucion: 'minciencias', palabras: 'resolución 0698', limite: 3 } },
  { nombre: 'minciencias-acuerdo-1992-escaneo', herramienta: 'norma', argumentos: { ref: 'sectorial:minciencias:https://minciencias.gov.co/sites/default/files/upload/reglamentacion/Acuerdo-1-1992.pdf' } },
  { nombre: 'minciencias-acuerdo-1992-escaneo-buscar', herramienta: 'norma', argumentos: { ref: 'sectorial:minciencias:https://minciencias.gov.co/sites/default/files/upload/reglamentacion/Acuerdo-1-1992.pdf', buscar: 'acuerdo' } },
  { nombre: 'minciencias-acuerdo-1992-pagina-2', herramienta: 'norma', argumentos: { ref: 'sectorial:minciencias:https://minciencias.gov.co/sites/default/files/upload/reglamentacion/Acuerdo-1-1992.pdf', desde: 2 } },
  { nombre: 'minciencias-acuerdo-1992-fuera', herramienta: 'norma', argumentos: { ref: 'sectorial:minciencias:https://minciencias.gov.co/sites/default/files/upload/reglamentacion/Acuerdo-1-1992.pdf', desde: 6 } },
  { nombre: 'ansv-resolucion-912', herramienta: 'norma', argumentos: { institucion: 'ansv', palabras: 'resolución 912', limite: 3 } },
  { nombre: 'ansv-resoluciones-listado', herramienta: 'norma', argumentos: { institucion: 'ansv', tipo: 'resolución', limite: 3 } },
  { nombre: 'minenergia-retie', herramienta: 'norma', argumentos: { institucion: 'minenergia', palabras: 'RETIE', limite: 3 } },
  { nombre: 'minenergia-resoluciones-2024', herramienta: 'norma', argumentos: { institucion: 'minenergia', tipo: 'resolución', anio: '2024', limite: 3 } },
  { nombre: 'minenergia-listado', herramienta: 'norma', argumentos: { institucion: 'minenergia', limite: 3 } },
  { nombre: 'minenergia-leer-40654', herramienta: 'norma', argumentos: { ref: 'sectorial:minenergia:https://normativame.minenergia.gov.co/normatividad/7940/norma/' } },
  { nombre: 'minenergia-leer-83265-escaneo', herramienta: 'norma', argumentos: { ref: 'sectorial:minenergia:https://normativame.minenergia.gov.co/normatividad/6037/norma/' } },
  { nombre: 'error-minenergia-tipo', herramienta: 'norma', argumentos: { institucion: 'minenergia', tipo: 'zzz' } },
  { nombre: 'dian-circular-factura', herramienta: 'norma', argumentos: { institucion: 'dian', tipo: 'circular', palabras: 'factura', limite: 3 } },
  { nombre: 'anla-tema-licencia', herramienta: 'norma', argumentos: { institucion: 'anla', tema: 'licencia ambiental' } },
  { nombre: 'anla-tema-licencia-ley', herramienta: 'norma', argumentos: { institucion: 'anla', tema: 'licencia ambiental', tipo: 'ley' } },
  { nombre: 'anla-tema-licencia-pagina-2', herramienta: 'norma', argumentos: { institucion: 'anla', tema: 'licencia ambiental', desde: 20 } },
  { nombre: 'anla-tema-desconocido', herramienta: 'norma', argumentos: { institucion: 'anla', tema: 'qwertyzzz', limite: 3 } },
  { nombre: 'upme-resoluciones', herramienta: 'norma', argumentos: { institucion: 'upme', tipo: 'resolución', limite: 3 } },
  { nombre: 'anh-resoluciones', herramienta: 'norma', argumentos: { institucion: 'anh', tipo: 'resolución', limite: 3 } },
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
  {
    nombre: 'lote-normas',
    herramienta: 'norma',
    argumentos: {
      normas: [
        { tipo: 'ley', numero: '909', anio: '2004', articulos: ['5', '6'] },
        { tipo: 'código de comercio', articulos: ['191'] },
        { ref: 'gestor:999999' },
      ],
    },
  },
  {
    nombre: 'lote-providencias',
    herramienta: 'jurisprudencia',
    argumentos: {
      providencias: [
        { corte: 'constitucional', tipo: 'C', numero: '337', anio: '2011', seccion: 'decision' },
        { corte: 'sic', expediente: '21-266213' },
        { corte: 'suprema', numero: '123' },
      ],
    },
  },
  {
    nombre: 'lote-elemento-invalido',
    herramienta: 'norma',
    argumentos: {
      limite_caracteres: 400,
      normas: [
        { tipo: 'ley', numero: '909', anio: '2004' },
        { tipo: 'ley', numero: 'MALA', anio: '2004' },
        { tipo: 'ley', numero: '909', anio: '200X' },
      ],
    },
  },
  {
    nombre: 'lote-providencias-elemento-invalido',
    herramienta: 'jurisprudencia',
    argumentos: {
      limite_caracteres: 400,
      providencias: [
        { corte: 'sic', expediente: '21-266213', buscar: 'garantía' },
        { corte: 'suprema', sala: 'Inexistente' },
        { corte: 'inventada' },
      ],
    },
  },
  {
    nombre: 'lote-limite-por-elemento',
    herramienta: 'norma',
    argumentos: {
      limite_caracteres: 500,
      normas: [{ tipo: 'código de comercio' }, { tipo: 'ley', numero: '909', anio: '2004' }],
    },
  },
  {
    nombre: 'error-lote-mas-de-diez',
    herramienta: 'norma',
    argumentos: { normas: Array.from({ length: 11 }, () => ({ tipo: 'ley', numero: '909', anio: '2004' })) },
  },
  { nombre: 'error-lote-con-palabras', herramienta: 'norma', argumentos: { normas: [{ tipo: 'ley', numero: '909', anio: '2004' }], palabras: 'teletrabajo' } },
  {
    nombre: 'error-lote-providencias-con-palabras',
    herramienta: 'jurisprudencia',
    argumentos: { providencias: [{ corte: 'sic', expediente: '21-266213' }], palabras: 'garantía' },
  },
  { nombre: 'gestor-mantenimiento', herramienta: 'norma', argumentos: { ref: 'gestor:888888' }, soloGrabacion: true },
  { nombre: 'gestor-mantenimiento-otra-vez', herramienta: 'norma', argumentos: { ref: 'gestor:888888' }, soloGrabacion: true },
]
