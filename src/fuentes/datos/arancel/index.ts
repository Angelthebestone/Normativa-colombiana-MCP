import { paginaDe, type Dato, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { leerHtml } from '../../../nucleo/html/index.ts'
import { cuerpoOk, formulario, pedir, type Respuesta } from '../../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, textoONada } from '../../../nucleo/parse/texto.ts'
import { exigirSinFiltros, type ConsultaDatos, type FiltroDatos } from '../filtros.ts'

const ORIGEN = 'https://muisca.dian.gov.co'
const BASE = `${ORIGEN}/WebArancel`
const MENU = `${BASE}/DefMenuConsultas.faces`
const POR_CODIGO = `${BASE}/DefConsultaNomenclaturaPorCodigo.faces`
const RESULTADO = `${BASE}/DefResultadoConsNomenclatura.faces`
const GRAVAMEN = `${BASE}/DefGravamenPopUp.faces`
const IVA = `${BASE}/DefIvaPopUp.faces`
const QUE = 'DIAN — Arancel de Aduanas (MUISCA)'
const PLAZO = 20_000
const REGIMEN_IMPORTACIONES = '1'
const COMPONENTE_GRAVAMEN = '3'
const COMPONENTE_IVA = '4'

type Sesion = { readonly html: string; readonly cookie: string; readonly view: string }

type Subpartida = { readonly ide: string; readonly codigo: string; readonly limpio: string; readonly designacion: string }

const codigoLimpio = (texto: string): string | undefined => {
  const solo = texto.replace(/[\s.]/g, '')
  return /^\d{2,10}$/.test(solo) ? solo : undefined
}

function sesionDe(r: Respuesta, cookiePrevia: string, haciendo: string): Sesion {
  const html = cuerpoOk(r, QUE, haciendo)
  const view = leerHtml(html).find('input[name="com.sun.faces.VIEW"]').attr('value')
  if (!view) throw new CanarioError(`${QUE}: no se encontró com.sun.faces.VIEW al ${haciendo}`)
  return { html, cookie: r.cookies || cookiePrevia, view }
}

async function post(url: string, sesion: Sesion, campos: Readonly<Record<string, string>>, haciendo: string): Promise<Sesion> {
  const r = await pedir(url, {
    plazo: PLAZO,
    abreSesion: true,
    ...formulario({ ...campos, 'com.sun.faces.VIEW': sesion.view }, sesion.cookie),
  })
  return sesionDe(r, sesion.cookie, haciendo)
}

async function abrirPorCodigo(codigo: string): Promise<Sesion> {
  const menu = sesionDe(await pedir(MENU, { plazo: PLAZO, abreSesion: true }), '', 'abrir el menú de consultas')
  const formCodigo = await post(MENU, menu, {
    'vistaConsultaNomenclaturas:formMenuConsultas': 'vistaConsultaNomenclaturas:formMenuConsultas',
    'vistaConsultaNomenclaturas:formMenuConsultas:_idcl': 'vistaConsultaNomenclaturas:formMenuConsultas:_id6',
  }, 'abrir la consulta por código')
  return post(POR_CODIGO, formCodigo, {
    'vistaConsultaNomenclaturaPorCodigo:formConsultaNomenclaturas': 'vistaConsultaNomenclaturaPorCodigo:formConsultaNomenclaturas',
    'vistaConsultaNomenclaturaPorCodigo:formConsultaNomenclaturas:codNomenclatura': codigo,
    'vistaConsultaNomenclaturaPorCodigo:formConsultaNomenclaturas:btConsultarNomenclatura': 'Buscar',
  }, `buscar el código ${codigo}`)
}

function subpartidasDe(html: string): ReadonlyArray<Subpartida> {
  const doc = leerHtml(html)
  const filas: Subpartida[] = []
  doc.find('tbody tr').cada((tr) => {
    const celdas = tr.find('td')
    const enlace = celdas.eq(0).find('a')
    const onclick = enlace.attr('onclick') ?? ''
    const ide = /mostrarPerfil\((\d+)\)/.exec(onclick)?.[1]
    const codigo = colapsarEspacios(enlace.text())
    const limpio = codigoLimpio(codigo)
    if (!ide || !limpio) return
    const designacion = colapsarEspacios(celdas.eq(3).text()) || 'sin designación'
    filas.push({ ide, codigo, limpio, designacion })
  })
  if (!filas.length && !/no se encontr|no existen nomenclaturas|sin resultados|0 registros/i.test(html) && !/Designación de Mercancías/i.test(html)) {
    throw new CanarioError(`${QUE}: la tabla de subpartidas ya no tiene la estructura esperada`)
  }
  return filas
}

const registroDeLista = (s: Subpartida): Registro => ({
  id: s.limpio,
  titulo: `${s.codigo} — ${s.designacion}`,
  datos: [],
  enlace: MENU,
})

function noAplica(filtro: FiltroDatos): string | undefined {
  const texto = (filtro.palabras ?? filtro.tema ?? '').trim()
  if (!texto) return undefined
  return codigoLimpio(texto) ? undefined : `${QUE}: no se consultó. Solo admite código de nomenclatura (2 a 10 dígitos, ej. «0901» o «0901119000»).`
}

async function buscar(filtro: FiltroDatos, { desde, cuantos }: Tramo): Promise<Pagina> {
  const texto = (filtro.palabras ?? filtro.tema ?? '').trim()
  const codigo = codigoLimpio(texto)
  if (!codigo) {
    throw new ArgumentoInvalidoError('El Arancel de la DIAN solo admite búsqueda por código de nomenclatura (2 a 10 dígitos, ej. «0901» o «0901119000»). No se consultó el portal.')
  }
  const res = await abrirPorCodigo(codigo)
  const filas = subpartidasDe(res.html)
  return paginaDe(filas.slice(desde), cuantos, registroDeLista, filas.length ? 'Consulta la ref de una subpartida para leer descripción completa, unidad física, gravamen e IVA.' : undefined)
}

// La columna «Leg» no trae texto: la norma que fija la tasa va en el globo de su imagen (medido el 2026-12-29).
const GLOBO = /toolTip\(this,\s*'((?:[^'\\]|\\.)*)'/
const SIN_DIARIO = /\s*DIARIO OFICIAL NO\.\s+PÁG\.\s*$/i

const baseLegalDe = (globo: string | undefined): string | undefined => {
  const dicho = GLOBO.exec(globo ?? '')?.[1]
  return dicho ? colapsarEspacios(dicho.replace(SIN_DIARIO, '')).trim() : undefined
}

type Celda = { readonly texto: string; readonly esFecha: boolean; readonly legal?: string }

/** «15% desde 01-ene-2017 (base legal: …)»; un «…» en la columna «Hasta» es que no publica fin. */
function filaDePopup(celdas: ReadonlyArray<Celda>): string | undefined {
  const valores = celdas.filter((c) => !c.esFecha && c.texto && c.texto !== 'GRAVAMEN ARANCELARIO').map((c) => c.texto)
  if (!valores.length) return undefined
  const [desde, hasta] = celdas.filter((c) => c.esFecha).map((c) => (c.texto === '...' ? '' : c.texto))
  const legal = celdas.flatMap((c) => c.legal ?? [])
  return [valores.join(' — '), desde && `desde ${desde}`, hasta && `hasta ${hasta}`, legal.length && `(base legal: ${legal.join('; ')})`].filter(Boolean).join(' ')
}

function textoPopup(html: string): string | undefined {
  const doc = leerHtml(html)
  const filas = doc.find('tbody tr').mapa((tr) =>
    filaDePopup(tr.find('td').mapa((td) => ({ texto: colapsarEspacios(td.text()), esFecha: td.attr('class') === 'tdFechas', legal: baseLegalDe(td.find('img').attr('onmouseover')) }))),
  )
  const leidas = filas.filter(Boolean)
  return leidas.length ? leidas.join('; ') : textoONada(doc.find('body').text())
}

async function medida(url: string, params: Readonly<Record<string, string>>, cookie: string): Promise<string | undefined> {
  const r = await pedir(`${url}?${new URLSearchParams(params).toString()}`, {
    plazo: PLAZO,
    abreSesion: true,
    cabeceras: cookie ? { Cookie: cookie } : undefined,
  })
  if (r.status !== 200) return undefined
  return textoPopup(r.cuerpo)
}

function camposDePerfil(html: string): ReadonlyArray<Dato> {
  const doc = leerHtml(html)
  const texto = colapsarEspacios(doc.text())
  const descripcion = /Descripci[oó]n\s+(.+?)\s+\d{2}-[a-z]{3}-\d{4}/i.exec(texto)?.[1]?.trim()
  const unidad = /Unidad\s+f[ií]sica\s+(.+?)\s+\d{2}-[a-z]{3}-\d{4}/i.exec(texto)?.[1]?.trim()
  const [, desde, hasta] = /ARIAN\s+[\d.]+\s+(\d{2}-[a-z]{3}-\d{4})(?:\s+(\d{2}-[a-z]{3}-\d{4}))?/i.exec(texto) ?? []
  const vigencia = desde && `desde ${desde}${hasta ? ` hasta ${hasta}` : ''}`
  return [['Descripción completa', descripcion], ['Unidad física', unidad], ['Vigencia', vigencia]]
}

async function leer(id: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  exigirSinFiltros(extra, () => 'El perfil arancelario no admite palabras, territorio, desde ni hasta. Busca por código de 2 a 10 dígitos sin ref con fuente="arancel".')
  const codigo = codigoLimpio(id)
  if (!codigo) return undefined
  const lista = await abrirPorCodigo(codigo)
  const subpartida = subpartidasDe(lista.html).find((s) => s.limpio === codigo)
  if (!subpartida) return undefined
  const perfil = await post(RESULTADO, lista, {
    'vistaResultadoConsNome:formResultadoConsNome': 'vistaResultadoConsNome:formResultadoConsNome',
    'vistaResultadoConsNome:formResultadoConsNome:_idcl': 'vistaResultadoConsNome:formResultadoConsNome:lnkConsultarPerfil',
    'vistaResultadoConsNome:formResultadoConsNome:ideNomenclatura': subpartida.ide,
  }, `leer el perfil de ${subpartida.codigo}`)
  const docPerfil = leerHtml(perfil.html)
  const fecha = docPerfil.find('input[id="vistaPerfilMercancia:formPerfilMercancia:strFechaConsulta"]').attr('value') ?? ''
  const base = { nomenclatura: subpartida.ide, codNomenclatura: codigo, regimen: REGIMEN_IMPORTACIONES, fechaConsulta: fecha, modoPresentacionSeleccionBO: 'dialogo' }
  const gravamen = fecha ? await medida(GRAVAMEN, { ...base, componente: COMPONENTE_GRAVAMEN }, perfil.cookie) : undefined
  const iva = fecha ? await medida(IVA, { ...base, componente: COMPONENTE_IVA }, perfil.cookie) : undefined
  return {
    id: subpartida.limpio,
    titulo: `${subpartida.codigo} — ${subpartida.designacion}`,
    datos: [['Código', subpartida.codigo], ...camposDePerfil(perfil.html), ['Gravamen importaciones', gravamen], ['IVA importaciones', iva]],
    enlace: MENU,
    notas: ['Tarifas generales de importación tomadas de MUISCA WebArancel; verifica acuerdos comerciales, restricciones y documentos soporte en el enlace oficial.'],
  }
}

export const ARANCEL: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'arancel',
    dominio: 'datos',
    nombre: 'DIAN — Arancel de Aduanas (MUISCA)',
    portal: MENU,
    cobertura: 'Consulta del Arancel de Aduanas de Colombia por código de nomenclatura (2 a 10 dígitos): subpartidas, descripción completa, unidad física, gravamen general e IVA de importaciones.',
    limitaciones: 'Solo búsqueda por código numérico (la búsqueda por texto del formulario JSF 1.1 no devuelve resultados en POST directo). No consulta acuerdos comerciales, cupos ni restricciones por país.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '0901119000',
  esId: (id) => /^\d{2,10}$/.test(id),
  noAplica,
  buscar,
  leer,
}
