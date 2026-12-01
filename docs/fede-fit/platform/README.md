# FEDE AGUIRRE FIT

El acceso principal es `fede-aguirre/editor/` y conduce al panel autenticado `plataforma/entrenador/`. El editor original se usa dentro de **Entrenamiento** y **Plantillas**. El alumno y las invitaciones conservan sus rutas privadas. La edición local anterior está disponible desde **Datos y respaldos**, para recuperar archivos y datos del navegador. El catálogo se carga desde los mismos archivos estáticos en todos los espacios.

Cada día guarda sus ejercicios en orden y sus indicaciones técnicas en el registro del plan. La vista previa y el PDF dividen el día en hojas A4 con un máximo de seis fichas. El modo equilibrado reparte las fichas entre las mismas hojas. El PDF del día incluye todas sus hojas, y la vista de un plan de varios días también permite descargar todos los días juntos. El respaldo JSON conserva las indicaciones y la distribución elegida.

El [flujo de las dos modalidades](modalidades.md) explica cómo entregar PDF a un alumno sin cuenta, recibir solicitudes nuevas y activar el portal de un expediente que ya existe.

La guía de [alimentación, suplementación y entrega de planes](entrega-y-seguimiento.md) documenta la edición ilustrada, los avisos y la exportación combinada.

La guía de [usuarios y acceso](usuarios.md) documenta el administrador principal, las credenciales temporales y el circuito del entrenador con sus alumnos.

## Instalación

1. Usá un proyecto Supabase dedicado al cliente. En esta instalación es `kcqiuakeyqqsbjmdkwkd`. Confirmá el plan y los límites del destino antes de crear otro proyecto.
2. Desde el repositorio, ejecutá `supabase link --workdir docs/fede-fit/platform --project-ref REFERENCIA_DEL_DESTINO` y `supabase db push --workdir docs/fede-fit/platform`. Las migraciones crean los roles de aplicación, el bucket privado, las políticas y las operaciones del servidor.
3. Desplegá `fit-activate` con `supabase functions deploy fit-activate --workdir docs/fede-fit/platform --project-ref REFERENCIA_DEL_DESTINO`. La función usa las credenciales que proporciona Supabase. Si cambia el dominio, guardá `FIT_ALLOWED_ORIGINS` como secreto de la función, con los orígenes exactos separados por comas.
4. Configurá la URL del sitio y el retorno a `plataforma/alumno/`, `plataforma/entrenador/` y `plataforma/invitacion/` en Auth. Deshabilitá el registro directo y el acceso anónimo también en el panel de Auth. Una migración del proyecto dedicado exige un marcador administrativo en cada alta. La función de invitación lo establece mediante la API de administración de Auth después de validar el token individual.
5. Colocá la URL del nuevo proyecto y la clave **publicable** en `plataforma/config.js`. Publicá toda la carpeta `fede-aguirre/editor/` en un sitio HTTPS que conserve sus rutas relativas. Las claves de administración, contraseñas, respaldos y datos de alumnos quedan fuera del repositorio.
6. Para el alta inicial en una instalación vacía, usá la API de administración de Supabase Auth desde un entorno privado. Llamá a `auth.admin.createUser` con el correo verificado, `email_confirm: true` y `app_metadata: {fit_coach_bootstrap: true}`. Insertá después en `public.fit_coaches` el `user_id` devuelto, el nombre y el teléfono verificado del entrenador. Si restaurás una instalación, esa fila viaja con la cuenta.

## Recuperación por correo

En el Supabase dedicado usá el servidor SMTP de la cuenta Gmail elegida. Para FEDE FIT el remitente y usuario propuesto es `cvstudioargentina@gmail.com`, con `smtp.gmail.com`, puerto 587 y STARTTLS. El titular de Gmail genera una contraseña de aplicación con verificación en dos pasos y la guarda directamente en el campo de contraseña SMTP del proyecto. La credencial queda fuera del repositorio, del ZIP y de los mensajes. Verificá la política y los límites de envío de la cuenta antes de usarla para alumnos.

En **Authentication → Email Templates**, cargá el contenido de `supabase/templates/recovery.html` y el asunto **Código para recuperar tu contraseña de FEDE FIT**. Configurá Auth con códigos de ocho dígitos y vencimiento de 600 segundos. El código es de un solo uso y se puede escribir desde un navegador distinto al que pidió el correo. Conservá `emailRecovery: false` en el sitio hasta que una cuenta de prueba reciba el correo y se complete el cambio de contraseña. Para esa prueba se puede habilitar el botón únicamente en una copia local con su URL de retorno permitida en Auth.

Validá con una cuenta del equipo que la contraseña anterior deje de funcionar, que un código vencido o usado sea rechazado y que se solicite iniciar sesión con la contraseña nueva. El entorno local de Supabase puede probar el código y el cambio de contraseña con Mailpit. La entrega por Gmail requiere una prueba del SMTP hospedado.

## Cuenta de entrenador para las pruebas

Usá un correo de prueba del equipo al que tengan acceso y un nombre como **Entrenador de prueba**. El sitio no ofrece altas públicas de entrenador. Desde una terminal privada, `node docs/fede-fit/platform/alta-entrenador.mjs` crea la cuenta confirmada y su rol. Lee `FIT_PROJECT_URL`, `FIT_PROJECT_KEY` (clave secreta del proyecto dedicado), `FIT_COACH_EMAIL`, `FIT_COACH_NAME`, `FIT_COACH_PASSWORD_FILE` (archivo temporal privado) y `FIT_COACH_WHATSAPP` (opcional, solo dígitos e indicativo internacional). Si la cuenta Auth se creó y el perfil falló, repetí el comando con el ID que devuelve en `FIT_COACH_RESUME_ID`. El comando solo retoma una cuenta marcada como alta administrativa para el mismo correo.

Usá las credenciales por un canal privado y entrá en `/fede-aguirre/editor/plataforma/entrenador/`. El rol administrador de Supabase se queda con el operador. La cuenta final de Federico se crea después como cuenta independiente.

## Datos anteriores y respaldo

En el panel del entrenador, **Datos y respaldos** permite importar un expediente de la versión local con su correo confirmado y conservar el original. Las notas o planes sin estructura anterior se incorporan como borradores. Las imágenes adjuntas de la versión local quedan en el respaldo original y requieren consentimiento antes de subirse al nuevo expediente.

El respaldo que descarga el entrenador contiene solo los registros de su espacio y las fotos disponibles con consentimiento. Para transportar toda la instalación con sus cuentas, usá `traslado.mjs` con Node.js, `pg_dump` y `psql` compatibles con la versión del servidor. Usá variables de entorno o un gestor de secretos para las conexiones de origen `FIT_SOURCE_DB`, `FIT_SOURCE_URL` y `FIT_SOURCE_KEY`, y sus equivalentes `FIT_TARGET_DB`, `FIT_TARGET_URL` y `FIT_TARGET_KEY`. Los valores `KEY` deben autorizar la transferencia de Storage. Guardá el respaldo en un volumen protegido dentro de `private/` o fuera del repositorio.

Para entregar el mismo proyecto a otra organización de Supabase, el [traslado nativo de organización](https://supabase.com/docs/guides/platform/project-transfer) conserva la base, Auth, sesiones, Storage, funciones y URL. Es la opción que mantiene la instalación completa y los propietarios de los objetos. Antes de confirmar, verificá quién administra la organización de destino, que el panel confirme USD 0 y que el nuevo titular pueda operar las credenciales de correo. El sitio estático y su repositorio se entregan por separado.

Para reinstalar en un proyecto nuevo, prepará un ZIP de código desde la raíz con `git archive --format=zip --output RUTA_PRIVADA.zip HEAD fede-aguirre/editor docs/fede-fit/platform`. El ZIP contiene el editor, el catálogo, los recursos visuales, las migraciones, la función, la plantilla de correo y la configuración base. El volcado y los objetos son un archivo privado separado. La configuración hospedada se vuelve a aplicar en el destino con las URL y claves del proyecto nuevo, los ajustes Auth, el remitente SMTP y las reglas de CORS. Las credenciales SMTP y los secretos se vuelven a provisionar o rotar mediante el gestor de secretos.

- Durante el corte de migración, detené temporalmente las escrituras en el origen para que la copia de PostgreSQL y la de objetos correspondan al mismo estado.
- Ejecutá `node docs/fede-fit/platform/traslado.mjs backup RUTA_ABSOLUTA_NUEVA` y luego `node docs/fede-fit/platform/traslado.mjs verify RUTA_ABSOLUTA`.
- Prepará y verificá un destino dedicado vacío con las migraciones. Restaurá con `node docs/fede-fit/platform/traslado.mjs restore RUTA_ABSOLUTA`. Si se completó PostgreSQL y se interrumpió Storage, retomá con `restore-files` y el mismo respaldo. El comando comprueba los archivos que ya existen y evita sobrescribirlos.
- Las sesiones del origen se reemplazan por nuevos inicios de sesión. El volcado incluye cuentas, hashes de contraseñas, identidades, factores MFA y datos de la aplicación. Los archivos se vuelven a subir al bucket privado. La subida administrativa cambia el propietario de Storage y puede requerir que el entrenador gestione la eliminación de fotos restauradas.
- Verificá cuentas, planes, fotos, permisos cruzados y PDF en el destino. Reemití las invitaciones si cambia la URL de la página que las recibe. Recién después retirale acceso al origen y autorizá por separado su eliminación.

## Pruebas

`e2e.cjs` usa Playwright con Chromium y un Supabase real de pruebas. Lee `fixture.json` de `FIT_QA_OUTPUT` con cuatro cuentas ficticias, dos entrenadores y dos alumnos. Los entrenadores deben existir antes de empezar y los alumnos se crean desde el flujo de invitaciones. El archivo, los comprobantes y los PDF quedan fuera de la carpeta pública. `--resume --verify-existing` permite continuar una prueba con planes ya creados. `FIT_QA_URL` comprueba una publicación conservando el mismo juego de prueba.

La comprobación del respaldo de entrenador y la verificación de integridad del traslado se realizan por separado. Para certificar un traslado completo, hace falta comprobar el inicio de sesión y los permisos en un segundo proyecto vacío con credenciales de administración y PostgreSQL.
