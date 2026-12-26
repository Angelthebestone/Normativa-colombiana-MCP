# Sondeo del hilo persona-a (tareas 1.1 y 1.2)

Medido el 2026-12-24 (hora de Bogotá), una petición por segundo y por dominio. Sin credenciales, sin desactivar TLS. No se anotan nombres ni documentos.

| Candidata | Veredicto | Motivo |
| --- | --- | --- |
| SIRNA | **PASA** | Estado de la tarjeta por número de tarjeta profesional. |
| COPNIA | **PASA** | Registro por número de matrícula. |
| CPAE | DESCARTADA | La verificación de matriculado solo recibe tipo y número de documento. |
| CPNAA | DESCARTADA | La búsqueda por matrícula está protegida con reCAPTCHA; la otra es por documento. |
| CONALPE | **PASA** | La ruta del portal por matrícula consulta sin captcha (revisión del mismo día). |

## SIRNA

| URL | Método | Estado | Tiempo | Respuesta |
| --- | --- | --- | --- | --- |
| `sirna.ramajudicial.gov.co/Paginas/Inicio.aspx` | GET curl | 200 | 0,66 s | HTML (el 2026-12-15 daba 504) |
| `vigenciaspublicas.ramajudicial.gov.co/Certificados.aspx` | GET curl | 200 | 0,54 s | Certificado de vigencia: solo por documento |
| `…/Paginas/Sanciones.aspx` | GET curl | 200 | 1,0 s | Sanciones: solo por documento |
| `…/Paginas/Estado.aspx` | GET curl | 200 | 0,66 s | Número de tarjeta o de plástico |
| `…/STS/Servicio/ConsultaDisciplinaria.svc/json/ConsultarEstadoDocumento` | POST sin `Referer` | 403 | 0,41 s | vacío |
| igual, con `Referer` de `Estado.aspx` (con y sin cookie) | POST curl y Node | 200 | 0,81 s | `ConsultarEstadoDocumentoResult.EstadoDocumento[]`: `Nombres`, `Apellidos`, `NumeroTarjeta`, `EstadoTarjeta`, `NumPlastico`, `IndicadorP`, `IdContacto` |
| igual, número inexistente | POST | 200 | — | lista vacía, `Mensaje.Respuesta: "Exitoso"` |

Sin captcha ni sesión. El `Referer` es el único requisito. Se publican nombre, número de tarjeta y estado; plástico e identificador interno se descartan. Vigencia y sanciones quedan fuera por pedir cédula. No hay búsqueda por nombre. El tope de 6 cifras que acepta el adaptador es una decisión propia, para no enviar cédulas: el portal no lo declara.

## COPNIA

| URL | Método | Estado | Respuesta |
| --- | --- | --- | --- |
| `tramites.copnia.gov.co/…/CertificateOfGoodStandingStart` | GET curl y Node | 200 | formulario con `__RequestVerificationToken` y cookie anónimos |
| igual, `ActionCode=1`, `SearchWithCode=2`, matrícula sin guion | POST | 200 | «No hay información de la matrícula» |
| igual, matrícula con guion | POST | 200 | estado, tipo, número, nombre completo, profesión, resolución nacional y fecha; **también tipo y número de identificación** |

Sin captcha ni sesión de usuario. El adaptador no lee la identificación, no guarda copia en disco y no llama a `GenerateCertificate` (crea un certificado en el portal).

## CPAE

`cpae.gov.co` 200 → `tramites.cpae.gov.co/public` (SPA Angular, 200). En `main.*.js`, la verificación de matriculado es `getGraduateLicensure(documentNumber, documentType)` y la de certificados pide el código de un certificado ya emitido. No hay consulta por nombre ni por matrícula.

## CPNAA

`www.cpnaa.gov.co`: la portada respondió 200 con `curl`; la página de consulta falló dos veces con `curl` (conexión reiniciada, luego rechazada) y respondió 200 con Node. La consulta es un iframe de `oficinavirtual.cpnaa.gov.co/consulta_online/por_documento` (200) con la pestaña `por_numero` (200): el botón nace deshabilitado hasta completar un reCAPTCHA (`data-sitekey`). No se probó a enviar sin él.

## CONALPE

`www.conalpe.gov.co` no conectó con `curl` una vez (310 s) y respondió con Node; `conalpe.gov.co` 200 con curl. SPA Angular.

El formulario general (`/tramitesyservicios/Consulta-Inscritos`) tiene `recaptcha` obligatorio en el navegador y no envía el token. La misma SPA tiene la ruta `…/Consulta-Inscritos/:numeroMatricula`, que al abrirse consulta por matrícula **sin mostrar captcha**: es la que usa el adaptador, también como enlace oficial. Primer veredicto: descartada por el formulario; revisado a PASA por esta ruta y por decisión del responsable de buscar cómo incluirla.

| URL | Método | Estado | Respuesta |
| --- | --- | --- | --- |
| `/api/ConsultarInscrito/estado?matricula=10000` | GET sin token ni cookie | 200, 0,54 s | JSON con nombres, `estadoSolicitud1`, `nombreUniversidad`, `matricula[]` (fecha, estado, suspensión) y **`docIdentidad`** |
| igual, matrícula inexistente | GET | 404 | vacío |
| `/api/ConsultarInscrito/noexiste` | GET | 500 | vacío (distingue ruta rota de matrícula inexistente) |
| `/tramitesyservicios/Consulta-Inscritos/10000` | GET | 200 | la SPA |

El adaptador solo pide por matrícula (hasta 6 cifras, para no enviar cédulas), no lee `docIdentidad` y no guarda copia en disco. El estado se traduce como lo hace la página: solicitud «Aprobado» con `idEstadoMatricula` 0 es «Matriculado», si no «Suspendido».

## Datos abiertos (datos.gov.co)

`pymi-7cgj` y `gzys-2yfx` (CPNAA) no traen nombre ni número: solo carrera, ciudad, universidad y fechas. `7d7s-zztj` (CPAE, 141.940 filas, 1987-2020) trae un «No.» sin nombre que nada confirma que sea la matrícula. Ninguno sirve para identificar a una persona.

## CPNAA, revisión

El script de la consulta envía `{data, token}` a `/realizar_consulta` y trata `error_captcha`: el servidor exige el reCAPTCHA. Sigue DESCARTADA.
