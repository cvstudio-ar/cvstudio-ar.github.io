# Ciclo de desarrollo, despliegue y entrega

## Arranque y datos

Iniciá cada desarrollo de CVStudio Argentina en [CVStudio Master](cvstudio-master.md). Reutilizá la cuenta institucional, la GitHub App, GitHub Actions, Cloudflare y el Centro de Operaciones. Asigná recursos, bindings y accesos de aplicación por proyecto y entorno. Las credenciales maestras se administran por integración y se reutilizan entre los proyectos autorizados.

Generá un proyecto con `node config/desarrollos/crear.mjs <perfil> <slug> <carpeta-nueva>`. Los nueve perfiles son `institucional`, `catalogo`, `tienda`, `noticias`, `radio`, `inmobiliaria`, `turnos`, `servicios` y `panel`. La base incluye portada, navegación, fichas públicas, edición, visibilidad y administración. `tienda` inicia con catálogo y consulta, `turnos` con horarios y solicitud, y `radio` con programación. Pagos, reservas con confirmación, streaming y otras funciones de dominio se integran según cada contrato. Pasá el [protocolo de diseño](protocolo-diseno-cvstudio.md) antes de publicar. Reemplazá la portada base por una composición panorámica y una variante móvil del cliente.

Ejecutá `npx wrangler@4.172.1 d1 migrations apply DB --local --config wrangler.local.json` y `npx wrangler@4.172.1 dev --config wrangler.local.json`. En `.dev.vars`, fuera del control de versiones, cargá `ADMIN_TOKEN` con un valor aleatorio de al menos 24 caracteres para probar el panel. `ENABLE_INQUIRIES=true` habilita el formulario acotado de la plantilla. Para una entrega real, usá la autenticación definida para el cliente y habilitá el formulario con los controles de abuso y privacidad que correspondan.

### Aprovisionamiento por proyecto

| Recurso | Configuración mínima |
| --- | --- |
| D1 | Crear una base distinta por proyecto y entorno. Usar binding `DB`, ID explícito y migraciones revisadas. El token Editor del Worker sirve para publicar código que referencia recursos existentes. Para migrar o exportar por API usar una credencial separada con **Account → D1 → Edit**. [Abrir D1](https://dash.cloudflare.com/?to=/:account/workers/d1) |
| R2 | Crear un bucket **privado** por proyecto y entorno cuando haya archivos compartidos. Usar binding `FILES`. Configurar una regla de ciclo de vida de un día para el prefijo `temp/`. Usar un token de objeto limitado al bucket si se necesita copiar archivos desde fuera del Worker. Para aprovisionar por API, usar **Account → Workers R2 Storage → Edit** de la cuenta correspondiente. [Abrir R2](https://dash.cloudflare.com/?to=/:account/r2/overview) |
| Cuotas y limpieza | La base de plantilla limita cada carga a 5 MB y el total temporal a 50 MB. El Worker oculta los archivos vencidos. En un Worker dedicado, programar `scheduled` cada hora para reconciliar archivos vencidos y liberar la cuota en D1. Activar alertas de facturación de la cuenta y revisar D1, R2 y Workers al entregar. [Ciclo de vida de R2](https://developers.cloudflare.com/r2/buckets/object-lifecycles/) |

Usá nombres `cvstudio-demo-<slug>` para recursos de pruebas y `cvstudio-prod-<slug>` para activos reales. Confirmá los IDs contra el panel antes de registrar un binding. Aplicá migraciones primero en local y luego en un recurso de prueba. Exportá D1 a SQL y copiá objetos de R2 y sus metadatos a un respaldo privado antes de alterar o retirar recursos. Verificá el respaldo importándolo en un destino separado. Time Travel ayuda a recuperar D1 dentro de su ventana, y cada archivo de R2 requiere su propio respaldo. La eliminación de un recurso real se ejecuta únicamente con autorización específica y tras verificar dependencias. [Exportar D1](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)

## Publicar, restaurar o archivar

GitHub Pages conserva el flujo de sitios estáticos. Para agendas y servicios privados, fijá el commit de la fuente en `config/cloudflare/demos/private-agenda-sources.json`. Los demás perfiles de backend usan `config/cloudflare/demos/registry.json` y su enrutador. Elegí **validar** y después **publicar** en [Cloudflare Demos](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/workflows/cloudflare-demos.yml). La ruta `/demos/*` y el Worker se reutilizan y los despliegues se ejecutan en serie. Confirmá portada, panel, ficha **Demo publicada**, bóveda y monitoreo. Para retirar una demo autorizada, respaldá su estado y desactivá el slug según su catálogo. Archivar la ficha solo cambia el inventario.

Usá **historial** para consultar UUID de versiones que recibieron tráfico. Si ingresás un UUID en ese mismo modo, el flujo comprueba que la versión histórica siga disponible sin activarla. Para una restauración elegí **restaurar**, indicá el UUID y marcá la confirmación explícita. La restauración es del Worker completo, afecta a todas sus demos y no restaura D1 ni R2. Revisá compatibilidad de los datos, conservá la versión activa como punto de regreso y verificá las demos después de la operación. [Restauración de Workers](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## Transformar una demo en cliente

| Modalidad | Titularidad y entrega |
| --- | --- |
| A · Alojado por CVStudio | Mantener hosting de CVStudio y crear recursos de producción dedicados al cliente. Registrar los servicios y documentar la titularidad del dominio y de los datos. |
| B · Parcialmente independiente | Acordar qué componentes controla el cliente, por ejemplo su dominio o repositorio. Entregar el código y documentar acceso, respaldo y responsabilidad de cada servicio. |
| C · Independiente | Entregar repositorio, recursos y configuración en el entorno del cliente. Verificar el despliegue definitivo, la restauración y los accesos antes de considerar un retiro autorizado de la demo. |

Empaquetá código, imágenes, archivos autorizados, exportación de datos, esquema, migraciones, configuración sin secretos y documentación. Si existe una base definitiva, exportá solo registros aprobados y probá la importación en aislamiento. Eliminá el acceso `demo / demo2026`, las semillas ficticias y las sesiones de prueba antes del alta real. Registrá el destino, la versión y el respaldo en [Desarrollos y despliegues](https://cvstudio.com.ar/centro-operaciones-prueba/#desarrollos).

El [workflow Exportar desarrollo](https://github.com/cvstudio-ar/cvstudio-ar.github.io/actions/workflows/exportar-desarrollo.yml) genera y compila el paquete independiente de Underground Radio. El artefacto contiene código y activos demostrativos ya incluidos en el repositorio público. Las exportaciones privadas de datos reales se mantienen fuera de Actions y se entregan únicamente por el canal autorizado.
