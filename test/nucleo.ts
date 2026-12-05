/**
 * Los invariantes del núcleo HTTP y de la caché que no se ven por el protocolo.
 *
 * Un 429 concurrente, el desalojo por peso o el tope de entradas no cambian el
 * texto de una respuesta MCP: se fijan aquí, sin red y con reloj simulado, para
 * que la prueba no dependa de lo que tarde la máquina.
 */
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { crearDisyuntor } from '../src/nucleo/http/disyuntor.ts'
import { crearReintento } from '../src/nucleo/http/reintento.ts'
import { crearRitmo } from '../src/nucleo/http/ritmo.ts'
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
