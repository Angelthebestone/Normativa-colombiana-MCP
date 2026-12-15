// Viaja en initialize para guiar la elección de herramienta; debe ser corta porque ocupa contexto siempre.
export const INSTRUCCIONES = `Fuentes oficiales de normativa y jurisprudencia de Colombia (ver catalogo://fuentes).

Herramientas:
- norma: lee o lista leyes, decretos, códigos (por nombre en tipo), resoluciones y conceptos de reguladores. Con tipo+numero+anio o ref lee; con palabras, tema o sin numero solo lista; buscar busca dentro de una norma identificada; normas (hasta 10) lee en lote y comparar=true contrasta dos artículos. Guía: guia://norma.
- jurisprudencia: lista o lee providencias de Corte Constitucional, Corte Suprema (sala obligatoria), Consejo de Estado y SIC (corte obligatoria). seccion="citada_por" (solo Constitucional) lista citantes; providencias (hasta 10) lee en lote. Guía: guia://jurisprudencia.
- buscar_diario_oficial: lista ediciones del Diario Oficial por número, fechas o tipo+numero de norma; no trae articulado ni PDF estable. Guía: guia://buscar_diario_oficial.

Reglas:
- Cita siempre enlace oficial y fecha de consulta.
- NUNCA afirmes vigencia por tu cuenta: traslada literal las marcas del texto y el estado publicado (SUIN o compilación); si no consta, dilo.
- Un vacío no prueba inexistencia: nombra fuentes consultadas y fallidas.
- Un escaneo o documento sin texto remite al enlace; nunca inventes números ni sentencias.
- Esto no es asesoría jurídica.`
