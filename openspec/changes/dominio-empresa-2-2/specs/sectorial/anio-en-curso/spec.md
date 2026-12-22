# Spec Delta

## Purpose

El año de una consulta lo elige quien consulta: el servidor no lleva ninguno escrito ni lo supone, para que el cambio de año no deje la respuesta en un año viejo sin avisar.

## ADDED Requirements

### Requirement: El año lo elige quien consulta
Una fuente que separa sus actos por año SHALL exigir `anio` y SHALL NOT llevar un año escrito como constante en la consulta, la nota ni el canario, ni suponer el año en curso. Medido el 2026-12-17: MinDeporte, la Gaceta de la SIC y los conceptos de la Auditoría fijaban 2026; la CREG, la Superfinanciera y la Supertransporte suponían el actual.

#### Scenario: Consulta sin año
- **WHEN** un cliente consulta sin `anio` MinDeporte, los conceptos de la Auditoría, la Superfinanciera o la Supertransporte
- **THEN** la respuesta es un error de argumentos que pide `anio` y lista los años que publica el portal, leídos de su índice

#### Scenario: Año que el portal no publica
- **WHEN** el cliente pide un año sin página en el portal
- **THEN** la respuesta dice que no lo publica y lista los que sí, en vez de lanzar `CanarioError` o devolver un vacío

#### Scenario: CREG sin año
- **WHEN** el cliente consulta la CREG sin `anio`
- **THEN** la respuesta lo pide y dice desde qué año publica, sin consultar su portal

#### Scenario: Gaceta de la SIC
- **WHEN** el cliente consulta la Gaceta sin `anio` ni número de edición
- **THEN** la respuesta pide uno de los dos sin consultar el portal

#### Scenario: Carpeta anual con identificador del portal
- **WHEN** la fuente necesita un identificador de carpeta por año (conceptos de la Auditoría)
- **THEN** el identificador se lee del índice del portal y el año de la carpeta es el de sus documentos si su nombre no lo trae
