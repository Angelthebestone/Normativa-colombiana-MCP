/**
 * Cifrado estándar de PDF (ISO 32000-1, §7.6.3) con contraseña de usuario vacía:
 * lo que traen los PDF «protegidos» del Estado, que se abren sin escribir nada.
 * RC4 40/128, AES-128 (V4) y AES-256 (V5/R5 y R6). Sin dependencias: node:crypto.
 */
import { createCipheriv, createHash } from 'node:crypto'
import { PdfIlegibleError, PdfProtegidoError } from '../errores.ts'
import { booleanoEn, bytesDe, campo, dictDe, nombreDe, numeroDe, type PdfDiccionario, type PdfObjeto } from '../tipos.ts'
import { aesCbcDescifrar, aesSinRelleno } from './aes.ts'
import { rc4 } from './rc4.ts'

export type Cifrado = {
  readonly descifrarCadena: (bytes: Uint8Array, num: number, gen: number) => Uint8Array
  readonly descifrarFlujo: (bytes: Uint8Array, num: number, gen: number, metadatos: boolean) => Uint8Array
}

type Resolver = (obj: PdfObjeto) => PdfObjeto
type FiltroCripto = { readonly metodo: 'rc4' | 'aes128' | 'aes256' | 'ninguno' }

// Relleno de la contraseña de 32 bytes del algoritmo 2 (§7.6.3.3).
const RELLENO = Uint8Array.from([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
])

const md5 = (...partes: ReadonlyArray<Uint8Array>): Buffer => {
  const h = createHash('md5')
  for (const p of partes) h.update(p)
  return h.digest()
}

const iguales = (a: Uint8Array, b: Uint8Array): boolean => {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

const xor = (clave: Uint8Array, valor: number): Uint8Array => Uint8Array.from(clave, (b) => b ^ valor)

const bytesResueltos = (dict: PdfDiccionario, clave: string, resolver: Resolver): Uint8Array | undefined => {
  const v = campo(dict, clave)
  return v === undefined ? undefined : bytesDe(resolver(v))
}

const numeroResuelto = (dict: PdfDiccionario, clave: string, resolver: Resolver, porDefecto: number): number => {
  const v = campo(dict, clave)
  return v === undefined ? porDefecto : (numeroDe(resolver(v)) ?? porDefecto)
}

/** Algoritmo 2: clave de 40 a 128 bits a partir de la contraseña ya rellenada. */
function claveR34(
  o: Uint8Array,
  p: number,
  id: Uint8Array,
  r: number,
  longitud: number,
  metadatosCifrados: boolean,
): Buffer {
  const permiso = Buffer.alloc(4)
  permiso.writeInt32LE(p | 0, 0)
  const partes: Uint8Array[] = [RELLENO, o, permiso, id]
  if (r >= 4 && !metadatosCifrados) partes.push(Uint8Array.from([0xff, 0xff, 0xff, 0xff]))
  let clave: Uint8Array = md5(...partes)
  if (r >= 3) for (let i = 0; i < 50; i++) clave = md5(clave.subarray(0, longitud))
  return Buffer.from(clave.subarray(0, longitud))
}

/** Algoritmos 2.A (R5) y 2.B (R6): hash de la contraseña con la sal de /U. */
function hashR56(password: Uint8Array, salt: Uint8Array, r: number, udata: Uint8Array): Uint8Array {
  const inicial = createHash('sha256')
  inicial.update(password)
  inicial.update(salt)
  inicial.update(udata)
  let k: Uint8Array = inicial.digest()
  if (r === 5) return k.subarray(0, 32)
  let e = Buffer.alloc(0)
  let ronda = 0
  // Al menos 64 vueltas y hasta que el último byte de E deje de crecer.
  while (ronda < 64 || (e[e.length - 1] ?? 0) > ronda - 32) {
    const bloque = Buffer.concat([password, k, udata])
    const k1 = Buffer.alloc(bloque.length * 64)
    for (let i = 0; i < 64; i++) bloque.copy(k1, i * bloque.length)
    const cifrador = createCipheriv('aes-128-cbc', k.subarray(0, 16), k.subarray(16, 32))
    cifrador.setAutoPadding(false)
    e = Buffer.concat([cifrador.update(k1), cifrador.final()])
    const suma = e.subarray(0, 16).reduce((a, b) => a + b, 0) % 3
    const h = createHash(suma === 0 ? 'sha256' : suma === 1 ? 'sha384' : 'sha512')
    h.update(e)
    k = h.digest()
    ronda++
  }
  return k.subarray(0, 32)
}

/** Algoritmo 6: la /U demuestra que la contraseña vacía es la de usuario. */
function verificarU(r: number, clave: Uint8Array, u: Uint8Array, id: Uint8Array): boolean {
  if (r === 2) return iguales(rc4(clave, RELLENO), u.subarray(0, 32))
  let x = md5(RELLENO, id)
  x = Buffer.from(rc4(clave, x))
  for (let i = 1; i <= 19; i++) x = Buffer.from(rc4(xor(clave, i), x))
  return iguales(x.subarray(0, 16), u.subarray(0, 16))
}

function claveAes256(r: number, u: Uint8Array, enc: PdfDiccionario, resolver: Resolver): Buffer {
  const ue = bytesResueltos(enc, 'UE', resolver)
  if (!ue || ue.length < 32) throw new PdfIlegibleError('el cifrado AES-256 no trae /UE')
  if (u.length < 48) throw new PdfIlegibleError('el cifrado AES-256 trae /U más corta de 48 bytes')
  const vacia = new Uint8Array(0)
  const verificacion = hashR56(vacia, u.subarray(32, 40), r, vacia)
  if (!iguales(verificacion.subarray(0, 32), u.subarray(0, 32))) throw new PdfProtegidoError()
  const intermedia = hashR56(vacia, u.subarray(40, 48), r, vacia)
  return Buffer.from(aesSinRelleno(intermedia, new Uint8Array(16), ue.subarray(0, 32)))
}

/** Algoritmo 1: clave propia de cada objeto (RC4 con sal o AES-128). */
function clavePorObjeto(clave: Uint8Array, num: number, gen: number, aes: boolean): Uint8Array {
  const objeto = Buffer.alloc(aes ? 9 : 5)
  objeto[0] = num & 0xff
  objeto[1] = (num >> 8) & 0xff
  objeto[2] = (num >> 16) & 0xff
  objeto[3] = gen & 0xff
  objeto[4] = (gen >> 8) & 0xff
  if (aes) Buffer.from('sAlT', 'latin1').copy(objeto, 5)
  return md5(clave, objeto).subarray(0, Math.min(clave.length + 5, 16))
}

/** /Length está en bits; en /CF algunos productores lo escriben en bytes (16 o 32). */
const longitudDe = (valor: number): number => Math.max(5, Math.min(16, valor < 40 ? valor : Math.trunc(valor / 8)))

/**
 * Los filtros cripto solo declaran el método. La longitud de la clave es la del
 * /Encrypt de nivel superior (ISO 32000-1, §7.6.3.3); el /Length de cada /CF
 * describe el filtro y no la clave con la que se descifra, así que no se lee.
 */
function filtrosCripto(
  enc: PdfDiccionario,
  v: number,
  resolver: Resolver,
): { filtros: Map<string, FiltroCripto>; stm: string; str: string } {
  const filtros = new Map<string, FiltroCripto>()
  const referenciaCf = campo(enc, 'CF')
  const cf = referenciaCf === undefined ? undefined : dictDe(resolver(referenciaCf))
  if (cf) {
    for (const [nombre, valor] of cf.campos) {
      const dict = dictDe(resolver(valor))
      if (!dict) continue
      const metodo = nombreDe(campo(dict, 'CFM')) ?? 'V2'
      filtros.set(nombre, {
        metodo: metodo === 'AESV2' ? 'aes128' : metodo === 'AESV3' ? 'aes256' : metodo === 'None' ? 'ninguno' : 'rc4',
      })
    }
  }
  if (v < 4) {
    filtros.set('RC4', { metodo: 'rc4' })
    return { filtros, stm: 'RC4', str: 'RC4' }
  }
  return {
    filtros,
    stm: nombreDe(campo(enc, 'StmF')) ?? 'Identity',
    str: nombreDe(campo(enc, 'StrF')) ?? 'Identity',
  }
}

export function cargarCifrado(enc: PdfDiccionario, id: Uint8Array | undefined, resolver: Resolver): Cifrado {
  const filtro = nombreDe(campo(enc, 'Filter'))
  if (filtro !== undefined && filtro !== 'Standard') {
    throw new PdfIlegibleError(`el PDF usa el cifrado /${filtro}, que no es el estándar`)
  }
  const v = numeroResuelto(enc, 'V', resolver, 0)
  if (v !== 1 && v !== 2 && v !== 4 && v !== 5) {
    throw new PdfIlegibleError(`el diccionario /Encrypt declara V=${v}, que no está soportado`)
  }
  const r = numeroResuelto(enc, 'R', resolver, v >= 4 ? 4 : 3)
  const metadatosCifrados = booleanoEn(enc, 'EncryptMetadata', true)
  const o = bytesResueltos(enc, 'O', resolver)
  const u = bytesResueltos(enc, 'U', resolver)
  if (!o || !u || !id) throw new PdfIlegibleError('el diccionario /Encrypt no trae /O, /U o /ID')
  const longitud = longitudDe(numeroResuelto(enc, 'Length', resolver, r === 2 ? 40 : 128))

  const clave =
    r >= 5
      ? claveAes256(r, u, enc, resolver)
      : claveR34(o, numeroResuelto(enc, 'P', resolver, 0), id, r, r === 2 ? 5 : longitud, metadatosCifrados)
  if (r < 5 && !verificarU(r, clave, u, id)) throw new PdfProtegidoError()

  const { filtros, stm, str } = filtrosCripto(enc, v, resolver)
  const sino = (nombre: string): FiltroCripto => filtros.get(nombre) ?? { metodo: 'ninguno' }

  const descifrar = (bytes: Uint8Array, num: number, gen: number, f: FiltroCripto): Uint8Array => {
    if (f.metodo === 'ninguno') return bytes
    if (f.metodo === 'aes256') return aesCbcDescifrar(clave, bytes)
    const claveObjeto = clavePorObjeto(clave, num, gen, f.metodo === 'aes128')
    return f.metodo === 'rc4' ? rc4(claveObjeto, bytes) : aesCbcDescifrar(claveObjeto, bytes)
  }

  return {
    descifrarCadena: (bytes, num, gen) => descifrar(bytes, num, gen, sino(str)),
    descifrarFlujo: (bytes, num, gen, metadatos) =>
      metadatos && !metadatosCifrados ? bytes : descifrar(bytes, num, gen, sino(stm)),
  }
}
