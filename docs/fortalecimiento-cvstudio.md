# Fortalecimiento de cvstudio.com.ar

## Punto de partida

El dominio usa Cloudflare delante de GitHub Pages. El archivo `_headers` del repositorio no emitió ninguna de las cabeceras HTTP en la respuesta observada. La comprobación independiente del 09/12/2026 obtuvo estos resultados.

| Variante | Cadena observada |
| --- | --- |
| `http://cvstudio.com.ar/` | `200` por HTTP |
| `https://cvstudio.com.ar/` | `200` por HTTPS |
| `http://www.cvstudio.com.ar/` | `301` a `http://cvstudio.com.ar/`, después `200` |
| `https://www.cvstudio.com.ar/` | `301` a `https://cvstudio.com.ar/`, después `200` |

Los certificados HTTPS se verificaron sin ignorar errores TLS. La política de redirección y las cabeceras deben configurarse en el proxy que sirve el dominio público. [Cabeceras HTTP en GitHub Pages](https://github.com/orgs/community/discussions/54257)

## Cloudflare

1. En la zona **cvstudio.com.ar**, exportar el DNS actual y guardar el estado de **Rules**, **SSL/TLS** y las cabeceras existentes. Mantener los certificados activos de ambos nombres y conservar la configuración de cifrado hacia el origen mientras se prueba la regla.
2. En **Rules → Redirect Rules → Single Redirect**, crear una regla con la siguiente expresión. Probar con código `307`. Mantener la opción **Preserve query string** activada y utilizar como destino dinámico `concat("https://cvstudio.com.ar", http.request.uri.path)`.

```text
(http.host eq "www.cvstudio.com.ar") or (http.host eq "cvstudio.com.ar" and not ssl)
```

3. Confirmar que las otras tres variantes llegan a la HTTPS sin WWW y que la canónica sirve `200`. Probar también una ruta interna y un parámetro de prueba. Después de validar, pasar la regla a `308`. Si aparece un bucle, desactivar esta regla y revisar las redirecciones que ya existían. [Configuración de redirecciones](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/create-dashboard/) · [Pruebas con estados temporales](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/settings/)

4. En **Rules → Transform Rules → Modify Response Header**, aplicar la primera etapa a las páginas principales y al Centro. Una expresión conservadora para empezar es la siguiente.

```text
(ssl and http.host eq "cvstudio.com.ar" and http.request.uri.path in {"/" "/index.html" "/centro-operaciones-prueba/" "/centro-operaciones-prueba/index.html"})
```

| Cabecera | Valor inicial |
| --- | --- |
| `Strict-Transport-Security` | `max-age=300`, después de verificar HTTPS y las redirecciones |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `SAMEORIGIN`, en las páginas incluidas en el filtro |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | Regla de evaluación descrita debajo |

Mantener HSTS con un plazo corto durante la prueba y dejar `includeSubDomains` y `preload` para una revisión aparte. Extender `nosniff` a recursos estáticos después de comprobar sus tipos MIME. El filtro inicial deja fuera las páginas de clientes y las demos que puedan estar incrustadas. [Reglas para modificar cabeceras](https://developers.cloudflare.com/rules/transform/response-header-modification/)

### Permissions-Policy y CSP en modo de solo reporte

El módulo de entrevistas del Centro administra enlaces, intentos y resultados. Revisé el JavaScript público del Centro y de `/simulacro/`. Ambos usan Supabase y no encontré llamadas directas a cámara, micrófono, grabación ni geolocalización en esos módulos. La política conserva los permisos del mismo origen para estos tres recursos. Los permisos de pantalla, reproducción, pantalla completa y pagos siguen bajo las reglas del navegador. Una herramienta externa que necesite cámara o micrófono dentro de un iframe requerirá verificar su origen y su atributo `allow` antes de incorporarla. [Especificación Permissions Policy](https://www.w3.org/TR/permissions-policy/)

En **Cloudflare → Rules → Transform Rules → Modify Response Header**, crear una regla de prueba para las páginas propias. Elegir **Set static** para cada una de las dos cabeceras siguientes. El filtro excluye las demos y portales de clientes, que tienen dependencias y orígenes propios.

```text
(ssl and http.host eq "cvstudio.com.ar" and http.request.uri.path in {"/" "/index.html" "/centro-operaciones-prueba/" "/centro-operaciones-prueba/index.html" "/simulacro/" "/simulacro/index.html" "/preparacion-entrevistas/" "/preparacion-entrevistas/index.html"})
```

**Nombre** `Permissions-Policy`

```text
camera=(self), microphone=(self), geolocation=(self), usb=(), browsing-topics=()
```

**Nombre** `Content-Security-Policy-Report-Only`

```text
default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://www.googletagmanager.com https://connect.facebook.net https://*.clarity.ms https://static.cloudflareinsights.com https://sdk.mercadopago.com https://www.google.com https://www.gstatic.com https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self' https: data: blob:; media-src 'self' https: data: blob:; worker-src 'self' blob:; connect-src 'self' blob: https://eqepkoegzyqklpxkrkhm.supabase.co wss://eqepkoegzyqklpxkrkhm.supabase.co https://cvstudio-contacto.cvpro-duccionesar.workers.dev https://cvstudio-portfolios.cvpro-duccionesar.workers.dev https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://www.google.com https://www.googleadservices.com https://*.doubleclick.net https://www.facebook.com https://*.clarity.ms https://cloudflareinsights.com https://api.mercadopago.com https://challenges.cloudflare.com; frame-src 'self' blob: https://www.canva.com https://www.youtube.com https://www.youtube-nocookie.com https://www.facebook.com https://www.google.com https://recaptcha.google.com https://challenges.cloudflare.com https://*.mercadopago.com https://*.mercadopago.com.ar; form-action 'self' https://cvstudio-contacto.cvpro-duccionesar.workers.dev https://*.mercadopago.com https://*.mercadopago.com.ar
```

GitHub Pages sirve el HTML con recursos propios permitidos por `'self'`. La política contempla Supabase y Realtime, Cloudflare Workers y Web Analytics, Meta, Google, Clarity, Mercado Pago y los recursos multimedia. Los enlaces hacia demos y plataformas de terceros siguen siendo navegaciones. Los documentos de esas demos quedan fuera de la regla. `'unsafe-inline'`, `https:` en imágenes y medios, y algunos orígenes contemplados para la evaluación son un punto de partida. Antes de convertirla en una política de aplicación, revisar si cada permiso amplio sigue siendo necesario. [Reglas de Cloudflare](https://developers.cloudflare.com/rules/transform/response-header-modification/) · [Especificación CSP](https://www.w3.org/TR/CSP3/)

**Verificación al publicar la regla**

1. En DevTools → **Network**, recargar la portada, el Centro y el simulacro. En la respuesta de cada documento, confirmar los dos encabezados y guardar las advertencias `[Report Only]` de **Console**. El diagnóstico se realiza en el navegador y no requiere un recolector externo.
2. Con una cuenta de prueba, comprobar acceso, cierre y recuperación de sesión, carga de recursos de Supabase, simulacro, temporizador y entrega de un intento de prueba. Si el navegador solicita acceso a cámara o micrófono en una función incluida, verificar que siga disponible con el consentimiento de la persona.
3. Revisar los formularios sin enviar pedidos reales, recorrer el flujo de pago hasta la pantalla anterior a confirmar y probar las demos por sus enlaces existentes. Comprobar recursos externos, animaciones y eventos de Meta, Google y Cloudflare en DevTools.
4. En el Centro, ejecutar **Volver a verificar**. La CSP de solo reporte aparece **En evaluación** y una política de aplicación se identifica como **Activa** solo si se detecta en portada y Centro. La evaluación por sí sola no resuelve la advertencia de protección activa. Si el filtro produce problemas con algún permiso, desactivar esa regla de Cloudflare.

## Correo · Cloudflare DNS y Resend

- Los MX de la raíz corresponden a Cloudflare Email Routing. El único SPF de la raíz observado es `v=spf1 include:_spf.mx.cloudflare.net ~all`. Mantener los MX y ese único SPF.
- El Worker de contacto contiene una integración con Resend. El TXT público `resend._domainkey.cvstudio.com.ar` ya contiene una clave DKIM y `send.cvstudio.com.ar` tiene SPF de Amazon SES y el MX de devoluciones en `sa-east-1`. Esos registros son coherentes con el Return-Path de Resend. La clave publicada no confirma la firma ni la alineación de todos los mensajes. [Return-Path de Resend](https://resend.com/changelog/custom-return-path)
- En **DNS → Records**, crear un único **TXT** con nombre `_dmarc`, TTL **Auto** y valor inicial `v=DMARC1; p=none`. Para recibir informes, primero crear y probar un alias bajo control de Dirección, por ejemplo `dmarc@cvstudio.com.ar` en Email Routing. Cuando el alias reciba, usar `v=DMARC1; p=none; rua=mailto:dmarc@cvstudio.com.ar`.
- Abrir un mensaje legítimo enviado por el sitio o desde el proveedor institucional y revisar el original. El resultado esperado para el flujo Resend es `dkim=pass` con `header.d=cvstudio.com.ar`, alineación de SPF con el Return-Path real y `dmarc=pass` para `header.from=cvstudio.com.ar`. Repetir para otros sistemas que envíen como el dominio antes de considerar `quarantine` o `reject`. [Registros de correo en Cloudflare](https://developers.cloudflare.com/dns/manage-dns-records/how-to/email-records/)

## DNSSEC · Cloudflare y NIC Argentina

La consulta pública devolvió ausencia autenticada de DS en el padre y ninguna DNSKEY de la zona. El instructivo de delegación de NIC Argentina documenta los servidores DNS, pero no un formulario público para cargar DS. Antes de activar, consultar a NIC si admite el alta de DS para este `.com.ar`, por qué canal y si acepta los algoritmos que muestra Cloudflare. Registrar el número de consulta y mantener los NS `gail.ns.cloudflare.com` y `jacob.ns.cloudflare.com`. [Atención de NIC Argentina](https://nic.ar/ayuda/atencion_a_usuarios) · [Delegación en NIC Argentina](https://nic.ar/es/ayuda/instructivos/delegacion-de-dominios)

Una vez confirmado el canal del registrador, en **Cloudflare → DNS → Settings → DNSSEC** obtener los valores efectivos de la zona. Confirmar que los autoritativos sirven la clave antes de presentar el DS en el registrador. Los valores que se deben trasladar son **nombre del dominio**, **Key Tag**, **Algorithm**, **Digest Type** y **Digest**, exactamente como los muestra Cloudflare. Un DNSKEY en Cloudflare no sustituye al DS en el padre. No hay valores DS exactos para copiar mientras la zona carezca de la clave publicada. [Procedimiento DNSSEC de Cloudflare](https://developers.cloudflare.com/dns/dnssec/) · [Diagnóstico de DNSSEC](https://developers.cloudflare.com/dns/dnssec/troubleshooting/)

Tras publicar, comprobar DS coincidente, DNSKEY en ambos autoritativos y una respuesta A autenticada de un resolvedor validador. Si hay que revertir, retirar primero el DS del registrador y verificar su desaparición antes de desactivar la firma de la zona.
