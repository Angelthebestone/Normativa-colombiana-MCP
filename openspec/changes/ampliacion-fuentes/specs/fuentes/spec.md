# Spec Delta

## ADDED Requirements

### Requirement: Fuentes públicas sin cédula
Una fuente nueva SHALL responder sin credenciales, captcha ni cédula, SHALL tener clave propia en `FUENTES` y SHALL lanzar `CanarioError` si cambia de forma. La respuesta SHALL NOT mostrar cédulas, correos ni teléfonos de personas.

#### Scenario: Portal con captcha
- **WHEN** el sondeo de un portal encuentra captcha, inicio de sesión o consulta solo por cédula
- **THEN** no se registra y el sondeo guarda la petición que lo probó

### Requirement: Sin regresiones
Las llamadas que ya existían SHALL devolver lo mismo; el servidor SHALL mantener siete herramientas y `tools/list` por debajo de 20.000 caracteres.

#### Scenario: Llamada anterior
- **WHEN** un cliente repite una llamada de la 2.2.0
- **THEN** recibe la misma respuesta, salvo la lista de fuentes consultadas
