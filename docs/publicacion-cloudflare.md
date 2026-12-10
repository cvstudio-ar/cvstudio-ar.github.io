# Publicación centralizada en Cloudflare Workers

Para continuar esta tarea desde Codex, usar este procedimiento y el workflow [Cloudflare Portfolios - comprobación](../.github/workflows/cloudflare-portfolios.yml). GitHub Pages sigue publicando el sitio principal por su flujo propio. Las pruebas de Workers se ejecutan bajo la cuenta principal de CVStudio, con el repositorio central como fuente de código y sin cuentas de Gmail por desarrollo.

## Comprobación inicial y reutilización

1. En GitHub, abrir **Actions → Cloudflare Portfolios - comprobación → Run workflow** y seleccionar `main`. El trabajo se ejecuta únicamente desde el repositorio oficial, con despacho manual y con `cvstudio-ar` como actor original y actor que dispara la ejecución. Un workflow del mismo repositorio también puede llamarlo desde un despacho manual en `main`, pasando explícitamente los dos secretos declarados.
2. El primer paso usa `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` directamente desde GitHub Secrets. Prueba la verificación de token de cuenta o usuario y lee la configuración y el historial de despliegues del Worker exacto. Los logs muestran estados HTTP y resultados de lectura. Las respuestas de Cloudflare, sus cabeceras, los IDs y los valores de los secretos se mantienen fuera de los logs.
3. El segundo paso compila el código con Wrangler fijado a `4.172.1`, en `--dry-run` y sin recibir credenciales de Cloudflare. `config/cloudflare/portfolios.dry-run.json` es una configuración de compilación local. Su fecha de compatibilidad sirve para esta prueba y la del Worker activo se debe conservar al preparar la configuración real.
4. Una lectura autorizada confirma acceso de lectura al Worker. El permiso **Individual Workers Editor** se definió para `cvstudio-portfolios`. Confirmar el alcance y el vencimiento en Cloudflare si se rota el token. La comprobación no intenta publicar ni escribir y no acredita permisos para crear Workers o D1, administrar rutas, ni cambiar DNS.

Una lectura de configuración fallida corta el trabajo. Si falla únicamente el historial, registrar esa limitación y verificar la versión activa por el medio autorizado que corresponda antes de cualquier publicación. Un `401`, `403` o `404` puede corresponder a credenciales, alcance o cuenta y destino incorrectos. Revisar el recurso y los permisos desde Cloudflare cuando corresponda. [Permisos del endpoint de configuración](https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/script_and_version_settings/methods/get/)

## Preparar el primer despliegue real

1. Identificar la versión activa, sus consumidores, bindings, nombres de secretos, variables, dominios, rutas y cron. Revisar en particular qué sitios y pantallas consumen `config/cloudflare-worker-portfolio.js` y qué proyecto Supabase, bucket y controles de acceso utiliza. Guardar la referencia de la versión activa para reversión. Registrar únicamente nombres y referencias no sensibles.
2. Incorporar una configuración de Wrangler revisada dentro de `config/cloudflare/`, separada del archivo de prueba. Reproducir la compatibilidad y los bindings vigentes. Especificar los IDs de recursos ya aprovisionados y dejar los valores sensibles en Cloudflare Secrets. Revisar las diferencias contra producción y repetir el `--dry-run` con esa configuración.
3. Tras aprobar el inventario y el cambio, incorporar la publicación como operación manual separada y con el mismo control de rama y destino. Para un Worker existente con rutas administradas aparte, usar `wrangler versions upload --config <configuración-revisada>` y luego `wrangler versions deploy <versión>@100% --config <configuración-revisada>`. Confirmar en la documentación de Wrangler las opciones de conservación de variables y aprovisionamiento para la versión fijada. Verificar la versión publicada y las rutas consumidoras. Si la publicación falla o hay una regresión, volver a la versión anterior confirmada. [Comandos de Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/workers/)

## Criterio para desarrollos nuevos

| Necesidad | Infraestructura |
| --- | --- |
| Demo comercial pública sin datos reales | Cuenta central, código y recursos con identificador propio por demo. Revisar dependencias antes de alojarla en el Worker compartido. |
| Web con datos relacionales sencillos | D1, base y binding por cliente y por entorno. Crear una vez mediante acceso autorizado. Versionar las migraciones y aplicarlas como operación separada del despliegue. |
| Plataforma con autenticación compleja, permisos finos o almacenamiento privado | Supabase, con proyecto aislado cuando corresponda, controles de acceso y secretos propios. |

Mantener el dominio, la titularidad y el origen de los datos en el inventario de cada desarrollo. Para un Worker nuevo o una base D1 nueva, coordinar el aprovisionamiento con el responsable de la cuenta. Si hace falta otra credencial para CI, limitarla al nuevo recurso y guardarla en GitHub Secrets. Evitar vincular datos reales de distintos clientes al mismo destino de prueba. Este flujo no mueve clientes existentes ni modifica DNS. [Configuración de recursos en Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/)
