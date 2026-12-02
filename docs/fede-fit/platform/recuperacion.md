# Correo transaccional con Resend

FEDE AGUIRRE FIT usa el proyecto Supabase `kcqiuakeyqqsbjmdkwkd`. Quedan pendientes la verificación del dominio de envío en Resend, la carga de la credencial y la prueba de entrega. El dominio web y el dominio de envío se configuran por separado.

## Dominio y credenciales

1. En **Resend → Domains**, agregá `correo.fedeaguirrefit.com.ar` como subdominio de envío. El remitente propuesto es `acceso@correo.fedeaguirrefit.com.ar`. Esta elección deja los registros del correo principal en su lugar.
2. En el DNS autoritativo, copiá exactamente los nombres, tipos, valores y prioridades que proporciona Resend para ese subdominio. Incluyen DKIM y los registros SPF/MX del retorno de envío. Conservá los MX y TXT del dominio raíz. Esperá a que Resend marque el dominio como **Verified**. [Verificación de dominios en Resend](https://resend.com/docs/dashboard/domains/introduction)
3. En **Resend → API Keys**, creá una clave con permiso **Sending access** restringido al dominio verificado. En el [SMTP del proyecto de FEDE FIT](https://supabase.com/dashboard/project/kcqiuakeyqqsbjmdkwkd/auth/smtp), cargá estos datos. [Configuración oficial de Resend para Supabase](https://resend.com/docs/send-with-supabase-smtp)

| Campo | Valor |
| --- | --- |
| Sender email address | `acceso@correo.fedeaguirrefit.com.ar` |
| Sender name | `FEDE AGUIRRE FIT` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | Clave API de Resend, ingresada directamente en el campo protegido |

La clave queda en Supabase. Si en el futuro se configura un proceso de notificaciones, usá una credencial independiente guardada como secreto del servidor. Mantené desactivado el seguimiento de clics para los enlaces de autenticación. [Supabase Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

## Plantillas

| Uso | Ubicación o disparador | Plantilla |
| --- | --- | --- |
| Recuperación | **Authentication → Emails → Reset password** | [Restablecé tu contraseña](supabase/templates/recovery.html) |
| Bienvenida con invitación | **Authentication → Emails → Invite user** | [Tu invitación a FEDE AGUIRRE FIT](supabase/templates/invite.html) |
| Confirmación de registro | **Authentication → Emails → Confirm sign up** | [Confirmá tu correo](supabase/templates/confirmation.html) |
| Bienvenida después de la activación | Futuro envío de la aplicación, una vez por expediente admitido | [Bienvenida al portal](supabase/templates/welcome.html) |
| Aviso a un alumno | Futuro envío de la aplicación, asociado a un aviso interno | [Aviso del portal](supabase/templates/student-notice.html) |

El flujo actual activa usuarios desde invitaciones individuales y los confirma administrativamente. La plantilla de confirmación está disponible para altas que requieran verificación por correo. Conservá cerrado el registro público y el acceso anónimo. Las dos últimas plantillas quedan listas para un futuro envío desde el servidor. Usá el identificador del evento para evitar duplicados y conservá los datos privados dentro del portal. [Variables de plantillas en Supabase](https://supabase.com/docs/guides/auth/auth-email-templates#terminology)

## Cambio del sitio web y verificación

1. Conservá las URL actuales hasta comprobar que la página de ingreso y la ruta `recuperar/` respondan por HTTPS y que `marca-correo.png` sea público en el dominio nuevo. Agregá las URL exactas de retorno del dominio nuevo en **Authentication → URL Configuration** antes de cambiar **Site URL**. Actualizá las URL absolutas del logo y del portal en las plantillas al hacer el corte. En recuperación, conservá el fragmento `#token_hash={{ .TokenHash }}` y una URL oficial fija.
2. Conservá el tiempo de recuperación de 600 segundos y 60 segundos mínimos entre solicitudes por cuenta. Ajustá el límite de Auth a la capacidad del plan de Resend sin incurrir en cargos. Antes de habilitar el formulario, hacé un único envío controlado desde Supabase a un buzón de prueba. Confirmá recepción y estado en Resend. Si falla, consultá los registros de Auth y el estado del dominio.
3. Con un envío confirmado, probá el flujo de recuperación completo de entrenador y alumno con cuentas de prueba autorizadas. Comprobá que el enlace se rechace al volver a usarlo y que se pueda ingresar con la clave nueva. Activá `emailRecovery` en `fede-aguirre/editor/plataforma/config.js` y publicá cuando el circuito esté verificado. Gestión de usuarios conserva el restablecimiento manual.
