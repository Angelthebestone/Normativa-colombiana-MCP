/**
 * RED: los portales siguen entendiéndose. Corre los mismos escenarios que
 * `salida.ts` contra los portales vivos, sin caché, y compara con la salida
 * esperada: byte a byte la de un documento de texto fijo (una ley de 2004, una
 * sentencia vieja, un error de argumentos) y por forma la de un listado, un lote
 * o una ficha, porque el portal publica datos nuevos sin cambiar de estructura.
 * Medido el 2026-12-05: el Consejo de Estado pasó de 870 a 871 páginas de
 * «nulidad electoral» y MinEnergía renombró el PDF de la ficha 40654 al
 * reexportarla; con la comparación byte a byte eso rompía la prueba y el fallo
 * de verdad —un portal que cambia de forma— se perdía entre el ruido. La
 * comparación está en `test/comparacion.ts` y su prueba, sin red, en `salida.ts`.
 *
 * Un fallo aquí dice que una página del Estado cambió de forma o que el lector
 * dejó de entenderla: el mensaje dice qué línea o qué campo. Si el cambio es del
 * portal, `npm run grabar` y `ACTUALIZAR=1 npm test`. SIN_RED=1 la omite.
 */
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { Cliente, sinFecha } from './cliente.ts'
import { ESCENARIOS } from './escenarios.ts'
import { compararSalida } from './comparacion.ts'

const omitir = process.env['SIN_RED'] ? 'SIN_RED=1' : false
const cliente = new Cliente({ CACHE_DIR: 'off' })

before(() => (omitir ? undefined : cliente.iniciar()))
after(() => cliente.cerrar())

for (const e of ESCENARIOS) {
  test(`RED: ${e.nombre}`, { skip: omitir || (e.soloGrabacion ? 'portal averiado: solo con grabación' : false), timeout: 180_000 }, async () => {
    const esperado = readFileSync(new URL(`./esperado/${e.nombre}.txt`, import.meta.url), 'utf8')
    compararSalida(e.nombre, esperado, sinFecha(await cliente.herramienta(e.herramienta, e.argumentos)))
  })
}
