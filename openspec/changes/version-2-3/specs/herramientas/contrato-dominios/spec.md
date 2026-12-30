# Spec Delta

## ADDED Requirements

### Requirement: Presupuesto de contexto con hasta nueve herramientas
El servidor SHALL mantener `tools/list` con 26.000 caracteres JSON o menos, como máximo 9 herramientas registradas, cada descripción con 600 caracteres o menos e `instructions` con 2.400 caracteres o menos. La comprobación SHALL medir el bundle real con `initialize`, `tools/list` y `prompts/list`, ejecutarse en `npm run check` y fallar nombrando el límite y el valor medido.

#### Scenario: Medición dentro del presupuesto
- **WHEN** se ejecuta la comprobación de contexto sobre el bundle con las herramientas de dominio registradas
- **THEN** informa caracteres de `tools/list`, herramientas registradas, descripción máxima e `instructions`, y termina en verde si no supera ningún límite

#### Scenario: Décima herramienta
- **WHEN** el servidor registra una décima herramienta en `tools/list`
- **THEN** la comprobación falla y dice que se superó el máximo de 9 herramientas

#### Scenario: Descripción demasiado larga
- **WHEN** una descripción de herramienta supera 600 caracteres
- **THEN** la comprobación falla nombrando la herramienta y el valor medido

## REMOVED Requirements

### Requirement: Presupuesto de contexto con hasta siete herramientas
**Reason**: La 2.3 añade `descargar` y `comercio_exterior`.
**Migration**: Rige el presupuesto con hasta nueve herramientas.
