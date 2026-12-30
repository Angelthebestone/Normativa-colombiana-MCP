# Configuración

El servidor se configura con variables de entorno. Ninguna es obligatoria.

| Variable | Para qué | Ejemplo |
| --- | --- | --- |
| `FUENTES` | Apagar fuentes o dejar solo algunas | `-creg,-sectorial` |
| `DOMINIOS` | Quitar herramientas enteras | `-contratacion` |
| `CARPETA_DESCARGAS` | Carpeta, con ruta absoluta, donde guarda `descargar` cuando la llamada no indica otra; en el `.mcpb`, campo **Carpeta de descargas**. Sin ella, `Descargas/normativa-colombia` | `/home/ana/normas` |
| `CACHE_DIR` | Carpeta de la caché en disco; `off` la quita | `off` |
| `ACTUALIZACION_AUTOMATICA` | Que el servidor se actualice solo; en el `.mcpb` viene encendida | `true` |

## Fuentes y herramientas

Si no necesitas ciertas fuentes, apágalas con la variable de entorno `FUENTES` (en Claude Desktop, campo **Fuentes**). Las herramientas exclusivas de una fuente apagada no se publican y las compartidas la omiten avisándolo.

Cada fuente tiene su clave y se apaga por separado. Hay dos formas, que no se mezclan:

- **Todas menos estas:** `-mintrabajo,-creg`.
- **Solo estas:** `corte,suin`. El Gestor Normativo sigue activo aunque no se nombre, porque es el corpus principal; se quita con `-gestor`.

Claves: `gestor`, `corte`, `suprema`, `consejo`, `sic_relatoria`, `jep_relatoria`, `ccb_laudos`, `supersociedades_relatoria`, `dian`, `suin`, `senado`, `diario`, `sidn`, `gaceta_congreso`, `anm_avisos`, `creg`, `anh`, `upme`, `anla`, `secop`, `secop_i`, `multas`, `proponentes`, `proponentes_i`, `paa`, `paa_i`, `dane`, `ideam`, `upra`, `igac`, `upme_geo`, `xm`, `terridata`, `suit`, `transmilenio`, `catastro_bogota`, `ckan_bogota`, `siata`, `banrep`, `banrep_publicaciones`, `snies`, `arancel`, `hts`, `a2m`, `mof_china`, `snice`, `siscomex`, `camara_proyectos`, `senado_proyectos`, `sucop`, `confecamaras`, `siis`, `supersoc_estados`, `supersoc_insolvencia`, `dian_comercio`, `sipi_marcas`, `sipi_patentes`, `sipi_disenos`, `sirna`, `copnia`, `conalpe`, `jcc`, `pep`, `sigep`, `cvlac`, `datos_gov`, `minagricultura`, `minenergia`, `ica`, `anm`, `ant`, `supersociedades`, `sic`, `invima`, `superfinanciera`, `supersalud`, `mintrabajo`, `mineducacion`, `mintic`, `cancilleria`, `minciencias`, `mincit`, `ansv`, `supertransporte`, `mintransporte`, `unidadvictimas`, `parques`, `ancp`, `minsalud`, `supersolidaria`, `superservicios`, `auditoria`, `minvivienda`, `snr`, `aerocivil`, `icbf`, `dnda`, `cne`, `procuraduria`, `cndj`, `inpec`, `minambiente`, `jep`, `mindeporte`, `dimar`, `fogafin`, `dnp`, `sic_actos`, `sic_gaceta`. En los portales de instituciones es la misma que usa el parámetro `institucion`. `sectorial` es un atajo para el grupo que va de `minagricultura` a `sic_gaceta`. `sic` son las resoluciones de la SIC y `sic_relatoria`, los fallos que dicta como juez.

Para quitar herramientas enteras usa `DOMINIOS` (en Claude Desktop, campo **Herramientas**) con la misma sintaxis: `-contratacion` quita `contratacion` y `jurisprudencia,contratacion` deja esas dos y `norma`, que solo se quita con `-norma`. Claves: `norma`, `jurisprudencia`, `diario` (`buscar_diario_oficial`), `contratacion`, `empresa`, `persona`, `datos`, `comercio` (`comercio_exterior`) y `descargar` (no es un dominio de fuentes: es la única que escribe en disco, y en una lista «solo estas» hay que nombrarla). Todas se pueden apagar.

Las dos variables se combinan: una herramienta cuyas fuentes están todas apagadas tampoco se registra (`FUENTES=-secop` quita las dos plataformas, multas, proponentes y planes, y con ellos `contratacion`; `-secop_i`, solo SECOP I) y las instrucciones de `initialize` dicen cuál falta y por qué. Quitar herramientas ahorra contexto; quitar fuentes de una herramienta que sigue activa, no.

Una clave desconocida se ignora, y el servidor lo avisa en `stderr` y en sus instrucciones con las claves parecidas. Solo impide arrancar una configuración que no se puede aplicar: mezclar las dos formas o una lista «solo estas» sin ninguna clave válida.
