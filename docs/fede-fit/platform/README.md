# FEDE AGUIRRE FIT

El editor público vive en `fede-aguirre/editor/`. La plataforma privada agrega tres rutas bajo `plataforma/` para el entrenador, el alumno y las invitaciones. El editor original y sus imágenes pueden trasladarse con esa carpeta completa. El catálogo se carga desde los mismos archivos estáticos en todos los espacios.

## Instalación

1. Usá un proyecto Supabase dedicado al cliente. En esta instalación es `kcqiuakeyqqsbjmdkwkd`. Confirmá el plan y los límites del destino antes de crear otro proyecto.
2. Desde el repositorio, ejecutá `supabase link --workdir docs/fede-fit/platform --project-ref REFERENCIA_DEL_DESTINO` y `supabase db push --workdir docs/fede-fit/platform`. Las migraciones crean los roles de aplicación, el bucket privado, las políticas y las operaciones del servidor.
3. Desplegá `fit-activate` con `supabase functions deploy fit-activate --workdir docs/fede-fit/platform --project-ref REFERENCIA_DEL_DESTINO`. La función usa las credenciales que proporciona Supabase. Si cambia el dominio, guardá `FIT_ALLOWED_ORIGINS` como secreto de la función, con los orígenes exactos separados por comas.
4. Configurá la URL del sitio y el retorno a `plataforma/alumno/` y `plataforma/entrenador/` en Auth. Deshabilitá el registro directo y el acceso anónimo también en el panel de Auth. Una migración del proyecto dedicado exige un marcador administrativo en cada alta. La función de invitación lo establece mediante la API de administración de Auth después de validar el token individual. La recuperación por correo está deshabilitada en `config.js`. Activala únicamente después de configurar SMTP y probar el retorno desde el correo.
5. Colocá la URL del nuevo proyecto y la clave **publicable** en `plataforma/config.js`. Publicá toda la carpeta `fede-aguirre/editor/` en un sitio HTTPS que conserve sus rutas relativas. Las claves de administración, contraseñas, respaldos y datos de alumnos quedan fuera del repositorio.
6. Para el alta inicial en una instalación vacía, usá la API de administración de Supabase Auth desde un entorno privado. Llamá a `auth.admin.createUser` con el correo verificado, `email_confirm: true` y `app_metadata: {fit_coach_bootstrap: true}`. Insertá después en `public.fit_coaches` el `user_id` devuelto, el nombre y el teléfono verificado del entrenador. Si restaurás una instalación, esa fila viaja con la cuenta.

## Datos anteriores y respaldo

En el panel del entrenador, **Datos y respaldos** permite importar un expediente de la versión local con su correo confirmado y conservar el original. Las notas o planes sin estructura anterior se incorporan como borradores. Las imágenes adjuntas de la versión local quedan en el respaldo original y requieren consentimiento antes de subirse al nuevo expediente.

El respaldo que descarga el entrenador contiene solo los registros de su espacio y las fotos disponibles con consentimiento. Para transportar toda la instalación con sus cuentas, usá `traslado.mjs` con Node.js, `pg_dump` y `psql` compatibles con la versión del servidor. Usá variables de entorno o un gestor de secretos para las conexiones de origen `FIT_SOURCE_DB`, `FIT_SOURCE_URL` y `FIT_SOURCE_KEY`, y sus equivalentes `FIT_TARGET_DB`, `FIT_TARGET_URL` y `FIT_TARGET_KEY`. Los valores `KEY` deben autorizar la transferencia de Storage. Guardá el respaldo en un volumen protegido dentro de `private/` o fuera del repositorio.

- Durante el corte de migración, detené temporalmente las escrituras en el origen para que la copia de PostgreSQL y la de objetos correspondan al mismo estado.
- Ejecutá `node docs/fede-fit/platform/traslado.mjs backup RUTA_ABSOLUTA_NUEVA` y luego `node docs/fede-fit/platform/traslado.mjs verify RUTA_ABSOLUTA`.
- Prepará y verificá un destino dedicado vacío con las migraciones. Restaurá con `node docs/fede-fit/platform/traslado.mjs restore RUTA_ABSOLUTA`. Si se completó PostgreSQL y se interrumpió Storage, retomá con `restore-files` y el mismo respaldo. El comando comprueba los archivos que ya existen y evita sobrescribirlos.
- Las sesiones del origen se reemplazan por nuevos inicios de sesión. El volcado incluye cuentas, hashes de contraseñas, identidades, factores MFA y datos de la aplicación. Los archivos se vuelven a subir al bucket privado. La subida administrativa cambia el propietario de Storage y puede requerir que el entrenador gestione la eliminación de fotos restauradas.
- Verificá cuentas, planes, fotos, permisos cruzados y PDF en el destino. Reemití las invitaciones si cambia la URL de la página que las recibe. Recién después retirale acceso al origen y autorizá por separado su eliminación.

## Pruebas

`e2e.cjs` usa Playwright con Chromium y un Supabase real de pruebas. Lee `fixture.json` de `FIT_QA_OUTPUT` con cuatro cuentas ficticias, dos entrenadores y dos alumnos. Los entrenadores deben existir antes de empezar y los alumnos se crean desde el flujo de invitaciones. El archivo, los comprobantes y los PDF quedan fuera de la carpeta pública. `--resume --verify-existing` permite continuar una prueba con planes ya creados. `FIT_QA_URL` comprueba una publicación conservando el mismo juego de prueba.

La comprobación del respaldo de entrenador y la verificación de integridad del traslado se realizan por separado. Para certificar un traslado completo, hace falta comprobar el inicio de sesión y los permisos en un segundo proyecto vacío con credenciales de administración y PostgreSQL.
