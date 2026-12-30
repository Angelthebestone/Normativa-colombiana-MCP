import type { DescriptorFuente } from '../../nucleo/dominios/portal.ts'
import type { Origen } from '../../nucleo/http/index.ts'
import { buscarEnCamara, leerDeCamara, ORIGEN_CAMARA } from './camara.ts'
import { buscarEnSenado, leerDeSenado, ORIGEN_SENADO } from './senado.ts'
import { buscarEnSucop, leerDeSucop, ORIGEN_SUCOP } from './sucop.ts'
import { porPalabrasSueltas } from './palabras.ts'
import type { FiltroDeProyectos, FuenteDeProyecto, Hallados, Proyecto } from './tipos.ts'

export { refDeProyecto, sinCeros } from './tipos.ts'
export type { ClaseDeProyecto, Documento, FiltroDeProyectos, FuenteDeProyecto, Hallados, NumeroDeProyecto, Proyecto, ProyectoDeLey } from './tipos.ts'

export const DESCRIPTORES_PROYECTOS: Readonly<Record<FuenteDeProyecto, DescriptorFuente>> = {
  camara: {
    clave: 'camara_proyectos',
    nombre: 'Cámara de Representantes (proyectos)',
    dominio: 'norma',
    portal: 'https://www.camara.gov.co/proyectos-de-ley/',
    cobertura: 'Proyectos de ley y de acto legislativo desde la legislatura 2008-2009: búsqueda por palabras o número, ficha, estado publicado y documentos. Solo con proyectos:true.',
    limitaciones: 'Un proyecto no es norma vigente. Cada búsqueda mira las 100 primeras coincidencias. El estado es el que publica la Cámara y puede diferir del Senado; la ley resultante no se comprueba. Las gacetas no traen enlace directo.',
    capacidades: ['buscar', 'leer'],
  },
  senado: {
    clave: 'senado_proyectos',
    nombre: 'Senado de la República (proyectos)',
    dominio: 'norma',
    portal: 'https://leyes.senado.gov.co/',
    cobertura: 'Proyectos de ley y de acto legislativo desde la legislatura 1990-1991: búsqueda por palabras o por número con anio, ficha, estado publicado y texto radicado cuando lo publica. Solo con proyectos:true.',
    limitaciones: 'Un proyecto no es norma vigente. No admite «/» en la búsqueda (su cortafuegos la bloquea) y sin palabras ni anio entrega solo los 100 más recientes. Muchas fichas no traen el texto radicado y algunos PDF son escaneos.',
    capacidades: ['buscar', 'leer'],
  },
  sucop: {
    clave: 'sucop',
    nombre: 'SUCOP — consulta pública de decretos y resoluciones (DNP)',
    dominio: 'norma',
    portal: 'https://www.sucop.gov.co/formulacion_/',
    cobertura: 'Proyectos de decreto y de resolución en consulta abierta, o por año de cierre de la consulta, con su borrador y memoria justificativa. Solo con proyectos:true.',
    limitaciones: 'Un proyecto no es norma vigente y SUCOP no dice si llegó a expedirse. Los comentarios de ciudadanos no se leen ni se listan. No toda entidad publica aquí; las agendas y circulares quedan fuera.',
    capacidades: ['buscar', 'leer'],
  },
}

type FuenteDeProyectos = {
  readonly origen: Origen
  readonly formaDeId: RegExp
  readonly buscar: (filtro: FiltroDeProyectos) => Promise<Hallados>
  readonly leer: (id: string) => Promise<Proyecto>
}

export const PROYECTOS: Readonly<Record<FuenteDeProyecto, FuenteDeProyectos>> = {
  camara: { origen: ORIGEN_CAMARA, formaDeId: /^[\p{L}\p{N}%_-]+$/u, buscar: porPalabrasSueltas(buscarEnCamara), leer: leerDeCamara },
  senado: { origen: ORIGEN_SENADO, formaDeId: /^(?:pdly|pal)-\d+$/, buscar: porPalabrasSueltas(buscarEnSenado), leer: leerDeSenado },
  sucop: { origen: ORIGEN_SUCOP, formaDeId: /^\d+$/, buscar: buscarEnSucop, leer: leerDeSucop },
}
