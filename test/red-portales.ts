/**
 * Cada escenario contra los portales vivos, sin caché, comparado con `test/esperado/`. Un fallo dice
 * que un portal cambió de forma (línea o campo) o que el lector dejó de entenderlo. SIN_RED=1 la omite.
 * Si el cambio es del portal y se acepta: `ACTUALIZAR=1 npm run test:red` reescribe lo esperado.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { Cliente, sinFecha } from './cliente.ts'
import { ESCENARIOS } from './escenarios.ts'
import { compararSalida } from './comparacion.ts'
import { datosPersonales } from './datos-personales.ts'
import { campoDeLinea } from './forma.ts'

const omitir = process.env['SIN_RED'] ? 'SIN_RED=1' : false
const actualizar = process.env['ACTUALIZAR'] === '1'
// `descargar` escribe en una carpeta desechable, nunca en la de descargas de quien corre la prueba.
const CARPETA = mkdtempSync(join(tmpdir(), 'normativa-red-'))
const cliente = new Cliente({ CACHE_DIR: 'off', CARPETA_DESCARGAS: CARPETA })
// La carpeta cambia en cada corrida y el separador en cada sistema.
const conRutasEstables = (texto: string): string => texto.replaceAll(CARPETA, '<carpeta>').replaceAll('<carpeta>\\', '<carpeta>/')

// persona devuelve gente real: de su salida solo se guarda la forma, sin nombres ni valores, ni al actualizar.
const DEL_SERVIDOR = /^(?:Modo|Filtros|Cobertura|Limitaciones|Pueden ser homónimos): /
const soloForma = (texto: string): string =>
  texto.startsWith('isError')
    ? texto
    : texto
        .replace(/^(\d+\. ).*$/gm, '$1<nombre>')
        // La línea que sigue a una sección es su título, un nombre; las de aviso no llevan ninguno.
        .replace(/^(## .*\n)(?!.*(?:respondió vacío|FALLÓ|DESACTIVADA)).*$/gm, '$1<nombre>')
        .split('\n')
        .map((l) => (DEL_SERVIDOR.test(l) ? l : (campoDeLinea(l)?.replace('<url>', 'https://oculto.invalid/').replace('<ref>', 'persona:oculto') ?? l)))
        .join('\n')

// Las filas de estos conjuntos traen nombres de personas: tampoco se guardan.
const FILAS_CON_NOMBRES: ReadonlySet<string> = new Set(['datos-pep-sin-documento', 'datos-secop-sin-datos-personales', 'datos-snif-sin-contacto', 'datos-camara-comerciantes-sin-cedula'])
const sinFilas = (texto: string): string => texto.replace(/^(Fila \d+: ).*$/gm, '$1<fila>')

// Un contratista o un proponente puede ser una persona natural: sus nombres no se guardan.
const CON_CONTRATISTAS: ReadonlySet<string> = new Set(['contratacion-filtros-secop-ii', 'contratacion-filtros-secop-i', 'contratacion-multas', 'contratacion-proponentes', 'contratacion-ficha-cambios', 'contratacion-secop-i-detallada'])
const sinContratistas = (texto: string): string =>
  texto
    .replace(/^(\s*Contratista: ).*$/gm, '$1<nombre>')
    // La lista de proponentes ocupa varios renglones, hasta la línea en blanco.
    .replace(/(\nProponentes del proceso: ).*?(?=\n\n)/s, '$1<nombre>')
    // Los títulos de contratos, multas y planes nombran la entidad antes de « — »; el de un proponente es su nombre.
    .replace(/^(\d+\. )(?!.* — ).*$/gm, '$1<nombre>')

// El título de un laudo y la línea «A contra B» de un proceso nombran a las partes, a veces personas: no se guardan.
const TITULOS_CON_PARTES: ReadonlySet<string> = new Set(['ccb-laudos-clausula', 'consejo-pagina-2'])
const sinPartes = (texto: string): string => texto.replace(/^- .*( \(\d{4}-\d{2}-\d{2}\))$/gm, '- <laudo>$1').replace(/^  .+ contra .+$/gm, '  <partes>')

before(() => (omitir ? undefined : cliente.iniciar()))
after(() => {
  cliente.cerrar()
  rmSync(CARPETA, { recursive: true, force: true })
})

for (const e of ESCENARIOS) {
  test(`RED: ${e.nombre}`, { skip: omitir, timeout: 180_000 }, async () => {
    const fichero = new URL(`./esperado/${e.nombre}.txt`, import.meta.url)
    const cruda = sinFecha(await cliente.herramienta(e.herramienta, e.argumentos))
    const salida = e.herramienta === 'descargar' ? conRutasEstables(cruda) : cruda
    if (e.herramienta === 'persona' || e.nombre === 'datos-pep-sin-documento') assert.deepEqual(datosPersonales(salida), [], `${e.nombre}: la salida trae algo con forma de dato personal`)
    // En contratos y proyectos un NIT o un valor parecen una cédula: solo se vigila el correo.
    if (FILAS_CON_NOMBRES.has(e.nombre)) assert.deepEqual(datosPersonales(salida).filter((d) => d.clase === 'correo'), [], `${e.nombre}: la salida trae un correo`)
    if (e.nombre === 'datos-camara-comerciantes-sin-cedula') assert.match(salida, /NIT: \[omitido: puede ser una cédula\]/, 'el NIT de un comerciante, que es su cédula, sale sin tapar')
    // La forma admite líneas de más: que la ref de una fila abra otra solo se ve en el contratista.
    if (e.nombre === 'contratacion-secop-i-fila') assert.match(salida, /^Contratista: CONALVIAS/m, 'la ref de una fila de SECOP I abrió otra')
    // En una línea compacta los datos propios no son líneas de la forma: perder la tasa solo se ve buscándola.
    if (e.nombre === 'comercio-mexico-compuesta') assert.match(salida, /IGI general \(importación\)/, 'las líneas compactas perdieron su tasa')
    if (CON_CONTRATISTAS.has(e.nombre)) assert.deepEqual(datosPersonales(salida).filter((d) => d.clase === 'correo'), [], `${e.nombre}: la salida trae un correo`)
    const sinPersonas = CON_CONTRATISTAS.has(e.nombre) ? sinContratistas(salida) : FILAS_CON_NOMBRES.has(e.nombre) ? sinFilas(salida) : TITULOS_CON_PARTES.has(e.nombre) ? sinPartes(salida) : salida
    const vivo = e.herramienta === 'persona' ? soloForma(salida) : sinPersonas
    if (actualizar) {
      writeFileSync(fichero, vivo)
      return
    }
    compararSalida(e.nombre, readFileSync(fichero, 'utf8'), vivo)
  })
}
