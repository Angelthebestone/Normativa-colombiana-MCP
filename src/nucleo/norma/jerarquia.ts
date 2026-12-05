/**
 * El nivel de una norma en la pirámide normativa, derivado SOLO del tipo que
 * declara su título. La vigencia no entra aquí: una ley derogada sigue siendo
 * una ley, y un concepto vigente no es una norma.
 *
 * La tabla y los caracteres son los de la herramienta retirada
 * `consultar_por_jerarquia`; lo que cambia es que un tipo que no está en la
 * tabla NO se hace pasar por resolución: se declara que no consta.
 */
export const NIVELES = ['constitucion', 'ley', 'decreto', 'resolucion', 'concepto', 'jurisprudencia'] as const

export type Nivel = (typeof NIVELES)[number]

export const ETIQUETA: Record<Nivel, string> = {
  constitucion: 'constitución',
  ley: 'ley',
  decreto: 'decreto',
  resolucion: 'resolución',
  concepto: 'concepto',
  jurisprudencia: 'jurisprudencia',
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
  'decreto ley': 'decreto',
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

// El tipo llega a veces con el número de la norma («Sentencia C-337»): se busca la entrada completa y,
// si no está, la primera palabra.
export function nivelDe(tipo: string): Nivel | undefined {
  const clave = normalizar(tipo)
  return TIPO_A_NIVEL[clave] ?? TIPO_A_NIVEL[clave.split(' ')[0] ?? '']
}

const CARACTER: Record<Nivel, string> = {
  constitucion:
    'La Constitución es la norma de normas: de rango supremo y carácter vinculante para todas las autoridades.',
  ley: 'Las leyes y los actos legislativos son de carácter vinculante y de rango superior a los decretos y resoluciones.',
  decreto: 'Los decretos reglamentan la ley: son vinculantes, pero están subordinados a ella.',
  resolucion:
    'Las resoluciones y circulares son actos administrativos de carácter vinculante para sus destinatarios, ' +
    'subordinados a la ley y al decreto.',
  concepto:
    'Los conceptos son doctrina de la entidad que los emite: de carácter orientador, no vinculante.',
  jurisprudencia:
    'La jurisprudencia es precedente interpretativo de los tribunales: no es una norma.',
}

export const caracterDelNivel = (nivel: Nivel): string => CARACTER[nivel]

/**
 * La línea de la cabecera. Sin tipo no dice nada; con un tipo que la tabla no
 * ubica lo dice, en vez de asignarle un nivel que no consta.
 */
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
