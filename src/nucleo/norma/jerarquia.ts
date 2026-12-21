const NIVELES = ['constitucion', 'ley', 'decreto', 'resolucion', 'concepto', 'jurisprudencia'] as const

type Nivel = (typeof NIVELES)[number]

const ETIQUETA: Record<Nivel, string> = {
  constitucion: 'constitución',
  ley: 'ley',
  decreto: 'decreto',
  resolucion: 'resolución',
  concepto: 'concepto',
  jurisprudencia: 'jurisprudencia',
}

const DEMOSTRATIVO: Record<Nivel, string> = {
  constitucion: 'esta',
  ley: 'esta',
  decreto: 'este',
  resolucion: 'esta',
  concepto: 'este',
  jurisprudencia: 'esta',
}

const normalizar = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

const TIPO_A_NIVEL: Record<string, Nivel> = {
  'constitucion politica': 'constitucion',
  constitucion: 'constitucion',
  ley: 'ley',
  'acto legislativo': 'ley',
  decreto: 'decreto',
  'decreto ley': 'ley',
  'decreto legislativo': 'ley',
  'decreto con fuerza de ley': 'ley',
  reglamento: 'decreto',
  resolucion: 'resolucion',
  circular: 'resolucion',
  'circular conjunta': 'resolucion',
  'circular externa': 'resolucion',
  'circular unificada': 'resolucion',
  acuerdo: 'resolucion',
  directiva: 'resolucion',
  estatutos: 'resolucion',
  'documento conpes': 'concepto',
  concepto: 'concepto',
  'concepto marco': 'concepto',
  'criterio unificado': 'concepto',
  sentencia: 'jurisprudencia',
  auto: 'jurisprudencia',
}

function nivelDe(tipo: string): Nivel | undefined {
  const palabras = normalizar(tipo).split(/\s+/)
  for (let k = palabras.length; k > 0; k -= 1) {
    const nivel = TIPO_A_NIVEL[palabras.slice(0, k).join(' ')]
    if (nivel) return nivel
  }
  return undefined
}

const CARACTER: Record<Nivel, string> = {
  constitucion:
    'La Constitución es la norma de normas: de rango supremo y carácter vinculante para todas las autoridades.',
  ley:
    'Las leyes, los actos legislativos y los decretos con fuerza de ley (decretos ley y legislativos) son de carácter ' +
    'vinculante y de rango superior a los decretos reglamentarios y las resoluciones.',
  decreto:
    'Un decreto reglamentario está subordinado a la ley; uno con fuerza de ley (extraordinario, decreto ley o legislativo) tiene su rango. ' +
    'El tipo publicado no los distingue: lo dice el encabezado, en las facultades que invoca.',
  resolucion:
    'Las resoluciones y circulares son actos administrativos de carácter vinculante para sus destinatarios, ' +
    'subordinados a la ley y al decreto.',
  concepto:
    'Los conceptos son doctrina de la entidad que los emite: de carácter orientador, no vinculante.',
  jurisprudencia:
    'La jurisprudencia es precedente interpretativo de los tribunales: no es una norma.',
}

const caracterDelNivel = (nivel: Nivel): string => CARACTER[nivel]

export function lineaDeNivel(tipo: string | undefined): string {
  if (!tipo) return ''
  const nivel = nivelDe(tipo)
  if (!nivel) {
    return (
      `Nivel: no consta para el tipo «${tipo}»: esta herramienta ubica constitución, ley, decreto, ` +
      'resolución, concepto y jurisprudencia. No se deduce de la vigencia.'
    )
  }
  return `Nivel: ${ETIQUETA[nivel]}. ${caracterDelNivel(nivel)}`
}

const NOTA_DE_REFORMA =
  /\([^()]*?\b(?:modificad|adicionad|sustituid|derogad|subrogad)[oa]s?\b[^()]*?\bpor\b[^()]*?\b(decreto(?:\s+(?:ley|legislativo))?|resoluci[oó]n|circular|acuerdo|ley|acto\s+legislativo)\s+(\d[\d.-]*)\s+de\s+(\d{4})/gi

function alcanceDeReforma(tipo: string, nivel: Nivel): Nivel {
  if (/acto\s+legislativo/i.test(tipo)) return 'constitucion'
  return nivel === 'decreto' ? 'ley' : nivel
}

export function avisosDeJerarquia(tipo: string | undefined, texto: string): string[] {
  const propio = tipo ? nivelDe(tipo) : undefined
  if (!propio) return []
  const avisos = new Set<string>()
  for (const m of texto.matchAll(NOTA_DE_REFORMA)) {
    const reformante = nivelDe(m[1] ?? '')
    if (!reformante || NIVELES.indexOf(alcanceDeReforma(m[1] ?? '', reformante)) <= NIVELES.indexOf(propio)) continue
    const nombre = `${m[1]} ${m[2]} de ${m[3]}`
    avisos.add(
      `OJO: una nota de la fuente atribuye a «${nombre}» una reforma de ${DEMOSTRATIVO[propio]} ${ETIQUETA[propio]}; una norma de ` +
        `rango ${ETIQUETA[reformante]} no puede reformar una de rango ${ETIQUETA[propio]}. Se conserva la nota como ` +
        'la publica el portal: verifica en la norma citada antes de tratarla como reforma.',
    )
  }
  return [...avisos]
}
