# Flujo de CVStudio Master

## Alta y publicación de agendas privadas

1. Reservar un slug libre. Crear un repositorio privado `cvstudio-ar/cvstudio-demo-<slug>` dentro de la cuenta existente, con los controles de acceso de GitHub. Publicar en `demo.json` solamente los campos `slug`, `title` y `slots` (hasta ocho textos). El contenido de ese descriptor se muestra en la demo pública.
2. Agregar una entrada a `config/cloudflare/demos/private-agenda-sources.json` con **repository**, **commit** (SHA completo) y **name** (el mismo título del descriptor). El piloto usa un secreto de lectura exclusivo. Para el resto de las agendas, una GitHub App instalada solo en sus repositorios emite un token temporal para los repositorios declarados. Configurar una vez la variable `CVSTUDIO_DEMO_SOURCES_APP_ID` y el secreto `CVSTUDIO_DEMO_SOURCES_APP_PRIVATE_KEY` en el repositorio central. La aplicación debe tener solo **Repository permissions → Contents → Read-only** y estar instalada con **Only select repositories**. El acceso de cada repositorio nuevo se autoriza en la instalación. [Permisos de GitHub Apps](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app)
3. Revisar el commit central en `main` y ejecutar **Cloudflare Demos → publicar** con la confirmación de cambio de versión. La misma ejecución verifica el acceso a Cloudflare, prepara las fuentes, compila sin publicar, activa la versión y comprueba el dominio oficial. La lectura de MyN Styl conserva su flujo y clave previos. La primera publicación crea secretos de sesión si faltan. Las siguientes conservan los existentes.
4. Verificar el resultado de **Verificar las demos en las URLs oficiales** y del trabajo **registrar**. El piloto comprueba inicio de sesión, cambio persistente en la sesión, aislamiento frente a una sesión nueva y otro slug, reinicio y salida. El registro usa el testigo temporal OIDC de GitHub en un trabajo separado, con el repositorio, la rama y el workflow restringidos. Las fichas existentes gestionadas manualmente, archivadas o retiradas quedan fuera de las escrituras automáticas.
5. Consultar la ficha en **Desarrollos y despliegues**. El registro confirma la versión, las URLs, el repositorio, los recursos y el historial. El resultado del monitor periódico se verifica por separado. Si hay un fallo después de activar el Worker, inspeccionar el resumen, corregir la causa y repetir la comprobación. Restaurar una versión compartida requiere la confirmación del procedimiento existente.

## Alcance y comprobaciones

| Componente | Flujo actual |
| --- | --- |
| Worker y rutas | Worker central ya creado y ruta común permanente. El token de publicación solo requiere acceso a ese Worker. El paso de compilación y las pruebas públicas informan por separado activación y resultado. |
| Repositorios | El operador que inicia un nuevo proyecto puede crearlo con su sesión GitHub existente. Para automatizar el acceso de Actions a varios repositorios sin SSH por proyecto, hace falta instalar la GitHub App de lectura y seleccionar los repositorios permitidos. El piloto y MyN ya usan claves exclusivas de lectura. |
| D1 y almacenamiento | El perfil de agenda guarda el estado sintético en una cookie cifrada y ligada al slug. Las demos con cambios compartidos requieren una base D1 dedicada o almacenamiento privado indicado en la entrega. Aprovisionar con las credenciales de producto separadas descritas en la [guía de ciclo de desarrollo](ciclo-desarrollos-cvstudio.md). |
| Credenciales | `demo / demo2026` es público y se usa dentro del perfil sintético. Para contraseñas privadas se usa la bóveda de Dirección y su validación de identidad. La integración de escritura desde CI requiere un canal específico que pueda crear una credencial cifrada sin permiso para listarla o revelarla y un adaptador del proveedor que pueda aprovisionar el acceso con seguridad. |
| Monitoreo | El monitor de producción ejecuta una comprobación programada cada cinco minutos para los destinos habilitados. Durante la auditoría tenía cuatro destinos activos de cuatro. La verificación de GitHub Actions es una prueba puntual de release. Para sumar un destino periódico, medir capacidad y autorizar una ampliación o liberar un cupo existente autorizado. |
| Diseño | Para demos comerciales, aplicar el [protocolo de diseño](protocolo-diseno-cvstudio.md), comprobar escritorio y móvil y usar recursos y contactos de demostración. La agenda del piloto es una prueba funcional sintética. |

## Entrega y retiro

Informar nombre, URL pública, panel, credenciales de demostración, funcionalidades, pruebas, estado de publicación, estado del monitor, registro en el Centro y pendientes. Guardar el commit fuente, la ejecución y la versión del Worker. La referencia a la fuente privada no incluye el valor de la clave.

Para retirar una agenda privada, quitar su entrada del catálogo, revisar el destino y publicar una nueva versión. Confirmar HTTP 404 en el slug y comprobar los proyectos vecinos. Conservar el repositorio y los respaldos hasta que el retiro de esos recursos se autorice por separado.
