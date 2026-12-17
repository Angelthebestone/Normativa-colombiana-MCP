# Spec Delta

## Purpose

Las fuentes sectoriales que sin `anio` consultan el año actual lo calculan al responder, para que el cambio de año no deje la consulta en un año viejo sin avisar.

## ADDED Requirements

### Requirement: Año en curso calculado, no fijo
Una fuente que sin `anio` consulta «el año actual» SHALL usar el año en curso de Bogotá (`anioBogota()`) y SHALL NOT llevar el año escrito como constante en el código, la nota ni el canario. Medido el 2026-12-17: MinDeporte (`deporte.ts`), la Gaceta de la SIC (`sic_gaceta.ts`) y los conceptos de la Auditoría (`auditoria.ts`) fijaban 2026.

#### Scenario: Consulta sin año tras el cambio de año
- **WHEN** un cliente consulta MinDeporte sin `anio` el 2027-01-05
- **THEN** la consulta pide el año 2027 y el anterior, y la nota nombra esos años

#### Scenario: El portal aún no publica el año nuevo
- **WHEN** el portal no tiene todavía la página del año en curso
- **THEN** la respuesta lo dice y consulta el año anterior, en vez de lanzar `CanarioError` o devolver un vacío como si no hubiera normas

#### Scenario: Carpeta anual con identificador del portal
- **WHEN** la fuente necesita un identificador de carpeta por año (Auditoría, carpeta de conceptos)
- **THEN** el identificador se descubre desde la página raíz del portal o, si no se puede, la respuesta declara el año que cubre
