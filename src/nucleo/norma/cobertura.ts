/** Catálogo único de cobertura de las 85 áreas jurídicas del alcance 2.1. */
export type CoberturaArea =
  | {
      readonly area: string
      readonly estado: 'cubierta'
      readonly fuentes: readonly string[]
      readonly tiposDocumento: readonly string[]
    }
  | {
      readonly area: string
      readonly estado: 'sin-fuente-publica'
      readonly motivo: string
    }

const c = (area: string, fuentes: readonly string[], tiposDocumento: readonly string[]): CoberturaArea => ({
  area,
  estado: 'cubierta',
  fuentes,
  tiposDocumento,
})

const NACIONAL = ['ley', 'decreto', 'resolución', 'concepto'] as const
const CON_JURIS = ['ley', 'decreto', 'resolución', 'sentencia', 'auto'] as const

export const COBERTURA: ReadonlyArray<CoberturaArea> = [
  // Constitucional y Administrativo
  c('Derecho Constitucional', ['senado', 'gestor', 'suin', 'corte'], CON_JURIS),
  c('Derecho Procesal Constitucional', ['gestor', 'suin', 'corte', 'suprema', 'consejo'], CON_JURIS),
  c('Derecho Administrativo', ['gestor', 'suin', 'consejo'], CON_JURIS),
  c('Derecho Procesal Administrativo', ['gestor', 'suin', 'consejo', 'corte'], CON_JURIS),
  c('Derecho de la Función Pública', ['gestor', 'suin', 'consejo'], [...NACIONAL, 'sentencia']),
  c('Derecho de la Contratación Estatal', ['ancp', 'dnp', 'gestor', 'suin', 'consejo'], CON_JURIS),
  c('Derecho Disciplinario', ['procuraduria', 'cndj', 'gestor', 'suin', 'consejo'], [...CON_JURIS, 'directiva', 'circular', 'acuerdo']),
  // Penal y Probatorio
  c('Derecho Penal', ['gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho Penal Económico', ['gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho Penal Militar', ['gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho Penitenciario y Carcelario', ['inpec', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho Procesal Penal', ['gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho Probatorio', ['gestor', 'suin', 'suprema', 'corte', 'consejo'], CON_JURIS),
  // Tributario, Fiscal y Electoral
  c('Derecho Tributario', ['dian', 'gestor', 'suin', 'consejo'], [...NACIONAL, 'circular', 'sentencia']),
  c('Derecho Aduanero', ['dian', 'gestor', 'suin', 'consejo'], [...NACIONAL, 'circular', 'sentencia']),
  c('Derecho Cambiario', ['dian', 'gestor', 'suin', 'consejo'], [...NACIONAL, 'circular', 'sentencia']),
  c('Derecho Fiscal y Presupuestal', ['auditoria', 'fogafin', 'dnp', 'gestor', 'suin'], NACIONAL),
  c('Derecho Electoral', ['cne', 'gestor', 'suin', 'corte'], CON_JURIS),
  c('Derecho Parlamentario', ['senado', 'gestor', 'suin', 'corte'], CON_JURIS),
  c('Derecho Policivo', ['senado', 'gestor', 'suin', 'corte'], CON_JURIS),
  c('Derecho Urbanístico', ['minvivienda', 'gestor', 'suin'], NACIONAL),
  // Internacional, DDHH, Económico y Servicios Públicos
  c('Derecho Internacional Público', ['cancilleria', 'gestor', 'suin', 'corte', 'consejo', 'unidadvictimas'], CON_JURIS),
  c('Derecho Internacional Humanitario (DIH)', ['cancilleria', 'gestor', 'suin', 'corte', 'consejo', 'unidadvictimas'], CON_JURIS),
  c('Derecho de los Derechos Humanos', ['cancilleria', 'gestor', 'suin', 'corte', 'consejo', 'unidadvictimas'], CON_JURIS),
  c('Derecho Migratorio y de Extranjería', ['cancilleria', 'gestor', 'suin', 'corte', 'consejo', 'unidadvictimas'], CON_JURIS),
  c('Derecho de la Justicia Transicional', ['jep', 'cancilleria', 'gestor', 'suin', 'corte', 'consejo', 'unidadvictimas'], [...CON_JURIS, 'acuerdo']),
  c('Derecho Económico y de Regulación Económica', ['gestor', 'sic', 'creg', 'superfinanciera', 'minenergia'], [...NACIONAL, 'circular']),
  c('Derecho de los Servicios Públicos Domiciliarios', ['superservicios', 'gestor', 'creg', 'minenergia', 'superfinanciera'], [...NACIONAL, 'circular', 'memorando']),
  c('Derecho Propio y Jurisdicción Especial Indígena', ['gestor', 'suin', 'corte', 'consejo'], CON_JURIS),
  // Civil y Familia
  c('Derecho Civil', ['senado', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de Personas', ['senado', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de Bienes', ['senado', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de Obligaciones', ['senado', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de Contratos', ['senado', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de Sucesiones', ['senado', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de Responsabilidad Civil', ['senado', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de Familia', ['icbf', 'senado', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de Infancia y Adolescencia', ['icbf', 'senado', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  // Comercial, Financiero y Competencia
  c('Derecho Comercial o Mercantil', ['supersociedades', 'gestor', 'suin', 'sic'], [...NACIONAL, 'circular']),
  c('Derecho Societario', ['supersociedades', 'gestor', 'suin', 'sic'], [...NACIONAL, 'circular']),
  c('Derecho Concursal y de Insolvencia', ['supersociedades', 'gestor', 'suin', 'sic'], [...NACIONAL, 'circular']),
  c('Derecho Financiero', ['superfinanciera', 'fogafin', 'gestor', 'suin', 'dian'], [...NACIONAL, 'circular']),
  c('Derecho Bancario', ['superfinanciera', 'gestor', 'suin', 'dian'], [...NACIONAL, 'circular']),
  c('Derecho Bursátil y del Mercado de Valores', ['superfinanciera', 'gestor', 'suin', 'dian'], [...NACIONAL, 'circular']),
  c('Derecho de Seguros', ['superfinanciera', 'gestor', 'suin', 'dian'], [...NACIONAL, 'circular']),
  c('Derecho de la Competencia', ['sic', 'sic_actos', 'sic_relatoria', 'gestor', 'mincit'], [...NACIONAL, 'sentencia']),
  c('Derecho del Consumo', ['sic', 'sic_actos', 'sic_relatoria', 'gestor', 'mincit'], [...NACIONAL, 'sentencia']),
  c('Derecho de Propiedad Intelectual', ['dnda', 'sic', 'sic_actos', 'sic_relatoria', 'gestor', 'mincit'], [...NACIONAL, 'sentencia']),
  c('Derecho de Autor', ['dnda', 'sic', 'sic_relatoria', 'gestor', 'mincit'], [...NACIONAL, 'sentencia']),
  c('Derecho de Propiedad Industrial', ['sic_gaceta', 'sic', 'sic_relatoria', 'gestor', 'mincit'], [...NACIONAL, 'gaceta', 'sentencia']),
  // Notarial, Transporte e Internacional Privado
  c('Derecho Notarial y Registral', ['snr', 'gestor', 'suin'], [...NACIONAL, 'instrucción administrativa', 'circular']),
  c('Derecho Inmobiliario', ['minvivienda', 'gestor', 'suin'], NACIONAL),
  c('Derecho de la Construcción', ['minvivienda', 'gestor', 'suin'], NACIONAL),
  c('Derecho de Transporte', ['mintransporte', 'supertransporte', 'ansv'], ['ley', 'decreto', 'resolución', 'circular']),
  c('Derecho Marítimo', ['dimar', 'mintransporte', 'supertransporte', 'ansv'], ['ley', 'decreto', 'resolución', 'circular']),
  c('Derecho Aeronáutico', ['aerocivil', 'mintransporte', 'supertransporte', 'ansv'], ['ley', 'decreto', 'resolución', 'rac', 'circular']),
  c('Derecho Internacional Privado', ['cancilleria', 'gestor', 'suin', 'suprema'], CON_JURIS),
  // Laboral y Seguridad Social
  c('Derecho Laboral Individual', ['mintrabajo', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho Laboral Colectivo', ['mintrabajo', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de la Seguridad Social', ['mintrabajo', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho Pensional', ['mintrabajo', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho de Riesgos Laborales', ['mintrabajo', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  c('Derecho Procesal Laboral y de la Seguridad Social', ['mintrabajo', 'gestor', 'suin', 'suprema', 'corte'], CON_JURIS),
  // Agrario, Ambiental, Minero y Cooperativo
  c('Derecho Agrario y Rural', ['minagricultura', 'ica', 'ant', 'gestor', 'suin'], ['ley', 'decreto', 'resolución', 'acuerdo']),
  c('Derecho de Tierras y Restitución', ['minagricultura', 'ica', 'ant', 'gestor', 'suin'], ['ley', 'decreto', 'resolución', 'acuerdo']),
  c('Derecho Ambiental', ['minambiente', 'anla', 'parques', 'gestor', 'suin'], ['ley', 'decreto', 'resolución', 'circular', 'cartilla']),
  c('Derecho Minero', ['anm', 'upme', 'anh', 'creg', 'minenergia', 'gestor'], ['ley', 'decreto', 'resolución', 'circular', 'acuerdo']),
  c('Derecho Energético y de Hidrocarburos', ['anm', 'upme', 'anh', 'creg', 'minenergia', 'gestor'], ['ley', 'decreto', 'resolución', 'circular', 'acuerdo']),
  c('Derecho Cooperativo y de Economía Solidaria', ['supersolidaria', 'gestor', 'suin'], [...NACIONAL, 'circular']),
  // Procesal Civil y Arbitral
  c('Derecho Procesal Civil', ['gestor', 'suin', 'corte', 'suprema', 'consejo'], CON_JURIS),
  c('Derecho Arbitral y Mecanismos Alternativos de Solución de Conflictos (MASC)', ['gestor', 'suin', 'corte', 'suprema', 'consejo'], CON_JURIS),
  // TIC, Datos y Telecomunicaciones
  c('Derecho Informático y de las TIC', ['mintic', 'sic', 'gestor', 'suin', 'corte'], CON_JURIS),
  c('Derecho Digital y de Internet', ['mintic', 'sic', 'gestor', 'suin', 'corte'], CON_JURIS),
  c('Derecho de Protección de Datos Personales (Habeas Data)', ['sic_actos', 'mintic', 'sic', 'gestor', 'suin', 'corte'], CON_JURIS),
  c('Derecho de Ciberseguridad', ['mintic', 'sic', 'gestor', 'suin', 'corte'], CON_JURIS),
  c('Derecho de la Inteligencia Artificial', ['mintic', 'sic', 'gestor', 'suin', 'corte'], CON_JURIS),
  c('Derecho de Telecomunicaciones', ['mintic', 'sic', 'gestor', 'suin', 'corte'], CON_JURIS),
  // Salud, Deportivo y Emergentes
  c('Derecho Médico y Sanitario', ['minsalud', 'invima', 'supersalud', 'gestor', 'suin'], [...NACIONAL, 'circular']),
  c('Bioderecho y Bioética', ['minsalud', 'invima', 'supersalud', 'gestor', 'suin'], [...NACIONAL, 'circular']),
  c('Derecho Deportivo', ['mindeporte', 'gestor', 'suin'], NACIONAL),
  c('Derecho del Entretenimiento y Medios', ['mintic', 'sic', 'dian', 'mincit', 'gestor'], [...NACIONAL, 'circular']),
  c('Derecho de la Moda (Fashion Law)', ['mintic', 'sic', 'dian', 'mincit', 'gestor'], [...NACIONAL, 'circular']),
  c('Derecho Animal', ['gestor', 'suin', 'corte', 'cancilleria'], CON_JURIS),
  c('Derecho Espacial', ['gestor', 'suin', 'corte', 'cancilleria'], CON_JURIS),
  c('Derecho Canónico y Eclesiástico', ['gestor', 'suin', 'corte', 'cancilleria'], CON_JURIS),
]
