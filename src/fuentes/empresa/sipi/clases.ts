/** Lo que distingue en SIPI a marcas, patentes y diseños; el resto del recorrido es el mismo. */
export type Clase = {
  readonly clave: 'sipi_marcas' | 'sipi_patentes' | 'sipi_disenos'
  readonly nombre: string
  readonly plural: string
  readonly menu: string
  readonly control: string
  readonly campoTexto: string
  // La columna de fecha por la que se ordena para que lo más reciente salga primero.
  readonly orden: string
  readonly rotuloOrden: string
}

export const CLASES: ReadonlyArray<Clase> = [
  { clave: 'sipi_marcas', nombre: 'SIC — marcas y signos distintivos (SIPI)', plural: 'signos distintivos', menu: 'lnkTMSearch', control: 'ctrlTMSearch', campoTexto: 'txtDeno', orden: 'DTRENEWAL', rotuloOrden: 'por vigencia, de la más lejana a la más antigua' },
  { clave: 'sipi_patentes', nombre: 'SIC — patentes (SIPI)', plural: 'patentes y trazados', menu: 'lnkPTSearch', control: 'ctrlPTSearch', campoTexto: 'txtTitle', orden: 'PatentDate', rotuloOrden: 'de la presentada más recientemente a la más antigua' },
  { clave: 'sipi_disenos', nombre: 'SIC — diseños industriales (SIPI)', plural: 'diseños industriales', menu: 'lnkDSSearch', control: 'ctrlDSSearch', campoTexto: 'txtTitle', orden: 'DesignDate', rotuloOrden: 'del presentado más recientemente al más antiguo' },
]
