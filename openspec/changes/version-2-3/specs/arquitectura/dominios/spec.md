# Spec Delta

## ADDED Requirements

### Requirement: Herramienta sin dominio propio
`descargar` SHALL usar las fuentes de los demás dominios sin declarar fuentes propias. `DOMINIOS=-descargar` SHALL omitirla de `tools/list` y las instrucciones SHALL decirlo. Una fuente o un dominio apagado SHALL seguir apagado al descargar.

#### Scenario: Descargas apagadas
- **WHEN** el servidor arranca con `DOMINIOS=-descargar`
- **THEN** la herramienta no aparece en `tools/list`, las instrucciones lo dicen y ninguna otra llamada escribe en carpetas del usuario

#### Scenario: Fuente apagada
- **WHEN** se pide descargar una `ref` de una fuente apagada en `FUENTES`
- **THEN** ese documento falla diciendo que la fuente está desactivada y no sale ninguna petición
