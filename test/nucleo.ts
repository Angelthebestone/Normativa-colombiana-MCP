/**
 * Los invariantes del núcleo HTTP y de la caché que no se ven por el protocolo.
 *
 * Un 429 concurrente, el desalojo por peso o el tope de entradas no cambian el
 * texto de una respuesta MCP: se fijan aquí, sin red y con reloj simulado, para
 * que la prueba no dependa de lo que tarde la máquina.
 */
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { crearCopias } from '../src/nucleo/cache/copias.ts'
import { conservar, crearMemoria } from '../src/nucleo/cache/memoria.ts'
import type { Copia } from '../src/nucleo/cache/tipos.ts'
import { crearDisyuntor } from '../src/nucleo/http/disyuntor.ts'
import { PortalEnPausaError } from '../src/nucleo/http/errores.ts'
import { crearReintento } from '../src/nucleo/http/reintento.ts'
import { BLOQUEO_MAXIMO_MS, crearRitmo } from '../src/nucleo/http/ritmo.ts'
import type { Cruda } from '../src/nucleo/http/transporte.ts'

const AHORA = 1_000_000

const cruda = (status: number, retryAfter = ''): Cruda => ({
  status,
  datos: Buffer.alloc(0),
  contentType: '',
  retryAfter,
  cookies: '',
  cabeceras: {},
})

// Deja correr las microtareas pendientes sin avanzar el reloj simulado.
async function asentar(): Promise<void> {
  for (let i = 0; i < 50; i++) await Promise.resolve()
}

function relojSimulado(): void {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: AHORA })
}

test('un 429 con Retry-After frena a todas las peticiones del mismo host', async () => {
  relojSimulado()
  try {
    const salidas: string[] = []
    let primero = true
    const hacer = (nombre: string) => async () => {
      salidas.push(`${nombre}@${Date.now() - AHORA}`)
      if (primero) {
        primero = false
        return cruda(429, '3')
      }
      return cruda(200)
    }
    const { conReintento } = crearReintento({ ritmo: crearRitmo(), disyuntor: crearDisyuntor() })
    const a = conReintento('https://host.test/a', hacer('A'))
    const b = conReintento('https://host.test/b', hacer('B'))

    await asentar()
    assert.deepEqual(salidas, ['A@0'], 'B no puede salir mientras dura la pausa de A')

    mock.timers.tick(2000)
    await asentar()
    assert.deepEqual(salidas, ['A@0'], 'B sigue sin poder salir al filo de la pausa')

    mock.timers.tick(1000)
    await asentar()
    assert.deepEqual(salidas, ['A@0', 'A@3000'], 'al vencer la pausa, A reintenta; B sigue esperando turno')

    mock.timers.tick(1000)
    await asentar()
    assert.deepEqual(salidas, ['A@0', 'A@3000', 'B@4000'], 'B respeta la pausa y además la petición por segundo')
    await Promise.all([a, b])
  } finally {
    mock.timers.reset()
  }
})

test('Retry-After: 0 autoriza reintentar ya, no una pausa de 2 s', async () => {
  relojSimulado()
  try {
    const salidas: number[] = []
    const respuestas = [cruda(429, '0'), cruda(200)]
    const { conReintento } = crearReintento({ ritmo: crearRitmo(), disyuntor: crearDisyuntor() })
    const intento = conReintento('https://host.test/x', async () => {
      salidas.push(Date.now() - AHORA)
      return respuestas.shift() ?? cruda(500)
    })

    await asentar()
    assert.deepEqual(salidas, [0])

    mock.timers.tick(999)
    await asentar()
    assert.deepEqual(salidas, [0], 'el reintento no sale antes de la petición por segundo')

    mock.timers.tick(1)
    await asentar()
    assert.deepEqual(salidas, [0, 1000], 'con Retry-After: 0 la pausa la marca el ritmo de 1/s, no 2 s')
    await intento
  } finally {
    mock.timers.reset()
  }
})

test('un Retry-After mayor que el plazo no se recorta: se dice y el host queda en pausa', async () => {
  const { conReintento, errorDeCalma } = crearReintento({ ritmo: crearRitmo(), disyuntor: crearDisyuntor() })
  let llamadas = 0
  const r = await conReintento('https://host.test/y', async () => {
    llamadas++
    return cruda(503, '45')
  })
  assert.equal(r.status, 503, 'la respuesta vuelve tal cual en vez de dormir 45 s')
  assert.equal(llamadas, 1, 'no se reintenta antes del plazo')

  const error = errorDeCalma('host.test', 503, '45')
  assert.match(error.message, /45 s/, 'el mensaje dice cuánto pidió el portal')

  await assert.rejects(
    conReintento('https://host.test/y', async () => {
      llamadas++
      return cruda(200)
    }),
    /45 s[\s\S]*no se envió|no se envió[\s\S]*45 s/,
    'una petición posterior no sale mientras la pausa siga vigente',
  )
  assert.equal(llamadas, 1, 'no salió ninguna petición a la red')
})

// `Retry-After: 1e306` por 1000 desborda a Infinity y una fecha del año 2999 son siglos: ninguna respuesta,
// por absurda que sea, puede dejar el host bloqueado de por vida.
test('una pausa absurda se acota a un plazo que vence', async () => {
  const cabeceras = ['1e306', '1e15', '999999999999', 'Wed, 31 Dec 2999 23:59:59 GMT']
  for (const cabecera of cabeceras) {
    relojSimulado()
    try {
      const { conReintento } = crearReintento({ ritmo: crearRitmo(), disyuntor: crearDisyuntor() })
      const url = 'https://host.test/z'
      let llamadas = 0
      const r = await conReintento(url, async () => {
        llamadas++
        return cruda(429, cabecera)
      })
      assert.equal(r.status, 429)
      assert.equal(llamadas, 1, `«${cabecera}» no se reintenta dentro de la llamada`)

      const error = await conReintento(url, async () => {
        llamadas++
        return cruda(200)
      }).then(
        () => null,
        (e: unknown) => e,
      )
      assert.ok(error instanceof PortalEnPausaError, `«${cabecera}» debía dejar el host en pausa`)
      assert.ok(error.message.includes(cabecera), `el mensaje dice lo que pidió el portal: ${error.message}`)
      assert.equal(llamadas, 1, `«${cabecera}»: la petición siguiente no sale mientras dura el bloqueo`)

      mock.timers.tick(BLOQUEO_MAXIMO_MS)
      await asentar()
      const despues = await conReintento(url, async () => cruda(200))
      assert.equal(despues.status, 200, `«${cabecera}» dejó el host bloqueado más allá del tope`)
    } finally {
      mock.timers.reset()
    }
  }
})

test('un valor que no cabe no vacía la caché ni la deja por encima del tope', () => {
  const guardadas = new Map<string, string>()
  const tope = { entradas: 64, porPeso: { maximo: 100, medir: (s: string) => s.length } }
  for (let i = 0; i < 63; i++) conservar(guardadas, `k${i}`, 'x', tope)

  conservar(guardadas, 'grande', 'y'.repeat(150), tope)
  assert.equal(guardadas.size, 63, 'la página enorme no desaloja las copias que sí cabían')
  assert.ok(!guardadas.has('grande'), 'lo que no cabe no se guarda en memoria')
  assert.equal([...guardadas.values()].reduce((suma, v) => suma + v.length, 0), 63)

  conservar(guardadas, 'medio', 'z'.repeat(50), tope)
  const peso = [...guardadas.values()].reduce((suma, v) => suma + v.length, 0)
  assert.ok(peso <= 100, `la caché queda en ${peso} caracteres, por encima del tope`)
  assert.ok(guardadas.has('k13') && guardadas.has('medio'), 'se va lo más viejo, no lo más nuevo')
  assert.ok(!guardadas.has('k12'), 'k12 era de las más viejas')

  conservar(guardadas, 'medio', 'q'.repeat(150), tope)
  assert.ok(!guardadas.has('medio'), 'un valor que no cabe no puede dejar el anterior bajo la misma clave')
})

test('refrescar una copia desalojada de memoria actualiza también el disco', () => {
  const disco = new Map<string, Copia>()
  const copias = crearCopias({
    leerDeDisco: (clave) => disco.get(clave) ?? null,
    escribirEnDisco: (clave, copia) => {
      disco.set(clave, copia)
    },
  })
  const copia: Copia = { cuerpo: 'x', status: 200, cabeceras: {}, fecha: 1, vence: 2 }
  for (let i = 0; i < 65; i++) copias.guardarCopia(`k${i}`, copia)

  const actualizada = copias.refrescarCopia('k0', 500, 9999)
  assert.equal(actualizada?.vence, 9999, 'refrescar devuelve la copia nueva aunque estuviera desalojada')
  assert.equal(disco.get('k0')?.vence, 9999, 'la fecha nueva sobrevive al reinicio')
  assert.equal(disco.get('k0')?.fecha, 500)
})

test('la memoria de búsquedas no crece sin tope', () => {
  const memoria = crearMemoria()
  for (let i = 0; i < 1000; i++) memoria.poner(`k${i}`, i, 60_000)
  assert.equal(memoria.obtener('k999'), 999, 'lo recién guardado se conserva')
  assert.equal(memoria.obtener('k0'), null, 'lo más viejo se desaloja aunque su TTL siga vigente')
})

test('el disyuntor persistido conserva la pausa que abrió cada host', () => {
  let guardado = new Map<string, { hasta: number; causa: string }>()
  const memoria = {
    leer: () => new Map(guardado),
    guardar: (vigentes: ReadonlyMap<string, { hasta: number; causa: string }>) => {
      guardado = new Map(vigentes)
    },
  }
  const antes = crearDisyuntor(memoria)
  for (let i = 0; i < 3; i++) antes.anotarFallo('lento.test', { tipo: 'respuesta_mala', causa: 'HTTP 500' })
  antes.anotarFallo('caido.test', { tipo: 'sin_conexion', causa: 'no conectó' })

  const despues = crearDisyuntor(memoria)
  const caido = despues.estadoDe('caido.test')
  assert.equal(caido.degradado && caido.pausaMs, 300_000, 'el fallo de conexión sí sobrevive con sus 300 s')
  assert.equal(despues.estadoDe('lento.test').degradado, false, 'un 5xx de 60 s no revive como 300 s al reiniciar')
})
