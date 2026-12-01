# Usuarios y acceso a FEDE AGUIRRE FIT

## Administración

El acceso de gestión está en `/fede-aguirre/editor/plataforma/administrador/`. El administrador principal usa las credenciales existentes de CVStudio. El panel permite crear una cuenta con nombre visible, nombre de usuario, correo y contraseña temporal. El permiso **Entrenador · edición** habilita las herramientas de trabajo propias. **Entrenador · solo lectura** permite consultar y exportar sus trabajos. El panel muestra la fecha de creación y el último inicio de sesión registrado por Supabase Auth.

Para Federico, creá su usuario con permiso de edición y compartí la contraseña temporal por un canal privado. En su primer ingreso se le pide que la cambie y vuelva a iniciar sesión. Puede ingresar por usuario o correo electrónico.

El administrador puede editar el nombre visible, el usuario y el permiso, restablecer la contraseña, suspender o reactivar el acceso y retirarlo definitivamente del listado de cuentas activas. Al eliminar el acceso, la ficha de la cuenta queda archivada para conservar los trabajos vinculados. Una desactivación o restablecimiento revoca las sesiones activas.

El permiso administrativo es único y se establece en el proyecto dedicado. La gestión ordinaria no permite modificar ni eliminar al administrador principal. Los usuarios de alumno siguen incorporándose mediante el cuestionario de invitación.

## Entornos nuevos o traslado

Aplicá las migraciones y desplegá las funciones `fit-activate` y `fit-staff`. La función `fit-staff` comprueba el JWT con Supabase Auth, la sesión vigente y el permiso guardado en PostgreSQL. El identificador por usuario también se resuelve allí. El navegador solo utiliza la clave publicable.

En una instalación nueva, después de crear la cuenta administrativa y su perfil de entrenador, registrá su UUID existente en `public.fit_staff` con rol `admin`, `enabled=true` y `must_change=false`. El respaldo lógico incluye el registro de usuarios del equipo. Si cambia el dominio, configurá `FIT_ALLOWED_ORIGINS` para las funciones.

## Circuito con alumnos

1. Prepará el expediente desde **Alumnos** y generá la invitación desde la ficha. La invitación se comparte manualmente por WhatsApp o copiando el enlace.
2. El alumno abre su enlace personal, crea sus credenciales y completa el cuestionario. El entrenador recibe un aviso y admite la solicitud desde **Solicitudes**. Se reutiliza el expediente y se conserva su historial.
3. El entrenador prepara y asigna las planificaciones, organiza el calendario y carga sus indicaciones. El alumno las consulta en su propio portal. Una edición guardada como borrador sigue siendo privada. La versión asignada se ve al recargar o ingresar desde otro dispositivo.
4. La entrega tradicional permite descargar y adjuntar manualmente los PDF. Compartir un archivo desde WhatsApp no cambia los permisos del portal.
