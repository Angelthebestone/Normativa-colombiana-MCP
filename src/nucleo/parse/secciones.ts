// Medido el 2026-09-24 (12 providencias): encabezados a renglón propio en mayúsculas; la Suprema usa RESUELVE: y ANTECEDENTES RELEVANTES.
export const SECCIONES = {
  // Medido el 2026-12-15: el PDF del Consejo de Estado (radicado 11001031500020250121501) une el título y la sección
  // en un renglón, «SENTENCIA DE SEGUNDA INSTANCIA Antecedentes»: vale «Antecedentes» cerrando un renglón corto.
  antecedentes: /\n[ \t]*(?:(?:[IVX]+\.?[ \t]*)?ANTECEDENTES[^\n]{0,40}|[^\n]{0,60}\bAntecedentes[ \t]*\.?)(?=\n)/,
  // Medido el 2026-12-15: la T-719/03 escribe «II.» y en el renglón siguiente «Consideraciones y Fundamentos». En
  // minúsculas vale solo el renglón entero con numeral romano delante o con complemento: la C-337/11 cierra una
  // frase con un renglón «consideraciones:» que no es encabezado.
  consideraciones:
    /\n[ \t]*(?:(?:[IVX]+\.?[ \t]*)?CONSIDERACIONES[^\n]{0,40}|(?:[IVX]+\.[ \t]*\n?[ \t]*)?Consideraciones (?:[Yy] [Ff]undamentos|de la (?:Corte|Sala))[ \t]*\.?|[IVX]+\.[ \t]*\n?[ \t]*Consideraciones[ \t]*\.?)(?=\n)/,
  decision: /\n[ \t]*(?:[IVX]+\.?[ \t]*)?(?:DECISI[ÓO]N|RESUELVE|FALLA)[ \t]*[.:]?[ \t]*(?=\n)/,
  salvamentos: /\n[ \t]*SALVAMENTO[ \t]*\n?[ \t]*(?:PARCIAL[ \t]*\n?[ \t]*)?DE[ \t]*\n?[ \t]*VOTO\b/,
  aclaraciones: /\n[ \t]*ACLARACI[ÓO]N[ \t]*\n?[ \t]*(?:PARCIAL[ \t]*\n?[ \t]*)?DE[ \t]*\n?[ \t]*VOTO\b/,
} as const

type NombreSeccion = keyof typeof SECCIONES

export const CLAVES_TRAMO = ['encabezado', 'antecedentes', 'consideraciones', 'decision', 'salvamentos', 'aclaraciones', 'notas'] as const

export type ClaveTramo = (typeof CLAVES_TRAMO)[number]

export const ROTULO_SECCION = {
  encabezado: 'encabezado de la relatoría (tema y síntesis)',
  antecedentes: 'antecedentes',
  consideraciones: 'consideraciones de la mayoría',
  decision: 'decisión',
  salvamentos: 'salvamento de voto',
  aclaraciones: 'aclaración de voto',
  notas: 'notas al pie',
} as const satisfies Record<ClaveTramo, string> & Record<NombreSeccion, string>

export const ENCABEZADO_PROVIDENCIA = 'encabezado de la providencia (corporación, partes y proceso)'

export type Tramo = { clave: ClaveTramo; etiqueta: string; desde: number; hasta: number }

// Una sola clase de caracteres: «Y» y «E» ya caben en ella, así que el grupo repetido de antes daba un retroceso exponencial
// (medido el 2026-12-06: «A Y » repetido 22 veces tardaba 324 ms y duplicaba a cada repetición).
const NOMBRE_FIRMANTE = /^[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ'’.\- ]*$/
const FIN_DEL_FIRMANTE = /\bA\s+LA\s+(?:SENTENCIA|PROVIDENCIA|ACLARACI|SALVAMENTO)|\bREFERENCIA\b|\bEXPEDIENTE\b|\bM\.?\s*P\.?\b/i

function firmanteDelVoto(texto: string, desde: number): string {
  const cola = texto.slice(desde, desde + 400)
  const m = cola.match(/\b(?:DE\s+LA[S]?\s+MAGISTRAD[AO][S]?|DE\s+LOS\s+MAGISTRADOS|DEL\s+MAGISTRAD[AO])\b/i)
  if (!m || m.index === undefined) return firmanteBajoElEncabezado(cola)
  let resto = cola.slice(m.index + m[0].length).replace(/^\s*PONENTE\b/i, '')
  const corte = resto.search(FIN_DEL_FIRMANTE)
  if (corte >= 0) resto = resto.slice(0, corte)
  const lineas: string[] = []
  for (const linea of resto.split('\n').map((x) => x.trim())) {
    // Un voto conjunto separa los nombres con "Y" y un renglón en blanco (SU-020/22).
    if (!linea) {
      if (lineas.length && !/\s(?:Y|E)$/i.test(lineas.at(-1)!)) break
      continue
    }
    if (/[a-záéíóúñü]/.test(linea)) break
    lineas.push(linea)
  }
  const nombre = lineas.join(' ').replace(/\s+/g, ' ').replace(/[\s,]+$/, '').replace(/\s+(?:Y|E)$/i, '').trim()
  return nombre.length >= 6 && nombre.length <= 90 && NOMBRE_FIRMANTE.test(nombre) ? nombre : ''
}

function firmanteBajoElEncabezado(cola: string): string {
  const renglones = cola
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
  const [primero, segundo] = [renglones[1] ?? '', renglones[2] ?? '']
  return /^Magistrad[oa]\b/i.test(segundo) && primero.length >= 6 && primero.length <= 90 && NOMBRE_FIRMANTE.test(primero)
    ? primero
    : ''
}

function inicioDeNotas(texto: string): number | null {
  const marcas = [...texto.matchAll(/\n\[1\][ \n]/g)].map((m) => m.index).filter((i) => i > texto.length * 0.6)
  if (!marcas.length) return null
  const p = marcas.at(-1)!
  const siguientes = (texto.slice(p).match(/\n\[\d{1,4}\][ \n]/g) ?? []).length
  return siguientes >= 5 ? p : null
}

export function mapaDeSecciones(texto: string, encabezado: string = ROTULO_SECCION.encabezado): Tramo[] {
  const marcas: { clave: NombreSeccion; desde: number }[] = []
  for (const clave of Object.keys(SECCIONES) as NombreSeccion[]) {
    const re = new RegExp(SECCIONES[clave].source, 'g')
    for (const m of texto.matchAll(re)) if (m.index !== undefined) marcas.push({ clave, desde: m.index })
  }
  marcas.sort((a, b) => a.desde - b.desde)

  const tramos: Tramo[] = []
  for (const marca of marcas) {
    const ultimo = tramos.at(-1)
    // Tras "III. DECISIÓN" viene "RESUELVE", que la continúa y no es otra sección; los votos sí se repiten.
    const repetible = marca.clave === 'salvamentos' || marca.clave === 'aclaraciones'
    if (ultimo && ultimo.clave === marca.clave && !repetible) continue
    // Los antecedentes preceden a la motivación: un subtítulo «…Antecedentes» dentro de ella no abre sección (T-394/25).
    if (marca.clave === 'antecedentes' && tramos.some((t) => t.clave !== 'antecedentes')) continue
    const quien = repetible ? firmanteDelVoto(texto, marca.desde) : ''
    tramos.push({
      clave: marca.clave,
      etiqueta: quien ? `${ROTULO_SECCION[marca.clave]} — ${quien}` : ROTULO_SECCION[marca.clave],
      desde: marca.desde,
      hasta: texto.length,
    })
  }

  if (!tramos.length) {
    return [{ clave: 'encabezado', etiqueta: encabezado, desde: 0, hasta: texto.length }]
  }
  if (tramos[0]!.desde > 0) {
    tramos.unshift({ clave: 'encabezado', etiqueta: encabezado, desde: 0, hasta: tramos[0]!.desde })
  }

  const notas = inicioDeNotas(texto)
  if (notas !== null) {
    while (tramos.length > 1 && tramos.at(-1)!.desde >= notas) tramos.pop()
    if (notas > tramos.at(-1)!.desde) {
      tramos.push({ clave: 'notas', etiqueta: ROTULO_SECCION.notas, desde: notas, hasta: texto.length })
    }
  }

  for (let i = 0; i < tramos.length - 1; i++) tramos[i]!.hasta = tramos[i + 1]!.desde
  return tramos
}
