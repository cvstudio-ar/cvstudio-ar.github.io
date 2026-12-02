# Recuperación de contraseña

La opción **¿Olvidaste tu contraseña?** del entrenador y del alumno usa Supabase Auth. La respuesta de la solicitud es la misma para correos registrados y desconocidos. El enlace abre una pantalla independiente y se valida al guardar la nueva contraseña, de modo que una vista previa del correo no lo consume. La sesión de recuperación permanece en esa pantalla.

## Configuración de Supabase alojado

1. En **Authentication → Emails → SMTP Settings** del proyecto dedicado, habilitá un SMTP autorizado. Para el remitente temporal de CVStudio, usá `smtp.gmail.com`, puerto `587`, usuario y remitente `cvstudioargentina@gmail.com`, nombre `FEDE AGUIRRE FIT` y una contraseña de aplicación de Google. Cargá la clave directamente en el campo protegido de Supabase.
2. En **Authentication → Emails → Templates → Reset password**, usá el asunto «Restablecé tu contraseña | FEDE AGUIRRE FIT» y el contenido de `supabase/templates/recovery.html`. Conservá desactivado el seguimiento de clics del proveedor para que preserve el enlace.
3. Agregá `https://cvstudio.com.ar/fede-aguirre/editor/plataforma/recuperar/` a los destinos permitidos de **Authentication → URL Configuration**. Conservá las URL existentes.
4. Configurá 600 segundos para el vencimiento del enlace, 60 segundos entre solicitudes para la misma cuenta y un límite inicial de 30 correos por hora para el proyecto. Supabase Auth también aplica límites por IP.
5. Habilitá `emailRecovery` en `fede-aguirre/editor/plataforma/config.js` después de verificar el envío a un buzón de prueba, el cambio de contraseña desde otro navegador y el rechazo al reutilizar el enlace. El restablecimiento manual en **Gestión de usuarios** permanece disponible.

Google requiere verificación en dos pasos para emitir una contraseña de aplicación. El acceso al tablero y a la cuenta de Google se realiza por sus canales habituales. La plantilla usa la URL pública fija de FEDE FIT. Si se traslada el proyecto, actualizá esa URL en la plantilla junto con las URL permitidas.
