import { refATexto } from '../../nucleo/norma/consulta.ts'
import { cargarNorma, type Cargada } from './cargada.ts'
import { destinoDe, type Destino } from './destino.ts'
import type { PedidoLectura, Respuesta } from './pedido.ts'
import { leerDelSenado } from './senado.ts'
import { vista } from './vista.ts'
import { fechasDeFicha, vacanciaDe } from './vacancia.ts'

const NOMBRE_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const fechaLarga = (iso: string): string => {
  const [a = '', m = '', d = ''] = iso.split('-')
  return `${Number(d)} de ${NOMBRE_MES[Number(m) - 1] ?? ''} de ${a}`
}

function avisoDeVacancia(c: Cargada): string {
  const v = vacanciaDe(c.lectura.texto, fechasDeFicha(c.lectura.ficha))
  if (v.tipo !== 'aun_no_rige' && v.tipo !== 'aun_no_rige_en_parte') return ''
  const aviso = `AÚN NO RIGE según su cláusula de vigencia: «${v.clausula}» (desde el ${fechaLarga(v.desde)}).`
  return v.tipo === 'aun_no_rige' ? aviso : `PARTE DE ESTA NORMA ${aviso}`
}

function cabecera(c: Cargada, d: Extract<Destino, { clase: 'ref' }>): string {
  return [
    d.hallazgo?.titulo ?? c.lectura.titulo,
    `Fuente: ${c.fuente}`,
    `URL: ${c.lectura.url}`,
    `ref: ${refATexto(d.ref)}`,
    c.estado ? `Estado: ${c.estado}` : '',
    c.vigencia ?? '',
    ...c.lectura.ficha,
    avisoDeVacancia(c),
    ...d.avisos,
  ]
    .filter(Boolean)
    .join('\n')
}

function ignoradosEnSenado(p: PedidoLectura): string {
  const sobran = [p.buscar ? 'buscar' : '', p.seccion ? 'seccion' : '', p.desde > 0 ? 'desde' : ''].filter(Boolean)
  return sobran.length ? `Se ignoró ${sobran.join(', ')}: este código se lee artículo por artículo.\n\n` : ''
}

export async function escribirLectura(p: PedidoLectura): Promise<Respuesta> {
  const destino = await destinoDe(p)
  if (destino.clase === 'candidatas') return { clase: 'lista', texto: destino.texto }
  if (destino.clase === 'vacio') return { clase: 'lectura', texto: destino.texto }
  if (destino.clase === 'senado') {
    return { clase: 'lectura', texto: `${ignoradosEnSenado(p)}${await leerDelSenado(destino.codigo, p.articulos)}` }
  }
  const cargada = await cargarNorma(destino.ref, destino.hallazgo)
  const cab = cabecera(cargada, destino)
  if (cargada.lectura.sinTexto) return { clase: 'lectura', texto: `${cab}\n\n${cargada.lectura.sinTexto}` }
  const cuerpo = vista(cargada, {
    articulos: p.articulos,
    buscar: p.buscar,
    seccion: p.seccion,
    desde: p.desde,
    limite: p.limiteCaracteres,
    ref: refATexto(destino.ref),
  })
  return { clase: 'lectura', texto: `${cab}\n\n${cuerpo}` }
}
