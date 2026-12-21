import { createCipheriv, createDecipheriv, createHash } from 'node:crypto'
import { PdfIlegibleError, PdfProtegidoError } from './errores.ts'
import { bytesDe, dictDe, nombreDe, numeroDe, type Diccionario, type Objeto } from './tipos.ts'

export type Cifrado = {
  descifrarCadena(bytes: Uint8Array, num: number, gen: number): Uint8Array
  descifrarFlujo(bytes: Uint8Array, num: number, gen: number, esMetadatos: boolean): Uint8Array
}

type Metodo = 'rc4' | 'aes128' | 'aes256' | 'ninguno'

const BLOQUE = 16
const METODOS: Readonly<Record<string, Metodo>> = { AESV2: 'aes128', AESV3: 'aes256', None: 'ninguno' }
const HASHES = ['sha256', 'sha384', 'sha512'] as const
const RELLENO = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex')
const VACIA = Buffer.alloc(0)

const resumen = (algoritmo: string, ...partes: ReadonlyArray<Uint8Array>): Buffer => createHash(algoritmo).update(Buffer.concat(partes)).digest()

function rc4(clave: Uint8Array, datos: Uint8Array): Buffer {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i)
  const cambiar = (i: number, j: number): void => void ([s[i], s[j]] = [s[j]!, s[i]!])
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i]! + clave[i % clave.length]!) & 0xff
    cambiar(i, j)
  }
  let [i, j] = [0, 0]
  return Buffer.from(
    datos.map((b) => {
      i = (i + 1) & 0xff
      j = (j + s[i]!) & 0xff
      cambiar(i, j)
      return b ^ s[(s[i]! + s[j]!) & 0xff]!
    }),
  )
}

function aes(clave: Uint8Array, iv: Uint8Array, datos: Uint8Array): Buffer {
  const d = createDecipheriv(clave.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc', clave, iv).setAutoPadding(false)
  return Buffer.concat([d.update(datos), d.final()])
}

// El vector inicial son los primeros 16 bytes; un relleno mal puesto se deja como está.
function aesConIv(clave: Uint8Array, datos: Uint8Array): Uint8Array {
  const util = datos.length - (datos.length % BLOQUE)
  if (util <= BLOQUE) return VACIA
  const claro = aes(clave, datos.subarray(0, BLOQUE), datos.subarray(BLOQUE, util))
  const relleno = claro.at(-1)!
  const valido = relleno >= 1 && relleno <= BLOQUE && claro.subarray(-relleno).every((b) => b === relleno)
  return valido ? claro.subarray(0, -relleno) : claro
}

type Datos = { readonly o: Uint8Array; readonly u: Uint8Array; readonly id: Uint8Array; readonly r: number; readonly permisos: number; readonly largo: number; readonly cifraMetadatos: boolean }

/** La clave de las revisiones 2 a 4 con la contraseña de usuario vacía. */
function claveRc4({ o, u, id, r, permisos, largo, cifraMetadatos }: Datos): Buffer {
  const p = Buffer.alloc(4)
  p.writeInt32LE(permisos | 0)
  let clave = resumen('md5', RELLENO, o, p, id, r >= 4 && !cifraMetadatos ? Buffer.alloc(4, 0xff) : VACIA).subarray(0, largo)
  if (r >= 3) for (let i = 0; i < 50; i++) clave = resumen('md5', clave).subarray(0, largo)
  let prueba = rc4(clave, r === 2 ? RELLENO : resumen('md5', RELLENO, id))
  if (r >= 3) for (let i = 1; i <= 19; i++) prueba = rc4(clave.map((b) => b ^ i), prueba)
  if (!prueba.equals(u.subarray(0, prueba.length))) throw new PdfProtegidoError()
  return clave
}

function resumenR56(sal: Uint8Array, r: number): Buffer {
  let k = resumen('sha256', sal)
  if (r === 5) return k
  for (let ronda = 0, ultimo = 0; ronda < 64 || ultimo > ronda - 32; ronda++) {
    const cifrador = createCipheriv('aes-128-cbc', k.subarray(0, 16), k.subarray(16, 32)).setAutoPadding(false)
    const e = Buffer.concat([cifrador.update(Buffer.concat(Array<Buffer>(64).fill(k))), cifrador.final()])
    k = resumen(HASHES[e.subarray(0, 16).reduce((a, b) => a + b, 0) % 3]!, e)
    ultimo = e.at(-1)!
  }
  return k.subarray(0, 32)
}

/** La clave AES-256 de las revisiones 5 y 6 con la contraseña de usuario vacía. */
function claveAes256(u: Uint8Array, ue: Uint8Array | undefined, r: number): Buffer {
  if (!ue || ue.length < 32) throw new PdfIlegibleError('el cifrado AES-256 no trae /UE')
  if (u.length < 48) throw new PdfIlegibleError('el cifrado AES-256 trae /U más corta de 48 bytes')
  if (!resumenR56(u.subarray(32, 40), r).equals(u.subarray(0, 32))) throw new PdfProtegidoError()
  return aes(resumenR56(u.subarray(40, 48), r), Buffer.alloc(BLOQUE), ue.subarray(0, 32))
}

function clavePorObjeto(clave: Uint8Array, num: number, gen: number, metodo: Metodo): Buffer {
  const objeto = Buffer.alloc(5)
  objeto.writeUIntLE(num & 0xffffff, 0, 3)
  objeto.writeUIntLE(gen & 0xffff, 3, 2)
  return resumen('md5', clave, objeto, metodo === 'aes128' ? Buffer.from('sAlT') : VACIA).subarray(0, Math.min(clave.length + 5, 16))
}

/** El cifrado estándar de un PDF que abre sin contraseña; si pide una, lanza `PdfProtegidoError`. */
export function cargarCifrado(enc: Diccionario, id: Uint8Array | undefined, resolver: (obj: Objeto | undefined) => Objeto): Cifrado {
  const numero = (clave: string, defecto: number): number => numeroDe(resolver(enc.get(clave))) ?? defecto
  const bytes = (clave: string): Uint8Array | undefined => bytesDe(resolver(enc.get(clave)))
  const filtro = nombreDe(enc.get('Filter')) ?? 'Standard'
  if (filtro !== 'Standard') throw new PdfIlegibleError(`el PDF usa el cifrado /${filtro}, que no es el estándar`)
  const v = numero('V', 0)
  if (![1, 2, 4, 5].includes(v)) throw new PdfIlegibleError(`el diccionario /Encrypt declara V=${v}, que no está soportado`)
  const r = numero('R', v >= 4 ? 4 : 3)
  const [o, u] = [bytes('O'), bytes('U')]
  if (!o || !u || !id) throw new PdfIlegibleError('el diccionario /Encrypt no trae /O, /U o /ID')
  const bits = numero('Length', 128)
  const largo = r === 2 ? 5 : Math.max(5, Math.min(16, bits < 40 ? bits : Math.trunc(bits / 8)))
  const cifraMetadatos = enc.get('EncryptMetadata') !== false
  const clave = r >= 5 ? claveAes256(u, bytes('UE'), r) : claveRc4({ o, u, id, r, permisos: numero('P', 0), largo, cifraMetadatos })

  const metodoDe = (uso: 'StmF' | 'StrF'): Metodo => {
    if (v < 4) return 'rc4'
    const cripto = dictDe(resolver(dictDe(resolver(enc.get('CF')))?.get(nombreDe(enc.get(uso)) ?? 'Identity')))
    return cripto ? (METODOS[nombreDe(cripto.get('CFM')) ?? ''] ?? 'rc4') : 'ninguno'
  }
  const [deFlujos, deCadenas] = [metodoDe('StmF'), metodoDe('StrF')]
  const descifrar = (datos: Uint8Array, num: number, gen: number, metodo: Metodo): Uint8Array => {
    if (metodo === 'ninguno') return datos
    if (metodo === 'aes256') return aesConIv(clave, datos)
    return (metodo === 'rc4' ? rc4 : aesConIv)(clavePorObjeto(clave, num, gen, metodo), datos)
  }
  return {
    descifrarCadena: (datos, num, gen) => descifrar(datos, num, gen, deCadenas),
    descifrarFlujo: (datos, num, gen, esMetadatos) => (esMetadatos && !cifraMetadatos ? datos : descifrar(datos, num, gen, deFlujos)),
  }
}
