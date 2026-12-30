# Flujo de CVStudio Master

## Infraestructura institucional

Todo proyecto nuevo de CVStudio Argentina parte de CVStudio Master. Reutilizar la cuenta institucional de GitHub, Git Credential Manager, la App de fuentes privadas, GitHub Actions, la cuenta Cloudflare y el Centro de Operaciones. Aprovisionar recursos dedicados por slug y entorno con los permisos centrales existentes. Los secretos de plataforma se rotan por integración. Cada proyecto conserva sus accesos de aplicación en la bóveda con el alcance que corresponda.

Separar evaluación y producción. Una alta comercial usa un slug libre y datos sintéticos hasta su aprobación. Las pruebas de infraestructura compartida validan accesos, compilan sin desplegar y leen las rutas existentes. Para probar creación y escritura, usar el alta autorizada de un proyecto nuevo y recursos dedicados al slug.

## Alta y publicación de agendas privadas

Para un proyecto nuevo con persistencia compartida, ejecutar `node --use-system-ca config/desarrollos/publicar-master.mjs <slug-nuevo> "<título>" "<horario>"` desde el repositorio central. El comando utiliza la sesión de Git Credential Manager ya configurada. Lanza los tres trabajos de creación de fuente privada, D1 y R2, comprueba sus resultados y escribe la referencia en el catálogo antes de invocar la publicación. Conserva los recursos creados al detectar un fallo para poder retomar el paso pendiente.

Este ejemplo muestra la sintaxis para una agenda privada con dos horarios.

```powershell
node --use-system-ca config/desarrollos/publicar-master.mjs estudio-ejemplo "Agenda del estudio" "Lunes 10:00" "Viernes 14:00"
```

Usar un slug disponible de hasta 40 caracteres, en minúsculas ASCII, con números y guiones simples entre segmentos. Pasar de uno a ocho horarios como argumentos separados. Reservar el ejemplo para ilustrar la sintaxis y usar el slug del encargo real. La portada queda en `https://cvstudio.com.ar/demos/<slug>/` y el panel en `https://cvstudio.com.ar/demos/<slug>/admin/`. El comando corresponde al perfil de agenda persistente. Para otros perfiles, usar el flujo de publicación correspondiente del repositorio central.

La agenda persistente separa el acceso público de consulta del usuario privado `admin`. GitHub Actions genera su clave, activa los bindings dedicados y verifica en producción una reserva visible desde otra sesión y las operaciones de archivos. El registro de la credencial usa un testigo OIDC limitado a la cuenta, repositorio, rama y workflow institucionales. La clave cifrada puede revelarse o copiarse desde **Clientes y monitoreo web → Demos con monitoreo de clientes → Detalles → Accesos y credenciales**, tras la validación de identidad de Dirección.

El piloto real [Master Final QA](https://cvstudio.com.ar/demos/master-final-qa/) pasó las comprobaciones de [fuente privada](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/48796341706), [D1](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/48796056987), [R2](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/48796231511), [publicación y registro](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/48798093707) y [recuperación segura](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/48798872627). Los trabajos se ejecutaron por separado durante la integración. El comando único consolida los mismos trabajos para el siguiente slug nuevo.

El panel persistente usa un archivo de texto privado de hasta 4 KiB por demo. Sus límites diarios son 100 escrituras o eliminaciones y 1.000 descargas por proyecto. El perfil general de archivos de la plantilla conserva sus propias cuotas.

## Criterios de aceptación de nuevas demos

Aplicar estas comprobaciones según el perfil de cada demo comercial autorizada. Usar datos sintéticos. La siguiente agenda comercial compatible es la prueba real del comando único para ese perfil.

| Etapa | Evidencia requerida |
| --- | --- |
| GitHub | Repositorio privado, commit inicial y lectura mediante token temporal de la App. |
| Infraestructura | D1 dedicada con migraciones y persistencia entre sesiones. Bucket R2 privado con escritura, lectura, reemplazo y eliminación de un archivo sintético. |
| Publicación | Portada y panel en el dominio oficial. Verificar el panel privado, el acceso de consulta y las rutas en escritorio y móvil. |
| Registro comercial | Ficha con estado **Demo publicada**, repositorio, URLs y recursos en **Desarrollos y despliegues**. Comparar el contador de clientes confirmados antes y después. |
| Bóveda | Credencial administrativa generada, guardada cifrada y recuperada en una nueva verificación contra el panel. Informar solo la ubicación del registro en la bóveda. |
| Monitoreo | Primera lectura de portada y panel consolidada con HTTP 200 y TLS válido. Registrar las dos rutas y la hora de comprobación. |

Guardar los enlaces a las ejecuciones, el commit fuente y la versión del Worker. Si algún paso falla, identificar la causa y retomar ese paso con los recursos ya creados. Informar el resultado de cada etapa por separado. La ficha conserva su condición de demo hasta que Dirección confirme la contratación.

## Demos con almacenamiento de sesión

Para el perfil de prueba limitado a una sesión, seguir el procedimiento manual del catálogo:

1. Reservar un slug libre. Con la App habilitada, ejecutar **CVStudio Master · crear agenda privada**. El trabajo crea un repositorio `cvstudio-ar/cvstudio-demo-<slug>` privado y lo inicializa con `demo.json`. El descriptor solo admite `slug`, `title` y `slots` (hasta ocho textos). Su contenido se muestra en la demo pública. GitHub otorga a la App acceso a los repositorios que ella misma crea.
2. Agregar una entrada a `config/cloudflare/demos/private-agenda-sources.json` con **repository**, **commit** (SHA completo) y **name** (el mismo título del descriptor). El alta devuelve estos tres valores en el resumen. Configurar una vez la variable `CVSTUDIO_DEMO_SOURCE_APP_ID` y el secreto `CVSTUDIO_DEMO_SOURCE_APP_PRIVATE_KEY` en el repositorio central. Para el alta, la App privada requiere **Repository creation → Write** y **Contents → Read and write**. Instalarla con **Only select repositories** limitado a demos autorizadas. Para publicar, el trabajo emite un token de **Contents → Read** para los repositorios del catálogo. Las integraciones anteriores, incluido el piloto original, siguen con sus claves de lectura hasta una migración autorizada. [Permisos de GitHub Apps](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app)
3. Revisar el commit central en `main` y ejecutar **Cloudflare Demos → publicar** con la confirmación de cambio de versión. La misma ejecución verifica el acceso a Cloudflare, prepara las fuentes, compila sin publicar, activa la versión y comprueba el dominio oficial. La lectura de MyN Styl conserva su flujo y clave previos. La primera publicación crea secretos de sesión si faltan. Las siguientes conservan los existentes.
4. Verificar las comprobaciones públicas del trabajo **demos** y el resultado del trabajo **registrar**. El piloto comprueba inicio de sesión, cambio persistente en la sesión, aislamiento frente a una sesión nueva y otro slug, reinicio y salida. El registro usa el testigo temporal OIDC de GitHub en un trabajo separado, con el repositorio, la rama y el workflow restringidos. Las fichas existentes gestionadas manualmente, archivadas o retiradas quedan fuera de las escrituras automáticas.
5. Consultar la ficha en **Desarrollos y despliegues**. El registro confirma la versión, las URLs, el repositorio, los recursos y el historial. El resultado del monitor periódico se verifica por separado. Si hay un fallo después de activar el Worker, inspeccionar el resumen, corregir la causa y repetir la comprobación. Restaurar una versión compartida requiere la confirmación del procedimiento existente.

El piloto [Master App QA](https://cvstudio.com.ar/demos/master-app-qa/) comprobó el 11/12/2026 la creación del repositorio privado, el primer commit de la App, el acceso con un segundo token limitado a lectura y la publicación sin una clave SSH propia. El panel usa datos sintéticos aislados por sesión. [Alta en GitHub Actions](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/48791547587) · [Publicación y registro](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/48791805198)

## Acceso comercial de evaluación

Al crear una demo comercial, el flujo del perfil debe habilitar desde su primer despliegue un acceso de evaluación activo para administración y, si existe, otro distinto para el campus. El alta debe instalar automáticamente las identidades públicas y sus permisos de evaluación. Entregar usuario y contraseña propios de cada demo. Mostrar ambos en «Acceso de demostración», con «Copiar credenciales» e «Ingresar a la demo». La sesión permite entrar directamente con esas credenciales, sin alta de la persona evaluadora, invitación, correo de activación ni enlaces temporales.

Las cuentas públicas solo operan sobre datos ficticios. Aislar los permisos y las escrituras de los accesos privados, la bóveda, la infraestructura y los demás proyectos. Si hay cobros o inscripciones, usar el simulador. La copia de prueba debe poder restaurarse sin tocar datos ajenos. Al convertir en cliente, deshabilitar el acceso de evaluación y sus sesiones, retirar las credenciales visibles y habilitar la autenticación de producción antes de importar datos reales.

Antes de entregar, abrir una sesión de navegador limpia por demo. Probar el formulario y el acceso directo, guardar una edición de prueba en administración, cerrar sesión, volver a ingresar y confirmar que persiste. Repetir en el campus si existe. Verificar la restauración y el aislamiento desde otro navegador. Aplicar este criterio a cada nuevo perfil comercial.

### Credenciales administradas por CVStudio Master

Generar una contraseña solo crea un valor candidato. Guardarla en el Centro solo actualiza la copia cifrada en la bóveda. La aplicación usa su propio mecanismo de autenticación. Para un acceso privado administrado por Master, aplicar y verificar primero la credencial en la aplicación mediante su flujo de despliegue, registrar el valor por el canal seguro institucional y volver a comprobar el acceso con la verificación de bóveda. Si falla, revisar las dos operaciones antes de entregar o cambiar un registro. Los accesos visibles de evaluación y la credencial privada de administración son independientes.

## Registro comercial

Para una demo de servicios, crear la fuente privada con el perfil `servicios`, confirmar que su repositorio está aislado y fijar el commit que contiene la aplicación revisada. Agregarla a `config/cloudflare/demos/private-agenda-sources.json` con `profile: "servicios"` y `persistent: true`. **Cloudflare Demos** prepara el código y los assets aprobados, usa bindings D1 y R2 dedicados y aplica las migraciones al publicar. La validación previa compila el mismo paquete sin migrar ni activar una versión. El registro y la bóveda reutilizan el flujo central.

El 13/12/2026 se completó el alta integral del perfil de servicios para **Aguirre Food Systems**. Se verificaron la [fuente privada](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/49145275384), [D1](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/49144811424), [R2](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/49144814673) y la [publicación, registro y bóveda](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/49145503271). El monitor consolidó HTTP 200 con TLS válido para la portada y el panel.

Las publicaciones automáticas se registran como **Demo publicada** en **Desarrollos y despliegues**. Las siguientes publicaciones actualizan la versión y el historial y conservan el estado comercial ya definido por Dirección. El monitor sigue verificando las rutas publicadas con independencia del estado comercial.

Dirección registra una contratación con **Convertir en cliente** en la ficha del desarrollo. La acción reutiliza la ficha de Clientes cuando coincide el sitio. Los sitios que todavía no tienen monitoreo de Master se activan al confirmar la contratación y pasan a **En línea** cuando el monitor registra una respuesta satisfactoria. Las demos publicadas que ya están en la cola de Master conservan ese monitoreo. Las demos con monitoreo heredado, como MyN Styl American, conservan su ficha y frecuencia y cuentan con un cupo separado de los cuatro clientes confirmados. Su historial queda en **Clientes y monitoreo web → Demos con monitoreo de clientes**.

## Alcance y comprobaciones

| Componente | Flujo actual |
| --- | --- |
| Worker y rutas | Worker central ya creado y ruta común permanente. El token de publicación solo requiere acceso a ese Worker. El paso de compilación y las pruebas públicas informan por separado activación y resultado. |
| Repositorios | El flujo de alta usa un token temporal de GitHub App y se limita al prefijo `cvstudio-demo-`. La App queda autorizada en las demos que crea. Cualquier repositorio preexistente adicional exige selección explícita. El piloto y MyN mantienen sus claves exclusivas hasta una migración autorizada. |
| D1 y almacenamiento | La agenda persistente usa D1 y R2 privados y dedicados al proyecto. La agenda de sesión guarda el estado sintético en una cookie cifrada y ligada al slug. |
| Credenciales | `demo / demo2026` habilita la consulta pública de la agenda persistente. Actions genera la credencial privada y la entrega a la bóveda por OIDC. La verificación contra el panel devuelve únicamente el resultado y la recuperación por una persona requiere revalidación de Dirección. |
| Monitoreo | El programador existente ejecuta cada cinco minutos una cola para portadas y paneles de las demos publicadas mediante el registro automático. La ficha muestra código HTTP, verificación TLS, tiempo desde el encolado, fecha de comprobación, próxima revisión e incidencias. La cola de demos es independiente de los cuatro cupos de clientes. |
| Diseño | Para demos comerciales, aplicar el [protocolo de diseño](protocolo-diseno-cvstudio.md), comprobar escritorio y móvil y usar recursos y contactos de demostración. La agenda del piloto es una prueba funcional sintética. |

## Entrega y retiro

Informar nombre, URL pública, panel, credenciales de demostración, funcionalidades, pruebas, estado de publicación, estado del monitor, registro en el Centro y pendientes. Guardar el commit fuente, la ejecución y la versión del Worker. La referencia a la fuente privada no incluye el valor de la clave.

Para retirar una agenda privada, quitar su entrada del catálogo, revisar el destino y publicar una nueva versión. Confirmar HTTP 404 en el slug y comprobar los proyectos vecinos. Conservar el repositorio y los respaldos hasta que el retiro de esos recursos se autorice por separado.

## Gestión de usuarios en desarrollos para clientes

Cuando un desarrollo incluye gestión de usuarios, el administrador principal debe poder crear e invitar cuentas, editar nombre y correo, reenviar o cancelar invitaciones pendientes, restablecer contraseñas, desactivar, reactivar, revocar y eliminar cuentas con confirmación explícita. Los administradores comerciales no pueden administrar ni eliminar la cuenta principal. Aplicar esta restricción en el servidor y en el acceso a datos.

La cancelación invalida la invitación. La eliminación definitiva borra la identidad de Auth y su registro administrativo, revoca las sesiones renovables y debe cortar de inmediato los permisos del sitio aunque un token emitido todavía no haya vencido. En infraestructura compartida, comprobar la pertenencia antes de borrar. Conservar las identidades compartidas y los datos del sitio, incluidos los archivos que deban permanecer publicados. Si hay recursos asociados que impiden un borrado seguro, indicar el motivo y mantener el estado consistente.

Antes de entregar, probar alta, invitación, reenvío, cancelación, inicio de sesión, baja, protección de la cuenta principal, aislamiento y reutilización del mismo correo después del borrado. Usar cuentas de prueba y comprobar la desaparición en Auth y en el registro administrativo. Para correo institucional compartido, comprobar el flujo del cliente y una ruta de control de otro cliente antes de aceptar el cambio.

### Invitaciones por correo y activación del acceso

Para un proyecto multicliente, verificar el dominio remitente y limitar la credencial al envío del sitio autorizado. Guardar la clave en el almacén de secretos de ejecución. Si un cliente necesita un diseño propio, aplicar el asunto y el cuerpo en su flujo. Antes de cambiar un transporte compartido, verificar que los demás clientes conserven sus remitentes, plantillas y rutas de acceso.

Las invitaciones de un solo uso deben abrir primero una pantalla del dominio definitivo que no consuma el token en una visita GET. Verificar el token al enviar la contraseña o al confirmar explícitamente el acceso. Mantener separados los mensajes y rutas de invitación y recuperación. Ante un enlace vencido, indicar cómo pedir otro para ese mismo flujo. Evitar el seguimiento de clics en enlaces de autenticación.

Antes de entregar, comprobar la recepción en un buzón de prueba, revisar el mensaje con imágenes habilitadas y bloqueadas, y abrir el enlace dos veces sin enviar el formulario para simular el escaneo de correo. Completar la activación, ingresar con la nueva contraseña, verificar los permisos del rol comercial y eliminar la cuenta de prueba. Si el proveedor coloca el correo en spam, revisar los resultados de SPF, DKIM y DMARC y documentar la ubicación real del mensaje. Registrar la cuenta principal en la bóveda con el acceso de Dirección.

## Capacidad del monitor

El cron existente procesa hasta 40 rutas de demos cada cinco minutos. El piloto y los destinos con incidentes se programan cada cinco minutos, sujetos a la capacidad de la cola. Las demos sanas, salvo el piloto, tienen una frecuencia inicial de una hora. El techo es de 11.520 consultas HTTP diarias para el monitor de demos. En un mes de 30 días son hasta 345.600 solicitudes adicionales al Worker. Con dos rutas por demo, el máximo teórico es de 240 demos por hora. Los reintentos, los incidentes y los picos de carga reducen esa capacidad. Revisar la cola y la facturación antes de ampliar el lote o acortar la frecuencia. [Precios y cuotas de Workers](https://developers.cloudflare.com/workers/platform/pricing/)

Solo se sondean rutas de `https://cvstudio.com.ar/demos/<slug>/` y su panel que coincidan con fichas publicadas por el flujo automatizado. No se envían credenciales ni se almacenan cuerpos de respuestas en el historial institucional. Una respuesta HTTP demuestra que la conexión HTTPS superó la validación del certificado. La medición incluye la espera de la cola. Dos fallas abren una incidencia y una respuesta sana posterior la cierra. Las incidencias cerradas se conservan durante 90 días.

## Comprobar permisos de aprovisionamiento

Guardar por separado `CLOUDFLARE_D1_PROVISION_TOKEN` y `CLOUDFLARE_R2_PROVISION_TOKEN` en **Settings → Secrets and variables → Actions**. Limitar ambos a la cuenta que aloja `cvstudio-demos`. Usar respectivamente **D1 → Edit** y **Workers R2 Storage → Edit**. Después, ejecutar **CVStudio Master · comprobar provisión** para confirmar que ambas API responden. Este ensayo realiza lecturas y no crea recursos ni configura facturación. La creación y la persistencia se comprueban con un proyecto aislado una vez autorizados los productos.

Para una base nueva, ejecutar **CVStudio Master · aprovisionar D1 privada**, ingresar el slug nuevo y confirmar la creación. El trabajo crea `cvstudio-demo-<slug>`, aplica la migración base con Wrangler, compila su binding `DB` sin publicar un Worker y confirma la persistencia en dos llamadas remotas independientes. Si la base ya existe, detiene el alta sin usarla. La prueba real creó `cvstudio-demo-master-infra-qa`. [Ejecución verificada](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/48699685234)

Para un bucket nuevo, ejecutar **CVStudio Master · aprovisionar R2 privada** con un slug libre. El flujo usa almacenamiento Standard, confirma que no haya acceso por `r2.dev` ni por dominios personalizados y comprueba escritura, lectura, reemplazo y eliminación con un solo objeto sintético. Conserva el bucket vacío para el desarrollo. Si ya existe un bucket con ese nombre, el flujo se detiene antes de escribir.

### Cuotas y facturación

La plantilla de desarrollos nuevos limita cada archivo a 5 MB y el almacenamiento registrado a 50 MB por proyecto. Aplica además 100 intentos de carga y 1.000 intentos de descarga por día UTC, con contadores atómicos en la D1 dedicada. Mantener el bucket privado y acceder únicamente desde el Worker. Los límites de la aplicación controlan ese proyecto; el consumo hecho desde otras integraciones se revisa en la cuenta.

En Cloudflare, revisar **Billing → Billable Usage → Budget alerts**. La cuenta de CVStudio tiene alertas de gasto facturable acumulado a USD 2 y USD 5, verificadas en el panel el 11/12/2026. Cloudflare envía un aviso cuando el gasto acumulado cruza el umbral. El aviso no detiene las operaciones. Evitar límites de gasto globales de Workers para controlar R2, porque podrían afectar los demás desarrollos de la cuenta. [Alertas de presupuesto de Cloudflare](https://developers.cloudflare.com/billing/manage/budget-alerts/)

Cuando se confirme una exposición, identificar primero las dependencias y preparar un reemplazo con los permisos existentes. Actualizar el secreto correspondiente en GitHub Actions y validar el reemplazo antes de revocar la credencial anterior. Para la App, generar otro par de claves en la misma aplicación y conservar el App ID y la instalación. Registrar solo la fecha de vencimiento y el resultado del ensayo.

### Sustitución de R2 y GitHub App

1. Crear un token de cuenta R2 con **Workers R2 Storage → Edit** dentro de CVStudio y actualizar `CLOUDFLARE_R2_PROVISION_TOKEN` en Actions. [Tokens de cuenta de Cloudflare](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/)
2. En **CVStudio Master Automation → Credentials → Key pairs**, generar una clave nueva en la App existente y actualizar `CVSTUDIO_DEMO_SOURCE_APP_PRIVATE_KEY` en Actions. Conservar el App ID, la instalación, los permisos y D1. [GitHub Apps](https://github.com/settings/apps) · [Secretos de Actions](https://github.com/cvstudio-ar/cvstudio-ar.github.io/settings/secrets/actions)
3. Confirmar mediante metadatos que se actualizaron ambos secretos. Ejecutar el preflight de provisión y la validación de Cloudflare Demos. Cuando las comprobaciones pasen, identificar y revocar únicamente los valores previos. Registrar el nuevo vencimiento de R2 y confirmar el retiro de los valores anteriores.

Rotación cerrada el 13/12/2026 con retiro confirmado por Dirección. La comprobación posterior abarcó [D1 y R2](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/49147457403), [GitHub App y Cloudflare Demos](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/49147459527) y [recuperación de accesos en bóveda](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/runs/49147461727).

### Vencimiento de los tokens

El registro interno de CVStudio Master conserva únicamente el destino, la fecha confirmada de vencimiento y el estado del token. El cron revisa a las 09:00 de Argentina y publica avisos en **Seguridad y Protección de Marca → Alertas** a 30, 14 y 7 días del vencimiento y cuando vence. Cada aviso se registra una sola vez por token, fecha y umbral. Un token pendiente de emisión queda sin fecha.

Al rotar un token, guardar su reemplazo en GitHub Actions, comprobar el acceso y actualizar el registro privado con la fecha confirmada. Resolver la alerta anterior al confirmar el retiro del valor previo. El token D1 está **activo** y vence el **10/03/2027** a las **23:59:59 de Argentina**. El token R2 está **activo** y vence el **13/12/2027** a las **23:59:59 de Argentina**. Sus avisos preventivos están programados para el **13/11**, **29/11** y **06/12 de 2027**, a las **09:00 de Argentina**.

## Estados operativos y verificación de accesos

La ficha comercial conserva su estado. El monitor distingue Operativo (ambos controles recientes con TLS), Demo en desarrollo, Pendiente de vinculación de dominio y Error operativo verificado (caída confirmada). Una medición incompleta no acredita disponibilidad ni caída. Marae espera vinculación de dominio. Su panel personalizado no admite el protocolo de acceso estándar. La bóveda queda sin validar. Al completar el dominio revisar las vistas de Desarrollos y Monitoreo independientemente de la integración de acceso.

Registrar cada autenticación personalizada en el mapa custom de project-checks.mjs antes del alta. Sin adaptador revisado no se envían credenciales ni se declara verificación. El método master-v1 exige confirmación explícita sin omisión. Las credenciales demostrativas compartidas no intervienen en esta verificación. Revisar el resumen de Actions por proyecto. La publicación exige los controles de las fuentes modificadas en el último commit y de las nuevas altas, y mantiene los fallos globales. Para cambios de fuente agrupar las referencias en el commit de publicación. Ejecutar node config/cloudflare/project-checks.test.mjs sin credenciales.
