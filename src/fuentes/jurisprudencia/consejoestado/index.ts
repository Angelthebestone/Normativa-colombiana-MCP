/**
 * Consejo de Estado — SAMAI, buscador de providencias tituladas (ASP.NET WebForms, sin API). Se usa su «Copiar Link
 * Permanente de Búsqueda»: un GET con la consulta y la página en JSON, sin `__VIEWSTATE`, que medido devuelve lo
 * mismo que el postback. Pagina en bloques de ~10, así que se pide por página. El canario cuenta radicados y lee
 * el rótulo de paginación, nunca el código HTTP: su página de error da 200.
 */
export { BUSCADOR, enlaceBusqueda, enlaceProvidencia } from './enlaces.ts'
export { contienenTodas, type Providencia, type Titulacion } from './providencia.ts'
export { buscar, porRadicado } from './busqueda.ts'
export { obtenerTexto, type TextoProvidencia } from './texto.ts'
