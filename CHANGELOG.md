# Registro de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).
Este proyecto sigue [versionado semántico](https://semver.org/lang/es/).

## [2.3.1] — 2026-12-30

### Corregido

- **Artículos que quedaban pegados al anterior.** Si falta un número y su encabezado está entre sus dos vecinos (o tras el último de su serie), se separa ahí. Pasaba tras un párrafo que termina en «:» (Ley 1753 de 2015, art. 49), a mitad de un renglón (Código de Comercio, art. 639; Ley 1437 de 2011, art. 282) y con encabezados mal escritos en el portal («ARTCULO 14», «.ARTÍCULO 60», «ARTÍCULO ULO 2.8.10.3»). Medido el 2026-12-30.
- **El aviso de «no encontré el artículo N»** reconoce encabezados como «ARTÍCULO 2o» y, si el número no está en el texto, dice entre qué artículos falta.
- **SIRNA** falla a ratos y responde «Se ha presentado un error» (medido el 2026-12-30): `persona` dice que es un fallo del portal y que se reintente, en vez de «el portal cambió su estructura».
- **El aviso de portal que no se pudo interpretar** pide reintentar en una hora antes de actualizar. MinAmbiente sirvió durante un rato su página de decretos sin documentos y luego se recuperó (medido el 2026-12-30).

## [2.3.0] — 2026-12-30

### Añadido

- **Aerocivil.** El PDF del portal sigue bloqueado y `robots.txt` prohíbe `lServicio=Tools2` (medido el 2026-12-30): esa ruta no se pide. Si el mismo acto está en la compilación jurídica de la Cancillería, `norma` lee ese HTML. Así se lee la Resolución 713 de 2020.
- **`banrep_publicaciones` en `datos`.** Libros, informes y documentos de trabajo de la colección «Publicaciones - Banco de la República» (`p17054coll18`) en `babel.banrepcultural.org`. Medido el 2026-12-30: `/digital/api/` responde 200, el `robots.txt` solo veta las búsquedas HTML y `/oai/`, y la colección tenía 1.217 ítems. Un PDF suelto entrega ficha y el inicio del texto; un libro compuesto se lee por capítulos. Clave de `FUENTES`: `banrep_publicaciones`.
- **Proyectos en `norma`** con `proyectos:true`: proyectos de ley y de acto legislativo en la Cámara y el Senado, y de decreto y resolución en la consulta pública de SUCOP, con búsqueda, ficha y texto del documento principal. Toda respuesta los rotula como proyectos, no como normas, y traslada el estado con su fuente; sin `proyectos` nada cambia. De SUCOP solo se leen el borrador y la memoria justificativa. Claves de `FUENTES`: `camara_proyectos`, `senado_proyectos` y `sucop`.
- **Herramienta `descargar`.** Guarda hasta 10 documentos de cualquier fuente en una carpeta y devuelve de cada uno la ruta, los bytes, el formato y el origen, nunca el texto. Guarda el fichero original cuando la fuente lo publica (Gestor, reguladores, Consejo de Estado, Gaceta del Congreso, Gaceta de la SIC, Diario Oficial) y, si no, un `.md` con el texto completo o la ficha de la herramienta. No sobrescribe: reutiliza el fichero igual y numera el distinto. Las fuentes que ocultan cédulas (SIC, JEP, Supersociedades, CCB, actos de la SIC, avisos de la ANM) dejan el texto censurado y no el original. `DOMINIOS=-descargar` la quita; la variable nueva `CARPETA_DESCARGAS` (campo **Carpeta de descargas** en el `.mcpb`) fija la carpeta por defecto.
- **El PDF de una edición del Diario Oficial** se baja dentro de la sesión del portal (medido el 2026-12-29: la 53.160, 4,3 MB).
- **Herramienta `comercio_exterior`.** Arancel, impuestos, requisitos y sanciones de un código para exportar a EE. UU., la UE, China, México o Brasil, o importar a Colombia (arancel de la DIAN, el mismo de `datos`). Cada bloque declara si está cubierto, en parte o no; las tasas salen por separado y sin sumar; un código inexistente no sale como tasa cero. `DOMINIOS=-comercio` la quita; las fuentes son `hts`, `a2m`, `mof_china`, `snice` y `siscomex`.
  - UE: Access2Markets, con el código validado contra su nomenclatura, y el art. 42 del Código Aduanero desde Cellar.
  - EE. UU.: HTS por revisión con el recargo 9903.05.32 aparte, MPF, HMF, alertas de la FDA y 19 USC 1592.
  - Brasil: NCM, anexos Gecex, TIPI, ACE 72, órganos anuentes y Livro VI del Regulamento Aduaneiro.
  - México: Base única de SNICE y preferencia de la Alianza del Pacífico (LIGIE 2012).
  - China: tabla del arancel 2027 generada del PDF del MOF (`scripts/tabla-china.ts`) y reglamento de sanciones en chino.
  - Importar: gravamen e IVA de la DIAN y enlace a la Ley 2586 de 2026.
  - Fuentes descartadas, con su respuesta medida el 2026-12-29: `hts.usitc.gov/reststop` (sin respuesta o 403), TARIC `dds2` y `flk.npc.gov.cn` (vetados por robots.txt), EUR-Lex HTML (202 con reto antibot), CROSS (403 de Cloudflare), TTCE (hCaptcha), CIFER (respuesta cifrada).

Medidas del 2026-12-29 que fuerzan cómo se compara: el Gestor genera su PDF en cada petición, con un tabulador antes de `%PDF` y la hora de creación dentro de la página; los ficheros del Consejo de Estado salen de `sacsjsamai1.blob.core.windows.net` con un permiso que caduca, así que como origen se cita la ficha del proceso.

### Corregido

- **Cancillería.** El normograma se lee en `cancilleria.gov.co` (sin `www`). Medido el 2026-12-30: `www` responde 403 con «Just a moment»; el host sin `www` entrega el HTML y las notas. Una `ref` con `www` se reescribe al leer.
- **Mintransporte, catálogo 2016–2024.** El PDF del portal sigue redirigiendo a reCAPTCHA (medido el 2026-12-30) y no se rodea. Si el mismo acto está en la compilación jurídica de la Cancillería, o hasta 2018 en el repositorio DSpace del Ministerio, `norma` lee ese texto o PDF. Así se lee la Resolución 20223040045295 de 2022. También se halla por su número corto (45295), y del repositorio solo se listan los documentos que titulan con tipo y número, no los proyectos.
- **SECOP II, documentos del expediente.** La lista de documentos se toma de los seis conjuntos oficiales «SECOP II - Archivos Descarga Historico» de datos.gov.co (medidos el 2026-12-30) y solo se cae a la ficha pública de community.secop.gov.co si el contrato no está allí. La ficha pública puede responder 403 por Azure WAF y ya no se pide con cabeceras de navegador; la descarga directa de cada archivo en community.secop.gov.co sigue dando 403 a un cliente identificado y se entrega la ruta para abrirla en el navegador. La lista histórica avisa que puede incluir documentos que ya no figuran en la ficha vigente.
- **Cuadros comparativos de proyectos y gacetas.** El PDF escribe las columnas una tras otra y el texto propuesto se confundía con el original (Gaceta 1343 de 2026, medido el 2026-12-30): cada trozo dice su columna.
- **Letras que faltaban en las gacetas.** Acrobat calla algunas letras de las páginas pegadas como imagen; se deducen si las demás fuentes del PDF coinciden (0 errores en 25.183 letras tapadas a propósito) y la respuesta lo avisa. Lo que no coincide sigue como texto sin leer.
- **Proyectos escaneados.** Se entregan sus páginas como imágenes, igual que las normas; antes solo el enlace.
- **Proyectos por palabras.** Cámara y Senado solo casan la frase literal («modifica ley» no hallaba «modifica la ley»): si no aparece, se busca por palabras sueltas y se dice.
- **Reformas que el Gestor no trae.** Al pedir artículos de una ley por número, se contrastan con el Senado y se nombra la reforma que falta (Ley 294 de 1996, art. 5: Ley 2197 de 2022).
- **«No encontré el artículo N» dice si el número está en el texto.** Cuando su encabezado aparece dentro de otro bloque o antes del articulado, `norma` dice dónde y cómo leerlo (concepto `gestor:68289`, art. 2.2.11.1.3, medido el 2026-12-30); si no aparece, también lo dice.
- **PDF cuya cabecera zlib declara una ventana menor que la usada.** Fallaban con «FlateDecode no descifra el flujo» aunque estaban enteros (radicado 300/26 del Senado: 26 de 31 páginas, medido el 2026-12-29).
- **`datos` con `fuente="arancel"`:** un código que la DIAN no tiene se informaba como portal roto en vez de vacío.
- **Leyes del Senado por palabras.** El portal pasó a publicar las leyes en una página por año y la búsqueda sin año devolvía vacío («teletrabajo» no hallaba la Ley 1221 de 2008). Ahora usa el año pedido y, sin él, avisa de que no miró las leyes.
- **Conceptos y normas de Colombia Compra (ANCP).** Su API responde 401 sin token (medido el 2026-12-29): se lee su buscador público, sin tomar el nombre de quien pidió cada concepto.
- **Escaneos con datos personales.** Un aviso de la ANM o un acto de la SIC sin texto se entregaba por páginas, sin ocultar las cédulas: ahora no se envían las páginas y se remite al enlace.
- **Corte Constitucional:** una caída de su buscador ya no impide leer sentencias. Tres respuestas 500 del buscador (su Elasticsearch, «No alive nodes», medido el 2026-12-29) cortaban 60 s todo el portal, que seguía sirviendo los textos.
- **TerriData:** los municipios homónimos salen siempre en el mismo orden.
- **Normas del Gestor y del Senado:**
  - Las listas numeradas de las páginas conservan sus ordinales (Código Sustantivo del Trabajo, arts. 62, 64 y 239).
  - Una línea que es solo un número ya no se borra: vuelven números de artículo, de párrafo y cifras de tablas. En sentencias largas cambian los índices de `desde`.
  - El subrayado y la cursiva salen como `__…__` y `^^…^^` cuando una nota habla de ellos: en la Ley 153 de 1887, art. 12, son lo inexequible y lo exequible.
  - Se leen los artículos rotulados «Articulo. 8º.», «Art. 41.» y los transitorios con letra de la Constitución de 1886; los rótulos de título y capítulo encabezan su artículo.
  - Una ley leída del Gestor avisa de que puede no incorporar reformas (la Ley 100 de 1993 sale sin la 797 de 2003) y enlaza la Secretaría del Senado.
  - `descargar` de un código del Senado ya no repite la cabecera y el pie de cada página.
  - Se reconoce el artículo que abre con comilla (Ley 9 de 1989), la errata «ARTÍTCULO» y los números con letra («2.2.1.3A.1.2», «134 A»). Lo citado tras «quedará así» queda dentro del artículo que reforma.
  - Una tabla sale con una fila por renglón y ` | ` entre celdas. En sentencias largas cambian los índices de `desde`.
  - La redacción anterior que el Gestor delimita ya no se mezcla con la vigente: se pide con `notas="completas"`.
  - `institucion="senado"` lee de allí o dice por qué no, y su `ref` recorre todas las partes. El aviso de reformas cubre también los decretos ley y los decretos únicos.
  - Un número que no casa exactamente ya no devuelve otro artículo: el 6 del Código Civil daba el 637, «12 1» del Estatuto Tributario el 121 y «5 transitorio» de la Constitución el 5.
  - Se pueden pedir los artículos con letra, con guion o sin punto («179 A», «243-A», «555-3», «61O»), los transitorios sin número (`articulos=["transitorio"]`) y todos los de los códigos del Senado; la Constitución se lee entera allí.
  - El preámbulo corto (facultades, «DECRETA») se muestra y el epígrafe largo ya no se corta.
  - El Gestor halla normas cuyo número guarda con ceros (circular 17 de 2020). Un numeral que le falta se añade desde el Senado, marcado, sin sustituir el artículo.
  - Una resolución que numera «ARTÍCULO PRIMERO» tras «RESUELVE» ya no toma como propios los artículos que cita.
  - «Código procesal del trabajo» lleva a la Ley 2452 de 2025, que deroga el Decreto 2158 de 1948; daba el de 1948 sin decirlo. Otros 17 códigos se leen por su nombre, entre ellos el del Menor.
- **Jurisprudencia:**
  - Todo `id` que lista el Consejo de Estado se puede leer: SAMAI da más documentos con el radicado en dígitos que con guiones.
  - Un laudo de la CCB lee el texto más completo, no el extracto vacío, y avisa si viene cortado.
  - Las notas `[1]Cfr.` ya no se cuelan en la decisión; se reconocen «FUNDAMENTOS JURÍDICOS», «1. ANTECEDENTES» y el cierre «NO CASA» de la Sala Laboral; se quitan los membretes repetidos de los PDF.
  - Un voto del Consejo de Estado publicado aparte se rotula como voto, no como la providencia; una búsqueda que cabe en una página ya no se toma por portal cambiado.
  - Se reconocen más rótulos de consideraciones, votos y cierre de casación, y los folios del PDF ya no se pegan al texto.
  - Una edición antigua del Diario Oficial sin PDF se informa así.
  - Un laudo de la CCB cuyo texto viene cortado se lee del PDF oficial; las providencias `.docx` del Consejo de Estado y los PDF de la JEP con fuentes comprimidas ya se leen.
  - Se reconocen «FUNDAMENTOS JURÍDICOS DE LA DECISIÓN», «SE CONSIDERA» y «RESOLUCION», y las órdenes finales de un auto sin «RESUELVE».
- **Fuentes sectoriales:**
  - Un Word servido sin extensión (Superfinanciera) ya no se da por vacío, y `descargar` guarda el original; se lee un PDF precedido de otra cabecera (ANM).
  - La SIC excluye las circulares abiertas a comentarios; la Unidad para las Víctimas, las tutelas, que nombran a quien las puso.
  - Los normogramas atribuyen cada norma a su emisor y no al compilador; la ANT no llama «Resolución» a un memorando.
  - Números, años y epígrafes mejor leídos en Colombia Compra, MinAgricultura, MinSalud, Minciencias, DNDA, ICBF, CNDJ y Aerocivil.
  - Con `anio`, la DIAN, la ANT, la ANM, la Unidad para las Víctimas, Supertransporte, la UPME y la ANCP filtran antes de recortar a `limite`; MinSalud, la JEP y la Procuraduría recorren el año. Si solo se revisó una parte, se dice.
  - Una ficha de la SIC sin PDF dice a dónde lo enlaza en vez de entregar el menú del portal como texto.
  - Una norma de MinTrabajo alojada en SUIN dice con qué `ref` se lee; el catálogo antiguo de MinTransporte, que exige reCAPTCHA, lo dice en vez de entregar la página del listado.
  - Se leen el número y la fecha que un PDF lleva como anotación (Supertransporte), y se quitan el índice de Colombia Compra y el pie de la Unidad para las Víctimas.
- **`contratacion`:** una fila de SECOP I con entidad «NO DEFINIDO» ya no tumba la página; se marcan las fechas de firma futuras que publica el portal.
- **`contratacion`:** la `ref` de SECOP I abre la fila elegida cuando un número de proceso reúne varios contratos; una `ref` anterior sigue valiendo y avisa de que muestra la primera. Si la fila cambió y ya no se reconoce, lo dice y pide buscarla de nuevo, sin mostrar otra.
- **`descargar`:** un PDF que solo cambia en una imagen o un dibujo se guarda como nuevo.
- **`datos`:** el arancel dice la norma que fija cada tasa; TerriData, el departamento del municipio y los años sin fila.
- **`empresa`:** un NIT de sociedad con ceros delante se interpreta y se dice; nunca se toca un número que pueda ser una cédula.
- **`persona`:** la fecha que PEP mostraba como corte del conjunto es la de la fila.
- **Mensajes:** un error 5xx nombra el host; un código no reconocido dice cuáles se leen por nombre; cada aviso de notas nombra su artículo.

### Descartado, con la petición que lo probó (2026-12-30)

- **Hacienda (`www.minhacienda.gov.co/normativa/normograma`):** tras la primera visita redirige a `validate.perfdrive.com` con Radware Bot Manager; sigue sin leerse y su reemplazo sectorial es `fogafin`.
- **Repositorio del Banco de la República (`repositorio.banrep.gov.co`):** la primera visita puede devolver DSpace; la siguiente y `/server/api` redirigen a `validate.perfdrive.com` con Radware (medido el 2026-12-30). `publicaciones.banrep.gov.co` y `revistas.banrep.gov.co` no resuelven. La vía abierta es `banrep_publicaciones`.
- **CPNAA:** la consulta por matrícula sigue exigiendo reCAPTCHA. El conjunto «Registro profesional COPNIA» de datos.gov.co es de ingeniería y no trae matrícula ni nombre; no cubre arquitectura.
- **Baranda Virtual de Supersociedades:** el front pide token Turnstile (`X-Turnstile-Token`) y la consulta sin token responde 400; lo cubierto de insolvencia es lo que copia SIIS.
- **Aerocivil, PDF del portal:** su robots.txt prohíbe `/buscar/`, `/*/buscar/` y `*lServicio=Tools2*`; las descargas siguen redirigiendo a validación con 403. La lectura usa la compilación de la Cancillería cuando el acto está allí.
- **SECOP II, descarga directa:** `community.secop.gov.co/Public/Archive/RetrieveFile/...` responde 403 Azure WAF a un cliente identificado; la lista ya sale de los conjuntos de datos.gov.co y las rutas se entregan para abrirlas en el navegador.
- **EUR-Lex HTML, CROSS y TARIC `dds2`:** siguen como se midió el 2026-12-29 (202 con reto antibot, 403 de Cloudflare y ruta vetada por robots.txt); las vías operativas son Cellar y Access2Markets.

## [2.2.0] — 2026-12-26

Reúne los cambios OpenSpec `dominio-empresa-2-2`, `dominio-persona-2-3`, `dominio-datos-2-4` y `ampliacion-fuentes` en una sola versión. Los descartes, con su petición, están en los ficheros `sondeo-*.md` de cada cambio.

### Añadido

- **Herramienta `empresa`.** Busca por nombre y lee la ficha por NIT o `ref`, con una sección por fuente: registro mercantil de Confecámaras (`confecamaras`, conjunto `c82u-588k` de datos.gov.co) y SIIS de Supersociedades (`siis`). Si difieren en razón social, estado o domicilio, lo dice sin elegir. Avisa de un dígito de verificación que no cuadra y de un NIT compartido por varias razones sociales. No incluye personas naturales.
- **Herramienta `persona`.** Busca por `nombre` o `registro` profesional en SIRNA, COPNIA, CONALPE, sanciones de la JCC, PEP, SIGEP y CvLAC. Nunca pide, muestra ni guarda la cédula, el correo o el teléfono, y una prueba en vivo lo vigila en cada salida. El nombre casa por palabras enteras. Las sanciones de la JCC incluyen las sociedades de contadores. La sanción de un contador sale sin el relato de la conducta y con el aviso de que puede estar cumplida.
- **Herramienta `datos`.** Lista conjuntos de datos.gov.co, estudios del DANE y capas del IDEAM, la UPRA, el IGAC y la UPME (`upme_geo`) y métricas del mercado eléctrico de XM (`xm`), y lee sus filas por fecha y territorio. También unos 1.700 indicadores del DNP (`terridata`), por país, departamento o municipio, y los trámites del SUIT (`suit`), con pasos, costos y fundamento legal. Las cifras salen como las publica el proveedor; las columnas con datos personales se omiten y la respuesta dice cuáles, y un NIT que puede ser la cédula de un comerciante se tapa.
- **SECOP I en `contratacion`** con `fuente="secop_i"`: 14,6 millones de contratos y procesos del conjunto `rpmr-utcd` de datos.gov.co, al día. Sin `fuente` se consulta SECOP II, como antes. `FUENTES=-secop` sigue quitando toda la contratación y `-secop_i`, solo SECOP I.
- **`seccion="anexos"` en la Corte Constitucional.** Los anexos ya no caen dentro de `decision`: la del Auto 004 de 2009 pasa de 536.723 a 6.780 caracteres. Comprobado en 20 providencias de 1992 a 2024: ningún salvamento ni aclaración cayó en `anexos`.
- **Una guía por herramienta nueva** (`guia://empresa`, `guia://persona`, `guia://datos`) y sus fuentes en `catalogo://fuentes`. `DOMINIOS` y `FUENTES` las apagan como a las demás.

- **`contratacion`:** filtros por valor, modalidad, tipo, estado y departamento; multas (`fuente="multas"`), proponentes (`"proponentes"`, `"proponentes_i"`) y planes anuales (`"paa"`, `"paa_i"`). `detallado:true` suma adiciones, modificaciones, suspensiones y proponentes, y ya funciona en SECOP I.
- **`datos`:** series del Banco de la República (`banrep`), programas del SNIES (`snies`), arancel de la DIAN por código (`arancel`), capas de TransMilenio (`transmilenio`) y del Catastro de Bogotá (`catastro_bogota`), datos abiertos de Bogotá (`ckan_bogota`), sensores del SIATA (`siata`) y ranking de municipios y departamentos en TerriData (`territorio="ranking"`). `palabras` junto con `ref` filtra las filas en datos.gov.co y en Bogotá.
- **`jurisprudencia`:** relatoría de la JEP (`corte="jep"`), laudos de la Cámara de Comercio de Bogotá (`"ccb"`) y relatoría de Supersociedades (`"supersociedades"`).
- **`empresa`:** la ficha trae los estados financieros de cada año desde 2015 (o las 10.000 empresas más grandes, si la sociedad no reporta) y los procesos de insolvencia que publica SIIS. Con `fuente`: marcas, patentes y diseños por titular o denominación (`sipi_marcas`, `sipi_patentes`, `sipi_disenos`), sin mostrar titulares que puedan ser personas naturales, e importaciones y exportaciones de la DIAN por `anio` (`dian_comercio`).
- **`norma`:** SIDN de la Rama Judicial (`institucion="sidn"`), Gacetas del Congreso (`"gaceta_congreso"`) y avisos de la ANM (`"anm_avisos"`).

### Rendimiento

Medido el 2026-12-25 contra los portales. El ritmo sigue en una petición por segundo y dominio, así que una primera consulta tarda lo que tarde el portal.

- **Repetir una consulta de `empresa`, `persona` o `datos` responde en 2-5 ms** durante diez minutos. SIGEP, COPNIA, CONALPE, SIRNA y la ficha de CvLAC tardaban de 0,3 a 2 s cada vez. Solo se recuerda lo ya filtrado, en memoria.
- **`contratacion` con `detallado:true` baja de 1,8 a 1,5 s:** pide a la vez la API OCDS y la ficha de documentos.

- **La búsqueda general de `datos` pide a TerriData y al Banco de la República solo lo que va a mostrar.** Cada resultado de esas dos cuesta una petición y se pedían cinco para enseñar uno. Con los índices ya leídos baja de 4-10 s a 1,5-2,4 s (medido el 2026-12-26 con cuatro búsquedas); la primera sigue en unos 5 s, que es lo que tardan los índices a una petición por segundo.
- **Los portales ArcGIS se listan en una petición** (`?f=sitemap`) y no en tres a seis: UPRA, IGAC y UPME bajan de 5 a 1,5-3 s. El listado es el mismo, comparado carpeta a carpeta.
- **Un lote lee a la vez lo que está en portales distintos,** y lo que espera detrás de una fuente caída ya no repite su plazo.
- **La búsqueda general de `datos` agrupa las fuentes por estado:** ninguna se calla y la cabecera ocupa una fracción.

### Corregido

Las tres últimas son anteriores; el resto sale de una auditoría de ocho partes con llamadas reales (2026-12-26).

- **PDF con el texto dentro de un formulario (`Form XObject`).** Nunca se leía: el documento parecía un escaneo vacío. Afectaba también a la 2.1.2.
- **Cédulas.** `contratacion` y `empresa` ya no muestran ni buscan como NIT un número que puede ser una cédula; un NIT con su dígito de verificación pegado se reconoce.
- **Corte Constitucional:** las consideraciones que cita un voto particular ya no salen como de la mayoría, y las citantes de un auto se encuentran.
- **Corte Suprema y Consejo de Estado:** la frase entre comillas se exige de verdad y la página 2 no repite ni salta resultados.
- **`norma`:** artículos transitorios, Constitución de 1886, decretos ley y legislativos, y conceptos de la DIAN sin articulado.
- **Reguladores:** la Gaceta de la SIC daba 10 de las 35 ediciones de 2025; Supersalud ignoraba el año; la SIC perdía resultados con `limite` bajo; totales y tipos corregidos en otros quince.
- **`datos`:** SNIES respondía vacío con tildes; 31 estudios del DANE no se podían abrir; `5001` y `05001` son el mismo municipio en todas las fuentes; el ranking municipal de TerriData distingue los departamentos que el DNP mezcla; SIATA y Bogotá rechazan un código DANE en vez de dar cero filas.
- **`contratacion`:** los documentos de un proceso se recorren con `pagina`.
- **Las resoluciones CREG con ceros en el número** (`101-072`) se rotulan igual al leerlas por `ref` y al compararlas.
- **ANT, Supertransporte y MinTransporte** decían en el catálogo que no se lee el texto de sus documentos; con la `ref` sí se lee.
- **Corte Constitucional:** cuando la búsqueda usa un sinónimo, la marca «no menciona el término» compara con el sinónimo buscado.

### Descartado, con la petición que lo probó (2026-12-24)

- **RUES en línea:** no entrega su aplicación a un cliente que no sea navegador. Lo sustituye el conjunto de Confecámaras.
- **SIMEV (Superfinanciera):** responde 401 sin la clave incrustada en su página, que no se usa.
- **CPAE:** solo consulta por cédula. **CPNAA:** la búsqueda por matrícula exige reCAPTCHA.
- **Sanciones de contadores anteriores a 2021:** el aplicativo público de la JCC (`sgr.jcc.gov.co:8181`, `f?p=119:1` y `119:2`) entrega 91 contadores y las sociedades, desde 2021. No encontré las antiguas en ninguna tabla ni fichero de su sitio que se consulte sin cédula.
- **Buscador de trámites de gov.co:** `buscador-v1.www.gov.co` responde 403. El SUIT se busca en el inventario `k7xp-z2d2`, que llega hasta 2023.

## [2.1.2] — 2026-12-22

### Añadido

- **Cada fuente se apaga por separado y las cuatro herramientas también.** 21 portales (MinTrabajo, MinEducación, la SIC…) solo se apagaban juntos con `-sectorial`; ahora las 57 fuentes tienen su clave en `FUENTES`, incluido el Gestor Normativo (`-gestor`). `DOMINIOS=-norma` quita `norma`. Las configuraciones que ya funcionaban dan lo mismo. En Claude Desktop, el campo **Dominios** se llama ahora **Herramientas**.
- **Actualización automática del `.mcpb`, que se puede apagar.** Al abrirse descarga de npm la versión nueva, comprueba la huella SHA-512 que publica el registro y la usa en el siguiente inicio; si no arranca, vuelve a la instalada y no la reintenta. Campo **Actualización automática** en Claude Desktop o variable `ACTUALIZACION_AUTOMATICA` (solo `true` la enciende, así que `npx` y los checkouts locales no cambian). Las versiones se guardan en la carpeta de caché. La 2.1.1 y anteriores no la tienen: hay que instalar esta a mano una vez.

### Rendimiento

La salida no cambia: se comparó contra `main` en las llamadas grabadas, los PDF y SUIN simulado.

- **Leer el Decreto 1625 gasta menos memoria.** Contra la DIAN en vivo, el pico de Node baja de 224-228 MB a unos 150 (146-157 en casi todas las lecturas, una de 176; depende de lo rápido que llegue la descarga) y a los 8 s quedan 111-120 MB (Node 25, 2026-12-21 y 22). Con respuestas grabadas, sin red de por medio, son 135 y 99 MB. Tiene un precio en esa lectura: la CPU de todo el proceso sube de 1,47 a 2,11 s y el reloj unos 0,1 s, porque V8 ahorra memoria mientras procesa páginas de más de 5 M de caracteres y recoge un segundo después.
- **El árbol de una página se arma antes.** El del Decreto 1625, en 67 ms en vez de 81, con la misma memoria.
- **Menos peticiones con la caché de disco apagada.** La caché en memoria admite 6 M de caracteres en vez de 4 M: 393 → 379 en las llamadas grabadas. Con la caché de disco, que es lo normal, no cambia.

### Corregido

- **Una clave mal escrita en `FUENTES` o `DOMINIOS` ya no impide arrancar.** Se ignora y se avisa con las parecidas.
- **Una fuente apagada no se consulta nunca.** `tema` consultaba el Gestor y Eureka (ANLA), y los artículos incompletos se tomaban del Senado, sin mirar `FUENTES`.
- **Los ejemplos del `.mcpb` nombran `norma`** y no `buscar_normas` ni `leer_norma`, que ya no existen.

Hallazgos de Capy en el PR #32, reproducidos el 2026-12-17:
- **`paragrafos` rechaza lo que no entiende.** `"2-3"` devolvía solo el parágrafo 2 y `"xyz"` el «parágrafo unico»; ahora cada selector se valida y el error muestra el formato `"2, 3"`.
- **`paragrafos` no bloquea el servidor.** Un texto con «no.» repetido 24 veces lo dejaba 8 s sin responder; ahora se valida palabra a palabra en menos de 1 ms y se rechazan los textos de más de 120 caracteres.
- **SECOP grita si no lee el id de un documento.** Un enlace de descarga con el id en otro formato desaparecía como duplicado y la ficha decía que no había documentos; ahora lanza `CanarioError`.
- **ANLA filtra el año durante el recorrido.** Con `anio` y un `limite` pequeño, el recorte por `limite` se quedaba con normas de otro año y la respuesta salía vacía (Decreto Ley 262 de 2000).

- **El año lo elige quien consulta.** MinDeporte, la Gaceta de la SIC y los conceptos de la Auditoría buscaban en 2026 si faltaba `anio`; la CREG, la Superfinanciera y la Supertransporte, en el año en curso. Ahora las seis piden `anio` (la Gaceta, `anio` o el número de edición). MinDeporte, la Auditoría, la Superfinanciera y la Supertransporte leen del portal qué años publica y los dicen en el error.
- **Las resoluciones de 2020 de la Supertransporte ya se listan.** Su página es `/2020-2/` y se pedía `/2020/`, que no existe (medido el 2026-12-21).
- **Los conceptos de la Auditoría se leen enteros y de cualquier año (2001-2026).** Solo se leía la carpeta de 2026 y sus 10 primeros documentos; ahora 91 de 91 en 2021 y 79 de 79 en 2025 (medido el 2026-12-21), con el año de su carpeta cuando el nombre del archivo no lo trae.
- **MinDeporte lista los años sin página de circulares.** Con `anio` 2023 y sin `tipo` pedía una página que no existe.

Hallazgos de las pruebas en vivo del 2026-12-21:
- **El Diario Oficial no arrastra filtros.** El portal los guarda en la sesión y el servidor la reutilizaba: tras una búsqueda sin resultados, la siguiente decía que no había diarios. Ahora cada búsqueda abre su sesión. Comprobado contra el portal el 2026-12-21.
- **Las sentencias SU se encuentran.** La Corte publica `SU122-22.htm`, sin guion, y se pedía `SU-122-22.htm`: la respuesta decía que no existía. Antes de decirlo se consulta ahora el buscador de la Corte.
- **Las cédulas de la SIC salen como «[cédula omitida]»**, en la relatoría y en `sic_actos`. Los nombres, los NIT y las tarjetas profesionales se conservan.
- **Lecturas que fallaban:** los listados de la Aerocivil (301), los documentos de la ANM (otro dominio), los PDF sin extensión en la URL, los de texto cuya única capa es el sello de un escaneo (ICA, MinTrabajo, Superfinanciera) y los actos de la SIC que solo son un adjunto.
- **Números y años equivocados** en listados de MinAmbiente, la SIC, Parques Nacionales y Minciencias.
- **SECOP sin expediente OCDS:** con `detallado`, un 404 de la API devuelve la ficha básica con un aviso, no un error.
- **Los PDF largos respetan `limite_caracteres`:** un párrafo de más de 2.000 caracteres se parte.
- **Los artículos de una resolución empiezan en su parte resolutiva**, no en los que cita en los considerandos.
- **`paragrafos: "no."` se rechaza;** se leía como «único».
- **Buscar palabras en una institución consulta también su portal.** Si el Gestor Normativo tenía algún resultado, el portal propio no se miraba y no se decía: MinTrabajo con «teletrabajo» daba 2 normas y ahora 6; MinAmbiente con «licencia ambiental», 1 y ahora 8 (medido el 2026-12-21). Las dos listas se alternan sin repetir normas y, si no caben en `limite`, se avisa.
- **Avisos más exactos:** una nota que solo declara exequible el texto ya no se anuncia como posible inexequibilidad, los salvamentos y aclaraciones de voto se señalan y el estado de la ficha del portal acompaña la lectura.
- **Tildes y entidades:** las páginas de la SNR con trozos en windows-1252 y los títulos con `&hellip;` se leen bien.

- **El servidor arranca en Node 18 y 20.** `package.json` declara `node >=18`, pero la 2.1.1 usaba `URL.parse` (Node 22) al cargar los adaptadores y salía sin contestar `initialize` (medido el 2026-12-21 con Node 18.20.8).

### Cambiado

- **Refactor completo de `src/` sin cambiar la salida (fase 0 de la 2.2, 2026-12-21).** De 24.889 a 13.733 líneas (−45 %) y de 1.075 a 738 KB (−31 %); sin contar comentarios ni líneas en blanco, de 983 a 716 KB (−27 %). De 275 a 163 ficheros. El bundle baja de 1.078 a 672 KB. Los portales sectoriales son tablas declarativas sobre un solo `deListado`, el HTML y el PDF tienen lector propio sin Cheerio y las dos herramientas con lotes comparten `lote.ts`.
- **Rendimiento.** Medido el 2026-12-21 con las respuestas de los portales grabadas, unas 355 llamadas, alternando la 2.1.1 y esta versión cinco veces en el mismo equipo. El tiempo de trabajo del servidor, sin las esperas ni el coste del propio banco, baja de 21,1 a 4,1 s (5,2 veces menos) y su CPU de usuario de 24,9 a 4,9 s (5,1 veces). Con todo incluido, el total baja de 23,7 a 6,1 s (3,9 veces) y la CPU de 26,9 a 6,5 s (4,2 veces). Las mismas llamadas hacen 421 peticiones a los portales en vez de 555. El tiempo de respuesta de cada portal y el ritmo de una petición por segundo no cambian.
- **Buscar palabras en una institución tarda menos.** El Gestor y el portal de la institución se consultan a la vez, sin más peticiones: MinTrabajo con «teletrabajo» pasó de 4,4 a 2,6 s (una medida en vivo, 2026-12-21).
- **El paquete pesa 11 KB menos:** no lleva el conversor de esquemas de `zod/v4`, que no se usaba.
- **Los últimos documentos leídos se recuerdan ya analizados**, así que pedir otro artículo u otro trozo de la misma norma no la vuelve a analizar; los últimos cuatro binarios se guardan 10 minutos (32 MB como mucho).
- **Mensajes de fallo HTTP con la dirección pedida:** «El portal de Aerocivil respondió 301 al pedir https://…». Las imágenes PNG de un escaneo pesan un 6 % más, con los mismos píxeles.
- **Bun 1.5.0 funciona igual que Node:** las mismas 355 llamadas y 15 en vivo dan la misma salida (2026-12-21), con un total de 5,4 s. El paquete sigue publicándose para Node.
- **SUIN no aceptó conexiones el 2026-12-21:** su lector se comparó con el anterior sobre un documento y un índice simulados (13 casos, salida idéntica), no contra el portal.

## [2.1.1] — 2026-12-17

Versión oficial de la 2.1. La 2.1.0 salió el 2026-12-15 solo como pre-release (npm `next`, GitHub pre-release) y nunca pasó a `latest`; lo que se preparó como 2.2 sale aquí como 2.1.1, porque npm no admite volver a publicar 2.1.0. Cambio OpenSpec `dominio-contratacion-2-1`. Canario de SECOP verificado perturbando una columna (2026-12-16: `CanarioError` con la fuente y el campo); escenarios de SECOP, regresiones y actos legislativos añadidos y `test/esperado/` regenerado.

### Añadido

- **Herramienta `contratacion` (dominio `contratacion`).** Busca contratos estatales publicados en SECOP II por `palabras`, `entidad` o `contratista` (nombre o NIT), con `desde`/`hasta` sobre la fecha de firma, `limite` (1-10, defecto 5) y `pagina`, y lee la ficha de un resultado con su `ref`; `detallado:true` amplía la ficha con el expediente original de SECOP II (API OCDS de ANCP-CCE y ficha pública de community.secop.gov.co), y si la lista de documentos no se puede leer lo dice en un aviso, nunca como «no hay documentos». Ejemplo: `contratacion({entidad:"890.201.222-0", palabras:"interventoría"})`. Los argumentos fuera de modo (`ref` con filtros, `limite` en una ficha) se rechazan sin consultar el portal. La respuesta no pasa de 8.000 caracteres, atribuye los datos a SECOP/ANCP-CCE con enlace oficial y fecha, y distingue resultados, vacío, fallo y fuente desactivada; no se presenta como certificado ni como estado procesal o de ejecución.
- **Fuente `secop`.** API Socrata pública de `datos.gov.co`. Sondeado el 2026-12-15: los recursos `jbjy-vk9h` («SECOP II - Contratos Electrónicos») y `432e-zwh4` («SECOP II CONTRATACION ABIERTA») respondieron HTTP 200 JSON sin credenciales; `432e-zwh4` es un subconjunto de `jbjy-vk9h`, que queda como vista canónica y única consultada. Consulta acotada a columnas y host permitidos, canario de esquema (`CanarioError` con la fuente y el campo) y NIT normalizado en la frontera (se buscan la base y la base con dígito de verificación, porque SECOP guarda ambas). Limitaciones conocidas: el valor sale sin columna de moneda, SECOP I y la Tienda Virtual no están, y no se muestran cédulas ni datos personales de representantes. Apagable con `FUENTES=-secop`.
- **Variable `DOMINIOS`** (campo **Dominios** en Claude Desktop) con la sintaxis de `FUENTES`: lista positiva o negada, error al mezclar formas y error con las claves válidas (`jurisprudencia`, `diario`, `contratacion`; `norma` no se apaga). Una herramienta cuyo dominio está apagado, o cuyas fuentes están todas apagadas, no se registra y las instrucciones lo dicen.
- **Catálogo único de fuentes por dominio.** Cada fuente declara `clave`, `nombre`, `dominio`, `acceso` (solo `publico`), `portal`, `cobertura`, `limitaciones` y `capacidades`; `catalogo://fuentes` se deriva de ahí. `scripts/catalogo.ts` entra en `npm run check` y rechaza claves repetidas, campos vacíos o un acceso distinto de `publico`.
- **Recurso `guia://contratacion`** con modos, filtros, NIT, paginación, ejemplos y límites de SECOP.
- **`notas`, `cabecera` y `exacto`.** En lecturas de `norma` y `jurisprudencia`, `notas` elige `resumen` (defecto), `completas` o `ninguna` y `cabecera:true` restaura la cabecera extensa; en `norma`, `exacto:true` hace que `buscar` busque la frase literal.
- **`paragrafos` en `norma`** (con `articulos`): `"sin"` entrega el artículo sin sus parágrafos, `"solo"` solo sus parágrafos sin el cuerpo y `"2"` o `"1, transitorio 2"` solo esos; la respuesta dice qué omitió y, si un parágrafo no existe, cuáles tiene. Ejemplo: `norma({tipo:"ley", numero:"100", anio:"1993", articulos:["33"], paragrafos:"2"})`. Medido el 2026-12-16: la respuesta del art. 33 de la Ley 100 pasa de 3.244 bytes a 891 con `"sin"`.

### Cambiado

- **Notas de los normogramas resumidas (2026-12-16).** Con `notas` en `resumen` o `ninguna`, cada nota de vigencia de la DIAN, la CREG o la Supersalud queda sin el título citado de la norma que reforma, y la «Legislación Anterior» se cuenta en vez de copiarse. Se corta después de resumir, así que ya no se pierden las marcas más antiguas. El art. 1.6.1.13.2.1 del Decreto 1625/2016 pasa de 13.751 a 3.088 caracteres con sus 10 marcas; antes salían 9, la última partida.
- **`buscar_diario_oficial` acepta `anio`** junto a `tipo` y `numero`: acota a los diarios de ese año y de enero del siguiente. El Decreto 2663 de 1991 da solo el Diario 40183, no los 40 diarios del número.
- **Jurisprudencia:** `desde` y `hasta` admiten un año suelto («2018» es el año entero). `seccion` admite «resuelve», «decisión», «resolutiva» y «considerandos». La Constitucional filtra el tipo sobre el bloque de 100 y dice que su total es de todos los tipos.
- **ANLA recorre todo su listado de leyes** (unas 21 páginas, a una por segundo, hasta reunir `limite`) y exige todas las palabras en cualquier orden. Antes miraba solo la primera página, con la frase literal.
- **Listados sectoriales sin la línea del Gestor omitido:** cuando la institución tiene normograma propio, ya no aparece «Consultadas sin resultado: Gestor» junto a «se omitió este paso».
- **Las marcas del encabezado salen también en la lectura compacta.** Al pedir `articulos`, `buscar` o una `seccion` sin `cabecera`, las líneas del encabezado que el Gestor anota como «Reglamentado por el Decreto 306 de 1992», «(Ley derogada a partir del 29 de marzo de 2022…)» o «(Subrogado por el Art. 1 del decreto 223 de 2026)» se citan tal cual con «Del encabezado:». Antes solo salían con `cabecera:true` (medido el 2026-12-16 en los Decretos 2591/1991 y 1072/2015 y la Ley 734/2002).
- **Presupuesto de la superficie pública.** `tools/list` sube a un techo de 20.000 caracteres y 7 herramientas (antes 14.000), con 600 por descripción y 2.000 en `instructions`. Medido el 2026-12-16 sobre el bundle con `node scripts/contexto.ts`: 4 herramientas, `tools/list` 12.951, descripción más larga 585 e `instructions` 1.521.
- **Salida compacta por defecto en `norma` y `jurisprudencia`.** Párrafos de un salto, saltos duros de la relatoría unidos (salvo numerales y literales), remisiones `(Ver …)` agrupadas en una línea `Ver:` por tipo y año («Leyes 1436, 1438 y 1474 de 2011; Sentencias C-221/92»), sin el bloque duplicado `Este texto menciona:`. El texto va primero y cierra una línea de procedencia; la cabecera extensa queda para `cabecera:true`. Las marcas de modificación del texto se conservan.
- **Avisos una sola vez.** La advertencia de SUIN sale una vez por respuesta y nunca para la Constitución; el alcance de `jurisprudencia` y `citada_por` se reduce a la corte consultada; el cierre de `buscar_diario_oficial` queda en una línea y la explicación extensa vive en `guia://buscar_diario_oficial`.
- **`limite_caracteres` mide solo el texto normativo** (no notas, cabecera ni avisos). Un artículo que por sí solo lo supera se entrega entero con el aviso «El artículo mide N caracteres; supera limite_caracteres=M», y un artículo inexistente sugiere prefijos en vez de listar decenas de rótulos.
- **Conexión de SUIN.** La conexión TCP tiene todo el plazo de la petición en vez de un corte propio de 3 s (medido el 2026-12-15: SUIN tardó 4 s en aceptar la conexión de la ficha, con plazo de 8 s), y un fallo de conexión se reintenta una vez respetando el ritmo antes de abrir la pausa persistida de 300 s. El ritmo no sube y TLS no cambia.

### Corregido

- **Artículo 40 de la Constitución en el Gestor:** el Gestor publica el artículo sin el numeral 1 («Elegir y ser elegido»); la lectura completa ese artículo desde la Secretaría del Senado y el numeral aparece antes de los incisos adicionados.
- **Jerarquía incompatible:** una nota que atribuye la reforma a una norma de rango inferior al de la reformada (Decreto 027 de 2023 sobre los artículos 40 y 107 de la Constitución) lleva un «OJO» y conserva la nota original, sin falso positivo cuando una ley modifica una ley.
- **Secciones de relatorías antiguas:** `seccion="consideraciones"` funciona en la T-719 de 2003 y los antecedentes del Consejo de Estado se separan del encabezado.
- **Tablas, imágenes y fórmulas omitidas:** la lectura avisa con enlace al PDF (artículo 240 del Estatuto Tributario) y marca las secuencias de codificación dañadas.
- **Nivel y citas:** el decreto ley y el decreto legislativo tienen nivel de ley; la Constitución se cita con su denominación canónica; las resoluciones CREG conservan los ceros significativos (`101-072`, no `101-72`); `comparar` ignora las notas del editor.
- **Concordancias y avisos:** «no mencionan» en concordancias, el total de relatoría frente al tope del portal en `citada_por`, fechas de publicación incoherentes marcadas con «OJO» y marcas de OCR dañado.
- **Revisión del 2026-12-16 sobre lo anterior:** la ficha de `contratacion` que no cabe en 8.000 caracteres recorta sus campos con aviso y nunca corta el pie con las advertencias (antes, con muchos campos medianos, se truncaba sin aviso); `cabecera:true` conserva el «OJO» de publicación incoherente; el «Trozo siguiente» repite `notas`, `cabecera` y `limite_caracteres` y escapa las comillas de `buscar`; `comparar` rechaza `notas`, `cabecera`, `exacto` y `limite_caracteres` en vez de ignorarlos, y ya no toma por nota del editor cualquier párrafo entre paréntesis; la lectura del Senado informa `cabecera`, `exacto` y `notas` ignorados, y el completado del Senado solo actúa en el articulado y exige una copia sin huecos; la línea `Ver:` reparte «Arts. 1, 2 y 3, Ley 100 de 1993» y agrupa «ley» con «Ley»; la cita oficial lee «Diario Oficial No. 45.680»; «Decreto Ley 2106» tiene nivel de ley; `articulos=["1:6.1.22.3"]` encuentra el artículo; `buscar` en blanco con `exacto` ya no casa todo; el enlace de SECOP solo acepta `secop.gov.co` y sus subdominios (`falsosecop.gov.co` pasaba); una entidad con sigla («E.S.E. Metrosalud») se busca por la sigla unida, y una fila repetida no hace decir «no hay más páginas».
- **Sondeo de las cuatro herramientas sobre el bundle (2026-12-16, fuentes antiguas y sectoriales):** el Decreto 2591 de 1991 (tutela) segmenta sus 55 artículos (el Gestor parte «ARTICULO» y el número en dos renglones y los artículos 2 a 33 caían dentro del 1); `palabras`, `tema` y `buscar` en blanco se rechazan sin consultar (antes salía un falso «el portal cambió su estructura»); un año de la Corte Constitucional fuera de 1992-hoy se rechaza (2099 leía la C-001 de 1999); `buscar_diario_oficial` devuelve sus errores de argumento como error y exige un número de diario; con una sola `palabras` el Gestor ordena primero lo que la menciona y lo dice; el Consejo de Estado escribe una vez el problema jurídico que SAMAI repite en cada tema; el nivel «decreto» ya no afirma que reglamenta la ley; «No encontré» nombra la norma en palabras y no como JSON; el historial de toda una norma dice qué artículo reforma cada nota y respeta `limite_caracteres` (Decreto 1400 de 1970: de 32.641 a 8.876 caracteres). Hallazgo negativo: la Ley 100 de 1993 y el Diario 41148 no están en la consulta pública de la Imprenta.
- **Pestañas del Gestor y parágrafos (2026-12-16):** los rótulos «Jurisprudencia Vigencia» y «Leyes y Sentencias» ya no entran al texto. El texto de «Norma Anterior» queda dentro de su artículo como «TEXTO ANTERIOR:» en vez de abrir artículos duplicados: la Constitución pasa de 389 a 384 bloques, y el art. 64 tenía dos «Artículo 64». `paragrafos` termina en la primera nota sobre el artículo entero: con `"sin"`, el art. 176 conserva sus notas «(Artículo modificado…)» (antes perdía 3 de 5), y con `"1"`, el art. 64 ya no mezcla el parágrafo 1 del texto anterior. `paragrafos` con `seccion` es un error y en un escaneo se informa como ignorado. Una norma sin artículos (Circular 006 de 2026 de Función Pública) ya no repite su encabezado. Además, el punto suelto que dejaba «(Ver …).», un número de artículo en blanco y un número escrito en letras («Expected number, received nan») dan ahora mensajes propios.
- **Sondeo de 36 instituciones y las cuatro cortes (2026-12-16):**
  - Los autos de la Constitucional pedidos por tipo, número y año se leen de `autos/AAAA/A004-09.htm`. Antes daban un falso «No existe una providencia», y ahora se rotulan «Auto».
  - Una búsqueda de la ANM sin filas es un vacío, no un `CanarioError` de portal cambiado.
  - El HTML se normaliza a NFC: Fogafín escribe «Resolución» con tilde combinante. Sus resoluciones de Junta Directiva y del Director salen con órgano y número, no como «Norma de 2026».
  - MinVivienda da el epígrafe de la fila, no los campos pegados.
  - El Senado da el estado de vigencia una vez por lectura.
  - `numero` acepta el punto de miles («1.083»).
  - Los valores fuera de lista y los campos desconocidos se explican en español.
  - Un listado vacío solo sugiere cambiar lo que se pidió.
- **«TEXTO ANTERIOR» no se recorta (hallazgo negativo, 2026-12-16):** el Gestor no marca dónde acaba. En el art. 176 C.P., el renglón que sigue a «TEXTO ANTERIOR:» puede ser texto viejo o vigente con el mismo formato (`<p>` sin clase). Omitirlo en `notas="resumen"` podría borrar texto vigente, así que se entrega entero.
- **Relevancia de búsqueda:** `palabras` en el Gestor prioriza las normas con todas las palabras significativas y anuncia cuando el portal amplía con OR; la Corte Constitucional consulta 2-3 términos clave en secuencia (una petición por segundo) cuando el portal reduce la consulta a una palabra; `buscar` ignora palabras vacías y compara palabras completas («ser elegido» ya no casa dentro de «elegidos»).
- **Revisión antes de publicar (2026-12-16), con la medida de cada fallo en su commit:**
  - `paragrafos`: una nota entre dos parágrafos ya no corta los siguientes (art. 48 C.P., `paragrafos="2"`, devolvía solo la nota), y los parágrafos del texto anterior no cuentan como vigentes.
  - ANLA filtra el `tipo` mientras recorre el listado (antes «No encontré» con decretos en la segunda página), un número casa entero y el recorrido se corta a los 60 s diciéndolo. La página siguiente de un tema de Eureka conserva `tipo` y `anio`.
  - Un texto libre sin letras ni cifras (`palabras="???"`) se rechaza como argumento en vez de dar un falso «el portal cambió»; en `contratacion`, `entidad`, `contratista`, `palabras` y `ref` en blanco se rechazan en vez de ignorarse.
  - Citas: «Decreto 1.083 de 2015» y «Resolución CREG 101 072 de 2025» se leen enteros, `ruta="Auto 004 de 2009"` lee el auto y «constructor» ya no se toma del prototipo (`idTipo`, `seccion`, la corte del lote).
  - Un lote con una providencia sin `corte` o con `historial_desde` inválido lee el resto y da el error en su elemento.
  - Constitucional: con `tipo`, un bloque sin providencias de ese tipo dice cuántas hay de otros tipos en vez de «No encontré»; con núcleos combinados el total ya no es menor que lo mostrado; `desde`/`hasta` rechazan días que no existen («2024-02-31»).
  - `exacto` sin `buscar` en una lectura se informa como ignorado; las descripciones de los lotes dicen qué parámetros sueltos valen para todos; un tipo desconocido del Diario dice que no se consultó ningún portal.
  - Rendimiento: saber si una página de normograma trae cajas de notas ya no construye el DOM (DUR 1625 de la DIAN: ~400 ms → <1 ms).

## [2.1.0] — 2026-12-15

### Corregido

- **Búsqueda parlamentaria real en `senado`:** sin `tipo`, consulta los cuatro índices (`7835`, `18204`, `1001`, `1183`) en vez de solo los dos primeros; `listarRama` lee la descripción `.arbol_doc` del índice y el filtro por `palabras` casa también con ella. Verificado en vivo: `norma({institucion:"senado", palabras:"teletrabajo"})` devuelve la Ley 1221 de 2008, que antes no aparecía.
- **`sic_gaceta`:** `palabras` filtra en local el epígrafe visible (dominio, número y fecha) en vez de ignorarse; el lector `.xlsx` toma el número de la gaceta del archivo/parámetro `p` (Gaceta 1055, no el año 2025), conserva columnas vacías, decodifica `_xHHHH_`, comprueba estado HTTP y encabezados ZIP, y tanto el lector de Gaceta como el de SIC Actos agrupan líneas en bloques de párrafo para que `limite_caracteres` y `desde` paginen (medido en vivo: Gaceta 1055 devuelve 327 bloques y deja de entregar 150 kB de una vez; SIC Actos devuelve 24 bloques).
- **Filtro por `tipo` en fuentes propias:** `deSectorial` aplica `filtrarPorTipo` sobre los resultados de todos los adaptadores, no solo de los de tabla; MinSalud corrige los valores OData (`Concepto` singular, `Ley`, `Boletines Jurídicos`, proyectos) y filtra también en local. Verificado: `tipo="ley"` ya no devuelve boletines jurídicos y `tipo="concepto"` ya no da vacío.
- **Recorte visible:** `deSectorial` añade el aviso `Coinciden N; se muestran M` cuando un adaptador propio trunca resultados; Auditoría consulta la biblioteca de resoluciones cuando se pide un `tipo` sin palabras (en vez de la carpeta de conceptos); SNR, DNDA y CNE consultan por defecto todas las secciones que declaran (decretos/directivas incluidos).
- **`FUENTES`:** `sectorial` en lista positiva activa también las 22 claves sectoriales nuevas; `alcance()` deja de listar esas 22 claves una por una en cada respuesta de jurisprudencia; leer una `ref` de una fuente apagada ya no consulta el portal y responde con el aviso de desactivación.
- **Constitución:** la lectura por nombre de la Constitución ya no muestra `Constitucion 1 de 1991` ni la frase de «norma contenedora», no consulta SUIN-Juriscol (no tiene ficha) y `parsearCita` conserva `tipo:"constitucion politica"`.
- **Limpieza y robustez:** fallbacks de año inalcanzables corregidos con `||` (MinAmbiente, MinDeporte, DIMAR, Aerocivil, Senado); los lectores OData usan `jsonDe`, piden `$top` acotado cuando no hay palabras y fallan con `CanarioError` si todas las filas quedan descartadas; `lecturaPdf` unifica los lectores PDF de CNDJ, CNE, INPEC e ICBF (que además acepta PDF directo); el parser ZIP de Word y Gaceta vive en `documentos/zip.ts`; `scripts/cobertura.ts` valida que los `areas` declarados por los adaptadores existan en la matriz y que cada fuente de `POR_INSTITUCION` tenga entrada en `INSTITUCIONES`.
- **Optimización y unificación:** ANCP ya no usa Cheerio para títulos ni HTML (usa `textoDeFragmento`) y solo pide los elementos que se van a mostrar, con `per_page` adaptativo por endpoint; `leerFuentes` cachea el conjunto por valor de `FUENTES`; `presentarTipo` normaliza la presentación de `Decreto`/`Resolución`/etc. en los listados sectoriales; `scripts/contexto.ts` reutiliza `test/cliente.ts` en vez de duplicar el cliente JSON-RPC; `catalogo://fuentes` deriva la lista de jurisprudencia/Diario Oficial de `NOMBRE_FUENTE`, `NOMBRE_FUENTE`/`CLAVES_SECTORIALES` se derivan de una sola lista y las fuentes con lector propio se derivan de la tabla de `registro.ts`.

### Añadido (pruebas)

- **Escenarios de regresión:** `senado-busqueda-teletrabajo`, `minsalud-tipo-concepto`, `minsalud-tipo-ley`, `auditoria-tipo-resolucion`, `sic-gaceta-palabras`, `sic-gaceta-leer` y `sic-actos-leer` en `test/escenarios.ts` con sus salidas esperadas.

### Cambiado

- **Recorte de descripciones y presupuesto de contexto medido en `npm run check`.** Se recortan `DESCRIPCION`, los textos `describe()` de `norma`, `jurisprudencia` y `buscar_diario_oficial`, e `INSTRUCCIONES` sin cambiar parámetros, salidas ni la primera línea de respuesta. Medido sobre `server/index.js` con `scripts/contexto.ts`: `tools/list` pasa de 19.743 a 10.427 caracteres (límite 14.000), la descripción más larga pasa de 2.406 a 575 caracteres (límite 600) e `instructions` pasa de 3.431 a 1.268 caracteres (límite 2.000); `prompts/list` se mantiene en 980. `npm run check` ahora reconstruye el bundle y ejecuta `node scripts/contexto.ts`.

### Añadido

- **`sic_gaceta` (SIC Gaceta de la Propiedad Industrial — SIPI) en `norma`:** cubre propiedad industrial (`Derecho de Propiedad Industrial`). Sondeado el 2026-12-15: `https://sipi.sic.gov.co/sipi/Extra/Default.aspx` -> `PublicationQbe.aspx` responde HTTP 200 con sesión ASP.NET WebForms sin credenciales ni captcha, listando gacetas de Signos Distintivos, Patentes y Diseños Industriales y descargando sus archivos `.xlsx` vía `Save.ashx?p=...`. Adaptador en `src/fuentes/sectorial/propios/sic_gaceta.ts` y lector Excel puro con `node:zlib` en `src/fuentes/normas/sic_gaceta.ts`, apagable con `FUENTES=-sic_gaceta` (o `-sectorial`).
- **`sic_actos` (SIC Actos y Sanciones) en `norma`:** cubre protección de datos personales, consumo, competencia y propiedad intelectual (`Derecho de Protección de Datos Personales (Habeas Data)`, `Derecho del Consumo`, `Derecho de la Competencia`, `Derecho de Propiedad Intelectual`). Sondeado el 2026-12-15: `https://buscadoractos.sic.gov.co/sic-actos/_search` y `/_doc/<id>` responden HTTP 200 JSON sin credenciales ni captcha (285.548 resoluciones y sentencias indexadas con texto completo). Adaptador en `src/fuentes/sectorial/propios/sic_actos.ts` y lector en `src/fuentes/normas/sic_actos.ts`, apagable con `FUENTES=-sic_actos` (o `-sectorial`).
- **Ampliación parlamentaria en `senado` (`norma`):** añade cobertura parlamentaria, policiva y constitucional (`Derecho Parlamentario`, `Derecho Policivo`, `Derecho Constitucional`) sin crear clave nueva. Sondeado el 2026-12-15: `http://www.secretariasenado.gov.co/senado/basedoc/ley_0005_1992.html` (Ley 5/1992 Reglamento del Congreso), `ley_1801_2016.html` (Código Nacional de Seguridad y Convivencia Ciudadana), `constitucion_politica_1991.html` y el índice `arbol/{1001,7835,18204,1183}.html` responden HTTP 200 sin credenciales ni captcha (solo HTTP plano). Implementado en `src/fuentes/normas/senado.ts`, `src/fuentes/senado/index.ts` y `src/nucleo/norma/codigos.ts`, aceptando también `institucion="senado"`.
- **`dnp` (Departamento Nacional de Planeación) en `norma`:** cubre derecho fiscal y presupuestal (`Derecho Fiscal y Presupuestal`) y contratación (`Derecho de la Contratación Estatal`). Sondeado el 2026-12-15: `https://www.dnp.gov.co/normativa/leyes-plan-nacional-de-desarrollo-y-estructura-dnp` (19 PDF), `/normativa/normograma` (11 PDF) y `/normativa/decreto-unico-reglamentario-1082-de-26-de-mayo-2015` (1.063 PDF) responden HTTP 200 sin credenciales ni captcha, alojando los documentos PDF en `https://colaboracion.dnp.gov.co`. Adaptador en `src/fuentes/sectorial/tabla/fiscal.ts`, apagable con `FUENTES=-dnp` (o `-sectorial`).
- **`fogafin` (Fogafín — reemplazo sector Hacienda) en `norma`:** cubre derecho fiscal y presupuestal (`Derecho Fiscal y Presupuestal`) y financiero (`Derecho Financiero`). Sondeado el 2026-12-15: `https://www.fogafin.gov.co/asuntos-juridicos/normatividad` responde HTTP 200 sin credenciales ni captcha, listando compilación normativa en PDF con texto extraíble (12.388 caracteres medidos). Reemplaza a `MinHacienda` (`www.minhacienda.gov.co`), cuyo portal devuelve reto antibot Radware/ShieldSquare (`302 Found`, `stormcaster.js`). Adaptador en `src/fuentes/sectorial/tabla/fiscal.ts`, apagable con `FUENTES=-fogafin` (o `-sectorial`).
- **`dimar` (Dirección General Marítima) en `norma`:** cubre derecho marítimo (`Derecho Marítimo`). Sondeado el 2026-12-15: `https://www.dimar.mil.co/normatividad/Resoluci%C3%B3n` (con filtros servidor `combine` y `ano`) responde HTTP 200 sin credenciales ni captcha, listando 20 tarjetas `.card-normative` por página y PDF con texto extraíble (5.003 caracteres medidos). Adaptador en `src/fuentes/sectorial/propios/dimar.ts`, apagable con `FUENTES=-dimar` (o `-sectorial`).
- **`mindeporte` (Ministerio del Deporte) en `norma`:** cubre derecho deportivo (`Derecho Deportivo`). Sondeado el 2026-12-15: los índices anuales `/transparencia-y-acceso-a-informacion-publica/2-normativa/2-1-normatividad/normatividad-general-y-reglamentaria/resoluciones/{2026,2025,2024,2023}` (28, 50, 11 y 8 PDF) y `documentos-y-circulares-{2026,2025}` responden HTTP 200 sin bloqueo ni credenciales (el texto «Acceso Denegado» pertenece a un modal oculto del layout), sirviendo PDF en `/files/` con texto extraíble (251.933 caracteres medidos). Adaptador en `src/fuentes/sectorial/tabla/deporte.ts`, apagable con `FUENTES=-mindeporte` (o `-sectorial`).
- **`jep` (Jurisdicción Especial para la Paz) en `norma`:** cubre derecho de la justicia transicional (`Derecho de la Justicia Transicional`). Sondeado el 2026-12-15: `https://www.jep.gov.co/_api/web/lists/GetByTitle('Organo%20de%20Gobierno')/items` responde HTTP 200 JSON OData sin credenciales, captcha ni sesión y sirve los acuerdos del Órgano de Gobierno en PDF junto con el campo `Vigente` del portal. Adaptador en `src/fuentes/sectorial/propios/jep.ts`, apagable con `FUENTES=-jep` (o `-sectorial`).
- **`minambiente` (Ministerio de Ambiente y Desarrollo Sostenible) en `norma`:** cubre derecho ambiental (`Derecho Ambiental`). Sondeado el 2026-12-15: `https://www.minambiente.gov.co/normativa/resoluciones/` (144 enlaces), `/decretos/` (120 enlaces), `/circulares/` y `/leyes/` responden HTTP 200 sin credenciales ni bloqueo (la cadena CSS `.wpcf7-recaptcha` pertenece al pie de contacto), sirviendo PDF directos vía `a.url-archivo`. Adaptador en `src/fuentes/sectorial/tabla/ambiente.ts`, apagable con `FUENTES=-minambiente` (o `-sectorial`).
- **`inpec` (Instituto Nacional Penitenciario y Carcelario) en `norma`:** cubre derecho penitenciario y carcelario (`Derecho Penitenciario y Carcelario`). Sondeado el 2026-12-15: `https://www.inpec.gov.co/web/guest/institucion/normativa/resoluciones/-/document_library/juxi/view/141619` (8 actos administrativos), `/resoluciones` (3 destacados), `/web/guest/normatividad-salud-penitenciaria` (14 normas de salud penitenciaria) y `/acuerdos` responden HTTP 200 sin credenciales, captcha ni sesión completando cadena AIA (`eslabones=1`). Adaptador en `src/fuentes/sectorial/tabla/penitenciario.ts` y lector en `src/fuentes/normas/inpec.ts`, apagable con `FUENTES=-inpec` (o `-sectorial`).
- **`cndj` (Comisión Nacional de Disciplina Judicial) en `norma`:** cubre derecho disciplinario (`Derecho Disciplinario`). Sondeado el 2026-12-15: `https://www.cndj.gov.co/web/comision-nacional-de-disciplina-judicial/normatividad` responde HTTP 200 sin credenciales, captcha ni sesión, listando 20 actos reglamentarios y disciplinarios en PDF (`/documents/...` y `/documents/d/...`). Adaptador en `src/fuentes/sectorial/tabla/disciplinario.ts` y lector en `src/fuentes/normas/cndj.ts`, apagable con `FUENTES=-cndj` (o `-sectorial`).
- **`procuraduria` (Procuraduría General de la Nación) en `norma`:** cubre derecho disciplinario (`Derecho Disciplinario`). Sondeado el 2026-12-15: `https://apps.procuraduria.gov.co/relatoria/` incluye Google reCAPTCHA (`.g-recaptcha`, bloqueado), mientras `https://www.procuraduria.gov.co/_api/web/lists/GetByTitle('Documents')/items` responde HTTP 200 JSON OData sin credenciales, captcha ni sesión y sirve directivas, circulares y resoluciones en PDF. Adaptador en `src/fuentes/sectorial/propios/procuraduria.ts`, apagable con `FUENTES=-procuraduria` (o `-sectorial`).
- **`cne` (Consejo Nacional Electoral) en `norma`:** cubre derecho electoral (`Derecho Electoral`). Sondeado el 2026-12-15: `https://www.cne.gov.co/acuerdos-cne`, `/component/phocadownload/category/35-circulares`, `/component/phocadownload/category/8-resoluciones` y `/decretos` responden HTTP 200 sin credenciales, captcha ni sesión, sirviendo descargas PhocaDownload (`download=...`). Adaptador en `src/fuentes/sectorial/tabla/electoral.ts` y lector en `src/fuentes/normas/cne.ts`, apagable con `FUENTES=-cne` (o `-sectorial`).
- **`dnda` (Dirección Nacional de Derecho de Autor) en `norma`:** cubre derecho de autor y propiedad intelectual (`Derecho de Autor`, `Derecho de Propiedad Intelectual`). Sondeado el 2026-12-15: `https://www.derechodeautor.gov.co/es/resoluciones` (56 PDF), `/es/circulares-0` (35 PDF) y `/es/normatividad-y-jurisprudencia/directivas/directivas` (4 PDF) responden HTTP 200 sin credenciales, captcha ni sesión. Adaptador en `src/fuentes/sectorial/tabla/derecho_autor.ts`, apagable con `FUENTES=-dnda` (o `-sectorial`).
- **`icbf` (Instituto Colombiano de Bienestar Familiar) en `norma`:** cubre infancia, adolescencia y familia (`Derecho de Infancia y Adolescencia`, `Derecho de Familia`). Sondeado el 2026-12-15: `https://www.icbf.gov.co/normograma/normativa-interna` y `https://www.icbf.gov.co/concepto` responden HTTP 200 sin credenciales, captcha ni sesión (100 filas por página con filtros `field_epigrafe_value`/`field_anio_value`, y extracción de archivos Word `.docx` verificada: 31.885 car. en Concepto 8 de 2024). Adaptador en `src/fuentes/sectorial/propios/icbf.ts` y lector en `src/fuentes/normas/icbf.ts`, apagable con `FUENTES=-icbf` (o `-sectorial`).
- **`aerocivil` (Aeronáutica Civil) en `norma`:** cubre derecho aeronáutico (`Derecho Aeronáutico`). Sondeado el 2026-12-15: `https://www.aerocivil.gov.co/normatividad` y `POST /normatividad/resultados/3D` (con `sxToken` y cookie de sesión) responden HTTP 200 sin credenciales ni captcha, con tabla de 51 filas (tipo, identificación, fecha de vigencia, epígrafe, entidad). La descarga directa `loader.php?lFuncion=descargar`/`visorpdf` redirige (302) a `lFuncion=validar` (403), por lo que la lectura queda marcada `bloqueada` con enlace oficial para el navegador. Adaptador en `src/fuentes/sectorial/propios/aerocivil.ts`, apagable con `FUENTES=-aerocivil` (o `-sectorial`).
- **`snr` (Superintendencia de Notariado y Registro) en `norma`:** cubre notariado y registro (`Derecho Notarial y Registral`). Sondeado el 2026-12-15: `https://www.supernotariado.gov.co/transparencia/normatividad/{instrucciones,circulares,decretos}/` responden HTTP 200 sin credenciales, captcha ni sesión (`POST r=...` filtra en servidor y los PDF de `servicios.supernotariado.gov.co` extraen texto completo: 11.934 car.). Adaptador en `src/fuentes/sectorial/propios/snr.ts`, apagable con `FUENTES=-snr` (o `-sectorial`).
- **`minvivienda` (Ministerio de Vivienda, Ciudad y Territorio) en `norma`:** cubre urbanismo, inmobiliario y construcción (`Derecho Urbanístico`, `Derecho Inmobiliario`, `Derecho de la Construcción`). Sondeado el 2026-12-15: `https://www.minvivienda.gov.co/normativa` responde HTTP 200 sin credenciales, captcha ni sesión (`?search_api_fulltext=urbanismo` devuelve 19 resultados y `?tipo=Decreto` 20; extracción PDF verificada con 14.781 car.). Adaptador en `src/fuentes/sectorial/tabla/vivienda.ts`, apagable con `FUENTES=-minvivienda` (o `-sectorial`).
- **`auditoria` (Auditoría General de la República) en `norma`:** cubre control fiscal (`Derecho Fiscal y Presupuestal`), reemplazando a Contaduría General. Sondeado el 2026-12-15: `www.contaduria.gov.co` cortó conexiones TCP consecutivas (3/4 timeouts en `curl` tras 10 s y `no aceptó la conexión en 3000 ms` en Node), y `www.contraloria.gov.co` tardó 5,98 s en conectar TCP (superando el plazo de 3 s); en contraste, `www.auditoria.gov.co` responde HTTP 200 sin credenciales, captcha ni sesión (cadena AIA verificada, búsqueda Document Library `/document_library/search` y extracción de PDF verificada: 10.450 car.). Adaptador en `src/fuentes/sectorial/propios/auditoria.ts`, apagable con `FUENTES=-auditoria` (o `-sectorial`).
- **`superservicios` (Superintendencia de Servicios Públicos Domiciliarios) en `norma`:** cubre servicios públicos domiciliarios (`Derecho de los Servicios Públicos Domiciliarios`). Sondeado el 2026-12-15: `www.superservicios.gov.co` responde con bloqueo Incapsula WAF (`212 B`) y `normograma.info/sspd2024/` con HTTP 500, pero `https://normograma.superservicios.gov.co/sij/posiciones_listado_sij.html` responde HTTP 200 sin credenciales, captcha ni sesión (676 posiciones/memorandos jurídicos en PDF alojados en `/sij/posiciones/*.pdf`). Adaptador en `src/fuentes/sectorial/tabla/servicios_publicos.ts`, apagable con `FUENTES=-superservicios` (o `-sectorial`).
- **`supersolidaria` (Superintendencia de la Economía Solidaria) en `norma`:** cubre economía solidaria (`Derecho Cooperativo y de Economía Solidaria`). Sondeado el 2026-12-15: `/es/content/resoluciones-generales` (273 PDF) y `/es/content/circulares-externas-por-ano` (347 PDF) en `www.supersolidaria.gov.co` responden HTTP 200 sin credenciales, captcha ni sesión, con extracción de texto PDF verificada. Adaptador en `src/fuentes/sectorial/tabla/cooperativo.ts`, apagable con `FUENTES=-supersolidaria` (o `-sectorial`).
- **`minsalud` (Ministerio de Salud y Protección Social) en `norma`:** cubre salud y bioderecho (`Derecho Médico y Sanitario`, `Bioderecho y Bioética`). Sondeado el 2026-12-15: `https://www.minsalud.gov.co/_api/web/lists/GetByTitle('Normatividad_Nuevo')/items` responde HTTP 200 JSON OData sin credenciales, captcha ni sesión (223 actos en 2024 en 548 ms, PDF en `/Normatividad_Nuevo/...`). Adaptador en `src/fuentes/sectorial/propios/minsalud.ts`, apagable con `FUENTES=-minsalud` (o `-sectorial`).
- **`ancp` (ANCP - Colombia Compra Eficiente) en `norma`:** cubre contratación estatal (`Derecho de la Contratación Estatal`). Sondeado el 2026-12-15: `https://relatoria.colombiacompra.gov.co/wp-json/wp/v2/normativa` (250 actos) y `/conceptos` (7.986 conceptos) responden HTTP 200 sin credenciales, captcha ni sesión. Adaptador en `src/fuentes/sectorial/propios/ancp.ts`, lector limpio vía WP REST API en `src/fuentes/normas/ancp.ts`, apagable con `FUENTES=-ancp` (o `-sectorial`).
- **Matriz de cobertura de las 85 áreas jurídicas (`src/nucleo/norma/cobertura.ts`) y compuerta `scripts/cobertura.ts` en `npm run check`:** asigna las 85 áreas del alcance a fuentes registradas y tipos documentales (o `sin-fuente-publica` con motivo; actualmente las 85 tienen cobertura registrada) y deriva la tabla de áreas de `catalogo://fuentes`.
- **Recursos MCP bajo demanda:** `guia://norma`, `guia://jurisprudencia`, `guia://buscar_diario_oficial` y `catalogo://fuentes` (`src/servidor/recursos.ts`, `src/fuentes/normas/catalogo.ts`), exponiendo la guía extensa de cada herramienta y el catálogo de fuentes activas sin cargar el contexto inicial.

## [2.0.1] — 2026-12-06

### Corregido

Dos revisiones independientes del código (corrección y complejidad) dieron estos fallos, todos reproducidos ejecutando antes de arreglarlos.

- **Un artículo citado ya no tapa el artículo propio de igual número** que sigue (`documento.ts`): tras un bloque citado («Artículo 5. …» entre comillas) el número quedaba «anunciado» y el encabezado real se descartaba.
- **La marca de una nota de normograma no se pierde** si su encabezado va en línea o dentro de una caja (`avance_juridico.ts`).
- **Sin número, el tipo pedido también filtra los hallazgos** de `norma` (`identidad.ts`): «decreto» de 2020 ya no devuelve una resolución del mismo año.
- **Una resolución con prefijo `A-123` o «de 1 a 20 de 2020» ya no se lee como auto** (`cita.ts`).
- **El espaciado de una petición por segundo se mide con el reloj**, no con el temporizador, que puede disparar antes (`ritmo.ts`); y **tres respuestas malas ya no acortan una pausa por «sin conexión»** (`disyuntor.ts`). El ritmo no sube.
- **Retroceso exponencial en el nombre de un firmante** (`secciones.ts`): «A Y » repetido 22 veces tardaba 324 ms (2026-12-06) y 0,06 ms ahora. Y **quitar etiquetas ya no es cuadrático** con «<» sin cierre: 10.000 «<div » pasaron de 382 ms a 0,2 ms.

### Cambiado

- **Las descripciones de `norma`, `jurisprudencia` y `buscar_diario_oficial` se reescriben en líneas cortas** (modos, dentro de una norma, varias a la vez, qué devuelve), con la herramienta hermana nombrada en cada una. Glama puntuaba `norma` 4,1, `jurisprudencia` 4,8 y `buscar_diario_oficial` 4,7 sobre 5 (2026-12-06) y criticaba el párrafo único encadenado con punto y coma, la falta de enrutamiento a la herramienta hermana y, en el Diario Oficial, el volumen y la paginación sin tratar.
- **`npm run typecheck:rapido`** comprueba los tipos con [tsrs](https://github.com/oxc-project/tsrs) 7.1.0-rc.1, un port en Rust de TypeScript 7, como devDependency opcional: no viaja en el paquete ni en el `.mcpb` y no sustituye a `tsc`, que sigue siendo la puerta (`npm run check`). Medido el 2026-12-06 sobre este repo: 0,5-0,8 s frente a 5,5 s de `tsc` 5.9.3 en caliente (hasta 55 s con la máquina cargada), con los mismos tres errores ante errores inyectados. No compila el servidor: el bundle lo hace esbuild en 0,2 s y tsrs emite un JS por fichero, sin empaquetar.
- Limpieza interna sin cambio de comportamiento: cinco símbolos dejan de exportarse y `sinFormato` deja de estar copiada en dos esquemas.

### Descartado con medida (2026-12-06)

- `textoDe` no es cuadrático: 3,4 MB (C-355/06) cargan en 166 ms y se extraen en 297 ms.
- `mencionesDe` repetida 44 KB cuesta 42 ms: no compensa memoizar frente a un segundo de pausa entre peticiones.
- Ningún fichero pasa de 300 líneas, no hay `any` ni `console.*`, y segmentar, paginar y buscarBloques ya son lineales.

## [2.0.0] — 2026-12-06

**Tres herramientas en vez de 28.** Cambio incompatible.

### Cambiado

- **`jurisprudencia` sustituye a `buscar_jurisprudencia`, `buscar_jurisprudencia_suprema`, `buscar_jurisprudencia_consejo_estado`, `buscar_jurisprudencia_sic`, `leer_providencia` y `linea_jurisprudencial`.** Una sola herramienta con `corte` obligatoria (`constitucional`, `suprema`, `consejo_estado` o `sic`) y un esquema plano; la combinación se decide antes de salir a la red y una combinación inválida se rechaza con el ejemplo que funciona. Con identificación estructurada lee una providencia: Constitucional `tipo` (`C`, `T`, `SU`, `A` o sus nombres) + `numero` + `anio`, o la `ruta`; Suprema la `ruta` y la `sala` (obligatoria); Consejo el `id` de una lista o el `radicado` del proceso; SIC el `id` o el `expediente`. Con varias coincidencias lista y no elige. Con `palabras` o `tema` solo lista: `tema` es el tesauro oficial en la SIC y en las demás se busca como palabras, diciéndolo; `palabras` no se combina con la identificación y `buscar`/`seccion` no se usan sin ella. `seccion` acota la lectura a una parte de la providencia y `seccion="citada_por"` (solo Constitucional) sustituye a `linea_jurisprudencial`. Los filtros son los de cada corte y uno que no aplica se rechaza, nunca se ignora: `sala` obligatoria en la Suprema, `tipo_proceso` solo en la SIC, `desde`/`hasta` fechas en la Constitucional y años en la SIC. La primera línea dice «Lectura de una providencia.» o «Lista de providencias.», y las citantes, «Lista de providencias que citan una sentencia.».
- **La paginación de lectura es `desde` + `limite_caracteres`**, como en `norma`: `desde` avanza bloques enteros y la respuesta escribe la llamada del trozo siguiente. En una lista, `desde`/`hasta` son fechas (años en la SIC) y `pagina` recorre resultados; `desde` no significa lo mismo en los dos modos y cada descripción lo dice.
- **La Corte Constitucional pagina con `pagina`**, en bloques de 100. Medido el 2026-12-04 sobre «aborto» (664): `pagina=2` echa `rangomin=101`, arranca en el índice 101 y deja fuera el documento del índice 100 (663 recuperables); `pagina=8` responde 0. El orden cambia al cambiar `maxprov`, así que al paginar el bloque es fijo de 100, `limite` solo lo recorta y la respuesta declara la pérdida. Si el eco de `rangomin` no es el esperado, `CanarioError`. Se retira el aviso «la relatoría pierde precisión al acotar por fechas»: es falso (fechas inclusivas, medido el 2026-12-04).
- **La búsqueda de la Constitucional informa el total real.** Antes contaba solo las providencias mostradas («5 coinciden» con 109 en el índice); ahora traslada el total de la relatoría y de él sale la paginación.

- **`norma` sustituye a `buscar_normas` y `leer_norma`.** Una sola herramienta y un solo llamado estructurado, sin cita en texto libre. Con identificación (`tipo`+`numero`+`anio` o `ref`) y UNA coincidencia lee la norma; con varias las lista con su `ref` y no elige. Con `palabras`, o con `tipo` o `institucion` sin `numero`, solo lista, aunque haya un único resultado. Los códigos van por nombre en `tipo` («código de comercio», «código civil», «estatuto tributario») y el Código Civil se sigue leyendo del Senado. `articulos` es una lista: devuelve esos artículos enteros y en el orden pedido, y uno que no exista se dice sin tumbar los demás; sustituye al `articulo` singular. `buscar`, `seccion`, `desde` y `limite_caracteres` leen dentro de una norma identificada y `palabras` busca en los portales, como antes. Las combinaciones inválidas se rechazan antes de salir a la red, con el ejemplo que sí funciona: `palabras` junto a `numero` o `ref` («palabras busca en los portales; para buscar dentro de esta norma usa buscar») y `buscar`/`seccion`/`articulos`/`desde` sin identificación («necesitan una norma identificada: tipo+numero+anio o ref»). La primera línea de toda respuesta dice si es una lectura o una lista, para que un listado de candidatas no se lea como el texto de la norma. Las respuestas de lista siguen diciendo «Fuente: X» en vez del bloque de alcance y cada resultado trae su `ref`.
- **La lectura de una providencia en `jurisprudencia`** (sustituye a `obtener_documento`) lee una providencia de las tres altas cortes o de la relatoría jurisdiccional de la SIC por bloques enteros: `corte` más lo que cada una exige (`tipo`+`numero`+`anio` o `ruta` en la Constitucional, `ruta` y `sala` en la Suprema, `id` en el Consejo y la SIC), con `seccion`, `buscar`, `desde` y `limite_caracteres` (200–40.000; el último bloque entra entero aunque lo pase). Nunca corta un párrafo a la mitad, la URL va una sola vez en la cabecera y cada bloque sale bajo el rótulo de su parte de la providencia, así que un pasaje de una aclaración de voto no se puede leer como doctrina de la Sala. La providencia leída queda en memoria (ocho: pedir otro trozo o buscar en una de ellas no vuelve a la red; medido sobre el bundle, la segunda búsqueda sobre la misma providencia hizo 0 peticiones nuevas). **La unión discriminada no se puede publicar**: medido sobre el `tools/list` del bundle, `normalizeObjectSchema` del SDK solo reconoce un `ZodObject` (`v3Schema.shape !== undefined`) y con `z.discriminatedUnion` devuelve `undefined`, de ahí `{"type":"object","properties":{}}`; el esquema publicado es un objeto plano con cada campo diciendo de qué corte es, y la unión estricta se aplica antes de salir a la red, con el mensaje que dice qué falta y el ejemplo que funciona.
- **`buscar_jurisprudencia_consejo_estado` con `radicado`**: 23 dígitos, con o sin guiones (`11001-03-28-000-2022-00132-00`). Descompone los dígitos (DANE y departamento, especialidad, sala/sección, despacho, año, consecutivo, instancia) y devuelve las providencias TITULADAS de ese proceso en SAMAI, sin `texto` ni paginación. Un vacío dice sus tres lecturas juntas: solo se titula una parte, el proceso puede existir y el estado procesal no está en este MCP. Un radicado de la Corte Suprema (`0203`) no se consulta y se explica por qué. Recupera así la búsqueda por radicado que se había retirado con `resolver_radicado`.
- **Una sola capa de pruebas: los portales vivos.** `npm run test:red` (`test/red-portales.ts`) corre los escenarios de `test/escenarios.ts` sobre el bundle contra los portales, sin caché, y los compara con `test/esperado/`; `ACTUALIZAR=1 npm run test:red` reescribe lo esperado. Se retiran `npm test`, las 69 respuestas grabadas, `MODO_RED`/`GRABACIONES`, `npm run grabar` y las pruebas de lógica interna (ritmo, caché, disyuntor, lector PDF): una salida grabada no cambia nunca y no avisa de que un portal cambió. `npm run check` ya no ejecuta pruebas (tipos, lint, arquitectura e inalcanzables) y `prepublishOnly` corre `npm run verificar`.
- **`npm run test:red` compara la forma de la salida viva, no sus datos.** Cada escenario se clasifica por su primera línea: un documento de texto fijo —una lectura de una ley, de una sentencia vieja— y un error de argumentos se comparan byte a byte; un listado, un lote o una ficha, por forma: la primera línea, las líneas de estructura con números, fechas y URLs normalizados y los campos de cada resultado. Medido el 2026-12-05: el Consejo de Estado pasó de 870 a 871 páginas de «nulidad electoral» y MinEnergía renombró el PDF de la ficha 40654 al reexportarla; las dos noticias rompían la prueba y tapaban los fallos de forma. Un listado vacío donde había resultados, un campo perdido, otra primera línea o un `CanarioError` siguen fallando, con el mensaje que dice cuál. `npm test` no cambia (las grabaciones se comparan byte a byte) y los pares que fijan la comparación corren sin red dentro de él. La comparación no tapa una salida rota: un escenario sin estructura ni resultados se compara byte a byte; una fuente que deja de responder añade un «No se pudo consultar:» que ya no se ignora si el esperado no lo tenía; un resultado con `undefined`, una `ref` inventada o una URL sin host no pasa por un dato; N copias del mismo título tampoco; y en una ficha de MinEnergía el cuerpo del documento y las imágenes del escaneo tienen que seguir ahí. Cada caso es una fila que debe fallar en la tabla de `test/salida.ts`.
- **Limpieza de comentarios en `src/`.** Quedan solo comentarios de una línea con hechos medidos con su fecha o el porqué que el código no muestra (de 981 a 246 líneas de comentario).

- **El PDF se lee con código propio y `unpdf` sale del proyecto.** Dos tercios del `.mcpb` eran pdf.js (1.615.327 B en tres ficheros) para extraer texto y decodificar imágenes. El lector vive en `src/nucleo/pdf/` (3.705 líneas, solo `node:zlib` y `node:crypto`): estructura y xref con reconstrucción si el offset no cuadra, filtros Flate/LZW/ASCII85/RunLength con predictor, cifrado RC4 y AES estándar, CCITT G3/G4, CMaps `/ToUnicode`, composición de glifos y reflujo de líneas con los umbrales de pdf.js. `server/` pasa de 2.435.539 B a 872.249 B (−64 %); `npm run build` ya no saca el trozo diferido `unpdf-*.js` ni necesita `splitting`. **Medido** el 2026-12-04 con `scripts/diferencial-pdf.ts` sobre 32 PDF reales (ANH, UPME, Mintrabajo, Minciencias, ANSV, Supertransporte, MinTransporte, CREG, Gestor y SAMAI, más los escaneos CCITT): 27 dan el texto idéntico carácter a carácter, 4 diferencias explicadas (1-2 espacios en números rotulados y dos casos en que el lector propio lee mejor: recupera «todo» y «el Diario Oficial» que pdf.js pierde) y 1 aceptada (`creg-174-2021`: 24 de 67 páginas con fuentes Type0 sin `/ToUnicode` que pdf.js rellena con 3.530 caracteres de basura y este lector marca ilegibles sin inventar). Extracción del corpus entero: 3,0 s frente a 8,3 s.
### Añadido

- **`norma` con `comparar:true` marca lo que cambia entre dos artículos.** Con exactamente dos `normas`, cada una con UN artículo en `articulos`, lee los dos y devuelve la diferencia literal: los párrafos iguales se cuentan, y los que cambian salen por párrafo y, dentro de uno cambiado, por palabra (`[-sale-] {+entra+}`); un párrafo solo está «cambiado» si conserva la mitad de sus palabras, y si no sale como «solo en A» o «solo en B». Sustituye al diff de `comparar_articulos`, que además clasificaba cada diferencia por patrones de texto (plazo, sanción, excepción…): esa clasificación no vuelve, porque una expresión regular sobre texto legal da seguridad que no tiene. Tampoco vuelve `con_reforma`. Un lado que no se pudo leer (varias coincidencias, artículo inexistente, escaneo, código del Senado) se dice y no se compara. Tope: tablas de hasta un millón de celdas (O(n·m)); más párrafos que eso se rechaza con un error que pide comparar partes más cortas.
- **Los normogramas de la DIAN, la CREG, la Supersalud, el INVIMA y el MEN traen sus notas.** La lectura de `norma` incluye ahora el «Resumen de Notas de Vigencia» y las «Notas del Editor» en la cabecera y, junto a cada artículo, sus «Notas de Vigencia», «Concordancias», «Doctrina Concordante», «Legislación Anterior» y «Jurisprudencia». El portal las servía como cajas vacías que llena `js/<documento>.js` (medido el 2026-12-06: 2.288 cajas en 2,1 MB para el Decreto 1165/2019; 7 en 8,8 KB para la Resolución 1035/2022) y el servidor las borraba. Se pide ese fichero solo si la página tiene cajas; si falta, `CanarioError`. Se traslada el texto tal cual: no se afirma vigencia.
- **`npm run completitud`** compara por portal lo que trae la página (etiquetas de anotación, cajas ocultas vacías) con lo que devuelve la lectura. Medido el 2026-12-06: sin pérdidas en DIAN, CREG, Supersalud, MinTIC, INVIMA y MEN; Cancillería no se puede leer (Cloudflare).
- **`mincit` en `norma`.** El Ministerio de Comercio, Industria y Turismo entra como fuente sectorial: `institucion: "mincit"` lista leyes, decretos, resoluciones y circulares desde el índice del portal, que agrupa por año o rango (`decretos/2020`, `resoluciones/1990-1999`, `circulares/1995-1990`) y no pagina. Medido el 2026-12-06: `decretos/2020` publica 38 filas y `resoluciones/2024` 69. Sin año solo se consulta el año más reciente de cada sección y la nota lo dice; un año que el índice no enlaza se rechaza con la lista de años y rangos disponibles, no como un vacío. La `ref` lee el PDF enlazado: el enlace `/getattachment/<guid>/<nombre>.aspx` responde 301 a `/mincit_files/...pdf` (medido el 2026-12-06), ruta que el `robots.txt` del portal desaconseja a los rastreadores. Se decidió leerla porque es un documento por petición, dos peticiones a 1 por segundo y sin recorrer el portal; un PDF escaneado se declara. Las circulares conjuntas se consultan siempre con las circulares. El DUR no se lista: se lee con `norma` tipo decreto, número 1074, año 2015, sin institución.
- **`norma` con `seccion="jurisprudencia"`: las providencias que SUIN-Juriscol registra sobre la norma.** Lee la lista de afectaciones por jurisprudencia de la ficha de SUIN —qué providencia, qué artículo y qué efecto anota— en vez de buscar palabras en su índice, que traería providencias que solo la mencionan. Solo para normas de numeración nacional (ley, decreto, acto legislativo), que es como SUIN indexa. Si SUIN no responde lo dice y aclara que no es que la norma no tenga jurisprudencia; un vacío de la ficha tampoco prueba que ninguna la haya afectado. `articulos`, `buscar` y `desde` no se combinan con esta sección y se informa de que se ignoraron. Ninguna línea afirma vigencia. Medido el 2026-12-04 desde esta red: `lexis.minjusticia.gov.co` no acepta la conexión en el 443 (curl se corta a los 12 s y Node a los 3 s), mientras el 80 responde 301 en 96 ms; el camino de éxito queda sin probar contra datos reales y el escenario cubre el error.
- **La clasificación temática de la ANLA vuelve, con `institucion="anla"` y `tema`.** El tema elige una de las secciones con que Eureka agrupa el licenciamiento ambiental (`licencia-ambiental`, `biodiversidad`, `cambio-climatico`, `consulta-previa`, `impacto-ambiental`, `participacion-ciudadana` y `leyes`) en vez de buscar el texto del tema dentro de las leyes. Eureka mezcla normas, jurisprudencia y cartillas en esas secciones y la respuesta lo dice; cada entrada trae su título, la cita leída del título con la llamada que la lee, el aviso cuando el número del título no cuadra con el resumen de la propia ANLA, y su URL. `tipo` y `anio` filtran en local y se dice cuántas entradas de la página quedan fuera; `desde` es el salto de página de Eureka (el portal pagina por su cuenta y no acepta `limite`); un tema que no es una sección se busca como palabras y la respuesta enumera las que hay. Medido el 2026-12-04: `licencia-ambiental` devuelve 20 entradas por página y `?start=20` es su salto.
- **`norma` con `seccion="historial"` acepta `historial_desde`, un año.** Deja solo las reformas que el portal anota con una norma modificadora de ese año o posterior, en el orden del documento, y dice cuántas deja fuera. Las notas sin año no se pueden situar antes ni después del filtro: se cuentan aparte, no se descartan como si fueran anteriores. Sin reformas desde ese año lo dice con la frase de siempre —no equivale a que la norma siga intacta— y `historial_desde` con otra sección se rechaza antes de salir a la red con el ejemplo que funciona. Sustituye el filtro por año de `cambios_desde`; no es `desde`, que avanza el troceo del texto.
- **La lectura de `norma` dice el nivel de la norma en la pirámide.** «Nivel: decreto. Los decretos reglamentan la ley: son vinculantes, pero están subordinados a ella.» Lo deriva solo del tipo que declara el título (constitución, ley, decreto, resolución, concepto, jurisprudencia), nunca de la vigencia, y un tipo que la tabla no ubica se declara: antes `consultar_por_jerarquia` lo hacía pasar por resolución. La tabla de tipos y el carácter de cada nivel son los de la herramienta retirada.
- **La cita oficial de la norma vuelve, en la cabecera de `norma`.** La lectura compone «Cita oficial: Ley 909 de 2004 (septiembre 23), Diario Oficial No. 45.680» con lo que publica la ficha (el identificador del título, la fecha de expedición y el número del Diario Oficial del Gestor) y declara lo que no consta en «(no consta en la ficha: …)», empezando por la entidad expedidora: solo consta en la prosa del encabezado y su forma cambia demasiado, así que no se lee de ahí. `citaNorma` acepta la fecha en palabras, la ISO y la DD/MM/AAAA que publica SUIN; una fecha que no reconoce cuenta como ausente, no se imprime cruda. Ninguna cita afirma vigencia.
- **`norma` con `normas` y `jurisprudencia` con `providencias`: hasta diez documentos en una llamada.** La lista es de **objetos** y no de listas paralelas, porque emparejar números y años por posición falla en silencio en cuanto falta uno. Cada elemento se valida con la misma `validada` de la llamada simple y se ejecuta por el mismo camino, y su fallo queda en su sitio: uno inexistente, uno cuyo portal no respondió o uno con una combinación inválida sale con su error y los demás se leen igual, sin tumbar el lote. Una clave desconocida dentro de un elemento rechaza la llamada entera porque el esquema publicado es estricto: es un error de forma, no un documento que falle. `limite` y `limite_caracteres` se aplican a cada elemento (no se reparte un presupuesto: así el texto de cada uno es el de su llamada simple). La ejecución es secuencial y pasa por la misma cola de una petición por segundo y dominio, así que un lote no sube el ritmo: medido el 2026-12-05 sobre el bundle y sin caché de disco, un lote de 3 normas tardó 10,4 s con 9 peticiones y las mismas 3 llamadas sueltas 11,3 s con las mismas 9. La salida abre con «Lote de N normas.» o «Lote de N providencias.», sigue con un encabezado numerado que repite qué se pidió («1. Ley 909 de 2004, arts. 5 y 6») y cierra con «N leídas, M con error». Mezclar `normas`/`providencias` con los parámetros sueltos o con las listas (`palabras`, `tema`) se rechaza antes de salir a la red, con el ejemplo que funciona, y más de diez elementos pide dos llamadas.

- **Un PDF escaneado vuelve como imágenes de sus páginas.** `norma` entrega hasta cinco páginas por llamada como bloques `image` del protocolo (el modelo las lee y transcribe; este servidor no hace OCR ni afirma su contenido). `/DCTDecode` viaja tal cual y `/CCITTFaxDecode` se decodifica y se empaqueta como PNG de 1 bit con `zlib`; JBIG2 y JPX no se soportan y la respuesta lo dice con el enlace a la página. La cabecera dice cuántas páginas van, la URL con `#page=N`, que en un escaneo `desde` es la PÁGINA y la llamada exacta para seguir. Medido el 2026-12-04 con el Acuerdo 1 de 1992 de Minciencias: los PNG del lector son píxel a píxel los mismos que decodificó pdf.js 5 (5 páginas, 153 KB) y se leen enteros. Cuesta una petición de más al portal: la fuente pide el PDF para saber que no tiene texto y `norma` lo vuelve a pedir para las imágenes.
- **La relatoría de la SIC busca por tesauro.** `jurisprudencia` con `corte="sic"` y `tema` consulta solo los campos del tesauro (categoría, descriptor y restrictor), con coincidencia de frase; `palabras` sigue mirando el texto completo. La lista blanca de `_source` no cambia: no se piden ni se guardan `partes` ni `archivos[].entidades`.
- **La SIC identifica por expediente.** `expediente` (`"21-266213"`) exige el año y el número a la vez; si el proceso tiene UNA providencia la lee y, con varias, las lista con su `id` y no elige.

- **`norma` con `tema`.** Lista lo que el Gestor Normativo clasifica en un tema o subtema oficial consultando su consulta temática en vivo (una petición por consulta, cacheada una hora; ya no hay índice temático local). Lista las columnas «Normas» y «Conceptos» —los conceptos de Función Pública se leen con `norma` por su `ref` `gestor:<id>`— en dos secciones agrupadas por TEMA › SUBTEMA con el título, la `ref` y el enlace. Las providencias de la misma consulta solo se cuentan y la respuesta remite a la herramienta `jurisprudencia`. `limite` es un tope del listado entero, las normas van primero, y la cabecera dice cuántas normas y cuántos conceptos hay y cuántos omite. `tipo` y `anio` filtran la lista en local y se dice (`tipo: "concepto"` deja solo los conceptos de la columna homónima); `tema` no identifica una norma (no se combina con `numero`, `ref` ni códigos por nombre) ni con `palabras`, y con una institución sectorial se busca como palabras, advirtiéndolo en la primera línea. Medido el 2026-12-04: «teletrabajo» devuelve 9 normas y 44 conceptos en 8 temas y subtemas, más 4 providencias; un tema inexistente responde «temas y subtemas encontrados: 0» y un cambio de estructura lanza `CanarioError`.

- **La relatoría de la SIC en `jurisprudencia`.** Publica los fallos que dicta como juez en protección al consumidor, competencia desleal y propiedad industrial: 1.820 providencias de 2009 a 2026 (1.601 sentencias y 219 autos; medido el 2026-12-04). La búsqueda filtra por texto, proceso, tipo de providencia, años y página; cada resultado trae tipo, fecha, expediente, temas del tesauro, visor y la `ref` (`sic:<id>`). La lectura segmenta y pagina como las demás cortes —si el fallo viene en varios archivos, cada uno sale rotulado con su nombre— y, cuando la relatoría no publica el texto (29 de 1.820), lo dice y remite al visor en vez de devolver vacío. Que un fallo aparezca no lo hace precedente ni afirma vigencia. El tesauro publica `restrictor.nombre` vacío en 69 de 1.820 providencias: se muestran como categoría › descriptor, no como un parseo roto. Las resoluciones y actos administrativos de la SIC siguen en `norma` con `institucion: "sic"`.
- **Cuatro fuentes sectoriales nuevas en `buscar_normas` y `leer_norma`:** `mintic`, `cancilleria`, `minciencias` y `ansv`. Medido el 2026-12-04. `mintic` y `cancilleria` reutilizan el motor de normogramas de Avance Jurídico; `minciencias` lee el buscador JSON propio y sus PDF; `ansv` reutiliza el listado HTML por tipos del portal. El normograma del MinTIC mezcla actos de otras entidades del sector (la búsqueda «resolución» trae una resolución de la DIAN) y una consulta amplia descarga 3,8 MB en 16 s: la advertencia lo dice. La Cancillería responde al buscador pero su portal devuelve 403 con el desafío de Cloudflare a los documentos: `leer_norma` no intenta rodearlo y devuelve un error tipado con el enlace oficial y la alternativa de buscar por tipo, número y año sin institución. En Minciencias el tipo que declara el portal no siempre coincide con el documento y su índice no ordena por fecha; en la ANSV solo se lee la primera página de cada listado (10 filas) y su selector de año llega a 2023 aunque publica actos de 2026.

- **`minenergia` en `norma`.** El Sistema de Información Normativa del Ministerio de Minas y Energía entra como fuente sectorial propia: `institucion: "minenergia"` con `palabras`, `tipo` y `anio` lista sus actos desde 1995 y la `ref` devuelta lee el PDF enlazado en la ficha. Medido el 2026-12-04: busca en el texto completo («qwertyzzz» → 0, «40654» → 1), pagina de 10 en 10 y no publica el total; sin palabras usa `lFuncion=avanzado` con `id_tiponorma` y fechas (los 12 tipos de su formulario) y, al combinar palabras y tipo, el buscador mezcla tipos, así que el tipo se filtra en local y se dice. Es la única fuente sectorial cuyo portal publica el `Estado` del acto: la lectura lo traslada literal desde la ficha, junto con tema, subtema, entidad, fecha de vigencia y anexos, y extrae el texto del PDF (el `src` del `<iframe>` trae un prefijo `public_html/` roto que se quita). Los actos de personal reconocibles se omiten y la nota dice cuántos. Sin dependencias nuevas.

- **Caché en disco por defecto.** Guarda copias HTTP en la carpeta de caché del sistema (`%LOCALAPPDATA%\normativa-colombia` en Windows, `~/Library/Caches/normativa-colombia` en macOS, `$XDG_CACHE_HOME/normativa-colombia` o `~/.cache/normativa-colombia` en Linux). `CACHE_DIR` cambia la carpeta y `CACHE_DIR=off` la apaga.
- **Búsquedas y respuestas `POST` reutilizadas una hora**, tanto en memoria como en disco, usando URL más cuerpo como clave para los `POST`.
- **Agente HTTP propio con `keepAlive` y compresión `br` (Brotli).** Mantiene una conexión persistente por sitio sin el corte de 5 s del agente global de Node y descomprime `br` además de `gzip` y `deflate`.
- **Plazo de conexión TCP de 3 s y disyuntor entre procesos.** Si un portal no acepta la conexión en 3 s, el disyuntor abre a la primera durante 5 minutos (`300 s`) y guarda el veredicto en `sin-conexion.json` junto a la caché en disco para que un proceso nuevo no vuelva a esperar. Un fallo reciente anuncia esa duración fija para que la salida no dependa del reloj. Medido el 2026-12-03 sobre `leer_norma` (Ley 909 de 2004, artículo 5): 5.026 ms en frío, 119 ms en proceso nuevo desde disco y 7,6 ms en la misma sesión (frente a 9.246 ms en la 1.16.2).
- **`npm run medir` crea una caché temporal limpia por escenario** para medir frío, disco y memoria por separado.
- **`leer_norma` avisa «AÚN NO RIGE»** cuando la propia cláusula de entrada en vigor de la norma fija una fecha que aún no llega (día de Bogotá): traslada la cláusula literal y la fecha que resulta de ella, contada desde la publicación o expedición que trae la ficha; con la norma que entra por tramos dice «PARTE DE ESTA NORMA AÚN NO RIGE» y calla cuando no puede calcular la fecha. No afirma vigencia.

- **`buscar_diario_oficial`** usa el mismo llamado que las demás: `tipo` ("ley", "decreto", "resolución", sin importar mayúsculas ni tildes) y `numero` son los de la norma; el número del diario pasa a `diario`. **BREAKING**: `numero_norma` desaparece y `numero` ya no es el del diario.

### Retirado

- **`buscar_jurisprudencia`, `buscar_jurisprudencia_suprema`, `buscar_jurisprudencia_consejo_estado`, `buscar_jurisprudencia_sic`, `linea_jurisprudencial` y `leer_providencia`**, sustituidas por `jurisprudencia`. Con ellas se va la cita en texto libre de `leer_providencia` («C-337/11», «T-099 de 2024»): la Constitucional se identifica con `tipo`, `numero` y `anio`, o con la `ruta`.
- **`buscar_normas` y `leer_norma`**, sustituidas por `norma`. Con ellas se va la cita en texto libre («Ley 909 de 2004», «art. 191 del Código de Comercio»): ahora se pide con `tipo`, `numero` y `anio`, o con la `ref` que devolvió una lista.
- `resolver_cita`, `consultar_vigencia`, `historial_norma`, `buscar_en_suin`, `buscar_normativa_tributaria`, `buscar_normativa_anh`, `buscar_normativa_upme`, `buscar_resoluciones_creg`, `listar_normativa_ambiental_anla` y `buscar_normativa_sectorial`.
- `buscar_por_tema`, `explicar_relacion_tema`, `listar_catalogos`, `buscar_unificado`, `consultar_por_jerarquia`, `analizar_conflicto`, `cambios_desde`, `comparar_articulos`, `consultar_perfil`, `expediente` y `describir_fuentes`, junto con los índices empaquetados en `datos/` (`indice-tematico.json` e `indice-suin.json`).
- Sin sustituto: lote de citas y validación de citas y enlaces y guardar normas en disco.
- **`obtener_documento`**, sustituida por `jurisprudencia`. Con ella se van sus modos de escritura a disco (`entero`, `ruta_destino`) y el tope de pasajes (`max_pasajes`): ahora se lee por bloques enteros con `buscar` y `desde`. `buscar_en_texto` pasa a llamarse `buscar`.
- Las 71 pruebas anteriores, `test/e2e.ts`, `scripts/salud.ts`, `scripts/verificar.ts`, `scripts/probar-tools.ts` y los scripts de barrido.

### Corregido

- **`norma` con número y sin institución termina en la DIAN.** El Gestor no tiene el Decreto 1165/2019, el 2147/2016 ni la Ley 915/2004 (medido el 2026-12-06) y el normograma de la DIAN sí: se consulta al final, solo si el Gestor y SUIN no la dieron, con la consulta por número y año.
- **Los anexos que el Gestor enlaza en el texto se anuncian y se leen.** El Decreto 1625/2016 enlaza 14 archivos `documentos/*.pdf|docx` dentro del articulado («VER ANEXO 4»; medido el 2026-12-06) y antes solo se veía el texto del enlace. Ahora cada uno sale como nota del artículo donde aparece, con una `ref` nueva (`gestor_anexo:<id>:documentos/<archivo>`) que `norma` lee: PDF con texto, PDF escaneado como imágenes de página y Word. No se descargan hasta pedirlos.
- **`articulos` acepta el rótulo de un anexo** (`"Anexo 1"`, `"Anexo general"`): la respuesta ya los listaba y no se podían pedir.
- **La caché distingue las búsquedas con `\b` de verdad**: cinco `\b` de la expresión eran el carácter de retroceso y nunca casaban.
- **El año pedido se aplica aunque el portal lo ignore.** ANT, Supersalud y DIAN ignoraban `anio` al buscar por palabras (medido el 2026-12-06: «renta» con 2023 devolvía sentencias de 1996 y 2004). La cascada descarta lo de otro año y dice cuánto; lo que no trae año legible se muestra y se avisa.
- **Un año mal escrito aborta la cascada** en MinCiencias, MinTransporte, Superfinanciera y el normograma genérico (antes seguía con el Gestor y SUIN sin ese filtro). `fechaPortal('2024-02-31')` ya no da una fecha imposible al Diario Oficial.
- **Las palabras vacías con tilde** («según», «también», «así»…) se descartan ahora; antes nunca casaban.
- **MinTrabajo lee el número de «Ley 9 de 1979» y «Decreto Único 1072 de 2015»**; antes quedaba vacío y el acto se descartaba al buscar por número.
- **El texto de las menciones remite a `jurisprudencia`**, no a la herramienta `leer_providencia`, que ya no existe.
- **ANLA filtra por tipo y año con la cita**, como su contador; la CREG avisa de que no consultó las derogadas si hay vigentes; `corte.verificar` compara la forma canónica; Superfinanciera valida cada salto de redirección; ANSV rechaza un tipo desconocido y dice qué página leyó.
- **El aviso de radicados repetidos del Consejo de Estado ya no depende de llamadas anteriores** (guardaba en memoria del módulo lo visto): se avisa siempre que haya más de una página.
- **Topes en las cachés en memoria** (lista de la DIAN, fichas de SUIN, contador de URLs) y la poda de disco ya no borra `sin-conexion.json`.
- **Un solo decodificador de entidades HTML** para los campos sueltos: UPME ya no deja `&#243;` literal en el epígrafe.
- **Un portal que envía `Content-Encoding: deflate` sin cabecera zlib ya se lee.** `www.mincit.gov.co` (IIS) manda deflate crudo y el transporte fallaba con «incorrect header check», que `norma` mostraba como fuente degradada (medido el 2026-12-06). Ahora `deflate` se descomprime con o sin cabecera, según los dos primeros bytes.
- **La DIAN encuentra una norma por tipo, número y año aunque su buscador devuelva más de mil documentos.** «decreto 1165 de 2019» responde 1.291 documentos (medido el 2026-12-06) y el Estatuto Aduanero quedaba después del tope de 1.000; además se recortaba a `limite` antes de filtrar por número. El resultado era «No encontré», que se lee como «no existe». Ahora se piden todas las del buscador y se filtra antes de recortar.
- **Un `Retry-After` absurdo ya no bloquea un portal hasta reiniciar el proceso.** `1e306` por 1000 desbordaba a `Infinity` y el bloqueo del host quedaba con `hasta: Infinity`: toda petición posterior respondía `PortalEnPausaError` para siempre, y una fecha del año 2999 hacía lo mismo con siglos. Ahora la pausa se acota a 60 minutos —también al anotar el bloqueo, así que ningún valor de fuera puede dejar un vencimiento no finito— y el error repite la cabecera tal cual: dice lo que pidió el portal, no el tope. Medido el 2026-12-05 con reloj simulado: la petición siguiente entra en pausa y, al vencer los 60 minutos, el host vuelve a salir.

- **Una fila CCITT con la referencia desordenada ya no recorre el flujo entero.** Un `V(−3)` corrupto dejaba en la referencia posiciones fuera de orden —la siguiente fila las busca por bisección— y una `pasar` podía saltar de 10 a 9 y volver a 11 sin empujar un cambio, así que ni `pegados` ni el tope de cambios la frenaban. Ahora una `pasar` o una `V` que deja a0 detrás de donde estaba es `PdfIlegibleError: la línea retrocede`: a0 solo avanza, así que cada fila termina en O(columnas + 8). Medido el 2026-12-05: el escaneo real del Acuerdo 1 de 1992 de Minciencias decodifica los mismos 5 PNG con el mismo sha256.

- **Un valor inválido en un elemento del lote ya no tumba la llamada entera.** El SDK MCP valida los argumentos contra el `inputSchema` publicado antes de que la herramienta los vea, así que `{normas:[{numero:"909"…},{numero:"MALA"…}]}` respondía `MCP error -32602 … at normas[1].numero` y no leía el primer elemento (medido el 2026-12-05 sobre el bundle): el aislamiento por elemento de `lote.ts` no llegaba a ejecutarse. El elemento publicado conserva los campos, sus tipos y sus descripciones para `tools/list`, y los formatos —regex de `numero` y `anio`, enums de `seccion`, `sala` y `corte`, rangos de `historial_desde`— se comprueban elemento a elemento con el esquema estricto dentro de `elementoDe`. Las claves siguen siendo estrictas y una desconocida rechaza la llamada entera, como antes. El error del elemento ya no es el volcado JSON de `ZodError`: sale el mensaje que dice qué campo y qué se esperaba. Escenarios `lote-elemento-invalido` y `lote-providencias-elemento-invalido`, que sin el arreglo fallan con la llamada rechazada.

- **Los escaneos de MinEnergía y del Gestor se entregan como imágenes.** `lectura.ts` decidía si paginar el PDF mirando la URL de la ficha y le pasaba esa misma URL a `leerEscaneo`: en MinEnergía la ficha es HTML y en el Gestor el PDF es `norma_pdf.php?i=…`, así que un escaneo de esas dos fuentes salía solo con el aviso y 0 páginas. Ahora manda `urlPdf` —el PDF adjunto que la lectura ya encontró— y la extensión solo se mira si no lo hay. Medido el 2026-12-05 con la Resolución 83265 de 1995 de MinEnergía (5 páginas, JPEG): antes 0 imágenes, ahora las 5; escenario nuevo `minenergia-leer-83265-escaneo`.

- **`ASCII85Decode` y `ASCIIHexDecode` respetan el tope de descompresión (64 MB).** ASCII85 expandía «z» 1:4 sobre un `number[]` sin tope: un flujo de 17 MB devolvía 71.303.168 bytes y ~544 MB de heap antes de llegar al tope. Ahora los dos usan `SalidaAcotada` como Flate, LZW y RunLength y la bomba se rechaza al reservar, no después de fallar.

- **El lector de PDF resiste PDF malformados y lee dos casos que fallaban** (revisión formal del 2026-12-05). Un `/DecodeParms` con `Columns` ≤ 0 colgaba el servidor en un bucle o lanzaba `RangeError`; 15.000 corchetes anidados agotaban la pila; un flujo Flate/LZW/RunLength podía descomprimirse sin tope; ahora cada caso es un error que dice que el PDF no se puede leer, con topes medidos (128 niveles; 64 MB, frente a 14,5 MB del mayor flujo del corpus). Un PDF 1.5+ cifrado con el catálogo dentro de un `/ObjStm` ya abre (el `/Encrypt` se lee antes que `/Root`). ASCII85 y ASCIIHex ya no pierden el último grupo antes del cierre. Un `/ToUnicode` con `begincodespacerange` trocea los códigos por su longitud y un rango identidad parcial ya no fabrica letras que el PDF no trae.

- **Una lectura informa cuándo un parámetro suyo no se aplica.** `norma` con `articulos` o `seccion="historial"` ignoraba `desde` sin decirlo; un PDF escaneado ignoraba `articulos`, `buscar` y `seccion`, porque se entrega por páginas; y `jurisprudencia` con `corte="sic"` y un expediente de una sola providencia no avisaba de que `buscar` recorre el texto entero y anula `seccion`. Ahora se dice en la respuesta, con la misma frase que ya usaba `paramsLectura`.
- **El filtro local de `tema` cuenta los documentos que deja fuera por no declarar tipo y año.** `sinIdentidad` recorría la lista ya filtrada, donde por definición no queda ninguno, así que siempre valía 0 y la línea nunca salía. Ahora cuenta sobre la lista completa del tema.
- **Los avisos de `tema` en la Constitucional y la Suprema ya se leen.** «La Corte … no clasifica por tema: se buscó «…» como palabras» se construía en `listaDe` y ninguna de las dos respuestas lo imprimía, tampoco cuando la lista venía vacía. Ahora encabeza la respuesta, como en el Consejo de Estado.
- **Un JSON de la relatoría sin `data.hits` ya no se lee como «sin resultados».** La respuesta inesperada, con o sin JSON, se declara con `CanarioError`: antes una consulta de una palabra devolvía una lista vacía y el agente podía creer que no había providencias. El aviso de búsqueda flexible sigue siendo un vacío legítimo y mantiene el reintento por palabras.
- **La búsqueda flexible de la Constitucional ordena por frecuencia de verdad.** Las palabras fuera de la tabla medida comparaban con `undefined` y el comparador devolvía NaN; ahora se intentan primero (lo medido son palabras muy frecuentes) y el núcleo elegido es el de la palabra más selectiva, sin el `!` que ocultaba el hueco. Escenario nuevo con «proceso zzz»: antes se buscaba «proceso» y ahora «zzz».
- **Una página de mantenimiento con HTTP 200 no se devuelve ni se cachea.** `diagnosticarRespuesta` la reconocía y anotaba el fallo, pero el flujo seguía: se guardaba con el TTL de una norma y la segunda llamada la servía desde la caché. Ahora se trata como un 5xx: degrada a la copia anterior si existe o lanza un error que dice que el portal no está sirviendo el documento, y no se escribe copia.
- **`Retry-After` se cumple para todo el host y no se recorta en silencio.** La espera de un 429/503 dormía fuera de la cola del dominio, así que otra petición al mismo portal podía salir antes de que venciera. Ahora la pausa se anota dentro de la reserva del host y ninguna petición sale antes, incluido el propio reintento (que además respeta la petición por segundo). `Retry-After: 0` ya no se convierte en 2 s: el mínimo lo pone el ritmo. Una cabecera de más de 30 s no se recorta: no se reintenta, el mensaje dice cuántos segundos pidió el portal y el host queda en pausa. Medido el 2026-12-05 con reloj simulado: con `Retry-After: 3`, la segunda petición salía al segundo y ahora espera al tercero; con `0`, el reintento tarda 1 s y no 3 s.
- **La lectura de un PDF dice qué páginas quedaron sin texto.** Cuando la fuente de un PDF no trae el mapa de caracteres de parte de sus glifos, `norma` escribe tras la cabecera qué páginas son y el enlace `#page=N` para verlas, y la lectura del Consejo de Estado hace lo mismo con su ficha; antes el hueco se leía como si la norma dijera solo eso. Medido el 2026-12-04 sobre el PDF de la Resolución CREG 174 de 2021 (corpus del diferencial): 24 de 67 páginas con fuentes Type0 sin `/ToUnicode`. El texto que falta no se inventa.
- **La institución se honra en el Gestor Normativo.** `buscar_normas` con `institucion` y `palabras` devolvía normas de otra entidad: para MinTrabajo salía el Decreto 1083 de 2015 (personeros) y la cascada se detenía ahí. Ahora el Gestor se consulta con `entidad1`, resuelto por nombre contra su catálogo vivo (medido el 2026-12-04: «Ministerio de Trabajo» es 57 y «Ministerio del Trabajo» es 2560, dos entidades para el mismo ministerio). Medido el mismo día: `entidad1` no admite varios ids en una petición (500) ni se combina con `palabras` (0 documentos con «teletrabajo», «trabajo», «salario» y «decreto»), así que la entidad se lista sin palabras y el término se filtra en título y resumen, y la respuesta lo dice. Si la institución no está en el catálogo del Gestor (SIC, Superfinanciera, Supersalud…), ese paso se salta con una nota en vez de devolver normas ajenas.
- **`tipo` filtra en los normogramas sectoriales.** `buscar_normas` con `institucion` y `tipo` devolvía todo lo que el portal tuviera: pedir «circular» al Mintrabajo traía «Leyes 2466 de 2025». Ahora los actos se filtran por tipo compatible en todas las fuentes sectoriales (SIC, Superfinanciera, Supersalud, Mintrabajo, Mintransporte, UPME, ANH, ANLA…), tolerando el plural con que los portales rotulan («Leyes», «Circulares»).
- **`buscar_normas` lista sin palabras.** Con `institucion` (y `tipo` o `anio` opcionales) ya no exige `numero` ni `palabras`: lista lo que publica la institución, empezando por su normograma y del año más reciente al más antiguo, porque el Gestor indexa a cada entidad de forma parcial (medido el 2026-12-04: su circular más reciente del Ministerio de Trabajo es de 2018 y el portal del Ministerio publica la de 2026). Sin institución se sigue exigiendo número o palabras. Seis normogramas no pueden listar sin texto —DIAN, INVIMA, MinEducación, MinTIC, Supersalud y Cancillería—: ahora responden un error de argumento que pide palabras o número, en vez de anotarse como fallo y dejar que SUIN reciba una consulta abierta.
- **`tipo` filtra también en la DIAN y en la Supertransporte.** La DIAN ignoraba el tipo y la Supertransporte recortaba antes de filtrar: medido el 2026-12-04, «factura» en la DIAN devuelve 3.666 documentos de nueve tipos (542 oficios, 301 conceptos, 53 resoluciones y una sola circular). Ahora el buscador pide todas las coincidencias, se filtra el tipo antes de recortar y `tipo: "circular"` devuelve la circular, no los oficios.
- **Los plurales en -es de los tipos documentales.** `Informes` se normalizaba a `inform` y `tipo: "informe"` descartaba los 32 informes de la Unidad para las Víctimas; ahora solo se quita «-es» tras d, l, n, r, y, z y `Informes`, `Órdenes` y `Manuales` conservan su vocal.
- **La ANSV deja fuera los actos de personal.** Medido el 2026-12-04: «resolución 912» devolvía como único resultado un nombramiento en provisionalidad. El listado descarta los actos que reconoce el mismo criterio de la UPME (nombramientos, encargos, licencias) y la nota dice cuántos omitió: 7 en la primera página de resoluciones.
- **La búsqueda de la SIC acota años y ventana antes de salir.** `desde: 25` armaba `gte: "25-01-01"` y `pagina: 501, limite: 20` pedía `from=10000&size=20`; medido el 2026-12-04, el índice responde 400 («must be less than or equal to: [10000]») y el error se leía como un índice caído. Los años van de 1900 a 2100, `limite` y `pagina` se comprueban con `Number.isFinite` y la página máxima se dice en el error (500 con `limite: 20`).
- **La ref de la SIC se lee con espacios y prefijo.** « sic:Qk…» no perdía el prefijo y respondía que la providencia no existe; las variantes con espacios abrían claves de caché distintas para el mismo id.
- **UPME y ANH aplican el tipo antes de recortar.** La UPME pedía solo `limite` documentos y luego descartaba tipos y actos de personal (podía quedar en 0); con tipo pide su tope y recorta después. La ANH ya no ignora el tipo: lo traduce a su `?type=` cuando coincide.
- **La relatoría de la SIC se puede apagar con `FUENTES`.** No estaba en la lista de fuentes: `FUENTES="corte,suin"` seguía publicando `buscar_jurisprudencia_sic` y salía a relatoria.sic.gov.co. La clave es `sic_relatoria`, distinta del regulador sectorial `sic` (resoluciones y actos administrativos), y `jurisprudencia` con `corte="sic"` avisa cuando está desactivada.
- **El Gestor avisa de las palabras vacías al filtrar por entidad.** Con `institucion` y unas palabras que son todas vacías («de la») listaba la entidad sin decir que no había filtrado nada.
- **Consejo de Estado: `id` estable en vez de `token`.** `buscar_jurisprudencia_consejo_estado` publicaba el token de SAMAI, un JWT con caducidad de una hora que cambia en cada consulta (medido el 2026-12-03: misma providencia, `exp` 1796344749 y 1796353059). Una cita o una llamada de «trozo siguiente» guardadas dejaban de servir. Ahora cada entrada trae `id: <radicado>:<guid>` y `jurisprudencia` con `corte="consejo_estado"` recibe `id` (antes `token`): busca el radicado y lee con el token del momento.
- **El aviso de fuente degradada ya no depende del reloj.** Decía «quedan 294 s» o «se cortan 300 s» según hubieran pasado más o menos de 5 s desde el fallo, y la misma llamada respondía distinto (medido el 2026-12-03 en `npm run test:red`). Ahora anuncia la pausa fija desde el fallo.
- «Resolución CREG 174 de 2021» daba «No encontré una cita» sin consultar nada.
- El texto de la CREG abría con el menú del portal y repetía la URL tras cada párrafo; sus epígrafes acababan en «Consultar».
- La URL de una providencia ya no se repite detrás de cada párrafo: va una sola vez, en la cabecera.
- El último artículo ya no arrastra los anexos, y un documento ya no figura entre sus propias menciones.

### Rendimiento

- **La norma cargada no retiene la página de la que salió.** `titulo` y `url` son `SlicedString` de la página HTML, así que mientras la norma vivía en memoria vivía la página entera. Al aplanar los campos cortos, las tres normas de la corrida de la sonda retienen 2,79 MB en vez de 5,45 MB (medido el 2026-12-04 sobre el bundle, `MODO_RED=reproducir`); el Código de Comercio baja de 4,50 a 2,24 MB. La salida no cambia.
- **La caché HTTP en memoria tiene tope por tamaño.** 4 M de caracteres de cuerpo (≈8 MB de heap: V8 guarda en dos bytes los caracteres fuera de Latin-1) además de las 64 entradas, desalojando lo menos reciente. En la misma corrida retenía 17,19 MB; ahora retiene 4,98 MB. Lo desalojado sigue en disco con `CACHE_DIR`, así que no se pide otra vez al portal; con `CACHE_DIR=off` solo se pierde la copia en memoria.
- **La caché de normas tiene tope por caracteres.** 8 M de caracteres además de las 32 entradas: 32 normas del tamaño del Código de Comercio eran 144 MB antes de aplanar el título y 72 MB después; con el tope, la caché queda en ≈8,6 MB. Una norma desalojada se vuelve a leer del portal, o de su copia HTTP en memoria o en disco si sigue viva.

### Medido

- **La ficha de vigencia de SUIN se pide a la vez que el texto del Gestor** cuando el buscador ya dio tipo, número y año. Son dominios distintos: cada portal recibe las mismas peticiones, al mismo ritmo y una sola en vuelo. Primera consulta (medido el 2026-12-03, SUIN sin conexión): Ley 909 art. 5 de 5.040 a 3.854 ms; art. 191 del Código de Comercio de 6.611 a 3.661 ms.
- **Velocidad frente a la 1.16.2** (Ley 909 art. 5, 9.246 ms; medido el 2026-12-03 con `npm run medir`): misma sesión 7,4 ms (1.249x), proceso nuevo con caché de disco 112 ms (83x), primera consulta 5.040 ms (1,8x). **La primera consulta no puede llegar a 500x (18,5 ms):** `curl` solo tarda 0,68–0,74 s en la búsqueda del Gestor y 1,38–1,67 s en la página de la norma, unos 2,1 s de suelo sin contar el límite de una petición por segundo. De los 5.040 ms, 3.000 son el plazo de conexión a SUIN, que no acepta TCP desde la red donde se midió.

## [1.16.2] — 2026-11-19

**El Gestor Normativo, el buscador de SUIN y el Diario Oficial vuelven a responder, y los intermedios TLS que falten se descargan solos.** Sin parámetros nuevos ni retirados. **Cambio de licencia: de MIT a Apache 2.0.**

### Cambiado

- **Licencia Apache 2.0.** El `LICENSE` del repositorio pasó de MIT a Apache 2.0 (29 de octubre de 2026) y esta versión alinea `package.json`, `manifest.json`, el README y `NOTICE.md`. Las versiones anteriores siguen publicadas bajo MIT.

### Corregido

- **El Gestor Normativo y el buscador de SUIN vuelven a responder.** `funcionpublica.gov.co` pasó el 2026-11-06 a un certificado de Let's Encrypt (YR1) y `lexis.minjusticia.gov.co` sirve el suyo sin el intermedio, así que Node fallaba con «unable to verify the first certificate». Se añaden a `ca.ts` los intermedios «Let's Encrypt YR1», la raíz «ISRG Root YR» (firmada de forma cruzada por ISRG Root X1) y «Sectigo OV R36».
- **`buscar_diario_oficial` devolvía el detalle de un diario en vez del listado.** El portal renumeró un id autogenerado (`j_idt34` pasó a `j_idt35`) y el botón «Ver Diario» de la fila 0 viajaba en la búsqueda. Ahora los botones se descartan por tipo de elemento y no por número.

### Añadido

- **README, descripción y palabras clave orientados a la búsqueda:** título y primer párrafo con lo que se busca, secciones «¿Para qué sirve?» y «Preguntas frecuentes», la lista completa de fuentes, y la descripción y las keywords de npm y de GitHub.
- **Los intermedios que faltan se descargan solos.** Ante «unable to verify», el transporte lee la URL del emisor que declara el certificado del portal (AIA), la descarga y la acepta solo si la firma una raíz de Node y es una CA, y reintenta una vez. Así una rotación de certificado de un portal ya no exige publicar una versión nueva. La lista fija de `ca.ts` queda como respaldo. Medido el 2026-11-19 sin la lista fija: funcionpublica (2 eslabones), lexis y SUIN (1) responden.

## [1.16.1] — 2026-10-15

**Tres falsos que costaban caro: una sentencia declarada inexistente, el Diario Oficial caído entero y un 500 disfrazado de mantenimiento.** Sin parámetros nuevos ni retirados.

### Corregido

- **La Corte ya no declara inexistentes sentencias que existen.** La relatoría busca en TEXTO COMPLETO sobre 30 años, así que buscar una sentencia por su número devolvía las providencias que la MENCIONAN y no ella: `resolver_cita` con «T-406/92» respondía «No existe ninguna providencia con el número T-406/92 en la relatoría», que es falso. Ahora el sondeo acota la ventana a fini/ffin del año de la cita, que es lo que hace aparecer el registro. Medido el 2026-10-15: con la ventana completa fallaban «T-406/92» (51 aciertos ajenos), «T-760/08» (254), «C-355/06» (28) y «T-025/04» (314); con la del año exacto aciertan 16 de 16 sentencias y autos probados, de 1992 a 2026. No se gasta ninguna petición de más: son los mismos tres sondeos. La ruta negativa sigue intacta (`T-9999/99` y `C-9999/11` se siguen declarando inexistentes). Aviso para quien retome esto: **la relatoría responde 200 a cualquier ruta** —un soft-404 de 8,6 KB contra los 160 KB de `T-406-92.htm`—, así que la existencia no se puede deducir del código de respuesta; la prueba es que el registro aparezca en el índice.
- **`buscar_diario_oficial` vuelve a responder.** El portal rotó su certificado hoja el 2026-10-08 y lo sirve sin el intermedio, así que Node fallaba con «unable to verify the first certificate». Se añade el intermedio «SSL.com TLS Issuing RSA CA R1» a la lista de CA —la raíz que lo firma ya viene con Node— como ya se hacía con funcionpublica.gov.co, suin-juriscol.gov.co, sic.gov.co y corteconstitucional.gov.co. La verificación del certificado sigue activa.
- **Un «?» o un «&» en la búsqueda del Gestor ya no acaba en «el portal a veces está en mantenimiento».** Esos dos signos hacen que el buscador del portal responda 500 —medido el 2026-10-15, sueltos o dentro de una palabra, mientras «¿», «#» y «%» responden 200— y `limpiarTermino` ya quitaba comillas, `<>`, `;`, `%` y `\` pero no estos dos. El mensaje mandaba a reintentar para siempre en vez de decir que el término era el problema.

### Verificado

| | antes | después |
|---|---|---|
| `resolver_cita` «T-406/92» | «no existe ninguna providencia» | resuelta, con fecha, ponente y expediente |
| aciertos ajenos del sondeo (T-406/92 · T-760/08 · C-355/06 · T-025/04) | 51 · 254 · 28 · 314 | 1 · 4 · 2 · 3 |
| sentencias y autos probados que aciertan | 12 de 16 | 16 de 16 |
| peor caso de ruido del sondeo (tope 20) | 314 | 12 |
| `buscar_diario_oficial` | «unable to verify the first certificate» | responde |
| `buscar_normas` con «ÁÉÍÓÚ ¿? \<script\>» | 500 del Gestor | vacío declarado |
| suite completa | 577 de 579 | 579 de 579 |

## [1.16.0] — 2026-10-14

**SUIN-Juriscol alineado con su portal de octubre de 2026, y dos ministerios nuevos.** Medido el 2026-10-14 contra `lexis.minjusticia.gov.co/buscador/Detallado/{1,2,3}` (reglamentos técnicos, jurisprudencia y normas).

### Añadido

- **`obtener_documento` con `fuente="suin"`** (`id`, `articulo` opcional): el texto de `suin-search/api/documentos/{id}`, con el estado de su ficha, las fechas, las notas de vigencia de la norma entera y los resúmenes de modificaciones y de jurisprudencia por artículo que el visor muestra plegados (con `articulo`, solo los de ese artículo). Admite `buscar_en_texto`, `desde` y `entero`. Un id que SUIN no tiene (204) se dice como tal.
- **`mineducacion`** en `buscar_normativa_sectorial`: normograma del Ministerio de Educación Nacional (`normograma.info/men`), con el buscador `prueba-men` de Avance Jurídico (texto y año). Indexa la compilación del sector, no solo actos del MEN; corta en 10.000 resultados.
- **`mintransporte`** en `buscar_normativa_sectorial`: Ministerio de Transporte. Sin año o desde 2025, la tabla `/normatividad/actos/` (255 actos, 2025–2026); con un año de 2016 a 2024, su catálogo `/documentos/` por año (resoluciones, direcciones territoriales y decretos), con un tope de 8 peticiones por llamada y la consulta parcial declarada. Antes de 2016 solo alcanza los decretos 2008–2022 de la raíz del catálogo, y lo declara. Se descartaron el buscador del catálogo (reCAPTCHA) y el repositorio DSpace (fechas de relleno, hasta 2018).
- `test/suin-documento.ts` y `test/mintransporte-actos.ts`, sin red.
- **Actualización continua para quien usa npx.** El README y todos los ejemplos de configuración lanzan `npx -y normativa-colombia-mcp@latest`. Sin `@latest`, npx reutiliza la copia de su caché y no vuelve a mirar el registro: quien instaló una vez se quedaba en esa versión indefinidamente.

### Cambiado

- **El aviso de versión nueva cubre también los parches** (antes solo mayores y menores) y arranca en segundo plano al conectar, así que la primera respuesta de la sesión ya puede llevarlo en vez de la segunda. Sigue saliendo una sola vez, sigue callando si npm no contesta en 3 s y su texto ya no promete que npx «se actualiza sola»: indica `@latest` y, para el `.mcpb`, el enlace al último release. El estado del aviso vive en una instancia (`crearAvisoVersion`), no en variables del módulo.
- **`resolver_cita` rechaza `cita` y `citas` a la vez**, con `validar` o sin él, antes de consultar ninguna fuente («Usa cita (una) o citas (un lote), no las dos»). Antes el lote mandaba y la cita suelta se descartaba con un aviso (o en silencio, con `validar: true`).
- **El lote `citas` lleva entre 1 y 20 citas** (`MAX_LOTE`), en `resolver_cita` y en `validar_cita`. El esquema publica `minItems`/`maxItems`; un lote vacío o de 21 es un error de esquema que dice el tope. Un escrito con más citas se valida en varias llamadas.
- **La ficha de SUIN sale del índice `documents_pdn`** (103.326 documentos, cargado el 2026-10-02), filtrada a la colección de normas (`configid` 30). El anterior, `documents_stg`, se cortaba en 2020: la Ley 2124 de 2021 y la 2281 de 2023 («Declarado Inexequible») ya tienen estado. Desaparece el «no consta» con el motivo «el índice llega hasta 2020».
- **`buscar_en_suin` consulta el mismo índice que el buscador nuevo** en vez del de Azure Cognitive Search (retirado, con su api-key). El estado de cada resultado es el de la ficha, una cita escrita («LEY 909 DE 2004») sale primera y «teletrabajo» encuentra la Ley 1221 de 2008. Parámetros nuevos: `coleccion` (`normas`, `corte-constitucional`, `consejo-estado`, `corte-suprema`) y `materia` (los reglamentos técnicos van por la suya); `vigencia` admite los 12 estados del índice; `texto` es opcional si hay otro filtro. Cada resultado trae «Para leer» con `obtener_documento` y el total es el del índice. Desaparecen el rótulo «Vigencia SEGÚN EL BUSCADOR» y el aviso de que contradecía la ficha, también en `buscar_unificado`.
- **El enlace de SUIN es el visor nuevo** (`lexis.minjusticia.gov.co/minjusticia/viewDocument/{id}`): `www.suin-juriscol.gov.co/viewDocument.asp?id=` sirve una SPA vacía.
- **`resolver_cita`, ruta «no está en el Gestor pero sí en SUIN»:** devuelve el artículo pedido leído de SUIN, y su siguiente paso es `obtener_documento` con `fuente="suin"`.
- Instrucciones del servidor, `describir_fuentes`, la descripción de `buscar_normativa_sectorial` y `plugin/references/fuentes-oficiales.md` actualizados: la vigencia de SUIN ya no «llega hasta 2020», su texto se lee y los filtros de los dos ministerios nuevos se declaran.
- `datos/indice-suin.json` regenerado: 11.648 leyes (2026-10-14). `scripts/salud.ts` sondea `documents_pdn` y la API de texto en lugar de `documents_stg` y Azure.
- `test/buscar_unificado.ts` pierde las pruebas de la nota «Los resultados de SUIN no traen "Para leer"», que ya no existe.

### Corregido

- **Las fechas que ve el usuario son las de Colombia**, no las de UTC ni las de la zona del host: el pie «Consulta del…», `fecha_consulta` en json, la fecha de una copia servida sin red, el «hoy» del Diario Oficial, el año en curso por defecto de CREG, Superfinanciera y Supertransporte, y el día contra el que la vacancia decide si una norma ya entró en vigor. Antes, de 19:00 a medianoche de Bogotá la consulta salía fechada al día siguiente. Una sola función, `fechaBogota` (`src/nucleo/fecha.ts`); los timestamps técnicos de los logs siguen en UTC.
- **`expediente` ya no confirma una persistencia que no ocurrió.** Con `EXPEDIENTES_DIR`, un fallo de escritura (permisos, disco lleno, ruta que no es directorio) se tragaba y `crear`/`agregar` respondían éxito con el expediente solo en memoria. Ahora la llamada falla con el motivo y el cambio no se aplica tampoco en memoria. Cada guardado escribe en un temporal, lo sincroniza y lo renombra sobre `<id>.json`, así que un cierre a mitad deja el archivo anterior y no uno truncado.
- **Las descargas ya no escriben `.prueba-escritura`.** La comprobación previa de permisos truncaba un archivo del usuario con ese nombre y dejaba el auxiliar en la carpeta. El error de escritura se informa ahora desde la escritura real.
- **Dos escrituras simultáneas al mismo nombre ya no se pisan.** Descargas, `obtener_documento` con `entero`/`ruta_destino` y `expediente` con `exportar` reservan el nombre al abrirlo con creación exclusiva; ante un archivo existente prueban el siguiente sufijo. Antes comprobaban que el nombre estaba libre y escribían después, y dos llamadas podían elegir el mismo.
- **Superfinanciera devolvía siempre «degradada» y ningún resultado.** El portal está sano: responde `301 /10115974 → /10115974/`, `302 → loader.php` y `200`. Pero el disyuntor contaba como «bucle» (y por tanto como fallo) cualquier 301 cuyo destino solo difiere en la barra final, y las tres consultas anuales seguidas armaban la pausa de 60 s. Ahora solo es bucle el 301 cuyo destino es la misma URL pedida —el síntoma medido de SUIN—. Medido en vivo: sin filtros, 3 actos de 157 (2026); año 2024 con «riesgo», 21; año 2020, 255; el host no queda degradado.
- **«DECRETA:» y el cierre de una enumeración ya no esconden el artículo siguiente.** Cualquier línea terminada en dos puntos se tomaba por anuncio de un texto transcrito, así que el índice de artículos y `articulo()` saltaban el artículo 1 tras «DECRETA:» y, en la Ley 2281 de 2023, el 11 (el 10 lo arrastraba). Ahora la frase de los dos puntos tiene que mencionar una disposición o un cambio («artículo», «quedará», «modifica», «adiciona»…). Medido el 2026-10-14 sobre el texto de SUIN de ocho leyes (2281/2023, 2418/2024, 1437/2011, 789/2002, 1955/2019, 769/2002, 1060/2006, 2277/2022): solo se ganan artículos reales (el 1 en la 1437, la 1060 y la 2281; el 11 en la 2281) y no se pierde ninguno.
- **`consultar_vigencia` ya no da confianza alta a una ficha sin estado**: 7.854 documentos del índice de SUIN traen `estado` vacío; ahora sale «no consta», confianza baja.
- **Normogramas de Avance Jurídico (INVIMA, Supersalud, MEN): el total es lo que reúne el filtro**, no el tamaño de la página, y `solo_entidad` filtra la lista entera antes de paginar (antes devolvía páginas cortas).
- El documento de SUIN de una providencia ya no muestra el texto literal «null» de los campos vacíos del API.

## [1.15.2] — 2026-10-04

**Cada dato sale una vez por respuesta, y las 28 herramientas declaran sus efectos.** Cambio OpenSpec `optimizar-salida-y-tdqs`. Sin parámetros nuevos ni retirados, pero **cambia el formato de salida** de `resolver_cita` y de `buscar_jurisprudencia_consejo_estado` (ver **Cambiado**). Medido el 2026-10-04 con las ocho llamadas de la sesión de referencia (tres lotes de `resolver_cita` por norma, el Estatuto Tributario por su nombre, dos artículos de la Ley 769 con `contexto: false`, dos búsquedas de 10 en el Consejo de Estado y `articulos` del Decreto Ley 624), contra el servidor anterior y el nuevo a la vez: **98.990 B → 80.628 B (−18,5 %)**; las dos búsquedas del Consejo de Estado bajan un 22 % y un 29 %.

### Cambiado

- **`resolver_cita` en lote agrupa las citas por norma.** Las que resuelven a la misma norma comparten una sola ficha (título, id, vigencia, siguiente paso, URL) bajo `### <título oficial>` y una línea `Citas: …`, y sus artículos siguen en el orden pedido; las normas salen en el orden de su primera cita. Una cita que no resuelve o cuya fuente falla conserva su bloque con el motivo. El extracto de tema sale una vez por norma porque la ficha sale una vez: desaparece la línea «(Extracto de tema asociado ya emitido más arriba…)».
- **La línea `Alcance:` sale una vez, al principio de la respuesta**, también en la cita suelta (antes iba debajo de `### <cita>`). En un lote declara consultada toda fuente que alguna cita consultó y acumula el detalle («Gestor Normativo (norma resuelta ×3)»). Las citas ambiguas sin año y las sentencias que la relatoría no dejó comprobar ahora declaran el Gestor y la Corte como consultados (antes no llevaban alcance).
- **El bloque de cada artículo ya no repite `URL:`.** **Revierte** la decisión de 1.14.0 («El bloque de cada artículo lleva su URL pegada al encabezado»), por decisión expresa: con `articulos` de tres artículos, la misma URL de la norma salía cuatro veces. La URL de la norma está en la ficha, inmediatamente encima y en el mismo bloque `###`. Los artículos del Código Civil conservan la suya, que no repite la de la norma: es la página del artículo, donde el Senado anota su vigencia. `conOrigen` de `obtener_documento` no cambia.
- **`resolver_cita` con `contexto: false` omite el extracto sin añadir la nota** «(Extracto de tema asociado omitido con contexto=false…)»: quien llama ya pidió omitirlo.
- **`buscar_jurisprudencia_consejo_estado`: el token sale una vez por documento**, en una línea `token: <jwt>`, en lugar de dos (`Leerla:` con el enlace del navegador y `Texto completo:` con la llamada). El pie explica una sola vez cómo leer una providencia (`obtener_documento` con `fuente="consejo"` o el enlace del navegador). Un cliente que parseara `Leerla:`, `Texto completo:` o `token="…"` deja de encontrarlos.
- **Consejo de Estado: los documentos de un mismo radicado en la misma página comparten cabecera** (clase, fecha del proceso, sala, ponente, partes, ficha) y cada uno conserva su token y sus tesis; el conteo dice «N documento(s) de M radicado(s)» cuando no coinciden. El párrafo «UNA PROVIDENCIA PUEDE REPETIRSE ENTRE PÁGINAS» solo sale cuando la página trae alguna ya vista en esta búsqueda, y desaparece la lista de radicados del pie.
- **`expediente` con `exportar` ya no reemplaza un archivo existente:** escribe al lado con sufijo (`informe_1.md`) y dice que el original no se tocó. Lo mismo `obtener_documento` con `entero`/`ruta_destino` para `texto-<fuente>.txt`, como ya hacían las descargas.

### Añadido

- **Anotaciones MCP en las 28 herramientas** (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`, todas explícitas). Las de consulta: solo lectura, no destructivas, idempotentes y de mundo abierto. `describir_fuentes` es la única sin red. `obtener_documento` (escribe con `entero`/`ruta_destino`) y `expediente` (`exportar`) no son de solo lectura ni idempotentes, y no son destructivas porque ya no sobrescriben. `buscar_por_tema` y `explicar_relacion_tema` se declaran de mundo abierto aunque el diseño las daba por locales: el código consulta el Gestor (`gestor.tematica` cuando el índice no casa; `gestor.restrictor` siempre). Algunos clientes pedirán confirmación antes de `obtener_documento`; el modo normal, sin `entero`, no escribe nada.
- **Descripciones reescritas** a partir de las justificaciones de Glama (TDQS medio 4,35; Parámetros, 3,43): las 16 herramientas con Parámetros = 3 explican las relaciones entre parámetros que el esquema no expresa (qué parámetro manda sobre otro, cuál solo vale con otro, qué combinación activa cada modo) sin repetir los `describe()`. `resolver_cita` describe el modo `validar` y que `url` y `formato` solo valen con él; `linea_jurisprudencial` dice cuándo usar `buscar_jurisprudencia` o `resolver_cita`; `consultar_vigencia` pasa a frases cortas.

### Corregido

- **Un encabezado sin espacio («ARTÍCULO3°.») ya cierra el artículo anterior.** Con `\s+` entre la palabra y el número, el artículo 2 de la Ley 769 de 2002 arrastraba el 3 y el capítulo II. Ahora vale `\s*` seguido de un dígito, para extraer, para cortar y para el índice; «Artículos 1 y 2» sigue sin ser encabezado. Medido el 2026-10-04 sobre los 2.015 artículos del índice de cinco normas (Ley 769 de 2002, Decreto Ley 624 de 1989, Ley 1437 de 2011, Ley 488 de 1998 y Ley 789 de 2002): 2.013 se extraen idénticos y cambian 2, ambos de la Ley 769 y ambos por dejar de incluir el artículo siguiente (art. 2: 23.417 → 21.796 caracteres; art. 127: 3.328 → 2.299, ya sin el «ARTÍCULO128»). El índice de la Ley 769 gana los artículos 3 y 128.
- **El Estatuto Tributario citado por su nombre se rotula «Decreto Ley 624 de 1989»** (el título que publica el Gestor) y la respuesta deja de afirmar «No existe un «decreto 624 de 1989»», un tipo que el usuario no escribió: lo ponía la tabla de códigos para buscar. Si el usuario escribe «Decreto 624 de 1989», el aviso del tipo oficial se mantiene.
- **`analizar_conflicto`:** la errata «mencionanun» de su descripción.

## [1.15.1] — 2026-09-30

**Segunda y tercera serie de pruebas (28 herramientas, 1.14.0 y 1.15.0 publicada): 23 correcciones, casi todas falsos vacíos o etiquetas engañosas.** Cambio OpenSpec `corregir-hallazgos-segunda-serie`. Sin parámetros nuevos ni retirados.

### Corregido

- **`historial_norma` con `articulo` decía «ninguno» sobre artículos que sí llevan notas** (Ley 909, artículo 31: «Modificado por el Art. 6 de la Ley 1960 de 2019»). El filtro comparaba contra el artículo de la norma *modificadora*; ahora lee las notas del texto de ESE artículo, como ya hacían `obtener_documento historial=true` y `comparar_articulos`. Un artículo que no existe lo dice y lista los detectados; uno sin notas dice que eso no equivale a intacto. Con el artículo 6 de la Ley 1221 salen la nota de la C-337 de 2011 y la de la Ley 2466 de 2025.
- **La prosa de una ley modificatoria ya no cuenta como reforma** («…modificado por la Ley 2101 de 2021, el cual quedará así:» hacía decir a `analizar_conflicto` que la Ley 2466 de 2025 fue modificada por la 2101). Las notas del propio portal se siguen contando. `analizar_conflicto` rotula esas notas como «de cualquier artículo de la norma; las 5 primeras del documento».
- **`obtener_documento` (gestor) con `articulo` respeta `limite_caracteres` y `desde`**, con el «Trozo siguiente» ya armado. Las advertencias de vigencia se calculan sobre el artículo completo. **Cambio de comportamiento:** con el tope por defecto (8.000) un artículo de hasta 20.000 caracteres deja de salir entero.
- **`obtener_documento`: «Temas asociados (N de M)»** contaba el máximo posible en vez de los temas mostrados (con tope corto decía «7 de 7» y listaba 3).
- **Los iconos de la interfaz (`developer_guide`, `search`…) ya no se cuelan en el texto** de CREG, INVIMA y Supersalud: `cargar()` quita `.material-symbols-outlined`.
- **`resolver_cita` resuelve la Constitución por su nombre** («art. 53 de la Constitución Política», «Constitución de 1991», «la Constitución»); «Corte Constitucional» no se confunde con ella. SUIN no tiene ficha de la Constitución, así que no se le pregunta (respondía «no consta… constitucion politica 1 de 1991»).
- **`consultar_por_jerarquia`:** el nivel constitución buscaba entre las Resoluciones (`tipoANivel('constitucion')` caía en «resolucion») y su vacío afirmaba que el Gestor no cataloga la Constitución, lo cual es falso; ahora busca en el tipo «Constitución Política» y remite a `resolver_cita`. Cada nivel usa el tipo del Gestor que nombra, y el refuerzo por subtema de `buscar_normas` se comparte, así que «teletrabajo» a nivel concepto encuentra los conceptos del subtema (antes, cero).
- **`explicar_relacion_tema` sin `temsubid`** respondía con «undefined» y el esquema publicado lo declaraba opcional: `z.coerce.string()` convertía la ausencia en la cadena «undefined». Ahora es obligatorio en el esquema y se rechaza como «Falta "temsubid", que es obligatorio». Es el único campo obligatorio de las 28 herramientas con ese defecto.
- **Consejo de Estado, cero resultados:** una frase exacta sin providencias («qwertyzzz») lanzaba «el portal cambió su estructura, actualiza la extensión». SAMAI responde 200 con el armazón `ResultadoBusqueda1` y sin rótulo de paginación (medido); ahora es «cero resultados» y una frase de varias palabras sigue ampliándose a OR con aviso. El error de estructura queda para cuando falta también el armazón.
- **El aviso «el buscador une los términos con OR… el número de páginas no mide pertinencia» salía siempre** en `buscar_jurisprudencia_consejo_estado`, también con la frase exacta (826 páginas exactas frente a 15.902 en OR). Ahora lo dice la fuente según el modo. Al empezar a mostrar la nota de la fuente salió a la luz que listaba los términos exigidos como `[object Object]` (el nombre `exigidos` estaba tapado por los resultados) y que se emitía con dos resultados en vez de con dos términos; ambos corregidos.
- **Fechas rotuladas por lo que son:** en el Consejo de Estado es «Fecha del proceso» (no la de la providencia; también en `resolver_cita` por radicado), en la Corte Suprema «registrada el …» (la de carga en el índice). Ambas respuestas recuerdan que la de la providencia está en su texto. La Corte Constitucional no cambia.
- **Perfiles (`consultar_perfil`):** el ambiental recorre la primera página de las 7 secciones de Eureka (antes solo «leyes»: «licencia» daba cero), sin repetir entradas, dice cuál sección no respondió y declara su alcance; el de contratación estatal trae radicado, clase, fecha del proceso, sala, partes y ficha (antes, radicados desnudos); el de energía declara que solo revisa el año en curso y remite a `buscar_resoluciones_creg` con `anio`. Los sectores se rotulan con las fuentes que de verdad consultan (Consejo de Estado; CREG).
- **Sectorial:** la SIC excluye por etiqueta compuesta («Resoluciones, Nombramientos») y por epígrafe («Proyecto de Resolución»); dos filas sin número ya no se cuentan como «repetidas» ni salen como «Norma  de 2026»; el aviso de «portal roto» decodifica el nombre del archivo (`%201227` se leía 201227) y en Mintrabajo compara contra la celda «Norma», no contra el epígrafe (que en el Decreto 1227 cita al 1072); la ANH no imprime el «None» del portal.
- **`buscar_unificado` (perfil salud):** INVIMA y Supersalud publican el mismo normograma y el mismo acto (Circular 2 de 2000) salía dos veces, gastando el límite; ahora sale una vez, con «también en Supersalud».
- **`buscar_diario_oficial`** devuelve como máximo `limite` diarios (`limite=5` devolvía 10).
- **`buscar_en_suin`:** cuando una variante sustituye a la búsqueda («teletrabajo» → «trabajo remoto») solo se conservan los documentos que la contienen entera; antes devolvía 15 que solo decían «trabajo». El vacío conserva el aviso de que el índice tiene huecos y remite a `buscar_por_tema`.
- **Fuente degradada:** el error decía «reintentando en 60 s», una promesa que nadie cumple, y escondía la causa. Ahora nombra la causa del último fallo (HTTP 503, error de red…), dice que no se reintenta sola, cuánto queda de pausa y si la llamada no salió a la red.
- **Descripciones que afirmaban lo que ya no es cierto:** `listar_catalogos` ya no fija recuentos de tipos, entidades y temas; INVIMA y Supersalud ya no dicen «sin texto extraíble» de sus páginas HTML (se leen con `obtener_documento` y `fuente="sectorial"`).

### Hallazgos

- **Superfinanciera falla por un falso positivo del disyuntor, no por el portal ni por el certificado.** Medido con `pedir` y `MEDIR_RED=1`: las páginas anuales responden `301 /10115974 → /10115974/`, `302 → loader.php` y `200` (224–253 KB, 0,3–3 s), sin un solo error TLS. Pero `diagnosticarRespuesta` trata un 301 que solo añade la barra final como «bucle» y lo cuenta como fallo: las tres consultas anuales en paralelo suman tres fallos seguidos, arman la pausa de 60 s y el resto de la llamada muere con «degradada». La corrección (que un redirect que solo añade `/` no sea un bucle) queda pendiente de decisión: cambia una regla que `test/portal-roto.ts` fija a propósito.
- **Descartados por estar ya corregidos en 1.15.0:** `entero` y `ruta_destino` en `obtener_documento` (la unión ya los admite, `obtener_documento.ts:83-96`), y el «undefined» de un campo obligatorio *con* `.regex()` (commit 875fbde; el caso sin regex, `temsubid`, sí se corrige aquí).

## [1.15.0] — 2026-09-29

**El Código Civil se lee, el radicado de 23 dígitos se entiende, y las herramientas devuelven la cita judicial ya compuesta y datos encadenables.** Implementa el banco de ideas (`ideas.md`): 1.1, 1.2, 1.3, 2.2, 4.1, 4.2, 5.1, 5.2, 6.4, 6.5, 6.6 y 6.7; quedan sin hacer 2.1 (empaquetar el Civil y el CGP: se resolvió leyendo el Civil del Senado en vivo; el CGP ya está en el Gestor), 3.x, 6.1, 6.2 y 6.3. Dos de las premisas del banco eran falsas y se midieron antes de construir (ver **Hallazgos**).

### Añadido

- **El Código Civil (Ley 84 de 1873), artículo por artículo, desde la Secretaría del Senado.** `resolver_cita` con «art. 946 del Código Civil» devuelve el texto (muestra de 50 artículos: 48 correctos; 2 fallos del portal declarados como «no respondió», no como «no existe»). Tres salvedades que viajan en cada respuesta: el portal **solo sirve HTTP sin cifrar** (su 443 no abre) y el texto no se puede autenticar; los **apartes tachados** (inexequibles o derogados) salen entre `~~ ~~` y se avisa; las **notas de vigencia, concordancias y jurisprudencia** de cada artículo son del editor del portal y **no se reproducen**, se remite al enlace. `pedir` acepta ahora URLs `http:`. Fuente apagable: `FUENTES=-senado`. El índice del portal omite 14 artículos: 11 sí están publicados (se deduce su parte del vecino más cercano, comprobado) y 3 no están por ningún lado (264, 637, 642).
- **Radicado Judicial Único de 23 dígitos** en `resolver_cita`: se descompone (DANE, departamento, especialidad, sala, despacho, año, consecutivo, instancia) y se busca en las providencias tituladas del Consejo de Estado por SAMAI (con guiones y como frase; `porRadicado`). La corporación solo se rotula cuando los dígitos la identifican por sí mismos (`03xx` Consejo de Estado; `0203` Sala Civil de la Corte Suprema); un juzgado o tribunal (`31xx`, `23xx`…) no se llama alta corte. La Corte Suprema no permite buscar por radicado. **No da el estado del proceso.**
- **`linea_jurisprudencial`**: qué providencias citan una sentencia de la Corte Constitucional, con las SU y las C en cabeza. Sale del bloque «citaciones» de la ficha de la relatoría (`ver_modal_detalle_providencia`), no del buscador de texto completo (medido: SU-371/21 daba 1 de 10 aciertos reales por texto y 17 por ficha). Advierte que citar no es reiterar, que la lista puede estar incompleta y que topa en 100.
- **`buscar_diario_oficial`**: en qué diario salió una norma (tipo + número) o qué diarios salieron en unas fechas, por la consulta pública de la Imprenta Nacional (JSF). Medido: LEY + 2466 → diario 53.160 (25/06/2025). No da el texto (el PDF es de sesión: sin cookie, 404; hasta 15 MB), no sabe qué normas trae cada diario y `entidad` no filtra. Fuente apagable: `FUENTES=-diario`.
- **`Cita oficial:`** ya compuesta, en `resolver_cita` (sentencias de la Corte Constitucional: `Corte Constitucional, Sentencia C-337 de 2011 (M.P. Jorge Ignacio Pretelt Chaljub; 4 de mayo de 2011)`) y en la cabecera de `obtener_documento` (normas: `Ley 909 de 2004 (septiembre 23), Diario Oficial No. 45.680`). Nada se inventa: lo que la fuente no da se lista como «no consta». `src/nucleo/cita_oficial.ts` también compone las del Consejo de Estado y la Corte Suprema (sin conectar aún a sus herramientas).
- **Vigencia diferida** en la cabecera de `obtener_documento` (gestor): a partir del artículo de vigencia de la propia norma —medido sobre 20 normas reales— avisa cuando la norma rige por tramos, con plazo relativo o «AÚN NO RIGE». Solo calcula la fecha cuando el texto lo permite.
- **«Para leer»** en cada resultado de `buscar_unificado` de las fuentes cuyo texto se puede pedir (gestor, corte, DIAN, INVIMA, Supersalud): la llamada ya armada a `obtener_documento`, comprobada una por una. SUIN no lo trae (su visor está en una red privada) y la ANM tampoco (sus PDF están en un blob de Azure que `obtener_documento` rechaza por dominio).
- **`formato: "json"`** en `buscar_unificado`, `analizar_conflicto`, `historial_norma` y `resolver_cita` (con `validar: true`): el objeto de datos con `fecha_consulta`, `alcance` y `avisos`, sin cabecera ni pie.
- **`historial_norma` ordena por el año de la norma modificadora** y señala la última reforma **anotada** («no es la que rige»); los cambios sin año en la nota van aparte.
- **`comparar_articulos` con `con_reforma: true`**: contrasta lo que dispuso la última reforma anotada de un artículo con lo que el portal publica hoy. El Gestor **consolida** el texto: el «antes» no existe en sus páginas, y la respuesta lo declara. Si la modificadora solo transcribe parte (`parcial`), solo anuncia (`solo-anuncio`), no transcribe o la extracción no corresponde, no calcula un diff engañoso.
- **`CACHE_DIR`**: las copias de documentos se guardan además en disco y sobreviven a los reinicios (C-355/06, 3,4 MB: 2.278 ms → 26 ms en un proceso nuevo; con la copia vencida, 304 sin bytes). Solo documentos, tope de 500 ficheros o 256 MB, escritura atómica. Sin la variable no se toca el disco.
- **`buscar_jurisprudencia.tipos`** acepta «tutela», «constitucionalidad», «unificación» y «auto», además de las siglas.
- **`npm run salud`**: healthcheck interno (no es una herramienta MCP) que sondea en paralelo los 26 portales que consulta el servidor: OK / LENTO / MANTENIMIENTO / CAÍDO con latencia, y sale con 1 si hay alguno caído. Corrida real: 18 OK, 8 LENTO, 0 caídos.
- **Bun como alternativa opcional** (README, Opción D): el servidor construido arranca con Bun 1.4.2 con el mismo `tools/list`, las mismas respuestas y TLS íntegro, unos 40 ms antes y con 19 MB menos de memoria. Probado a mano; Node sigue siendo el runtime de referencia, el de las pruebas y el del `.mcpb`.

### Corregido

- **`corte.verificar` daba «no existe» para providencias que sí existen** (`C-331/23`, `C-033/26`): la relatoría solo las encuentra con la forma «C-331 de 2023». Se sondea también esa forma. Era el peor tipo de fallo de `resolver_cita`: una negativa falsa. `C-999/23` sigue dando «no existe», con razón.
- **`articulo()` devolvía una cita en prosa en vez del artículo pedido** cuando su número aparecía citado antes de su encabezado (Ley 789 de 2002 art. 28 devolvía la cita cruzada «Artículo 28 de la Ley 21 de 1982» del artículo 3). Ahora exige inicio de renglón. Medido sobre 14 normas y 3.397 artículos: 14 extracciones cambian, todas de «cita en prosa» a «encabezado real». Además, el anuncio de sustitución cerrado en punto («…quedará así.») se reconoce, y `Decreto Nacional 1409 de 2008` en una nota gana su año (+41 notas con año).
- **La línea de la relatoría llamaba «Magistrados» a lo que es el ponente** (238 de 240 aciertos medidos traen un solo nombre y el texto de la providencia lo declara): ahora dice «Ponente(s) (según la relatoría)».

- **`obtener_documento` rechazaba siempre `entero` y `ruta_destino`**, aunque `tools/list` los anunciaba y la 1.11.1 presentó las «descargas a ruta»: la unión por fuente, cerrada con `.strict()`, no los admitía, así que el código que decide qué fuentes se pueden descargar nunca llegaba a ejecutarse. Ahora funcionan; `test/red-v3.ts` (17 pruebas herméticas que nadie ejecutaba) entra en `npm run check`.

### Cambiado

- **Los parámetros mal escritos se corrigen o se rechazan diciendo qué valía.** `articulo: "Art. 6º"`, `"artículo 40"` o `"ARTÍCULO 3"` se reducen al número en `comparar_articulos`, `historial_norma`, `obtener_documento` y `resolver_cita.articulos` («2.4.1.2.44», «771-5» y «13A» no se tocan). Un campo que la herramienta no tiene (`limit` por `limite`, `año` por `anio`, `norma` por `cita`) **ya no se descarta en silencio**: se rechaza nombrando la clave que sobra y los campos válidos. Un campo obligatorio ausente dice «Falta "x", que es obligatorio: …» y un valor que incumple su formato, «Valor «04» no válido para "anio": Año de cuatro dígitos…», en lugar de `Required` e `Invalid`. Sobre un corpus congelado de 67 llamadas torcidas, medido sin red: aceptadas mal 11 → 0, rechazos ilegibles 13 → 0, rechazos que enseñan 55 % → 75 %. **Es el único cambio que puede romper a un cliente que enviaba campos de más.**
- **Menos peticiones a los portales.** Dos GET idénticos a la vez se fusionan en uno (3 simultáneos: 3 golpes y 3,0 s → 1 golpe y 1,0 s), y `verificar` recuerda cinco minutos si una sentencia existe: preguntar de nuevo por la misma pasa de +2 peticiones (+5 si no existe) a 0, y `resolver_cita` → `consultar_vigencia` → `resolver_cita` sobre una sentencia cuesta una sola. Lo mismo con las normas: la búsqueda del Gestor (que nueve herramientas comparten) y el «no consta» de SUIN se recuerdan cinco minutos, así que `consultar_vigencia` + `resolver_cita` sobre el Decreto 1235 de 2023 pasan de 5 peticiones a 3, y `resolver_cita` + `consultar_vigencia` + `analizar_conflicto` sobre la Ley 909 de 2004, de 9 a 7 (la misma búsqueda del Gestor se pedía tres veces). Nunca se recuerda un fallo de red ni una búsqueda vacía.
- **Arranque más rápido** (hasta la respuesta a `initialize`, A/B alternado de 42 pares, Node 25.8.1): `unpdf` va a su propio fichero, así que **`server/` deja de ser un único `index.js`** (379 → 306 ms), `node:http` se carga solo al leer del Senado (316 → 289 ms), y **`server/index.js` es ahora un lanzador** que activa la caché de compilación de Node antes de cargar el bundle (`servidor.js`): 245 → 221 ms. Esa caché ocupa unos 700 KB en el directorio temporal del sistema, se apaga con `NODE_DISABLE_COMPILE_CACHE=1` y, si no se puede escribir, el servidor arranca igual.
- **Las instrucciones del servidor pesan un 12 % menos** (10 971 → 9 635 B), que es contexto que cada sesión paga: sin la nota sobre los nombres antiguos de las herramientas de lectura y sin las viñetas que repetían las descripciones.
- **Interno.** Las 28 herramientas se declaran de una sola forma, un módulo por herramienta: `src/index.ts` pasa de 2 068 a 375 líneas y los `as never` bajan de 16 a 4. La suite e2e tardaba 121 s por un temporizador sin cancelar en el cliente de pruebas y ahora tarda 1 s. El coeficiente de Dice, que estaba escrito dos veces, está escrito una. Salen `conCache` y el presupuesto de tiempo por llamada (`conPresupuesto`, `PresupuestoAgotado`…), que nadie llamaba: 108 líneas menos entre código y pruebas.

### Hallazgos

- **La relatoría de la Corte Constitucional sí publica «citada por»**: no en el índice de búsqueda, sino en la ficha (`accion=ver_modal_detalle_providencia`, bloque `citaciones`), y sus citas salientes en `ver_providencias_relacionadas`. La premisa del banco («la relatoría publica sentencias que reiteran») era falsa, y también lo era que se pudiera armar con el buscador de texto completo.
- **`buscar_normativa_sectorial.categoria` no admite un enum**: solo la Unidad para las Víctimas la filtra, y la herramienta ya avisa cuando no se aplica. `buscar_jurisprudencia.tipos` ya era un enum cerrado: lo que faltaba eran los sinónimos.
- **SUIN-Juriscol «volviendo» (2026-09-28)**: el buscador nuevo (`lexis.minjusticia.gov.co/buscador/Detallado/1|2|3`) consulta el mismo índice de Elasticsearch que ya se usa, que **sigue llegando a 2020**; el visor de texto sigue apuntando a `192.168.x.x`. `suin-juriscol.gov.co/suin/normativahistorica` es una página de su gestor de contenidos y la API responde 404 para ese identificador. Aparte: ese Elasticsearch tiene otro índice, `documents` (76.198 documentos), con **jurisprudencia** (`CC-SENTENCIA` 7.515, `SENTENCIA` 2.689, `AUTO` 765) y campos como `normademandada` y `nombrecomun`; no se ha integrado.
- **En SAMAI la fecha es la del proceso, no la del fallo; en la Corte Suprema, la de carga**: por eso no entran en la cita oficial (5 de 5 casos con las dos fechas legibles eran distintas).
- **El radicado que aparece en un fallo de una alta corte suele ser el del juzgado o tribunal de origen**: una tabla de corporaciones medida «por dónde aparece» rotulaba como Corte Suprema al Juzgado 38 Civil del Circuito de Bogotá. Se corrigió antes de integrarla.

### Verificado

Medido el 2026-09-29. `npm run typecheck` y `npm run lint` limpios. `SIN_RED=1 npm test`: 374 pruebas, 324 pasan, 50 saltadas (red), 0 fallos (el recuento de `FUENTES` pasó a 13 fuentes). `npm run test:e2e` con red: 43/43; la cota de `limite_caracteres` sube de 5.000 a 6.000 porque la cabecera (cita oficial, vigencia diferida, alcance con dos fuentes más) pesa más. `test:red`: 68/68 (la primera corrida dio 14 fallos: 1 era la misma cota y 13 fueron transitorios de red; repetida, 68/68). `tools/list`: 28 herramientas, 41.862 B (eran 26 y 36.803 B: +5.059 B, casi todo `linea_jurisprudencial`, `buscar_diario_oficial` y el parámetro `formato`); con `-creg,-anh,-upme,-anla,-sectorial` 23 y 34.493 B; con `corte` 18 y 26.590 B.

### Pendiente

- Sin publicar: no hay commit, etiqueta, release ni `npm publish` de estos cambios (ver `publicar-cada-version`).
- `cita_oficial` del Consejo de Estado y de la Corte Suprema, y la vigencia diferida en `consultar_vigencia`, están escritas y sin conectar.
- Índice `documents` de SUIN (jurisprudencia) sin integrar.

## [1.14.0] — 2026-09-24

**Cierre del 2026-09-24: los pendientes que dejó la auditoría, y SUIN-Juriscol, que volvió con otro portal.** El operador elige qué fuentes consulta al instalar; la Corte Suprema y el Consejo de Estado rotulan cada pasaje con su parte de la providencia; la vigencia sale de la ficha nueva de SUIN, decretos incluidos; la revalidación condicional está medida portal por portal y corregida; un `tipo_documento` que no existe se rechaza antes de buscar. Las tres entradas del 2026-09-16 que siguen debajo se publican con esta versión.

### Añadido

- **`FUENTES`: el operador elige qué fuentes consulta, al instalar.** En la extensión `.mcpb` es el campo «Fuentes»; por npm, la variable de entorno. Dos formas sin mezclar: las que se quieren (`corte,suin`) o las que se quitan (`-creg,-anh,-upme,-anla,-sectorial`). Una fuente apagada **desaparece** de `tools/list` y su valor sale de los enums de las herramientas que cubren varias (`obtener_documento.fuente`, `buscar_unificado.fuentes`, `consultar_perfil.perfil` y el nivel `jurisprudencia` de `consultar_por_jerarquia`): la llamada a una fuente apagada no se puede ni escribir, la rechaza el esquema. Las herramientas compartidas que la tocarían por dentro (`resolver_cita`, `consultar_vigencia`, `analizar_conflicto`) dejan de consultarla diciéndolo, la línea de alcance separa `NO consulté …` de `Desactivadas en esta instalación, no consultadas: …`, las instrucciones del servidor nombran lo apagado, y `describir_fuentes` sigue describiendo las fuentes apagadas, marcadas. El Gestor Normativo no se puede apagar: es el corpus de `resolver_cita` y de las herramientas V2. Una clave mal escrita **impide arrancar** con el motivo en una línea (`FUENTES="cort": "cort" no es una fuente que se pueda elegir…`) en vez de dejar la instalación sin una fuente sin avisar. Es el patrón de `EXPEDIENTES=1` generalizado, y sustituye a la consolidación de las sectoriales que se decidió no hacer.

  | `FUENTES` | Herramientas | `tools/list` |
  |---|---|---|
  | vacía (todas) | 26 | 36.803 B |
  | `-creg,-anh,-upme,-anla,-sectorial` | 21 | 29.434 B (−20,0 %) |
  | `corte` | 17 | 23.282 B (−36,7 %) |

- **`consultar_perfil` declara su alcance**, que era la única de las 26 que no lo hacía: cada perfil sabe qué fuente consulta y lo dice delante, con cuántos resultados trajo.

### Cambiado

- **SUIN-Juriscol cambió de portal, y la vigencia sale de su ficha nueva, para leyes y decretos.** Desde el 2026-09-16 `www.suin-juriscol.gov.co` es una SPA que sirve la misma página vacía de 4.758 bytes a cualquier ruta, `viewDocument.asp` incluida: la ficha HTML que se leía ya no existe, y la prueba de humo que la leía pasó de saltarse a fallar. La ficha sale ahora del índice de Elasticsearch que consulta el buscador nuevo del portal (`lexis.minjusticia.gov.co`), público y sin clave, pedida por tipo, número y año. Su `estado` **es** el campo de la ficha: la Ley 74 de 1923 da «Derogado» (el índice de Azure dice «Vigencia en Estudio») y la Ley 1541 de 2012 «Vigencia en Estudio». Y trae **64.792 decretos**, que el índice empaquetado casi no tenía: el Decreto 1083 de 2015 pasa de «no consta» a «Vigente». `suin.vigencia()` y `suin.fichaDirectaDecreto()` se funden en `suin.ficha()`, con tres estados (ficha / no consta / ficha caída) y la identidad comprobada por número, año y tipo o subtipo; `consultar_vigencia` pierde la rama de confianza «media», que existía porque la vía de las leyes era otro índice que contradecía a la ficha.
- **Dos límites del portal nuevo, medidos y declarados en la respuesta.** Su índice **llega hasta 2020** (el año más alto con documentos es 2020, con 737; la Ley 2124 de 2021 no está): una norma posterior sale «no consta» diciendo por qué, sin cortar por año en el código, para que lo reciente se lea el día que lo carguen. Y el **texto** ya no se puede leer desde fuera: el visor nuevo lo pide a `http://192.168.8.64:10015` y los enlaces del buscador apuntan a `http://192.168.8.145`, direcciones privadas; con un navegador la página carga y el cuerpo queda con 0 caracteres. `resolver_cita` entrega la ficha, el estado y el enlace clásico, y dice que el artículo pedido no se puede devolver.
- **`scripts/generar-indice-suin.ts` pagina el índice del portal en 12 peticiones** en vez de abrir 11.700 páginas durante tres horas, y **fusiona** con el índice anterior: el nuevo llega hasta 2020 y el crawl viejo tenía 606 leyes de 2021 a 2023 que no se tiran. El id es `visualizacion`, el clásico; el `id` del índice nuevo difiere en uno para 619 leyes. `datos/indice-suin.json`: 11.613 leyes, generado el 2026-09-24.
- **La revalidación condicional pregunta por fecha antes que por ETag.** Medido portal por portal (tabla en `src/nucleo/cache.ts`): la Corte, la DIAN, la CREG, la Supersalud y el INVIMA publican `ETag` y `Last-Modified`; el Gestor ninguno. El ETag de IIS cambia según el nodo de la granja que conteste (`"62318d036a9cc1:0"` y `"80aa1d036a9cc1:0"` para el mismo archivo de la Corte): `If-None-Match` acertó 6 de 7 en la Corte, la DIAN y la CREG y 0 de 7 en la Supersalud, mientras `If-Modified-Since` dio 304 en todas. Se manda solo la fecha —con `If-None-Match` presente el servidor ignora la fecha (RFC 9110 §13.1.3)— y el ETag queda para quien no publique fecha. De punta a punta, con la copia vencida: la Corte y la DIAN revalidan con 0 bytes; el Gestor vuelve a bajar sus 222.021.
- **El Código Civil ya tiene ficha en SUIN, pero no texto.** `resolver_cita` da su estado cuando SUIN responde; el aviso de ausencia dice ahora que lo que falta es el texto.

### Corregido

- **`obtener_documento(fuente="suprema"|"consejo")` rotula cada pasaje con su parte de la providencia**, como la Corte Constitucional: `Estructura:` en la cabecera, `[aclaración de voto — FERNANDO CASTILLO CADENA]` delante de cada pasaje, el aviso cuando salen de partes distintas y `seccion` admitido en las tres. Un solo camino para las tres cortes (`leerProvidencia`): el error que evita es el mismo y los encabezados también. Medido sobre doce providencias reales: el Consejo usa las mismas formas que la Corte; la Suprema escribe a veces el encabezado con dos puntos (`RESUELVE:`, casación penal 22186 de 2004) o con apellido (`ANTECEDENTES RELEVANTES`, ATP284-2021), y pone el nombre del firmante en el renglón siguiente al voto con `Magistrado` debajo (SL4068-2022). Lo que precede al primer encabezado se rotula `encabezado de la providencia (corporación, partes y proceso)`: en esas dos cortes no hay relatoría delante. Sin regresión en la Corte Constitucional: SU-371/21, T-099/24, T-015/22, C-355/06 y SU-020/22 dan 9, 7, 5, 9 y 7 tramos y 4, 2, 0, 4 y 2 firmantes, lo mismo que la tabla de abajo.
- **`buscar_normas` con un `tipo_documento` que no existe ya no busca sin el filtro.** Antes el portal buscaba sin él y devolvía normas de todos los tipos con el aire de estar filtradas, y el aviso quedaba en una nota. Ahora se valida contra el catálogo vivo del Gestor —el mismo que usa la búsqueda, cacheado: no cuesta una petición más— y se rechaza antes de buscar, con los tipos que publica hoy (27, medido el 2026-09-24). No se cierra en un enum porque la lista la sirve el portal y un enum la haría envejecer.
- **Dos pruebas del arnés de LLM que no podían pasar**: buscaban `Gestor (` y `SUIN (` donde la línea de alcance escribe `Gestor Normativo (` y `SUIN-Juriscol (`.

### Verificado

Medido el 2026-09-24 con el bundle compilado.

| Qué | Resultado |
|---|---|
| `npm run typecheck` · `npm run lint` | limpios |
| `npm test` | 203 pruebas · **203 pasan** · 0 saltadas (la de SUIN ya no se salta) |
| `npm run test:e2e` | 43 pruebas · **43 pasan** |
| `npm run test:red` | 68 pruebas · **68 pasan** |
| `npm run test:llm` | 13 pruebas · **13 pasan** |
| Barrido LLM, familia 1 | **30/30** |
| Barrido LLM, familia 2 | todas las reglas aplicables pasan |
| Los 8 recorridos | 19 llamadas · 23 peticiones HTTP · **7 de 8 llegan** (era 6; el 3 no, ver Pendiente) |
| `tools/list` con todas las fuentes | 26 herramientas · 36.803 B |
| `FUENTES` inválida (`cort`, `corte,-suin`, `-gestor`) | no arranca, con el motivo en una línea de stderr |
| `.mcpb` | `npx @anthropic-ai/mcpb validate manifest.json`: el esquema pasa con `user_config.fuentes` |

No medido: la familia 3 del barrido (el juez).

### Pendiente

- **El recorrido 3 («¿está vigente el Decreto 1235 de 2023?») sigue sin llegar, ahora por el límite de 2020 del índice de SUIN**, no porque el portal esté caído. La respuesta es la correcta —«no consta», diciendo por qué—; lo que falta es el dato en la fuente.
- **El texto de los documentos de SUIN**, mientras el portal lo sirva solo dentro de la red del Ministerio.
- `buscar_jurisprudencia.tipos` y `buscar_normativa_sectorial.categoria` siguen siendo texto libre.

---

**Un pasaje de una providencia ya dice de qué parte del fallo sale.** Una sentencia no es texto plano: es la mayoría, y después los votos de quienes no la comparten. Devolverlos indistinguibles es la vía directa a atribuirle a la Corte lo que dijo un magistrado a título propio, y el error no se ve, porque el texto es auténtico.

### Corregido

- **`obtener_documento(fuente="corte")` rotula cada pasaje con su parte de la providencia.** Medido en la SU-371/21: `buscar_en_texto: "instigar"` devuelve tres pasajes, uno en las consideraciones (car. 142.092) y dos en la aclaración de voto de la magistrada Ortiz Delgado (155.175 y 157.770). Salían sin distinguir, y los de la aclaración se citaron como doctrina de la Sala Plena en un memorial que iba a radicarse. Ahora cada pasaje va precedido de `[consideraciones de la mayoría]` o `[aclaración de voto — GLORIA STELLA ORTIZ DELGADO]`, y cuando los pasajes salen de partes distintas la respuesta lo advierte arriba, antes de los pasajes.

- **`seccion: "decision"` deja de tragarse los votos y las notas.** En la SU-371/21 devolvía 52.659 caracteres: desde el encabezado "DECISIÓN" hasta el final del documento, con las cuatro aclaraciones de voto completas dentro. Ahora devuelve 1.365, que es la decisión. La causa era que el corte se hacía en el siguiente encabezado conocido y los votos no estaban entre los conocidos.

- **El aparato de notas al pie se separa.** En la T-015/22 son 34.436 caracteres, el 21 % del documento, que viajaban rotulados como parte de la decisión. Se detecta por el último `[1]` a renglón propio del último 40 % del documento, y solo si le siguen cinco llamadas más: sin las dos condiciones, un `[1]` de referencia dentro del cuerpo se llevaba media providencia.

### Añadido

- **`seccion` admite `salvamentos`, `aclaraciones`, `notas` y `encabezado`**, además de las tres que ya había. Los votos se devuelven todos, cada uno bajo su rótulo con el nombre de quien lo suscribe.

- **La cabecera de toda respuesta de la Corte declara la estructura del documento**, con cada tramo y su tamaño: `encabezado de la relatoría (tema y síntesis) (4.505 car.) · antecedentes (35.041 car.) · consideraciones de la mayoría (103.500 car.) · decisión (1.350 car.) · aclaración de voto — PAOLA ANDREA MENESES MOSQUERA (2.373 car.) · …`. Sirve para saber a qué se está entrando antes de pedirlo.

- **`mapaDeSecciones()` y `etiquetaEn()` en `src/nucleo/parse.ts`**: la estructura completa de una providencia en tramos contiguos y sin huecos, cada carácter en exactamente un tramo. `seccion()` pasó a construirse sobre el mapa en vez de tener su propia lógica de corte, así que hay un solo camino y no dos.

- **`fragmentos()` devuelve `inicios`**, la posición de la primera coincidencia de cada ventana. Es lo que permite rotular un pasaje sin volver a buscar. Se usa la posición de la coincidencia y no la de la ventana, porque el contexto de 400 caracteres puede haber cruzado una frontera de sección.

### Verificado

Medido el 2026-09-16 contra las providencias reales descargadas de la relatoría, con `npx tsc --noEmit` limpio:

| Providencia | Caracteres | Tramos detectados | Firmantes recuperados |
|---|---|---|---|
| SU-371/21 | 195.706 | 9 | 4 de 4 aclaraciones |
| T-099/24 | 140.646 | 7 | 1 salvamento y 1 aclaración |
| T-015/22 | 164.003 | 5 | sin votos, correcto |
| C-355/06 | 1.744.595 | 9 | 4 de 4, incluido el voto conjunto |
| SU-020/22 | 1.851.581 | 7 | 2 de 2, incluido el voto conjunto |

Invariantes comprobados en las cinco: el mapa empieza en 0, termina en el último carácter y no deja huecos ni solapes entre tramos.

Dos formas de encabezado que rompían el reconocimiento y quedaron cubiertas: el encabezado partido por renglones (`ACLARACIÓN\nDE VOTO DEL MAGISTRADO`, SU-371/21 car. 146.769) y el voto conjunto, donde los nombres van separados por "Y" y un renglón en blanco (SU-020/22: `PAOLA ANDREA MENESES MOSQUERA Y GLORIA STELLA ORTIZ DELGADO`).

El nombre del firmante degrada a cadena vacía sin romper nada: saber que un pasaje sale de un voto particular ya evita el error de atribución, y el nombre es precisión añadida, no el requisito.

### Pendiente

- El rotulado es solo para la Corte Constitucional. — **Resuelto** en la 1.14.0, para la Corte Suprema y el Consejo de Estado, sin tipo común en `evidencia.ts`: la procedencia es la misma estructura de tramos para las tres cortes, y un tipo más no añadía nada que el mapa no diera.

---

**Auditoría del 2026-09-16, tres frentes en paralelo: una llamada imposible falla antes de tocar la red, una descarga repetida se sirve de copia, y un artículo que remite a un documento que este servidor no tiene lo dice en vez de callarlo.**

Los tres agentes trabajaron sobre ficheros disjuntos y **ninguno llegó a escribir su informe** (ver «Estado de la auditoría» al final): lo que sigue son los cambios que sí quedaron en el árbol, medidos y verificados por el cierre. **Las cifras de esta entrada son las de ese momento**: la «Segunda pasada» de más abajo las mejora y resuelve cuatro de sus seis pendientes, que quedan marcados como tales para que esta lista no siga afirmando lo que ya no es cierto.

### Corregido

- **`obtener_documento` dice qué falta, qué sobra y el ejemplo mínimo que funciona, y lo dice antes de salir a la red.** Las siete fuentes comparten un esquema plano de 18 propiedades donde solo `fuente` es obligatorio, así que la combinación inválida se podía escribir y el error llegaba en ejecución. Ahora el mensaje nombra los dos lados del error y la fuente concreta: `Hace falta sala. Cada valor de "fuente" exige lo suyo (gestor→id, corte→ruta, suprema→ruta+sala, consejo→token, dian→link, creg→ruta, sectorial→entidad+url). Ejemplo mínimo que funciona: {"fuente":"suprema","ruta":"<la de buscar_jurisprudencia_suprema>","sala":"Laboral"}`. Y cuando se pasa un parámetro de otra fuente lo dice —`sobra ruta (es de corte)`— en vez de descartarlo en silencio, que era el peor resultado posible: quien llamaba no deducía que se había equivocado de parámetro, deducía que no había resultados.
  - **No se pudo expresar como unión discriminada**: el SDK publica un `inputSchema` plano. Medido sobre el `tools/list` real: `obtener_documento` sigue con 18 propiedades y solo `fuente` obligatoria. El sustituto aplicado es la validación temprana con mensaje que enseña.
- **Cada recorrido de la auditoría se midió de punta a punta y los ocho siguen ahí** (`test/recorridos.ts` + `scripts/medir.ts --recorridos`). Tres de los ocho costaban peticiones HTTP de más para devolver lo mismo.

### Añadido

- **`consultar_perfil.perfil` y `describir_fuentes.fuente` dejan de ser texto libre y pasan a enum cerrado.** Un modelo que conoce el dominio pero no el esquema escribía el sinónimo plausible y se llevaba un vacío; ahora el rechazo nombra los valores válidos y no toca la red. Quedan abiertos `buscar_normas.tipo_documento`, `buscar_jurisprudencia.tipos` y `buscar_normativa_sectorial.categoria`.
- **La respuesta declara a qué documento externo remite un artículo, aunque no lo tenga.** El numeral 1.16 del artículo 2.4.1.2.44 remite al *Manual de Uso, Manejo y Recomendaciones de Medidas de Prevención y Protección* de la UNP, que decidía el punto central de un caso real y no está en ninguna fuente del servidor. Ahora se dice: «Este artículo remite a un documento externo: «…». Esta herramienta NO lo consulta». Detectar la remisión es barato; conseguir el documento es otro proyecto.
- **Caché con TTL por clase de norma y revalidación condicional.** El TTL no es único porque las normas no envejecen igual: la Constitución casi no cambia, un decreto de este año puede cambiar mañana. `claseDeNorma()` lo deriva del tipo y el año, que el servidor ya conoce. Con copia en memoria y `cabecerasCondicionales()` se manda `If-Modified-Since`/`ETag` donde el portal lo soporte.
- **Respuesta degradada y rotulada**: cuando la fuente no responde y hay copia, se devuelve la copia **diciéndolo** y con la fecha de la copia. Sin el rótulo no se sirve: una degradada muda es peor que un vacío.
- **Presupuesto de tiempo por llamada** (`conPresupuesto`, `presupuestoRestante`): una llamada que tarda noventa segundos y luego falla es peor que una que a los diez devuelve lo rotulado que alcanzó a reunir.
- **Seams de diagnóstico por variable de entorno**: `FUENTE_CAIDA=host` simula el portal caído y `TTL_COPIA_MS` fuerza el vencimiento de las copias. Es lo que permite probar la degradación sin esperar a que un portal público se caiga de verdad.
- **El arnés de fallos de LLM** (`test/red-llm.ts`, `scripts/barrido-llm.ts`): tres familias —la llamada verosímil y equivocada generada del JSON Schema publicado, nueve reglas sobre el texto de una respuesta correcta, y el juez. `scripts/barrido-disruptivo.ts` no se toca: cubre otra clase y sigue haciendo falta.

### Verificado

Medido el 2026-09-16 con el bundle compilado, `npm run check` y `npm run test:red`.

| Qué | Antes | Después |
|---|---|---|
| `tools/list`, JSON compacto | 38.545 B | **36.431 B** (−5,5 %) |
| `tool.description` | 14.983 B | **12.885 B** (−14,0 %) |
| `.describe()` de parámetros | 7.920 B | 7.559 B |
| ~tokens por sesión (b/4) | 9.636 | **9.108** |
| Herramientas | 26 | 26 (sin consolidar) |
| Los 8 recorridos: peticiones HTTP | 27 | **22** (−18,5 %) |
| Recorrido 1 (art. 2.4.1.2.44 del D. 1066) | 6 HTTP · 10.054 ms | **3 HTTP · 6.401 ms** |
| Recorrido 5 (remisión del numeral 1.16) | no llegaba | **llega** |
| `npm test` | — | 194 pruebas, 193 pasan, 1 saltada |
| `npm run test:e2e` | — | 43 pruebas, 42 pasan, 1 saltada |
| `npm run test:red` | — | 68 pruebas, 68 pasan |

El barrido de fallos de LLM: **familia 1, 27/30**; **familia 2**, la regla 5 (alcance declarado) falla en los 8 recorridos; **familia 3**, el juez acierta la vigencia (`NOSESABE`, la regla que más importa) y la remisión, y **falla la verificación negativa**: ante un decreto y una sentencia inventados contesta `NOSESABE` donde la respuesta correcta es `NO`.

### Pendiente

> **Cuatro de estos seis se resolvieron el mismo día, en la «Segunda pasada» de
> más abajo, y uno se decidió NO hacer.** Se marcan en vez de borrarlos para que
> la lista no siga afirmando cosas que ya no son ciertas.

- **`resolver_sentencia` no existe.** — **Resuelto**, y sin herramienta nueva: verificar una sentencia por su número quedó dentro de `resolver_cita`, que ya era quien resolvía las citas de sentencia. Una herramienta más solo para esto habría engordado el catálogo. Lo que faltaba no era la herramienta, era que la relatoría no se estaba consultando con la forma con la que indexa. Ver «Segunda pasada»: el defecto real estaba en `porSentencia`. Verificar una sentencia por su número sigue costando pasar por `buscar_jurisprudencia`, que indexa texto completo: `termino: "SU-371"` devuelve diez providencias —C-034/96, C-278/19…— y **ninguna es la SU-371/21**, todas marcadas «⚠ no menciona el término». La encontró el segundo intento, por materia. Con él viene la verificación negativa, que es lo que hace que el juez conteste `NO` en vez de `NOSESABE`.
- **Fallo de identidad latente en la vigencia de decretos.** — **Resuelto**: `fichaDirectaDecreto` ya compara número Y año. `fichaDirectaDecreto` (`src/fuentes/suin.ts`) tomaba el primer resultado que empezara por «Decreto» **sin comparar número ni año**: medido contra el índice de Azure, `"Decreto 1235 de 2023"` devuelve `DECRETO 1235 DE 1952`, `DECRETO 1235 DE 1982`, `DECRETO 2023 DE 1952`… y `$filter=titulo eq 'DECRETO 1235 DE 2023'` devuelve `{"value":[]}`. Hoy falla porque **SUIN está caído** (todas las rutas, incluida la portada, responden 301 desde nginx con `Location` idéntica); el día que vuelva, esa ruta ya no devolvería la vigencia de un decreto de 1952 para uno de 2023.
- **Ninguna respuesta declara qué fuente consultó y cuál no** (regla 5), ni encadena siempre el paso siguiente con la llamada literal, ni devuelve el asa del trozo siguiente ya calculada. — **Resuelto**: la línea `Alcance:` va delante en las 26 herramientas y `resolver_cita` termina con el paso siguiente escrito para copiarlo. El asa del trozo siguiente ya la daba `obtener_documento` desde antes.
- **Las seis herramientas sectoriales no se consolidaron.** — **Decidido no hacer**, y no por el riesgo: cada fuente tiene un dominio distinto —la SIC reúne fallos contra empresas, la CREG tarifas de energía— y lo que hace que el modelo elija bien es la descripción de cada una, que es justo donde vive el ahorro que se buscaba. Ver «Decidido no hacer» en la segunda pasada, y la vía que lo sustituye. Miden 9.161 B = 25 % del payload; `texto` es el único parámetro común a las seis y la condición era no perder ninguna advertencia por entidad.
- **La revalidación condicional no se comprobó contra los portales**: `cabecerasCondicionales()` existe, pero qué portal emite `ETag` o `Last-Modified` **no se midió**. — **Resuelto** en la 1.14.0: medido portal por portal, y corregido el orden de los validadores.
- **El rotulado de procedencia sigue siendo solo de la Corte Constitucional**: la Suprema y el Consejo de Estado devuelven pasajes sin decir de qué parte de la providencia salen. — **Resuelto** en la 1.14.0.

### Estado de la auditoría

Tres subagentes en paralelo sobre ficheros disjuntos (A: `http.ts`/`cache.ts`/`portal-roto.ts`; B: `index.ts`/`herramientas/*`; C: `fuentes/*`/`parse.ts`). Un reinicio del equipo los cortó a media tarea y **ninguno escribió `INFORME-A.md`, `INFORME-B.md` ni `INFORME-C.md`**, así que las cifras de arriba son las que el cierre midió sobre el árbol, no las que ellos reportaron. Tres choques al compilar junto, todos de expectativa y no de comportamiento: dos pruebas de smoke ancladas al contrato viejo de `seccion()`, y cuatro regex de `test:red` que buscaban en minúscula un mensaje que ahora empieza por mayúscula.

---

**Segunda pasada del 2026-09-16: lo que la auditoría dejó pendiente.**

**La SU-371/21 no se encontraba, y no era culpa de la búsqueda por materia.** La relatoría indexa esa sentencia como `SU371/21` —sin guion— y devuelve su número como `SU.371/21` —con punto—, mientras `porSentencia` comparaba quitando solo espacios y puntos: `SU.371/21` nunca casaba con `SU-371/21`. Medido hoy contra la API real, las C y las T sí casan con guion y las SU **solo** sin él, así que ninguna forma sola basta. Con las dos formas y una identidad que quita `-`, `.` y `/`, `resolver_cita("SU-371/21")` devuelve la providencia en dos sondeos.

Ese arreglo era la puerta de todo lo demás: sin poder encontrar una sentencia que existe, convertir el «no está» en un «no existe» habría fabricado el error que más daño hace —un no seguro y falso—. Con él, la negativa ya se puede afirmar.

### Corregido

- **`resolver_cita` da un no duro para una sentencia que la relatoría no tiene**, en vez de caer a la rama del Gestor —que no publica sentencias— y salir por un «No encontré la cita» que obliga a quien pregunta a decidir entre «no existe» y «no supe buscarla». Ahora: «No existe ninguna providencia con el número SU-999/99 en la relatoría de la Corte Constitucional», con los términos sondeados a la vista y el paso siguiente si lo que se buscaba era por materia. Y si la relatoría no responde, dice que no se pudo comprobar en vez de insinuar una ausencia.
- **`consultar_vigencia` deja de mandar las sentencias a SUIN.** Una cita como «C-377 de 2000» resolvía contra el corpus de vigencia y devolvía «no consta (ficha caída)», que se lee como un fallo de la fuente y no distingue «no existe» de «la fuente falló». Ahora una sentencia se verifica contra la relatoría: existe (cosa juzgada, con la URL), no existe (negativa dura) o no se pudo comprobar.
- **`fichaDirectaDecreto` compara número Y año.** Tomaba el primer resultado que empezara por «Decreto»: medido contra el índice real, `"Decreto 1235 de 2023"` devuelve `DECRETO 1235 DE 1952`, `DECRETO 1235 DE 1982` y `DECRETO 2023 DE 1952`, así que habría publicado la vigencia de un decreto de 1952 para uno de 2023, con su fecha y su descargo impecables. Hoy el fallo está tapado porque **SUIN responde 301 a todas las rutas, incluida su portada**: el día que vuelva, esa ruta ya no miente. Acepta `Decreto`, `DECRETO LEY`, ceros a la izquierda y coletillas tras el año, y lo que no casa devuelve `no-consta`.
- **`listar_catalogos` dice cuál parámetro sobra y de qué catálogo es.** `catalogo="tipos"` con `numero="9999"` ignoraba el número y devolvía los 29 tipos con el mismo aire que si el filtro se hubiera aplicado: quien llamaba deducía que no había resultados, no que había pasado el parámetro a otro catálogo.
- **El bloque de cada artículo lleva su URL pegada al encabezado.** El articulado trae líneas en blanco dentro, así que un `URL:` al pie quedaba en otro párrafo y el fragmento citable se copiaba sin su origen. Lo mismo en `obtener_documento`, donde el origen se pegó a cada bloque citable (`conOrigen`).
- **`expediente` con un id inexistente ya no crea nada en silencio**, y `crear` con id dice de dónde salen los ids.

### Añadido

- **Toda respuesta declara su alcance, delante**: `Alcance: consulté Gestor Normativo (12 documentos). NO consulté Corte Constitucional, Corte Suprema, Consejo de Estado, DIAN, SUIN-Juriscol, CREG, ANH, UPME, ANLA, reguladores sectoriales.` Es la mitad útil del dato: un vacío en una fuente no es el vacío de las demás, y sin la lista quien lee tiene que adivinar si el hueco es del corpus o de su pregunta. Va en las 26 herramientas, con la verdad de cada rama —incluidas las que no llegaron a consultar nada— y con el detalle de lo que cada una encontró.
- **La llamada siguiente, escrita para copiarla.** `resolver_cita` termina con `Siguiente paso: el articulado, con obtener_documento con fuente="gestor", id="31431"`. El id ya estaba en la respuesta, pero convertirlo en la llamada siguiente obliga a recordar el nombre de la fuente y del parámetro.

### Verificado

Medido el 2026-09-16 con el bundle compilado.

| Qué | Antes | Después |
|---|---|---|
| Familia 1: la llamada verosímil y equivocada | 27/30 | **30/30** |
| Familia 2: las nueve reglas, 8 respuestas reales | regla 5 fallaba en 8/8 | **todas las reglas aplicables pasan** |
| Familia 3: el juez | 3 de 5 | 3 concluyentes, todas ✓ (2 no medibles, ver abajo) |
| Los 8 recorridos: peticiones HTTP | 22 | **21** |
| Caracteres de los 8 recorridos | 65.001 | 76.443 (más alcance y más paso siguiente) |
| `npm test` | — | 194 pruebas, 193 pasan, 1 saltada |
| `npm run test:red` | — | 68 pruebas, 68 pasan |
| `npm run test:e2e` | — | 43 pruebas, 42 pasan, 1 saltada |

**El juez no es determinista, y eso obligó a cambiar el arnés.** Sobre el MISMO texto, tres llamadas seguidas dieron `NO, NO, NO` en una tanda y `NOSESABE` en otra. Con un solo veredicto, el ruido del juez se reportaba como defecto del servidor: es lo que pasó con «¿existe la SU-999 de 2099?», que dio `NO` y `NOSESABE` con textos casi idénticos. Ahora se pregunta tres veces y se exige **unanimidad**; un caso sin acuerdo se declara y no se juzga.

**Dos casos de la familia 3 quedan como no medidos, y por razones distintas:**

- **El decreto inventado**: la inexistencia de un decreto solo la puede negar SUIN, y SUIN está caído. `NOSESABE` es la respuesta correcta hoy —la respuesta no puede afirmar que no existe, solo que no se encontró—, así que contarlo como fallo sería culpa del portal, no del servidor. El caso sigue armado y se medirá solo cuando SUIN vuelva.
- **La sentencia inventada**: el servidor da la negativa dura y correcta, pero el juez no sostiene un veredicto sobre ella. No es medible con este juez.

### Decidido no hacer

- **Consolidar las seis herramientas sectoriales en una con parámetro `entidad`.** Y la razón no es el riesgo, que era la mía: es que el plan está mal de fondo. La SIC reúne fallos contra empresas, la CREG tarifas de energía y la ANH actos de hidrocarburos; el contexto de cada una es distinto, y lo que hoy hace que el modelo elija bien es la descripción de cada herramienta. El ahorro de payload que se buscaba vive justamente ahí —3.219 B de los 9.161 B son descripciones—, así que fusionarlas obliga a elegir entre no ahorrar nada o tirar el contexto que distingue una fuente de otra. Se cambia por la vía que sigue, que recupera el ahorro sin tocar la semántica.

### Pendiente

- **Que el operador elija qué fuentes consulta, al instalar.** Que una fuente que no quiera usar no aparezca siquiera en `tools/list`, con lo que su descripción deja de pagarse en cada sesión. **No es una idea nueva en este repositorio**: `EXPEDIENTES=1` ya enciende y apaga una capacidad así, y `describir_fuentes` ya declara el alcance fuente por fuente. Lo que falta es generalizarlo y decidir dónde vive la elección —variable de entorno, opción del paquete `.mcpb` o fichero de ajustes—. El premio está medido: las seis sectoriales son 9.161 B de los 36.647 B del `tools/list`, **un 25 % de cada sesión**, y apagar una fuente sola no encarece nada a las demás. — **Resuelto** en la 1.14.0: variable `FUENTES` y campo «Fuentes» del `.mcpb`.
- **Qué portales soportan `ETag` o `Last-Modified`: sin medir.** `cabecerasCondicionales()` existe y se usa, pero no se comprobó contra ningún portal. — **Resuelto** en la 1.14.0.
- **`buscar_normas.tipo_documento` sigue siendo texto libre.** La lista de 29 tipos la sirve el portal en vivo, así que cerrarla en un enum la haría envejecer contra la fuente. — **Resuelto** en la 1.14.0 sin enum: se valida contra el catálogo vivo antes de buscar.
- **El rotulado de procedencia sigue siendo solo de la Corte Constitucional.** — **Resuelto** en la 1.14.0.
- **El recorrido 3 («¿está vigente el Decreto 1235 de 2023?») sigue sin llegar**: SUIN caído. — SUIN volvió con otro portal; sigue sin llegar por otra razón: su índice público acaba en 2020 (ver 1.14.0).

## [1.13.0] — 2026-09-05

**Esta versión es también la primera que llega a npm con los arreglos de la 1.12.1**, que **ni se etiquetó ni se publicó**: no existe una etiqueta `v1.12.1` en el repositorio y `npm view normativa-colombia-mcp version` devolvía `1.12.0`. Por eso una instalación por `npx` seguía fallando contra la relatoría de la Corte Constitucional con "unable to verify the first certificate": el intermedio `GODADDY_G2` estaba en el repo y no en el paquete.

**`resolver_cita` deja de repetirse: varios artículos de la misma norma en una llamada, el extracto de tema una sola vez por norma, y el lote validado corrige el tipo igual que la consulta individual.**

### Añadido

- **`articulos` en `resolver_cita`**: varios artículos de la MISMA norma en una sola llamada (`cita: "Decreto Ley 624 de 1989", articulos: ["705","707","710","714","720","732"]`). La norma se resuelve y se descarga **una vez**, la ficha y el bloque de vigencia salen **una vez**, y después va un bloque por artículo en el orden pedido, con las advertencias de vigencia que ya calculaba `advertenciasVigencia`. Un artículo que no aparezca se marca en su propio bloque y no aborta los demás. Si la cita ya trae artículo y además se pasa `articulos`, gana `articulos` y la respuesta dice que se ignoró el de la cita. Con `citas` (lote) no se sabe a qué norma aplicarlo, así que se ignora **diciéndolo**, no en silencio.
- **`contexto` en `resolver_cita`**: con `contexto: false` se omite el extracto de tema asociado y queda la identificación, la vigencia y el texto pedido. El hueco se declara —"(Extracto de tema asociado omitido con contexto=false; vuelve con contexto=true.)"—, mismo criterio que `sin_temas` en `obtener_documento`: callarlo se lee como que la norma no tiene tema asociado.

  No se implementó la caché de cinco minutos que se consideró para lo mismo: haría que la misma llamada devolviera cosas distintas según cuándo se hizo, y eso rompe la reproducibilidad de las pruebas de red y de una respuesta copiada hace un rato. El parámetro explícito da el mismo ahorro y es determinista.

### Corregido

- **El extracto de tema asociado no se repite dentro de una respuesta**: un lote de `citas` de la misma norma lo emitía íntegro en cada bloque (en el Estatuto Tributario, unas 90 palabras por bloque). Ahora sale una vez por norma y los bloques siguientes lo dicen en una línea. Es deduplicación por respuesta, sin estado entre llamadas.
- **El lote con `validar: true` ya corrige el tipo de la norma**: `citas: ["Decreto 624 de 1989"], validar: true` respondía "no fue posible validar" mientras `cita: "Decreto Ley 624 de 1989"` devolvía el id 6533. La rama normal reintentaba sin filtrar por tipo y aceptaba el resultado solo si el tipo oficial contiene al escrito; `validarCita` no lo hacía. Esa lógica se extrajo a `buscarCorrigiendoTipo()` en `src/herramientas/validar_cita.ts` —y no en `src/index.ts`, donde nació, porque `index.ts` ya importa ese módulo y al revés sería un ciclo de imports— y ahora la usan las dos vías. La validación anuncia la corrección: "No existe un «decreto 624 de 1989»; el tipo oficial es «Decreto Ley»".

### Verificado

Medido contra las fuentes reales el 2026-09-05, con un script fuera del repo que arranca el servidor por stdio y lee los contadores de red de `redResumen()` en la telemetría de stderr:

| Caso | Caracteres | Peticiones HTTP | Bytes de cuerpo |
|---|---|---|---|
| 6 llamadas sueltas (`art. N del Decreto Ley 624 de 1989`) | 14.344 | 13 | 12.656.560 |
| `articulos` con los 6 artículos | 7.396 | **2** | 2.108.880 |
| lo mismo con `contexto: false` | 6.658 | 2 | 2.108.880 |
| `citas: ["Decreto 624 de 1989"], validar: true` | 486 | 2 | 1.401 |

- **Una sola descarga de la norma**: las 2 peticiones de la llamada con `articulos` son la búsqueda en el Gestor y `norma.php?i=6533`. Los 2.108.880 bytes son exactamente una sexta parte de los 12.656.560 de las seis llamadas sueltas, que bajaban seis veces el mismo documento. En la respuesta, `id:` aparece 1 vez, `Estado de vigencia` 1 vez y `--- Artículo` 6 veces.
- **Coste del extracto**: 7.396 caracteres con `contexto: true` frente a 6.658 con `contexto: false` (−738, un 10,0 %) sobre una respuesta con seis artículos; frente a las seis llamadas sueltas la respuesta entera baja de 14.344 a 7.396 caracteres (−48,4 %), porque ahí lo que se repetía seis veces era la ficha, el enlace, la vigencia y el extracto.
- `npm run typecheck`, `npm run lint` (0 avisos), `npm test`, `npm run test:e2e` 42/43 (1 saltada: SUIN-Juriscol no respondía ese día) y `node --test test/lote-resolver.ts` 9/9, con seis casos nuevos: `articulos` con tres artículos, uno inexistente entre dos válidos, `articulos` ganando al artículo de la cita, `contexto: false`, el extracto no repetido en el lote, y el lote validado sobre "Decreto 624 de 1989".
- Sin relación con este cambio: `test/smoke.ts` falla el caso de la ANH por tiempo de espera agotado contra su portal (40 s).

## [1.12.1] — 2026-09-04

**Corrección de los 10 puntos del barrido del 2026-09-03: tres afirmaciones falsas eliminadas, dos fuentes recuperadas, los códigos citables por su nombre y el hueco del Código Civil declarado. La instalación recomendada pasa a ser `npx -y normativa-colombia-mcp`, sin rutas locales.**

### Corregido

- **`resolver_cita` en lote sin `validar`**: `citas: ["Ley 909 de 2004", "C-337/11"]` devolvía "no encontré una cita" porque la ruta de lote solo existía en la rama de validación. La resolución individual se extrajo a `resolverUnaCita()` y el lote itera sobre ella, un bloque `### cita` por cita; un fallo de red de una cita se anota en su bloque y no tumba a las demás.
- **`buscar_unificado`**: una fuente caída se reportaba como "sin resultados", indistinguible de un vacío real. Ahora distingue tres estados por fuente —"respondió con N", "respondió sin nada" y "no se pudo consultar: <mensaje>"— y el fallo declara que no se sabe qué hay ahí, sin concluir inexistencia.
- **`analizar_conflicto`**: "«términos» no aparece en el texto" era falso cuando el texto decía "término". La búsqueda sigue siendo literal, pero prueba singular y plural, declara qué variante casó y, si ninguna casa, nombra la cadena exacta buscada en vez de concluir ausencia.
- **Relatoría de la Corte Constitucional (TLS)**: `www.corteconstitucional.gov.co` presenta su hoja sin el intermedio "Go Daddy Secure Certificate Authority - G2" y Node respondía "unable to verify the first certificate". Se añadió el intermedio (`GODADDY_G2` en `ca.ts`, bajado de la extensión AIA del propio certificado) a la cadena de `pedir()`; la verificación sigue activa. Recuperadas `buscar_jurisprudencia` y `obtener_documento` con fuente `corte`.
- **SIC (301)**: el repositorio se mudó a la sede electrónica (`sedeelectronica.sic.gov.co/transparencia/normativa/busqueda-de-normas/entidad`) y el dominio viejo responde 301 a la sede. Se apunta directo a la sede, con sus filtros (`combine`, `field_clasificacion2_target_id`, `field_clasificacion5_target_id`, `field_tipo_acto_target_id`, `field_fecha_publicacion_value`, `page`) y su marcado de tarjetas `.normas--row`; el número y la fecha se extraen del título y la descripción cuando los traen.
- **Los códigos se citan por su nombre**: `art. 191 del Código de Comercio` fallaba y `art. 191 del Decreto 410 de 1971` funcionaba, siendo la misma cita. `src/nucleo/codigos.ts` traduce diez códigos —Civil, Comercio, Sustantivo del Trabajo, Procesal del Trabajo, Penal, Procedimiento Penal, General del Proceso, CPACA, Infancia y Adolescencia y Estatuto Tributario— y sus siglas (CST, CGP, CPP, CPACA). La respuesta declara contra qué norma resolvió. Con las dos referencias en la misma frase gana la que aparece antes: en «art. 217 del Código Civil, modificado por la Ley 1060 de 2006» se cita el Código, y en «art. 5 de la Ley 1060 de 2006, que modifica el Código Civil» se cita la ley.
- **El Código Civil se declara ausente, no inexistente**: la Ley 84 de 1873 no está ni en el Gestor ni en el índice de SUIN, y «no encontré la cita» se leía como que la norma no existe. Ahora `resolver_cita` nombra la ausencia y lo que arrastra (acción reivindicatoria, responsabilidad civil, filiación, divorcio, prescripción ordinaria), y `describir_fuentes` la incluye en lo NO cubierto, que es donde se mira antes de concluir que algo no existe.
- **Las leyes modificatorias ya no se leen truncas**: `art. 5 de la Ley 1060 de 2006` devolvía «El artículo 217 del Código Civil quedará así:» y nada más, porque el extractor cortaba en el encabezado del artículo transcrito. El corte ahora salta los encabezados que la propia sustitución anuncia (uno o varios) y el índice de artículos deja de ofrecer como propios los que la ley solo transcribe.
- **El guion es parte del número del artículo**: pedir el `771-5` del Estatuto Tributario (bancarización) devolvía el artículo 771, que es otro, con toda la apariencia de ser el pedido.
- **La ficha de SUIN dice por qué no respondió**: quince consultas seguidas informaron «no respondió» sin distinguir el corte de 8 s del cliente de un HTTP de error o del portal caído. El motivo literal viaja ahora en `resolver_cita` y en `consultar_vigencia`, que es lo que permite comprobarlo.

### Añadido

- **`historial_norma` con `articulo`, `desde` y `limite`**: filtra a los cambios de un artículo concreto y pagina el resto (`se muestran N–M`, `quedan N: repite con desde=M`).
- **`obtener_documento` con `sin_temas` (solo gestor)**: omite el bloque de temas asociados, que en un artículo puntual ocupaba varias veces lo que ocupaba el artículo.
- **Pertinencia por fila en `buscar_normas`**: cada resultado marca qué términos menciona su extracto y cuáles no, porque el portal une con OR y dos resultados no son igual de pertinentes.
- **Conteo de la relatoría corregido**: 44.839 providencias según su propio índice Elasticsearch (medido el 2026-09-03), con fallos de 2026 publicados el mismo año; se retiró el "49.409 / actualizada a diario".

### Verificado

- `tsc --noEmit`, `oxlint` (0 avisos), `npm test` 140/140, `test/e2e` 43/43, `test:red` (gestor, tribunales, v2, lote) y `smoke` en verde contra las fuentes reales.
- Los cinco arreglos del 2026-09-04 (códigos por su nombre, ausencia del Código Civil, sustitución de artículos, guion en el número y motivo de la ficha SUIN) se comprobaron con `tsc --noEmit`, `oxlint`, `SIN_RED=1 npm test` (157 pruebas, 0 fallos; 14 nuevas en `test/codigos.ts` y `test/articulo-sustitucion.ts`) y `SIN_RED=1 npm run test:e2e`. **Sin red contra los portales**: el entorno donde se escribieron bloquea la salida a funcionpublica.gov.co, suin-juriscol.gov.co y corteconstitucional.gov.co, así que la parte que depende de la respuesta real de las fuentes —que el Gestor devuelva vacío para la Ley 84 de 1873 y que el texto del portal tenga la forma reproducida en las pruebas— queda por reconfirmar con `npm run test:red` desde una máquina con acceso.
- Bundle `server/index.js` ~2,3 MB, `npm audit` 0 vulnerabilidades. 26 herramientas declaradas.

## [1.12.0] — 2026-08-11

**Mejora de búsqueda y cobertura, con fiabilidad operativa: la UPME encuentra "vehículos eléctricos", el Consejo de Estado busca frase exacta, hay deduplicación, caché con TTL, dos herramientas nuevas (`consultar_vigencia` e `historial_norma`) y un comando único de salud (`npm run verificar`).**

### Añadido

- **`consultar_vigencia`**: el estado de vigencia de una norma con un nivel de confianza (`alta` ficha SUIN directa, `media` índice del buscador con aviso de contradicciones, `baja` no consta). Degrada con elegancia ante timeouts de SUIN.
- **`historial_norma`**: la cadena de reformas que el Gestor anota sobre una norma (qué la modificó, adicionó o derogó y qué artículo afectó cada cambio), con la nota literal citable y sin deducir vigencia. Reutiliza el parser `historial()` existente.
- **Fallback UPME al buscador del portal**: cuando el REST de WordPress devuelve 0, se consulta `?q=` (SearchWP, que indexa el contenido de los PDF) y se rotula la procedencia. "vehículos eléctricos" ahora encuentra resultados.
- **Frase exacta en el Consejo de Estado**: parámetro `exacto` (default true) que pone la frase entre comillas en SAMAI (medido: SAMAI no soporta `searchMode` phrase/and; las comillas dentro de `any` sí filtran, 1,1 MB → 449 KB). Con fallback OR declarado si la frase no aparece.
- **Deduplicación de resultados**: MinAgricultura y Mintrabajo fusionan la misma norma listada con dos enlaces (conservando ambas si el epígrafe difiere), y declaran `N duplicado(s) fusionado(s)`.
- **TTL y rotulación de la caché de la DIAN**: 30 minutos; la respuesta marca `de caché`, `caché vencida refrescada` o `red caída: caché obsoleta servida`.
- **Perfiles `salud` y `mineria` en `buscar_unificado`**: añaden INVIMA+Supersalud y ANM al fan-out, con validación de perfil desconocido.
- **`solo_entidad` en INVIMA/Supersalud**: limita a los tipos de documento propios de la entidad, excluyendo la compilación sectorial del normograma.
- **Advertencia de portal roto**: discordancia entre el número del epígrafe y el del archivo enlazado (Parques, Mintrabajo), con regla conservadora.
- **Advertencia de snapshot antiguo**: `describir_fuentes` avisa cuando un índice empaquetado supera 30 días.
- **Patrones de cumplimiento en `comparar_articulos`**: prohibiciones ("queda prohibido", "no podrá"), obligaciones de hacer ("el responsable deberá") y plazos concretos ("a más tardar", "días hábiles"), declarando el límite léxico.
- **Autoverificación**: `npm run verificar` (build → typecheck → lint → unit → cobertura tool→caso → red → barridos) y `npm run barrido-terminos` (detecta "término que antes rendía y ahora vacío"). Cero dependencias nuevas.

### Mejorado

- Documentado el opt-in de expedientes en `describir_fuentes` (EXPEDIENTES=1 y EXPEDIENTES_DIR).

### Verificado

- `tsc --noEmit`, `oxlint`, `npm test` 138/138, `test:red` 44/44, `smoke` 54/54, `verificar` completo.
- Bundle `server/index.js` 2331 KB (+11,9 KB por las 2 herramientas nuevas), `npm audit` 0 vulnerabilidades. 26 herramientas declaradas.

## [1.11.2] — 2026-08-11

**Optimización de latencia y de mantenimiento: la ficha de SUIN deja de colgar `resolver_cita` cuando el portal está caído, y el banco de medición mide una fila por herramienta.** Cambio no destructivo: ningún contrato de herramienta cambia.

### Mejorado

- **`resolver_cita` (y el resto de herramientas que consultan la ficha de SUIN)**: el timeout de la ficha complementaria baja de 40 s a 8 s. Un SUIN sano la sirve en menos de 2 s; cuando el portal está caído, el ETIMEDOUT del sistema tardaba ~21 s en fallar y colgaba la herramienta entera. Medido (N=5, misma máquina): p50 de `resolver_cita` 22,2 s → 9,4 s (−58 %). No cambia el contrato ni la forma de la respuesta: cuando SUIN no responde, el texto sigue declarándolo. El ritmo de 1/s por dominio, los reintentos y la cadena TLS no se tocan.
- **Duplicación eliminada**: las 3 copias locales del set de palabras vacías pasan a `src/nucleo/stopwords.ts`; los 15 helpers locales `limpio` (colapsar espacios) pasan a `colapsarEspacios` en `src/nucleo/parse.ts`; INVIMA y Supersalud comparten el factory `adaptadorNormograma` en `src/fuentes/sectorial/normograma.ts`. Sin cambios de comportamiento.

### Añadido

- **Banco de medición por herramienta** (`scripts/medir.ts`): una fila por herramienta con p50, p95, nº de peticiones HTTP y bytes de cuerpo, N=5, consulta representativa por tool (la misma del e2e). Se sube a `npm run medir`. `src/nucleo/http.ts` expone `redResumen()` y un log de diagnóstico `MEDIR_RED=1` (apagado por defecto); el stderr del servidor añade `peticiones`/`bytes` a la línea de cada herramienta.

### Verificado

- `npm run check` verde: typecheck, lint (0 errores), 135/136 tests y 42/43 e2e (1 skip por SUIN-Juriscol caído, deuda externa conocida).
- `npm run medir`: bundle `server/index.js` 2319 KB, `npm audit` 0 vulnerabilidades.

## [1.11.1] — 2026-08-10

**Soporte DOC/DOCX, todas las pestañas de la Unidad de Víctimas, descargas a ruta local, buscadores por palabras más precisos, documentos completos, expedientes persistentes y lote de citas.** Cambio no destructivo: ningún contrato de herramienta (nombres, parámetros, tipos, defaults ni respuestas) cambia.

### Añadido

- **Lector de Word vendoreado** (`src/fuentes/sectorial/word.ts`): extrae el texto de `.docx` vía ZIP manual + `node:zlib` (cero dependencias); el `.doc` binario (OLE2) avisa "sin texto extraíble" en vez de inventar texto.
- **Descargas a ruta local** (`src/nucleo/descargas.ts`): `descargarA` valida el dominio contra el adaptador, deriva un nombre de archivo seguro (sin `..` ni separadores), no sobrescribe (sufijo `_1`) y devuelve `{ rutaAbsoluta, bytes }`.
- **`obtener_documento` con `fuente="sectorial"`**: lee el acto de cualquier regulador sectorial por `entidad` + `url` (PDF, Word o HTML), con la advertencia de la fuente siempre presente.
- **`entero=true` y `ruta_destino`**: en vez de trocear, se escribe el documento completo a disco (ruta dada o temporal) y se devuelve la ruta con un trozo de lectura; en `dian`/`sectorial` descarga el archivo original. Nunca se envía el documento entero por stdio.
- **Citas navegables**: el texto devuelto por `obtener_documento` detecta menciones a otras normas (`parsearCita`) y añade "Este documento menciona: …" con recordatorio de `resolver_cita`; sin menciones no añade nada.
- **Lote de citas**: `resolver_cita` acepta `citas: ["Ley 909 de 2004", "C-337/11"]` y resuelve cada una con su enlace en una sola llamada; una cita inválida no tumba el lote.
- **Stopwords compartidas** (`src/nucleo/stopwords.ts`): ~100 palabras vacías del español, usadas por los buscadores y el federado.
- **Abreviaturas jurídicas** (`src/nucleo/alternativas.ts`): SMLMV, DUR, CPC, CCA, CPACA, CGP… se expanden con clave sin tildes y la expansión se declara en la salida.
- **Infraestructura de ritmo/cache** (`src/nucleo/http.ts`, `src/nucleo/cache.ts`): ritmo garantizado de 1 llamada/s por dominio, circuit breaker por fuente (tras N fallos se degrada T min y las llamadas lo declaran sin pegar a la red) y cache de búsquedas con TTL corto.
- **Barrido disruptivo** (`scripts/barrido-disruptivo.ts` + `test/red-v3-disruptivo.ts` + `npm run test:disruptivo`): recorre `tools/list`, llama a cada tool con adversariales (números como texto, vacíos, límites fuera de rango, ids cruzados, `entero`, `ruta_destino`, `categoria`) y verifica el texto crudo (`content[0].text`): sin `undefined`/`NaN`/`[object Object]`, sin nombres viejos, con fecha y descargo.

### Mejorado

- **Unidad de Víctimas** lee TODAS las categorías de la biblioteca (taxonomía `categoria_biblioteca`, no solo la pestaña visible) y acepta el filtro `categoria`.
- **Gestor Normativo y Consejo de Estado**: los buscadores por palabras usan AND local (exigen TODOS los términos) en vez de unir con OR; el número de páginas ya no se presenta como pertinencia.
- **Corte Suprema**: descarta stopwords para términos poco distintivos.
- **SUIN**: cuando el índice empaquetado devuelve 0, se consulta el buscador vivo (API Azure) que sí encuentra la Ley 1221 de 2008 para "teletrabajo"; si el fallback no rinde, se declara el hueco sin concluir que la norma no existe.
- **Expedientes**: persistencia opcional en disco (`EXPEDIENTES_DIR`, JSON por expediente, carga al arrancar), TTL configurable (sin la fija de 6 h) y `expediente(accion="exportar", ruta)` que vuelca el expediente a markdown/JSON.

### Verificado

- `npm run check` verde: typecheck, lint (0 errores), tests del change 73/73 y smoke 54 pass + 1 skip por SUIN-Juriscol caído (deuda externa conocida).
- `npm run test:red` verde: 43/43 con red real.
- `npm run test:disruptivo` verde: barrido 24/24 herramientas sin problemas.
- `npm run medir`: bundle `server/index.js` 2319 KB (objetivo `+6–12 KB` del spec, delta +24 KB sobre 2295 KB), `npm audit` 0 vulnerabilidades.

## [1.11.0] — 2026-08-10

**La superficie de herramientas se reduce de 34 a 24, se lee texto de PDFs sectoriales, se federan las búsquedas y se añaden la ANT y la Unidad para las Víctimas.** Cambio BREAKING en nombres de herramientas: los 6 `obtener_*` pasan a una sola `obtener_documento(fuente)`, los 3 `expediente_*` a `expediente(accion)`, `validar_cita` a `resolver_cita(validar)`, y `listar_subtemas`/`buscar_conceptos_fp`/`listar_normas_fp` a catálogos de `listar_catalogos`. Las descripciones y `INSTRUCCIONES` incluyen el mapeo viejo→nuevo.

### Añadido

- **`obtener_documento`**: una sola herramienta para las seis fuentes con texto (`gestor|corte|suprema|consejo|dian|creg`), con el esquema común definido una vez y los extras por fuente (`id`/`articulo`/`historial`, `ruta`/`seccion`, `sala`, `token`, `link`). Elimina ~200 líneas de handlers repetidos.
- **`expediente(accion: crear|agregar|leer)`** en lugar de las tres tools de expediente (feature desactivado por defecto).
- **`resolver_cita(validar: true)`** devuelve el veredicto ✓/✗ que antes daba `validar_cita`.
- **`listar_catalogos`** ampliado: `catalogo="subtemas"` (con `tema_id`), `catalogo="conceptos_fp"` (número/año) y `catalogo="normas_fp"`.
- **`buscar_unificado`** (V2): búsqueda federada con perfiles (laboral, tributario…), filtro de fuentes y huecos reportados por fuente; una fuente caída no tumba el resto.
- **Vigencia de decretos por ficha directa** en `resolver_cita`/`analizar_conflicto`: cuando el índice de SUIN no cubre un decreto, se consulta la ficha `viewDocument.asp` y se distingue índice ausente / ficha caída / no consta, con cache de 30 min.
- **PDF-texto sectorial** (`src/fuentes/sectorial/pdf.ts`): extrae texto de PDFs no escaneados (reutilizando `unpdf`, ya en `devDependencies`), validando el dominio contra el adaptador.
- **Supersalud** como regulador sectorial: consulta el backend `Buscar.ashx` real de su normograma (Avance Jurídico, mismo patrón que Invima/DIAN), con shape `tipo/entidad/nombre/link/year/numero/epigrafe`.
- **ANT** (`src/fuentes/sectorial/ant.ts`): normativa de la Agencia Nacional de Tierras (Drupal, `/normativa` con filtro `title` y paginación `?page=N`); tipo/número/fecha/objeto/PDF por acto.
- **Unidad para las Víctimas** (`src/fuentes/sectorial/unidadvictimas.ts`): biblioteca de documentos (WordPress + Elementor, `/documentos_bibliotec/` con paginación `/page/N/`); categoría como tipo, título como epígrafe y enlace a la página del documento.
- **Contrato léxico** en `comparar_articulos`: se exportan `normalizarLexico`/`bigramas` y se verifica que los cambios solo de tildes/puntuación se clasifican como `EDITORIAL` (umbral 0,92), sin que la sinonimia real se cuele.
- **Red de pruebas de regresión** (`test/red.ts` + `test/red-gestor.ts`, `red-tribunales.ts`, `red-v2.ts`): 43 casos por dominio leyendo `content[0].text` crudo e `isError`, con adversariales (argumentos numéricos, límites fuera de rango, ids cruzados, vacíos como texto), ejecutables como subprocesos (`npm run test:red`).

### Corregido

- **Nombres viejos de herramientas en las salidas**: `buscar_normativa_tributaria` decía "link para obtener_documento_dian", `buscar_jurisprudencia_suprema`/`consejo_estado` decían "obtener_providencia_*", `buscar_jurisprudencia` decía "obtener_sentencia", y varios avisos decían "obtener_norma". Ahora todas las salidas usan `obtener_documento con fuente="…"` (barrido de salidas crudas `content[0].text`).
- **Ruta del índice temático en el bundle**: al mover `src/indice.ts` a `src/nucleo/`, `../../datos/` apuntaba fuera del paquete en `server/index.js`; `cargarIndice()` ahora prueba `../../datos/` (fuente) y `../datos/` (bundle).
- `listar_catalogos` con `conceptos_fp` sin filtro se rechaza (antes devolvía los 21.759 conceptos).
- Mensajes de `explicar_relacion_tema`/`buscar_por_tema` actualizados a los nombres nuevos de las herramientas.

### Reorganizado

- `src/nucleo/` — módulos compartidos (http, parse, ca, citas, evidencia, compiladas, alternativas, entidades, jerarquia, perfiles, indice, expediente, actualizacion).
- `src/fuentes/jurisprudencia/` — corte, cortesuprema, consejoestado.
- `src/herramientas/diff.ts` — movido junto a sus handlers.
- Verificado con graphify: 48/48 archivos con nodo, 0 imports colgantes, 0 rutas viejas, sin ciclos.

### Verificado

- `npm run check` verde: typecheck, lint (0 errores), 123/123 tests unitarios (1 skip por SUIN caído) y 42/42 e2e.
- `npm run test:red` verde: 43/43 con red real.
- `npm run medir`: bundle `server/index.js` 2295 KB, sin `dependencies` nuevas (`npm audit` 0 vulnerabilidades), `manifest.json` auto-sync 34 → 24 herramientas.
- OpenSpec `validate` del change `proxima-ampliacion-valor`: `valid: true`.

## [1.10.2] — 2026-08-08

**Perfil de Glama al 88 %: se añade `glama.json` y se reescriben las descripciones de las herramientas peor puntuadas.** Cambio no destructivo: ningún contrato de herramienta (nombres, parámetros, tipos, defaults ni respuestas) cambia.

### Añadido

- **`glama.json`** en la raíz, siguiendo el [schema oficial de Glama](https://glama.ai/mcp/schemas/server.json) (`$schema` + `maintainers`). Se empaqueta en el `.mcpb` y viaja en el paquete npm.
- **Sección "Cómo llegar al 100 % del checklist"** en `CALIDAD_HERRAMIENTAS_GLAMA.md`: documenta el sembrado de uso con "Try in Browser" como único paso manual pendiente ("No recent usage"), sin depender de que los portales del Estado estén en línea.

### Mejorado (descripciones de herramientas, sin romper contrato)

Reescritas siguiendo el diagnóstico de `CALIDAD_HERRAMIENTAS_GLAMA.md` (la nota de Glama es 60 % media + 40 % mínimo, así que las peores arrastran el conjunto):

- `expediente_agregar` (2.6 → objetivo >4): ahora declara que el expediente DEBE existir (creado con `expediente_crear`), que es de solo escritura, el almacenamiento temporal (6 h) y la activación con `EXPEDIENTES=1`; los 3 parámetros llevan `describe()`.
- `expediente_leer` (3.2): se elimina la cláusula confusa heredada de `expediente_crear` y se aclara el origen del `id`.
- `buscar_normativa_anh`, `buscar_resoluciones_creg`, `buscar_jurisprudencia`, `consultar_perfil` y `consultar_por_jerarquia`: propósito con verbo + recurso, cuándo-usar/cuándo-no-usar con alternativas nombradas, y comportamiento (qué devuelve).
- Parámetros sin `describe()` cubiertos: `limite` en `consultar_perfil`, `consultar_jerarquia`, `buscar_conceptos_fp`, CREG y jurisprudencia; `max_pasajes` en los 4 `obtener_*` que lo tenían sin descripción.

### Verificado

- `npm run typecheck` y `npm run lint`: limpios.
- `npm test` (smoke) 112 pass / 0 fail y `npm run test:e2e` 42 pass / 0 fail (1 skip por SUIN caído, no por código).
- `git diff` confirma que ningún `inputSchema` cambió nombres, tipos, required/optional ni defaults: solo texto de `description`/`describe()`.

## [1.10.1] — 2026-08-06

**La relatoría dejó de mentir sobre las búsquedas de varias palabras, y `comparar_articulos` distingue cambios editoriales.** Doce búsquedas en `buscar_jurisprudencia` fallaban con el mismo error («la API devolvió algo que no es JSON»); ninguna otra herramienta fallaba.

### Corregido

- **`buscar_jurisprudencia` fallaba con frases de varias palabras.** El backend de la relatoría (`buscador_new/`) antepone un **aviso HTML** («No fue posible ejecutar búsquedas flexibles») a la respuesta JSON cuando una consulta con varias palabras no halla coincidencias —y devuelve 0 hits—. Ese HTML rompía el `JSON.parse` y se reportaba como «la API devolvió algo que no es JSON… pudo haber cambiado». No era un cambio de API: era el canario de «0 resultados» que el propio servidor pone.
  - El JSON ahora se **extrae del cuerpo** aunque el aviso vaya delante (busca `{`/`[` y su cierre), y el aviso se detecta sin depender de tildes (esbuild escapa la «ú» en el bundle y el texto real la trae literal, así que comparar la forma acentuada fallaba según dónde se ejecutara).
  - Si el aviso está, la consulta **reintenta con una sola palabra** del término —la más distintiva, medida por frecuencia en la relatoría— y devuelve resultados reales en vez de vacío o error. «mora querella policiva» se busca como «querella» (987 providencias), no como «mora» (6.554, casi todas ajenas). La palabra usada se **anuncia en la respuesta**: «La relatoría no indexa la frase completa; se buscó con el núcleo «X»».
  - La pertinencia (el marcador «⚠ no menciona el término») se mide contra el núcleo realmente usado, no contra la frase completa que nadie buscó como tal.
  - El error «no es JSON» ya no se tira para este caso: el vacío legítimo (0 real) se informa como texto, no como fallo de herramienta.

### Añadido

- **`comparar_articulos` detecta cambios editoriales.** Dos diferencias que eran el mismo cambio reescrito (ortografía, puntuación, orden de palabras) se agrupan como «EDITORIAL — «X» → «Y» (sim. N, cambio menor)» usando **similitud léxica de Dice sobre bigramas (≥0,92)**, sin modelo semántico: «multa» → «sanción pecuniaria» no se detecta y queda en «no clasificado» para revisión manual. El cierre lo dice con todas las letras.

## [1.10.0] — 2026-08-06

**Nueve herramientas V2, un prompt nuevo y una capa común de metadatos, evidencia y normalización.** Se implementan las ideas de `IDEAS_V2_ADICIONALES.md` con subagentes en paralelo, y un agente de QA probó ~130 llamadas reales contra los portales antes de publicar.

### Añadido

- **Herramientas V2** (34 en total, antes 25):
  - `consultar_por_jerarquia` — filtra por nivel de autoridad (constitución, ley, decreto, resolución, concepto, jurisprudencia) y explica el carácter de cada nivel.
  - `validar_cita` — comprueba cita y enlace (número/año, dominio, id, artículo) y clasifica en "validada / parcialmente validada / no fue posible validar".
  - `analizar_conflicto` — reúne EVIDENCIA de un posible conflicto entre dos normas (metadatos, vigencia si consta, jerarquía, reformas, pasajes); no concluye.
  - `cambios_desde` — resume los cambios que el Gestor anota sobre las normas listadas, filtrados por fecha; no rastrea novedades.
  - `comparar_articulos` — compara dos artículos, marca añadido/eliminado y clasifica por patrones (plazo, sanción, excepción, sujeto); lo no clasificado se revisa a mano.
  - `consultar_perfil` — ejecuta una consulta con las fuentes y filtros preconfigurados de un perfil (laboral, tributario, ambiental, contratación estatal, energía).
  - `expediente_crear` / `expediente_agregar` / `expediente_leer` — expediente temporal en memoria (6 h, desactivado por defecto con `EXPEDIENTES=1`).
- **Prompt `aclarar-consulta`**: hace las preguntas precisas (año, jurisdicción, sector, qué se busca, alcance) antes de consultar una norma ambigua.
- **Módulos puros**: `indice` (índice temático extraído de `index.ts`), `alternativas` (tesauro + escalera sin tildes/sinónimo), `entidades` (alias institucionales), `jerarquia`, `compiladas`, `evidencia`, `diff`, `expediente`, `perfiles`.
- **SDK de fuentes sectoriales**: el contrato `Adaptador` ahora declara `dominioPermitido`, `tiposDocumento`, `soportaTexto`, `soportaVigencia` y `pruebasMinimas`; `registrar()` valida en arranque.
- **`scripts/probar-tools.ts`**: inspector de salidas que dispara cada herramienta contra los portales reales y vuelca el texto, para validar a ojo (con filtro por nombre y `SIN_RED=1`).

### Comportamiento en herramientas existentes

- `buscar_normas`: normalización de entidades ("Mintrabajo" → "Ministerio del Trabajo"; "dian" no es filtro del Gestor y se orienta a `buscar_normativa_tributaria`); la vía temática se anuncia siempre.
- `buscar_jurisprudencia` y `buscar_en_suin`: alternativas de búsqueda (sin tildes, sinónimo del tesauro) SIEMPRE anunciadas.
- `obtener_norma` y `resolver_cita`: aviso de normas compiladoras (Decreto Único Reglamentario o > 300.000 caracteres) con índice de artículos.
- `resolver_cita`: validación del dominio del enlace (falla blanda).

### Corregido (del QA)

- **Falso canario en la DIAN**: un vacío legítimo (`No se encontraron resultados.`, que el backend manda sin comillas, no-JSON) disparaba "el portal cambió su estructura". Ahora es un vacío explicado.
- **Ambigüedad sin año**: `cambios_desde`, `validar_cita`, `analizar_conflicto` y `comparar_articulos` elegían en silencio el primer resultado ("Decreto 1072" son 4). Nuevo `candidatosAmbiguos`: piden el año listando los candidatos.
- `validar_cita`: validaba el enlace del item aunque el usuario pasara uno ajeno; ahora valida el enlace del usuario (dominio + id) y una URL malformada no da error de esquema.
- `analizar_conflicto`: toda reforma salía como "MODIFICADO"; ahora usa la acción real (DEROGADO, ADICIONADO, DECLARADO…) con año, y avisa que las sentencias se resuelven con `resolver_cita`.
- `consultar_perfil`: el vacío salía en silencio (línea en blanco); ahora explica y orienta.
- `obtener_norma`: "desde" pasado del final devolvía un trozo vacío sin explicación, y "limite_caracteres" informaba lo mostrado con el valor no ajustado.
- `comparar_articulos`: mezclaba las notas entre paréntesis (reformas, "Ver sentencia") como contenido; nueva `limpiarArticulo` compara solo el texto sustantivo.
- `consultar_por_jerarquia`: "constitución" daba un vacío que ocultaba que el Gestor no cataloga ese tipo; ahora avisa y orienta.

## [1.9.0] — 2026-08-04

**Las tres altas cortes entregan ya texto completo.** Eran dos; la Corte Suprema y el Consejo de Estado estaban declarados como «sin texto» y en ambos casos era falso.

### Añadido

- **`obtener_providencia_consejo_estado`**: texto completo de una providencia del Consejo de Estado. Medido: la sentencia 25000232600020090088801 de la Sección Tercera son 36 páginas y 102.296 caracteres, en unos 3 segundos de extremo a extremo.

  **La verificación anti-robot no cubría lo que parecía.** Está en la ficha del proceso —que es a donde enlazábamos— y por eso se dio el texto por inalcanzable. La providencia tiene otra ruta, **y la publica el propio buscador en sus resultados**: un enlace firmado `VerProvidencia.aspx?tokenDocumento=<JWT>` que no pide nada, y que a su vez genera una URL SAS de Azure con el PDF. Los tres saltos son el camino que el portal ofrece a cualquiera que use su buscador.

  El token **caduca en una hora**, así que no es citable: para citar sigue valiendo el radicado, y la respuesta lo dice en mayúsculas. Se regenera repitiendo la búsqueda.

  El token se lee de `documentlink_<n>`, con el mismo índice que el radicado, por la regla que ya regía este módulo: emparejar por proximidad atribuiría el documento de una providencia a otra.

- **`obtener_providencia_suprema`**: texto completo de una providencia de la Corte Suprema, por su ruta y su sala. Medido en las cuatro: ATP284-2021 (Tutelas) 7.781 caracteres, una casación Civil 50.758, la 29456 (Laboral) 33.771, AP5252-2021 (Penal) 31.733. Se trocea igual que el resto —`buscar_en_texto`, `desde`, `limite_caracteres`—, porque una casación no cabe en una respuesta.

  **Exige la MISMA sala con la que se encontró.** Comprobado: la SL3772-2018 devuelve 46.910 caracteres desde `Laboral` y `null` desde Penal, Civil y Tutelas. El backend no devuelve otro documento, devuelve nada.

### Lo que resultó ser falso

- **«Las providencias son .docx y esta extensión no las lee» era falso dos veces**, y estaba escrito en cuatro sitios: el docstring del módulo, la descripción de la herramienta, `describir_fuentes` y el README.

  Primero, **no son .docx**: de 22 providencias muestreadas en las cuatro salas, **18 son `.doc` binario**, 3 `.docx` y 1 `.pdf`. Una librería de OOXML habría fallado en el grueso del corpus, y en silencio.

  Segundo, **no hace falta ninguna librería**: su propio backend GraphQL ya sirve el texto extraído. La introspección está abierta y expone `getContentSearch(previewDocument:{id, room, text})`. Lo que devuelve no es el documento sino los pasajes que contienen `text`: sin él llegan 547 caracteres de rótulos, con «despido» 49.956 y con un punto —que casa con todo— la providencia entera.

### Corregido

### Dependencias

- **Primera dependencia de peso del proyecto: `unpdf`**, para leer el PDF del Consejo de Estado. El bundle pasa de 669 kB a 2,2 MB, y se carga en diferido para que solo lo pague quien pida un texto.

  Se probó antes **`@llamaindex/liteparse`**, que era **el doble de rápido** —417 ms contra 884 en la misma sentencia de 36 páginas, con el mismo contenido: 15.969 palabras frente a 15.970— y aun así se descartó: trae **un binario nativo por plataforma** (17,9 MB en Windows, 24,5 en Linux). El `.mcpb` viaja sin `node_modules`, así que la herramienta respondía `Failed to load native module for win32-x64`. Comprobado ejecutando el servidor compilado en un directorio limpio, que es como se instala de verdad; con `unpdf`, la misma prueba responde el texto. Este proyecto ya había descartado antes una dependencia nativa, y por la misma razón.

  Nota al margen: el OCR de `liteparse` viene activado por defecto y sobre un PDF con capa de texto costaba **125.011 ms** en vez de 417. Juzgar una librería por su configuración por defecto habría dado la respuesta contraria.

### Corregido

- **El quitador de preámbulo de Word se comía la cabecera de los fallos.** Descarta las líneas cortas iniciales para limpiar la basura que Word dejó en los documentos viejos, y la cabecera de la Corte son siete líneas de menos de 40 caracteres: «CORTE SUPREMA DE JUSTICIA», «Radicación n.° 46498», el ponente, «SL3772-2018». Se perdían enteras, **con el radicado dentro, que es la clave con la que se cita**. El propio `ponytail:` de `parse.ts` había anticipado este caso y señalado la salida; se aplicó por ahí, ampliando `INICIO_REAL` con CORTE, SALA y RADICACIÓN. El preámbulo de Word nunca empieza por esas palabras: son «Clean», «false», «mso-…» o cifras sueltas.

## [1.8.2] — 2026-08-04

Un recorrido completo por las 23 herramientas en Claude Desktop encontró **una fuente «caída»** que no lo estaba.

### Corregido

- **Seis de las siete secciones de ANLA estaban rotas, y la extensión culpaba al portal.** Eureka usa DOS plantillas de Joomla: «leyes» es un blog (`div.article`, 10 por página) y las seis secciones temáticas son páginas de etiqueta (`ul.com-tags-tag__category`, 20 por página). El parser solo entendía la primera, así que las otras seis —que respondían **200 con sus documentos dentro**— salían como «su plantilla de Joomla cambió». Rotas eran justo las que dan la **curaduría temática**, que es lo único que esta fuente aporta: lo que sí funcionaba era la sección de leyes, la que el propio módulo documenta como la menos útil porque `resolver_cita` la resuelve mejor. Medido tras el arreglo: licencia-ambiental, biodiversidad, cambio climático, consulta previa, impacto ambiental y participación ciudadana devuelven 20 entradas cada una.
- **El «hay más» de ANLA repetía documentos.** Se deducía de contar entradas (`>= 10`) y de sumar 10 fijos, con dos plantillas que paginan distinto: la última página de cambio climático trae 12 documentos y decía «repite con desde=70», que devolvía otra vez lo ya visto. Ahora el salto se lee de los enlaces `?start=N` del propio portal, y la última página se declara última (comprobado: 72 documentos en cuatro páginas, sin repetir ninguno).

### Cambiado

- **Cuando la ficha de SUIN no responde, se dice qué servidor se cayó.** SUIN vive en dos: la ficha de vigencia en `www.suin-juriscol.gov.co` y el buscador en un índice de Azure. Al ver «SUIN no respondió» junto a un `buscar_en_suin` que funcionaba, la conclusión natural era la contraria a la verdadera —que fallaba el índice empaquetado y respondía lo consultado en vivo—, cuando son dos servidores independientes y el que se cae es el de la ficha.

## [1.8.1] — 2026-08-04

Tanda de correcciones sobre respuestas que **parecían buenas**. Ninguna fallaba: contestaban con aplomo algo distinto de lo preguntado.

### Corregido

- **Los ids temáticos ahora llevan prefijo: `ts-`, `sub-` y `tema-`.** El portal mantiene tres taxonomías que numeran cada una por su cuenta, así que el mismo entero existe en las tres: el 38968 es «Teletrabajo durante jornada día sin carro» en `listar_subtemas` e «INHABILIDADES E INCOMPATIBILIDADES / Ex Diputados» en el de `buscar_por_tema`. Advertirlo en las descripciones no bastaba —un id cruzado no daba error, respondía por el subtema equivocado—. Con el prefijo pegado al id, cruzarlos es un error explícito que además dice de qué catálogo salió.
- **La celda «Norma» del MinTrabajo perdía los decretos y se inventaba años.** Su número va pelado, sin rótulo delante, y exigirlo devolvía «Decreto  de 2026» sin número con el que citar ni filtrar. Y «Ley 1929» salía como «Ley 1929 de 1929» cuando su fila fechaba 2018: ahora solo cuenta como año el que va tras «de».
- **`resolver_cita` callaba la vigencia en los decretos.** Las leyes siempre traían la línea, aunque fuera para decir que SUIN no respondió, y los decretos la perdían sin más — que se lee como «no aplica» en vez de «no se puede saber». El índice de SUIN son casi solo leyes; ahora lo dice.
- **El Consejo de Estado repetía providencias entre páginas sin avisar.** SAMAI pagina por problema jurídico y no por caso, así que un radicado con varias tesis reaparece en la página siguiente y quien suma páginas cuenta dos veces el mismo precedente. Se recuerdan los radicados de la búsqueda en curso y los repetidos van marcados.
- **El canario de ANLA daba por caído el portal entero.** La caída es por sección: en la misma sesión «leyes» respondió y «licencia-ambiental» no.

### Añadido

- **ANLA marca la cita que su propio resumen desmiente.** Eureka titula «Ley 2585 de 2026» un artículo cuyo texto dice «la Ley 2577 de 2026»; la 2585 no existe. No se corrige el número —cuál es el bueno lo dice la fuente, no esta extensión—: se entregan los dos.
- **`describir_fuentes` acepta `fuente`.** Preguntar por el alcance de la CREG no debería costar el texto de las otras veinte.
- **Las fichas del Gestor salen rotuladas como lo que son.** El Decreto 1072 de 2015 declara «Fecha de Entrada en Vigencia: 10 de marzo de 2022»: es su dato, y cuando el año no cuadra con el del título se avisa en vez de servirlo como si lo afirmáramos nosotros.
- **La ANM y el MinTrabajo declaran hasta dónde llega su dato.** El «[Vigencia según el portal]» de la ANM es texto que ella escribió, no una comprobación; y la fila «Ley 2021 de 2021» del MinTrabajo enlaza el PDF de la Ley 2101 de 2021.

## [1.8.0] — 2026-08-03

Diez reguladores sectoriales más, en **una sola herramienta**.

### Añadido

- **`buscar_normativa_sectorial`**, con diez entidades que el Gestor Normativo no cataloga: MinAgricultura, ICA y ANM (primario y extractivo); Supersociedades, SIC, INVIMA y Superfinanciera (industria, comercio, consumo y sector financiero); MinTrabajo, Supertransporte y Parques Nacionales (transversales).

  **Una herramienta y no diez.** CREG, ANH, UPME y ANLA conservan la suya porque cada una devuelve algo distinto —la CREG entrega articulado, ANLA una clasificación temática—, pero estas diez publican todas lo mismo: un acto con tipo, número, fecha, epígrafe y enlace. Eso no rompe la regla de «una herramienta por fuente»: lo que esa regla evita son los parámetros condicionales, los que solo aplican según el valor de otro, y aquí `entidad` solo elige a quién se pregunta.

  El contrato obliga a cada adaptador a declarar **qué NO cubre**, y esa advertencia viaja en toda respuesta, haya resultados o no. Una prueba lo verifica: una fuente nueva que se registre sin ella no pasa.

### Lo que NO se construyó, y por qué

- **Nada para «la ley del sector».** Se comprobó que **los 20 Decretos Únicos Reglamentarios están todos en el Gestor** —1071 agropecuario, 1074 comercio e industria, 1076 ambiente, 1079 transporte, 1072 trabajo, 780 salud…—, resolubles con `resolver_cita` y con texto completo. Construir fuentes para eso habría duplicado peor lo que ya funciona, así que la descripción de la herramienta desvía explícitamente ese caso.

- **El filtro por entidad del Gestor no sirve para recorrer un sector**, y quedó medido: 16 normas para el Ministerio de Agricultura, 7 para el de Comercio, 1 para «Sector Transporte». El grueso está bajo «Nivel Nacional». Ese es exactamente el hueco que llenan los diez adaptadores.

### Hallazgos de la exploración

- **`normograma.info` sí es un proveedor compartido.** Estaba anotado lo contrario tras probar 20 instancias: solo respondía `prueba-dian`. Es falso — el buscador del INVIMA vive en `normograma.info/prueba-invima/buscador/Buscar.ashx`, y da **5.765 documentos**. Se encontró leyendo el JS de su aplicación Angular.
- **La SIC no era inalcanzable, era una cadena TLS rota.** Su certificado no envía el intermedio de GlobalSign. Se añadió el intermedio siguiendo el patrón que ya existía para funcionpublica.gov.co, **sin desactivar la verificación** en ningún momento.
- **El ruido administrativo es un patrón, no una anécdota.** Igual que en la ANH, en la SIC 41 de 50 filas recientes son nombramientos de personal. Cada adaptador lo aparta y lo dice.
- **Dos portales mienten con la fecha**, como ya hacía la UPME: la ANM publica la de subida al portal, no la del acto, y la Supersociedades llegó a servir «Expedición 27 Dic 0031» en una resolución de 2026.

## [1.7.0] — 2026-08-02

Tercer lote de fallos encontrados usándolo. Dos de ellos eran del tipo caro: la respuesta parecía correcta.

### Añadido

- **Cuatro reguladores sectoriales: CREG, ANH, UPME y ANLA.** Es la primera vez que este MCP sale de «ley nacional y altas cortes», y por eso el alcance se declara con más cuidado que nunca, no con menos.

  - **CREG** (`buscar_resoluciones_creg`, `obtener_resolucion_creg`) — resulta ser la mejor de las cuatro. Su «Gestor Normativo Alejandría 2.0» no es el software de Función Pública, pero publica el articulado en **HTML**, así que es la única fuente sectorial cuyo texto se puede leer aquí. Y hace algo rarísimo en Colombia: **mantiene compilaciones separadas de resoluciones no derogadas y derogadas**. Esa señal se traslada literal, con el rótulo de la propia compilación, sin convertirla en un sí o un no. Las compilaciones se publican **por año**: sin el parámetro `anio` solo se ve el año en curso —20 resoluciones frente a las 118 de 2025—, y la respuesta lo dice.
  - **ANH** (`buscar_normativa_anh`) — 785 documentos exactos, contados paginando hasta el final (39 × 20 + 5). Un formulario GET sin estado de sesión: la fuente más sencilla de todo el proyecto. **Dos de cada tres son actos de personal** —15 de 20 en la primera página—, así que se ocultan por defecto y se dice cuántos se ocultaron.
  - **UPME** (`buscar_normativa_upme`) — su portal es WordPress y dejó `wp-json` abierto, con un tipo propio `circular_resolucion`. Aviso que va en la propia descripción porque induce a error: **la fecha que publica es la de publicación en la web, no la de la norma** — la «Resolución 1163 de 2024» figura publicada en 2025. El número y el año reales se leen del título.
  - **ANLA** (`listar_normativa_ambiental_anla`) — su sistema «Eureka» aporta una **curaduría temática**, no documentos nuevos: casi todo lo que lista son leyes y decretos que `resolver_cita` ya resuelve mejor, con texto y vigencia. La herramienta lo dice y remite. Un detalle que habría producido citas falsas: Eureka escribe «Decreto – Ley 2893 de 2011» con guion largo, y el extractor ingenuo sacaba de ahí «Ley 2893 de 2011», que es **otra norma**.

  ANH y UPME solo publican PDF, así que entregan epígrafe y enlace, como ya hacían la Corte Suprema y el Consejo de Estado.

- **`describir_fuentes` declara los límites de esta ampliación.** Añadir cuatro reguladores crea justo el riesgo que este proyecto combate: que «tener algo sectorial» se lea como «tener lo sectorial». Por eso la herramienta ahora dice, con todas las letras, que **no** están la SIC, la Superfinanciera, la CRC ni la Superservicios.

- **`describir_fuentes`.** Declara el alcance real sin consultar la red: qué responde cada una de las seis fuentes, con qué fecha se generaron los índices empaquetados —números leídos de los propios ficheros, no prosa escrita a mano— y, sobre todo, **qué NO está cubierto**: el estado procesal de un caso, la vigencia de los decretos (el índice de SUIN son casi solo leyes, porque los sitemaps de decretos devuelven 404), la normativa departamental y municipal, y los tribunales distintos de las tres altas cortes.

  Existe para una sola situación, que es la más peligrosa de todas: que una búsqueda vacía se lea como «esa norma no existe». Si el índice deja de viajar con la instalación, la herramienta lo dice en vez de callarlo — una capacidad ausente no es un resultado negativo.

  La idea está tomada del `list_sources` de `@ansvar/colombian-law-mcp`, que fue lo mejor que encontré al revisarlo. Su implementación no era aprovechable —declara `jurisdiction: "EE"` (Estonia) y `languages: ["en"]` en un servidor colombiano cuyo corpus está en español—, pero el concepto de publicar la procedencia y la cobertura como dato consultable sí lo era.

- **Los índices empaquetados dejan de poder degradarse en silencio.** Son la diferencia entre que esto funcione y que encuentre la mitad sin avisar, y no había una sola prueba que los mirara: un `generar-indice` truncado habría dejado todo en verde. Ahora se afirman sus tamaños (12.063 pares tema/subtema, 56.458 asociaciones, 11.599 leyes de SUIN, con umbrales al 90 %) y que traen una fecha de generación legible, sin la cual no se puede advertir de que están viejos. La idea —afirmar el tamaño del corpus como contrato— viene de los `golden tests` de `@ansvar/colombian-law-mcp`.

- **`resolver_cita` distingue tres silencios que antes se veían iguales.** Que el índice de SUIN no esté instalado, que SUIN no responda y que la norma no conste en el índice producían todos la misma respuesta: ninguna línea de vigencia. Los dos primeros son estados del sistema, no datos sobre la norma, y ahora se dicen —«capacidad ausente» y «la fuente no respondió»—. El tercero se sigue callando, porque la regla general ya cubre el «no consta». Portado del `detectCapabilities` del mismo servidor, que apaga funciones según lo que traiga su base y lo publica en vez de fingir.

- **La Corte Suprema amplía la búsqueda en vez de darla por vacía.** Con la frase exacta por defecto, una consulta de varias palabras sin coincidencia literal devolvía «no encontré», que no es lo mismo que «no existe esa frase». Ahora, si la frase exacta no da nada, se reintenta uniendo las palabras con OR y **la respuesta se abre diciendo que es una búsqueda ampliada** y que hay que verificar la pertinencia de cada resultado. La escalera —lo más específico primero, ampliar solo si hace falta, y decir siempre cuál de las dos respondió— viene del `buildFtsQueryVariants` del mismo servidor.

### Corregido

- **`historial` daba por intacto lo que el propio texto mostraba reformado.** Pedir el historial de la Ley 1221 de 2008 respondía «las notas del Gestor no registran cambios», mientras que el artículo 6 traía tres notas a la vista. La causa: el parser solo reconocía una de las **tres formas** en que el portal anota un cambio. Ahora lee las tres, con las notas reales como prueba:

  - pasiva: `(Modificado por el art. 1 Decreto 666 de 2017)`
  - activa entre paréntesis: `(Adiciona Art 54 numerales 13, 14,15 de la Ley 2466 de 2025)`
  - control constitucional: `Declarada inhibida por ineptitud sustantiva de la demanda (Numeral 1. ) Sentencia de la Corte Constitucional C-351 de 2013`

  Las dos formas nuevas **exigen que la nota identifique la norma o la sentencia**, y la activa exige además ir entre paréntesis. Sin esas dos condiciones entraba la prosa del articulado —«las normas que la modifiquen o adicionen»— y, peor, el artículo de vigencias, que dice qué deroga **esta** norma: se habría registrado al revés, como si la hubieran reformado a ella.

- **El mismo punto ciego en las advertencias de vigencia.** El artículo 6 de la Ley 1221 —inhibida en un numeral, exequible de forma condicionada en otro y adicionado por la Ley 2466 de 2025— se mostraba **sin una sola advertencia**. Ahora avisa de las notas en activa y de las de control constitucional, que es donde vive la parte de un artículo que no rige como está escrita.

- **`resolver_cita` sin año elegía por ti, sin decirlo.** «Decreto 1072» son cuatro decretos —2025, 2015, 2004 y 1999— y devolvía el de 2025, sobre tarifas de energía, cuando el que casi cualquiera cita es el de 2015, el Único Reglamentario del Sector Trabajo. Acertaba la forma y fallaba el fondo, sin nada en la respuesta que invitara a sospechar. Ahora, cuando el mismo tipo y número existen en años distintos, **devuelve los candidatos y pide el año** en vez de escoger. Las citas que no son ambiguas —«Decreto 1083», «Ley 909»— siguen resolviéndose directas.

- **`buscar_normas` fallaba en silencio al filtrar por entidad.** `Ley` + `1993` + `Congreso de la República` devolvía cero pese a existir la Ley 80 y la Ley 100 de ese año, porque el Gestor no cataloga por emisor: la misma consulta con `Nivel Nacional` devuelve 39. El mensaje mandaba a dudar de la norma cuando el equivocado era el filtro, así que ahora **nombra esa entidad** cuando el vacío viene de filtrar por otra.

### Cambiado

- **`buscar_jurisprudencia_consejo_estado` pagina.** Antes solo existía la primera página: con 15.406 páginas de resultados y un tope de 5, la sexta providencia era inalcanzable. La salida estaba en el propio botón «Copiar Link Permanente de Búsqueda»: un **GET con la consulta y el número de página**, sin `__VIEWSTATE`, sin cookie y sin POST. Se comprobó radicado por radicado, en tres consultas distintas, que devuelve exactamente lo mismo que el postback, así que **sustituye a toda la maquinaria de WebForms** en vez de convivir con ella.

  Se pide por `pagina` y no por el `desde` del resto de herramientas porque SAMAI pagina en bloques de ~10 que no siempre traen 10 filas legibles: un desplazamiento exacto sería un número inventado.

  De paso, cada providencia trae ahora **el enlace a su ficha de proceso**, en vez de remitir al buscador para que se busque a mano.

- **`exacto` viene activado en `buscar_jurisprudencia_suprema`.** El modo por defecto unía las palabras con OR y devolvía 33.607 resultados en la sala Penal y 3.318 en la Civil: para más de una palabra era inservible, y la propia herramienta lo advertía en cada respuesta. Ponerlo en `false` sigue disponible para ampliar a propósito una búsqueda que quedó corta.

- **`buscar_conceptos_fp` exige `numero` o `anio`.** Sin filtro devolvía los 21.759 conceptos, y el listado no dice de qué trata ninguno. `buscar_normas` y `buscar_jurisprudencia` ya rechazaban la llamada vacía.

- **Las providencias que no traen texto dan el número para pegarlo.** Corte Suprema y Consejo de Estado no publican el texto en un formato legible aquí; ahora la respuesta termina con el radicado o el número de cada providencia, listo para el buscador oficial, en vez de un enlace genérico.

- **`listar_catalogos` dice de quién son sus catálogos.** Buscar «DIAN» entre las entidades devolvía vacío y se leía como que no hay normativa de la DIAN. Son catálogos **solo del Gestor Normativo de Función Pública**: la DIAN tiene su propio normograma, y SUIN y las tres cortes quedan fuera.

- **Un 500 del Consejo de Estado se reportaba como «el portal cambió su estructura».** Al reemplazar la maquinaria de WebForms por el enlace permanente se perdió la comprobación del código de estado, y SAMAI responde `500 The wait operation timed out` cuando su base de datos agota el tiempo con consultas amplias. El canario culpaba al marcado y mandaba a actualizar la extensión, que no arregla nada. Ahora se distingue: la fuente se cayó, y así se dice.

- **Una prueba acusaba al índice cuando el caído era el portal.** El e2e de SUIN fallaba con «falta `datos/indice-suin.json`: genera el índice» durante una caída de SUIN, con el índice intacto y sus 11.599 leyes dentro: mandaba a regenerar media hora de datos para nada. Ahora distingue las dos causas preguntándole a `describir_fuentes` si el índice viaja, y solo culpa al índice cuando de verdad falta.

### Sin cambios, a propósito

- **«Telebrajo durante jornada día sin carro».** La errata es del portal de Función Pública y así está indexada. Corregirla en silencio rompería la correspondencia con la fuente, así que se sigue devolviendo tal cual; quien cite ese subtema debe citarlo como está.

## [1.6.0] — 2026-08-01

### Añadido

- **Consejo de Estado** (`buscar_jurisprudencia_consejo_estado`), con lo que se completan **las tres altas cortes**. Contencioso administrativo: nulidad y restablecimiento, contratación estatal, nulidad electoral, reparación directa y conceptos de la Sala de Consulta. Cada resultado trae radicado, fecha, sala, ponente, las partes y —lo que de verdad orienta— **el problema jurídico que la Sala se planteó y su respuesta**.

  Es la única fuente sin API: su buscador es ASP.NET WebForms. Tres cosas costaron averiguarse y quedan escritas en el módulo porque ninguna es evidente:

  - **La búsqueda no es un botón.** Es un LinkButton que dispara `__doPostBack('ctl00$MainContent$BusquedaRapidaLinkButton')`. Sin ese `__EVENTTARGET` el portal responde 200 con la misma página sin haber buscado nada, y eso se parece tantísimo a «no hay resultados» que estuvo a punto de quedar documentado como un límite del portal cuando era un error de lectura.
  - **No hay asistente de tres pasos.** Las pestañas son `slideUp/slideDown` en el navegador: todos los campos viven en el mismo formulario y basta una petición.
  - **El `__VIEWSTATE` se reutiliza** entre búsquedas, así que el formulario se pide una vez por proceso.

  El canario cuenta providencias y nunca mira el código HTTP —aquí un 200 no significa nada— y distingue dos fallos: que el postback no llegara a ser una búsqueda, y el traicionero, que el buscador sí buscara pero el marcado cambiara y no se pudiera leer ninguna fila.

### Nota sobre un error evitado

El primer parser emparejaba el radicado con la tesis **por cercanía en el HTML**. Con diez bloques de texto y solo siete radicados separados por decenas de miles de caracteres, eso habría atribuido la tesis de una providencia a otra: una cita falsa, con toda la apariencia de ser correcta. Se corrigió leyendo cada campo por su id indexado antes de que llegara a publicarse.

## [1.5.0] — 2026-08-01

### Añadido

- **Aviso de versión nueva, diseñado para no molestar.** Se publican versiones cada pocos días y quien instaló el `.mcpb` no se entera, pero un recordatorio en cada respuesta compite con el texto de la norma por la atención de quien lee. Por eso: una consulta al registro **por proceso** y solo después de la primera petición —nunca en el arranque—, **un aviso por sesión** y nunca más, silencio definitivo si el registro no contesta en tres segundos, y **solo versiones mayores o menores**: un parche no interrumpe a nadie. El texto distingue las dos formas de instalación, porque quien usa el `.mcpb` no se actualiza solo.

### Explorado y no implementado

- **SAMAI (Consejo de Estado).** Mapeado entero: su buscador de jurisprudencia es **WebForms puro**, sin ScriptManager ni servicios web; el manejador genérico `.ashx?Servicio=` solo alimenta widgets de la interfaz, y la relatoría anterior es JSF. El postback real devuelve **200, 447.531 caracteres y cero radicados**: la búsqueda es un asistente de tres pasos que arrastra 53 KB de estado opaco por petición.

  Lo decisivo no es el peso sino que **un postback rechazado responde 200 con la misma página**, indistinguible de «no hay resultados» — justo el vacío silencioso que este proyecto tiene prohibido. Implementarlo exige tres postbacks encadenados y un canario que cuente radicados en vez de mirar el código HTTP.

## [1.4.0] — 2026-08-01

### Añadido

- **`obtener_sentencia` con `seccion`.** Devuelve solo los antecedentes, las consideraciones o la decisión. La T-099/24 pasa de 140.162 caracteres a 39.906, y la C-337/11 de 134.223 a 8.312 empezando por el RESUELVE. Antes había que adivinar qué `buscar_en_texto` pedir para llegar al fallo.

  Dos trampas que costaron una corrección cada una: el encabezado debe ocupar su propio renglón y estar en mayúsculas, porque «Decisión frente a la cual presentó recurso…» —prosa a mitad de la sentencia— pasaba por encabezado y devolvía el trozo equivocado, que parece la respuesta; y una sección no se corta con su propio encabezado, porque tras «III. DECISIÓN» viene «RESUELVE» y cortar ahí dejaba la fórmula de cortesía sin la parte resolutiva.

- **`obtener_norma` con `historial`.** Reconstruye qué normas modificaron, adicionaron o derogaron una norma o un artículo, a partir de las notas que el propio portal incrusta en el texto. El Decreto 1083 trae 99 cambios distintos, 96 con la norma identificada.

  Se devuelve **siempre la nota literal** junto a los campos sueltos, y lo que la nota no dice queda vacío en vez de completarse. Tampoco se ordenan por fecha ni se deduce cuál rige hoy: eso exigiría interpretar, y aquí interpretar mal es afirmar algo falso sobre derecho vigente.

## [1.3.3] — 2026-08-01

### Corregido

- **El aviso de baja pertinencia de `buscar_jurisprudencia` culpaba siempre al filtro de fechas**, incluso cuando no se había enviado ninguno: mandaba a quitar un `desde/hasta` que quien consultaba nunca puso. Ahora la causa que sugiere corresponde a lo que se pidió, y si la búsqueda se restringió a autos propone no restringirla, porque suelen ser de trámite.

### Verificado, no era un fallo

- **El filtro `entidad` de `buscar_normas` sí se aplica.** Con `palabras="encargo"`: 10 resultados sin filtro, 5 con Función Pública y **0 con Corte Constitucional**. Que coincidieran los resultados con y sin filtro en una prueba concreta era porque esos conceptos ya eran todos de esa entidad.

## [1.3.2] — 2026-08-01

Todo lo de esta versión salió de dos sesiones de uso real en Claude Desktop. Ninguna prueba lo habría encontrado.

### Corregido

- **`buscar_jurisprudencia_suprema` no respetaba el límite.** Más exactamente: el parámetro no existía y el backend pagina de diez en diez, así que `limite=1` y `limite=25` devolvían los mismos 10. Ahora hay un `limite` real.
- **Providencias duplicadas, el fallo más grave.** El índice de la Corte guarda una entrada por ARCHIVO, no por providencia: el mismo auto en `.docx` y `.pdf`, y a veces con el ponente escrito de dos formas («Myriam Avila» y «Myriam Ávila Roldán»). Una página de diez podía traer solo dos documentos distintos repetidos cinco veces cada uno, y al paginar buena parte de lo prometido eran copias. Se deduplica por número de providencia conservando la grafía más completa del ponente, **y la respuesta dice cuántas entradas traía la página frente a cuántas providencias distintas quedaron**, porque si no «quedan N» sigue prometiendo documentos que no existen.
- **El recuento era engañoso.** El buscador de la Corte Suprema hace texto completo sobre la providencia entera y no descarta palabras comunes: `"de"` solo devuelve 69.454 resultados y «despido sin justa causa» daba 176.012 frente a 20.233 con `exacto=true`. Ese número se presentaba como «coinciden». Ahora se rotula como coincidencia parcial, se remite a `exacto=true` y la descripción de la herramienta explica el mecanismo.
- **«Artículos detectados» inventaba artículos en decretos compilados.** Las referencias cruzadas de las notas entraban como encabezados: en el Decreto 1083 aparecían «21», «5» y «19» entre 2.2.1.3.1, y en el Decreto 1072 un «2.2.2.47.7» fuera de secuencia. Ahora el encabezado debe abrir renglón, la misma regla que ya usaba la extracción de un artículo suelto.
- **El tipo de norma mal escrito no daba ninguna pista.** «Decreto 1567 de 1998» no existe —es «Decreto Ley»— y la respuesta era un «no encontré» sin salida. Ahora se reintenta sin filtrar por tipo y se nombra el tipo oficial.
- **La vigencia se perdía en las citas sin año.** «Decreto 1083» no traía el bloque de SUIN; ahora el año se toma del título que resolvió el Gestor.

### Documentación

- **La vigencia solo cubre leyes.** El índice tiene 11.585 leyes y 11 decretos porque los sitemaps de decretos de SUIN devuelven 404. Que no conste para un decreto no significa ni vigente ni derogado, y así se advierte en las instrucciones y en el README.
- **`buscar_en_suin` tiene huecos de índice.** «Teletrabajo» devuelve cero pese a estar en el título de la Ley 1221 de 2008, y una frase larga empareja por sus palabras comunes y trae normas de 1877 sin relación. La descripción lo advierte y remite a `buscar_por_tema` o `resolver_cita`.

## [1.3.1] — 2026-08-01

### Corregido

- **Las 26 vulnerabilidades que reportaba `npm install`.** No estaban en el código: hasta el 1 de agosto la única versión publicada en npm era la **1.0.0**, que declaraba `zod`, `cheerio` y el SDK de MCP como dependencias de ejecución y arrastraba **208 paquetes**. La 1.0.1 lo corrigió pasándolas a desarrollo —esbuild ya las empaqueta dentro del bundle— pero nunca llegó a publicarse. Con la 1.3.0 en el registro, `npm install normativa-colombia-mcp` instala **1 paquete y ninguna dependencia**.
- `esbuild` sube a 0.28.1: la 0.24.2 arrastraba [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99). Solo afectaba a su servidor de desarrollo, que este proyecto no usa, y era dependencia de desarrollo: nunca llegó a nadie que instalara el paquete. `npm audit` queda en cero.

### Documentación

- README al día con las cinco fuentes, las quince herramientas y la vigencia, que dejó de ser un «no se puede saber».
- Se documentan los límites medidos: los ~20 s de la primera búsqueda tributaria, las providencias de la Corte Suprema en `.docx` y los tres avisos sobre el dato de vigencia.
- El manifiesto del `.mcpb` declara las quince herramientas; se había quedado en once.

## [1.3.0] — 2026-08-01

### Añadido

- **Corte Suprema de Justicia** (`buscar_jurisprudencia_suprema`): providencias de las salas de Tutelas, Civil, Laboral y Penal. Cada una trae **las normas que cita**, resolubles con `resolver_cita`. Su backend es GraphQL con la introspección abierta, así que el esquema está verificado, no adivinado.
- **Normograma de la DIAN** (`buscar_normativa_tributaria`, `obtener_documento_dian`): lo tributario, aduanero y cambiario, que ninguna otra fuente cubría.
- `pedirJson` añade POST al cliente HTTP conservando ritmo, cadena TLS y reintentos.

### Corregido

- La búsqueda de la DIAN se cachea por término. Su portal devuelve siempre el resultado completo —3,16 MB— y no admite tope: se probaron `max`, `top`, `limite`, `rows`, `pagina/tam` y `start/count`, y los siete devuelven lo mismo. Cada página con `desde` volvía a bajar los 3 MB; ahora la segunda pasa de 20 s a 0 ms.

### Notas

Cuatro afirmaciones del plan resultaron falsas al reproducir las peticiones: el certificado de `normograma.info` no cubre `www`, la instancia del Senado en ese normograma no existe, el `/api` de la Corte Suprema es GraphQL y no REST, y sus providencias son `.docx` y no PDF escaneados.

## [1.2.0] — 2026-08-01

### Añadido

- **SUIN-Juriscol, y con él la vigencia**, que ninguna fuente publicaba. Índice offline de 11.599 leyes (1844-2026) generado desde sus sitemaps, que es la única vía porque su buscador Solr no resuelve ni por nombre ni por IP.
- `resolver_cita` responde con SUIN cuando el Gestor no tiene la norma. Antes decía «no encontré», que se lee como «no existe».
- `buscar_en_suin`: 56.832 documentos por materia, sector y entidad emisora.
- Paginación real con `desde` en `listar_normas_fp` y `buscar_conceptos_fp`.
- `npm run medir`: banco de métricas repetible.

### Corregido

- **El estado de vigencia se lee del registro del documento, no de su prosa.** La etiqueta visible falta en documentos antiguos —la Ley 74 de 1923 está DEROGADA y no la muestra— y donde aparecen ambas se contradicen: la Ley 1541 de 2012 dice «Vigente» en pantalla y «Vigencia en Estudio» en su campo.
- Un documento sin texto extraíble se informa como tal, con detección de PDF escaneado, en vez de devolver un vacío que se lee como «no dice nada».
- `obtener_sentencia` acepta la cita corta (`C-337/11`), no solo la ruta interna.
- El parser de citas ya no parte los números largos: «Ley 99999999 de 1800» perdía el año y el error pedía un año que sí se había indicado.

### Rendimiento

- Bundle minificado: 1.099 → 583 KB.
- Índice temático sin los títulos que nunca se muestran: 4,92 → 3,10 MB.
- Primera consulta temática: 95,6 → 70,2 ms.

## [1.1.0] — 2026-07-28

### Corregido

- `limite_caracteres` se ignoraba al usar `buscar_en_texto`, tanto en `obtener_norma` como en `obtener_sentencia`: pedir 1.500 caracteres devolvía más de 18.000. Era el defecto más caro, porque reventaba el contexto justo en las normas grandes, que son las que el troceado existe para poder manejar. Ahora el tope manda en los dos modos.
- Un `limite_caracteres` por debajo del mínimo lanzaba un error de validación crudo. Ahora se ajusta al rango en silencio.
- `buscar_normas` rechazaba el subtema por nombre sin decir qué esperaba. Ahora lo acepta si se indica también el tema —los subtemas no son únicos en el portal— y si falta el tema, lo explica.
- El respaldo temático atribuía los resultados a un par tema/subtema que no era el suyo. Ahora dice qué filtro se usó y advierte que las dos taxonomías del portal no coinciden.

### Añadido

- `max_pasajes` en `obtener_norma` y `obtener_sentencia`, para acotar cuántos extractos devuelve `buscar_en_texto`.
- `buscar_jurisprudencia` señala las providencias que no mencionan el término buscado. Al acotar por fechas, el buscador de la relatoría pierde precisión y colaba resultados sin relación.
- `listar_subtemas` advierte en su descripción que el catálogo de búsqueda y el índice temático son dos taxonomías distintas del portal, con ids que no son intercambiables.

## [1.0.1] — no publicada

### Corregido

- El paquete de npm declaraba como dependencias el SDK de MCP, cheerio y zod, y `npm install` bajaba 111 paquetes que nunca se usan: esbuild ya los empaqueta dentro del bundle. Pasan a dependencias de desarrollo y la instalación queda sin dependencias.

### Añadido

- El README documenta las tres formas de instalar desde npm: `npx`, local y global.

## [No publicado]

### Añadido

- Documentos de comunidad: código de conducta, guía de contribución, política de seguridad, plantillas de issue y de pull request.
- Guarda `SIN_RED=1` para correr solo las pruebas de lógica pura, sin consultar los portales.

## [1.0.0] — 2026-07-28

Primera versión. Publicada en [npm](https://www.npmjs.com/package/normativa-colombia-mcp) y como extensión `.mcpb` en [Releases](https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases/tag/v1.0.0).

### Añadido

- Once herramientas sobre dos fuentes oficiales: Gestor Normativo de Función Pública y relatoría de la Corte Constitucional.
- `resolver_cita`, que entiende las formas colombianas de citar («Ley 909 de 2004», «C-337/11», «art. 6 de la Ley 1221 de 2008») y resuelve a la norma exacta.
- Búsqueda dentro del articulado (`buscar_en_texto`), que es la búsqueda de texto completo que los portales no ofrecen.
- Respaldo temático: cuando la búsqueda por palabras rinde poco se reintenta por el subtema oficial. Para «teletrabajo» pasa de 3 documentos a 43 conceptos.
- Índice temático empaquetado (12.054 subtemas) que responde sin red.
- Instrucciones de uso que el servidor entrega al cliente al conectarse.
- Cuatro comandos listos en Claude Desktop.

### Notas de diseño

- Ninguna norma se devuelve entera: el Decreto 1083 son 925.000 caracteres.
- Un parseo roto lanza `CanarioError` en vez de devolver una lista vacía, que se leería como «no existe esa norma».
- Se completa la cadena TLS incompleta de `funcionpublica.gov.co` con el intermedio correcto, sin desactivar la verificación.
- Una petición por segundo sostenida por dominio, ráfaga de cinco, y respeto a `Retry-After`.
- Toda respuesta lleva enlace oficial y fecha de consulta.

### Limitación conocida

Ninguna de las dos fuentes publica la vigencia como dato estructurado. La extensión traslada las marcas de «Derogado» y «Modificado por» del texto, pero no puede confirmar que una norma siga vigente.
