/**
 * Relatoría de la Corte Constitucional. API JSON no documentada (estaba en sus bundles de Angular) que devuelve la
 * respuesta cruda de Elasticsearch. Medido el 2026-09-03: declara 44.839 providencias con fallos de 2026, frente a 3
 * sentencias de 2024 en el Gestor.
 * TLS: manda la hoja sin el intermedio GoDaddy G2 y Node falla «unable to verify the first certificate»; la cadena
 * se completa en `ca.ts` y la verificación sigue activa.
 */
export { normalizarTipo, type Providencia, type TipoProvidencia } from './providencia.ts'
export { buscar, ultimas } from './busqueda.ts'
export { NoExisteProvidencia, obtenerTexto } from './texto.ts'
export { porSentencia, verificar, type VerificacionSentencia } from './verificacion.ts'
