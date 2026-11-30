# PagerDuty / Opsgenie

Lleve sus guardias y sus incidentes de [PagerDuty](https://www.pagerduty.com) y [Opsgenie](https://www.atlassian.com/software/opsgenie) a Gladys: vea en su panel quién está de guardia y qué incidentes están abiertos, reaccione a un nuevo incidente en una escena y avise a alguien desde Gladys cuando algo va mal en casa (congelador demasiado caliente, fuga de agua, alarma de la sala de servidores…).

La integración usa las API en la nube de PagerDuty y Opsgenie: Gladys necesita acceso a Internet. Funciona con PagerDuty, Opsgenie o ambos a la vez.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **PagerDuty / Opsgenie** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración, rellene las cuentas que utiliza y guarde. El botón **Probar la conexión** comprueba las claves.

### PagerDuty

- **Clave de API REST**: lee los servicios, los incidentes abiertos, los calendarios y quién está de guardia. En PagerDuty, **Integrations → API Access Keys → Create New API Key**; basta con una clave de **solo lectura**. Las cuentas alojadas en Europa eligen la región **Europa**.
- **Clave de integración (Events API v2)**, opcional: permite a las escenas activar, reconocer y resolver incidentes. En PagerDuty, abra el servicio que debe recibir los incidentes de Gladys, **Integrations → Add an integration → Events API V2**, y copie su **Integration Key**.

### Opsgenie

- **Clave de API**: en Opsgenie, **Settings → Integrations → Add integration → API**, con los permisos **Read** y **Create and Update**. Las cuentas alojadas en Europa eligen la región **Europa**.

### Intervalo de actualización

Frecuencia de lectura de los incidentes y las guardias, un minuto como mínimo (60 s por defecto). Ambos servicios limitan el número de peticiones por cuenta: elija algunos minutos si muchas herramientas ya usan la misma cuenta.

## Dispositivos

La pestaña **Descubrimiento** muestra, para cada cuenta:

- **un dispositivo por servicio de PagerDuty** y **un dispositivo para la cuenta de Opsgenie**: número de **incidentes activados**, número de **incidentes reconocidos** y título del **último incidente abierto**;
- **un dispositivo por calendario** (PagerDuty u Opsgenie): **quién está de guardia** ahora mismo.

Añada los que le interesen: conservan su historial, y un servicio renombrado en PagerDuty conserva su dispositivo. Un servicio o un calendario creado más tarde aparece en la siguiente actualización.

## Escenas y paneles

### Disparadores de escena

- **Nuevo incidente**: se ha abierto un incidente de PagerDuty o una alerta de Opsgenie.
- **Incidente reconocido**: alguien ha reconocido un incidente abierto.
- **Incidente resuelto**: se ha resuelto un incidente o cerrado una alerta de Opsgenie.
- **Cambio de guardia**: ahora otra persona está de guardia en un calendario.

Los disparadores de incidente se filtran por servicio (o cuenta de Opsgenie), por proveedor y por urgencia (las prioridades P1 y P2 de Opsgenie cuentan como urgencia alta). La escena puede usar el título, el servicio, la urgencia, el proveedor, la clave, el número y el enlace del incidente. **Cambio de guardia** da el calendario, las personas ahora de guardia y las anteriores.

Los cambios se detectan en cada actualización: la primera lectura tras un arranque solo registra la situación, sin disparar nada.

### Acciones de escena

- **Activar un incidente**: abre un incidente de PagerDuty (en el servicio de la clave de integración) o una alerta de Opsgenie, con un título, detalles y una gravedad (crítica, error, advertencia, información). Dele una **clave de incidente** como `temperatura-congelador` para actualizar el mismo incidente en lugar de abrir uno nuevo cada vez. Salida: la clave del incidente.
- **Reconocer un incidente** y **Resolver un incidente**: por clave de incidente, la salida de **Activar un incidente** o la variable `incident_key` de un disparador. En PagerDuty, actúan sobre los incidentes del servicio de la clave de integración.
- **Actualizar los incidentes**: lee las cuentas de inmediato. Salidas: número de incidentes abiertos, activados y reconocidos.

Ejemplo: cuando la temperatura del congelador supera -15 °C, activar el incidente `temperatura-congelador`; cuando vuelve a bajar, resolverlo.

### Widget del panel

**Panel de guardias**: los contadores de incidentes activados y reconocidos, los incidentes abiertos (primero los activados, con un enlace a cada uno), quién está de guardia en cada calendario, la cuenta con error si la hay y un botón **Actualizar**.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra un issue en el [repositorio de GitHub](https://github.com/prohand/gladys-pagerduty-opsgenie/issues).
