/**
 * Bordes del lector de PDF sin red: los casos que un portal hostil o roto puede
 * publicar y que antes colgaban el proceso, devolvían texto inventado o se
 * saltaban bytes. Son bytes mínimos construidos aquí; el corpus real lo cubren
 * `npm test` (grabaciones) y `scripts/diferencial-pdf.ts`.
 */
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deflateSync } from 'node:zlib'

import { PdfIlegibleError } from '../src/nucleo/pdf/errores.ts'
import { DocumentoPdf } from '../src/nucleo/pdf/documento.ts'
import { ascii85, asciiHex } from '../src/nucleo/pdf/filtros/ascii.ts'
import { decodificarCcitt } from '../src/nucleo/pdf/filtros/ccitt.ts'
import { flate, inflar } from '../src/nucleo/pdf/filtros/flate.ts'
import { TOPE_DESCOMPRIDO } from '../src/nucleo/pdf/filtros/limites.ts'
import { lzw } from '../src/nucleo/pdf/filtros/lzw.ts'
import { aplicarPredictor, type Predictor } from '../src/nucleo/pdf/filtros/predictor.ts'
import { runLength } from '../src/nucleo/pdf/filtros/runlength.ts'
import { Lector } from '../src/nucleo/pdf/lexico.ts'
import { leerToUnicode, unicodeDe } from '../src/nucleo/pdf/texto/cmap.ts'
import { rc4 } from '../src/nucleo/pdf/cifrado/rc4.ts'

/** El error tipado del lector, con el contexto que dice qué mirar. */
function fallaPdf(accion: () => unknown, patron: RegExp): void {
  assert.throws(
    accion,
    (e: unknown) => e instanceof PdfIlegibleError && patron.test(e.message),
    `esperaba PdfIlegibleError con ${patron}`,
  )
}

const bytes = (texto: string): Uint8Array => new Uint8Array(Buffer.from(texto, 'latin1'))

test('el predictor valida /DecodeParms y termina con cualquier columna', () => {
  const malos: ReadonlyArray<readonly [Predictor, RegExp]> = [
    [{ predictor: 2, colors: 1, bits: 8, columns: 0 }, /Columns=0/],
    [{ predictor: 2, colors: 1, bits: 8, columns: -1 }, /Columns=-1/],
    [{ predictor: 12, colors: 1, bits: 8, columns: -1 }, /Columns=-1/],
    [{ predictor: 12, colors: 0, bits: 8, columns: 1 }, /Colors=0/],
    [{ predictor: 12, colors: 1, bits: 0, columns: 1 }, /BitsPerComponent=0/],
    [{ predictor: 12, colors: 1, bits: 8, columns: 1.5 }, /Columns=1\.5/],
    [{ predictor: 12, colors: 1, bits: 8, columns: 1_000_000_000 }, /64 MB/],
  ]
  for (const [predictor, patron] of malos) fallaPdf(() => aplicarPredictor(bytes('\u0001\u0002'), predictor), patron)
  // Los válidos siguen deshaciendo igual: TIFF suma el componente de la izquierda y PNG quita el byte de filtro.
  assert.deepEqual([...aplicarPredictor(Uint8Array.of(10, 5), { predictor: 2, colors: 1, bits: 8, columns: 2 })], [10, 15])
  assert.deepEqual([...aplicarPredictor(Uint8Array.of(0, 5), { predictor: 12, colors: 1, bits: 8, columns: 1 })], [5])
})

test('el léxico corta el anidamiento antes de desbordar la pila', () => {
  fallaPdf(() => new Lector(bytes('['.repeat(15000) + ']'.repeat(15000))).leerObjeto(), /128 niveles/)
  assert.equal(new Lector(bytes('['.repeat(100) + ']'.repeat(100))).leerObjeto().clase, 'arreglo')
})

/** PDF 1.5 de 560 B: el catálogo vive comprimido y cifrado en un /ObjStm (RC4 40 bits, contraseña vacía). */
function pdfCifradoConCatalogoEnObjStm(): Uint8Array {
  const relleno = Uint8Array.from([
    0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
    0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
  ])
  const md5 = (...partes: Uint8Array[]): Buffer => createHash('md5').update(Buffer.concat(partes)).digest()
  const clave = (partes: Uint8Array[], largo: number): Buffer => md5(...partes).subarray(0, largo)
  const id = Buffer.from('0123456789abcdef', 'hex')
  const permiso = Buffer.alloc(4)
  permiso.writeInt32LE(-4, 0)
  const o = rc4(clave([relleno], 5), relleno)
  const claveArchivo = clave([relleno, o, permiso, id], 5)
  const u = rc4(claveArchivo, relleno)

  const plano = Buffer.from('1 0 <</Type/Catalog/Pages 3 0 R>>')
  const numeroObjeto = Uint8Array.of(2, 0, 0, 0, 0)
  const cifrado = rc4(clave([claveArchivo, numeroObjeto], 10), deflateSync(plano))

  const partes = [Buffer.from('%PDF-1.5\n', 'latin1')]
  const largo = (): number => Buffer.concat(partes).length
  const offset2 = largo()
  partes.push(Buffer.from(`2 0 obj\n<</Type/ObjStm/N 1/First 4/Filter/FlateDecode/Length ${cifrado.length}>>\nstream\n`, 'latin1'))
  partes.push(Buffer.from(cifrado))
  const cierre = Buffer.from('\nendstream\nendobj\n', 'latin1')
  const offset3 = largo() + cierre.length
  const obj3 = '3 0 obj\n<</Type/Pages/Count 0/Kids[]>>\nendobj\n'
  const offset4 = offset3 + Buffer.byteLength(obj3, 'latin1')
  const obj4 = `4 0 obj\n<</Filter/Standard/V 1/R 2/O <${Buffer.from(o).toString('hex')}>/U <${Buffer.from(u).toString('hex')}>/P -4>>\nendobj\n`
  const offsetXref = offset4 + Buffer.byteLength(obj4, 'latin1')
  const filas = Buffer.from([
    0, 0, 0, 0,
    2, 0, 2, 0,
    1, (offset2 >> 8) & 0xff, offset2 & 0xff, 0,
    1, (offset3 >> 8) & 0xff, offset3 & 0xff, 0,
    1, (offset4 >> 8) & 0xff, offset4 & 0xff, 0,
    1, (offsetXref >> 8) & 0xff, offsetXref & 0xff, 0,
  ])
  const obj5 = `5 0 obj\n<</Type/XRef/Size 6/W [1 2 1]/Root 1 0 R/Encrypt 4 0 R/ID [<${id.toString('hex')}><${id.toString('hex')}>]/Length ${filas.length}>>\nstream\n`
  const cola = `\nendstream\nendobj\nstartxref\n${offsetXref}\n%%EOF\n`
  return new Uint8Array(Buffer.concat([...partes, cierre, Buffer.from(obj3 + obj4 + obj5, 'latin1'), filas, Buffer.from(cola, 'latin1')]))
}

test('un PDF cifrado con el catálogo en /ObjStm se descifra antes de resolver /Root', () => {
  const doc = DocumentoPdf.cargar(pdfCifradoConCatalogoEnObjStm())
  assert.equal(doc.totalPaginas, 1)
  assert.equal(doc.catalog.campos.get('Type')?.clase, 'nombre')
})

test('el /ToUnicode parte por su codespace y no inventa los códigos que no mapea', () => {
  const uno = leerToUnicode(bytes('1 begincodespacerange\n<00> <FF>\nendcodespacerange\n1 beginbfchar\n<41> <0041>\nendbfchar'))
  assert.equal(uno.longitudOrigen, 1, 'un CMap de un byte parte los códigos en un byte')
  const tres = leerToUnicode(bytes('1 begincodespacerange\n<000000> <FFFFFF>\nendcodespacerange'))
  assert.equal(tres.longitudOrigen, 3, 'un CMap de tres bytes parte los códigos en tres bytes')
  const parcial = leerToUnicode(
    bytes(
      '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' +
        '1 beginbfrange\n<0020> <0022> <0020>\nendbfrange\n1 beginbfchar\n<0021> <0058>\nendbfchar',
    ),
  )
  assert.equal(parcial.identidad, false, 'un rango identidad parcial no vuelve identidad todo el CMap')
  assert.equal(unicodeDe(parcial, 0x21), 'X', 'el bfchar no puede quedar detrás del rango')
  assert.equal(unicodeDe(parcial, 0x20), ' ')
  assert.equal(unicodeDe(parcial, 0x01), null, 'un código no mapeado es ilegible, no un carácter inventado')
  const total = leerToUnicode(
    bytes(
      '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' +
        '1 beginbfrange\n<0000> <FFFF> <0000>\nendbfrange\n1 beginbfchar\n<0021> <0058>\nendbfchar',
    ),
  )
  assert.equal(total.identidad, true)
  assert.equal(unicodeDe(total, 0x21), 'X', 'el mapa explícito gana al atajo de identidad')
  assert.equal(unicodeDe(total, 0x41), 'A')
  assert.equal(unicodeDe(total, 0x1f600), null, 'la identidad solo cubre UTF-16 de dos bytes')
})

test('ASCII85 y ASCIIHex cierran el grupo anterior al marcador de fin', () => {
  const casos: ReadonlyArray<readonly [string, ReadonlyArray<number>]> = [
    ['9jr~>', [0x4d, 0x61]],
    ['9jr', [0x4d, 0x61]],
    ['9jqo^', [0x4d, 0x61, 0x6e, 0x20]],
    ['z~>', [0, 0, 0, 0]],
  ]
  for (const [texto, esperado] of casos) assert.deepEqual([...ascii85(bytes(texto))], esperado, `ASCII85 ${texto}`)
  const hexadecimales: ReadonlyArray<readonly [string, ReadonlyArray<number>]> = [
    ['414>', [0x41, 0x40]],
    ['41>', [0x41]],
    ['4 1 4>', [0x41, 0x40]],
  ]
  for (const [texto, esperado] of hexadecimales) assert.deepEqual([...asciiHex(bytes(texto))], esperado, `ASCIIHex ${texto}`)
})

/** LZW que expande a `minimo` bytes: códigos crecientes hasta llenar la tabla y 4095 desde ahí. */
function bombaLzw(minimo: number): Uint8Array {
  const bits: number[] = []
  let tamano = 9
  let siguiente = 258
  let producido = 1
  const emitir = (codigo: number): void => {
    for (let i = tamano - 1; i >= 0; i--) bits.push((codigo >> i) & 1)
  }
  emitir(0)
  while (producido < minimo) {
    if (siguiente < 4096) {
      emitir(siguiente)
      producido += siguiente - 256
      siguiente++
      if (siguiente + 1 >= 1 << tamano && tamano < 12) tamano++
    } else {
      emitir(4095)
      producido += 3839
    }
  }
  emitir(257)
  const datos = new Uint8Array(Math.ceil(bits.length / 8))
  bits.forEach((bit, i) => {
    datos[i >> 3] = (datos[i >> 3] ?? 0) | (bit << (7 - (i & 7)))
  })
  return datos
}

test('los filtros cortan la bomba de descompresión antes de agotar la memoria', () => {
  fallaPdf(() => inflar(deflateSync(Buffer.alloc(TOPE_DESCOMPRIDO + 1))), /64 MB/)
  fallaPdf(() => lzw(bombaLzw(TOPE_DESCOMPRIDO + 1), undefined, 1), /LZWDecode.*64 MB/)
  const pares = Math.ceil(TOPE_DESCOMPRIDO / 128) + 1
  fallaPdf(() => runLength(Buffer.alloc(pares * 2, 0x81)), /RunLengthDecode.*64 MB/)
  // «z» expande 1:4, así que un flujo de 16 MB ya pasa del tope.
  fallaPdf(() => ascii85(Buffer.alloc(TOPE_DESCOMPRIDO / 4 + 1, 0x7a)), /ASCII85Decode.*64 MB/)
  fallaPdf(
    () => decodificarCcitt(new Uint8Array(0), { k: -1, columnas: 8, filas: 100_000_000, negroEs1: false, alinearBytes: false }),
    /CCITTFaxDecode.*64 MB/,
  )
  // Los válidos no cambian: Flate devuelve los mismos bytes y RunLength repite lo que declara.
  assert.deepEqual([...flate(deflateSync(Buffer.from([1, 2, 3])), undefined)], [1, 2, 3])
  assert.equal(Buffer.from(runLength(Uint8Array.of(2, 65, 66, 67, 129, 90, 128))).toString('latin1'), `ABC${'Z'.repeat(128)}`)
  // Un escaneo sin bits no es un error: las filas que faltan son blancas, como antes.
  const blanco = decodificarCcitt(new Uint8Array(0), { k: -1, columnas: 8, filas: 3, negroEs1: false, alinearBytes: false })
  assert.deepEqual([...blanco.datos], [0xff, 0xff, 0xff])
})

test('CCITT corta la línea que retrocede', () => {
  // Fila 1 deja cambios en 8, 12, 14 y 100. En la fila 2, V(+3) llega a 11 y el
  // ciclo 11 → 9 → 11 (dos V(−3)) reinicia `pegados` sin progresar: el retroceso
  // delata el flujo dañado antes de que la fila consuma el resto de los bits.
  const bits: number[] = []
  const poner = (codigo: string): void => {
    for (const b of codigo) bits.push(Number(b))
  }
  poner('001'); poner('10011'); poner('011')
  poner('001'); poner('0111'); poner('0000110111')
  poner('001'); poner('11011'); poner('0000011'); poner('0000110111')
  poner('0000011')
  for (let i = 0; i < 1_000; i++) { poner('0000010'); poner('0000010') }
  const datos = new Uint8Array(Math.ceil(bits.length / 8))
  bits.forEach((b, i) => {
    datos[i >> 3] = (datos[i >> 3] ?? 0) | (b << (7 - (i & 7)))
  })
  fallaPdf(
    () => decodificarCcitt(datos, { k: -1, columnas: 100, filas: 2, negroEs1: false, alinearBytes: false }),
    /retrocede/,
  )
})

test('CCITT corta la fila que dejó la referencia desordenada', () => {
  // Una fila con V(−3) corruptos deja la referencia en 8, 12, 11 y 9 en vez de
  // ordenada. La siguiente `pasar` (0001) salta de 10 a 9 y vuelve a 11 sin
  // empujar un cambio, así que ni `pegados` ni el tope de cambios la frenaban: la
  // fila recorría el flujo entero. Ahora el retroceso de a0 la corta.
  const bits: number[] = []
  const poner = (codigo: string): void => {
    for (const b of codigo) bits.push(Number(b))
  }
  poner('001'); poner('10011'); poner('011')
  poner('001'); poner('0111'); poner('0000110111')
  poner('001'); poner('11011'); poner('0000011'); poner('0000110111')
  poner('1')
  poner('1')
  poner('0000010')
  poner('0000010')
  poner('001'); poner('010011'); poner('1011100'); poner('00110101')
  poner('000011')
  for (let i = 0; i < 50; i++) { poner('0001'); poner('0001') }
  const datos = new Uint8Array(Math.ceil(bits.length / 8))
  bits.forEach((b, i) => {
    datos[i >> 3] = (datos[i >> 3] ?? 0) | (b << (7 - (i & 7)))
  })
  fallaPdf(
    () => decodificarCcitt(datos, { k: -1, columnas: 100, filas: 3, negroEs1: false, alinearBytes: false }),
    /retrocede/,
  )
})
