# vigencia/conexion-suin Specification

## Purpose

Ajusta el plazo de conexión y el manejo de fallos de SUIN-Juriscol para no declarar la fuente caída por un timeout demasiado corto ni dejar todas las consultas de la sesión sin vigencia tras un solo fallo.

## Requirements

### Requirement: Plazo de conexión compatible con la petición
El plazo para declarar que una conexión no fue aceptada SHALL ser al menos igual al plazo de la petición (8 segundos para la ficha de SUIN) o mayor. Una conexión que tarda 4 segundos SHALL completar la petición y no SHALL mostrarse como fallo por «no aceptó la conexión en 3000 ms».

#### Scenario: SUIN conecta a los 4 segundos
- **WHEN** SUIN tarda 4 segundos en aceptar la conexión y responde antes de 8 segundos
- **THEN** la consulta obtiene la ficha de vigencia y la respuesta no informa de un fallo de conexión

#### Scenario: Tiempo de conexión agotado de verdad
- **WHEN** la conexión no se acepta dentro del plazo configurado
- **THEN** el mensaje informa del plazo real usado y no de un valor fijo de 3000 ms

### Requirement: Un fallo de conexión no bloquea toda la sesión sin reintento
Un fallo de conexión aislado SHALL reintentarse al menos una vez respetando el ritmo de una petición por segundo antes de abrir una pausa de 300 segundos. La pausa larga SHALL abrirse solo si el fallo persiste. Mientras la fuente esté degradada, la respuesta SHALL decir que no se llamó a la fuente y el motivo medido.

#### Scenario: Fallo transitorio
- **WHEN** el primer intento de conexión a SUIN vence por timeout y el segundo intento responde correctamente
- **THEN** la respuesta obtiene la ficha de vigencia y no deja la fuente marcada como degradada durante 300 segundos

#### Scenario: Fuente realmente sin conexión
- **WHEN** los intentos acotados a SUIN fallan por conexión
- **THEN** la respuesta informa de la pausa con su causa y duración, dice que esta consulta no salió a la red y no afirma que la norma no tenga estado de vigencia

### Requirement: La vigencia no se inventa cuando SUIN falla
Cuando SUIN no responda o esté degradado, `norma` SHALL informar que el estado de vigencia no consta y que no se pudo consultar SUIN, sin convertirlo en norma vigente ni derogada. La advertencia SHALL mostrarse una sola vez por respuesta y no repetirse por artículo ni por trozo.

#### Scenario: Varias normas sin SUIN
- **WHEN** se leen en lote o en trozos varias normas mientras SUIN está degradado
- **THEN** cada lectura informa que la vigencia no consta, pero el aviso de indisponibilidad aparece una sola vez por respuesta
