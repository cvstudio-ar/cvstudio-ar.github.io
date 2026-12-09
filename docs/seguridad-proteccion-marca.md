# Seguridad y Protección de Marca

Desde el Centro de Operaciones, la cuenta de Dirección autorizada accede al módulo antes de Configuración. El menú se habilita con la autorización privada de Supabase. El servidor requiere la sesión activa, el rol vigente de Dirección y un UUID incluido en el registro restringido del módulo.

## Herramientas disponibles

- Ficha del expediente y bitácora de verificaciones. Las fechas y estados oficiales se registran con su fuente.
- Vigilancia marcaria por revisión manual del buscador y los boletines del INPI. La importación admite hasta 50 filas normalizadas como `denominación;clase;fuente`. Los indicadores de similitud son orientativos.
- Calendario de fechas verificadas, avisos calculados al abrir el Centro y alertas en la campana.
- Bóveda privada con PDFs, imágenes y TXT de hasta 10 MB, verificación SHA-256, descarga autenticada y auditoría de operaciones realizadas dentro del módulo.
- Privacidad, solicitudes editables, incidentes de identidad digital e inventario de seguridad. La revisión de código o texto público de recursos propios guarda recuentos enmascarados y descarta el texto analizado.
- Informes a demanda, con impresión y guardado como PDF desde el navegador.

## Operación privada

El SQL de esquema está en `docs/supabase/SEGURIDAD_MARCA_PRIVADA.sql`. El UUID autorizado y los datos administrativos se cargan en Supabase por separado. La ficha, los documentos y los identificadores de acceso quedan fuera del código y del artefacto web. Las tablas usan RLS. El bucket `cvstudio-marca-privada` bloquea el acceso público y exige autorización incluso cuando se conoce la ruta de un archivo.

Ante un cambio de permisos, la lista privada del módulo debe seguir limitada al UUID autorizado. Los respaldos de base de datos y de objetos privados deben verificarse por separado. El historial del módulo registra acciones realizadas desde su interfaz; para investigar intentos denegados o accesos directos de API, consultar los registros de la plataforma correspondiente.

## Auditoría funcional

| Estado | Herramientas |
| --- | --- |
| Operativas | Dashboard, permisos de Dirección, persistencia, historial, alertas internas, bóveda privada e informes PDF a demanda. |
| Parciales | Calendario con avisos al entrar al Centro, vigilancia marcaria con importación y similitud orientativa, seguimiento del INPI con detección de cambios después de la confirmación humana, revisión de privacidad sobre textos aportados. |
| Carga manual | Incidentes e identidad digital, gestiones de datos personales, inventario de infraestructura y evidencias. |
| Pendientes de configuración | Servicio Web oficial del INPI, tarea diaria, envío por correo y push. |
| Pendientes de integración | DNS y TLS automáticos e informes periódicos. |
| Sin vía confirmada en la fuente disponible | Lectura automática del historial completo de una solicitud por acta. El Portal bloquea automatizaciones. El Servicio Web documenta búsqueda de marcas vigentes y consulta de notificaciones delegadas, pero no documenta un método que devuelva el expediente completo por acta. |

## Consulta asistida del INPI

En **Expediente → Consultar ahora**, el Centro registra el inicio y abre la fuente oficial seleccionada. También se puede pegar el contenido completo o importar un PDF con texto seleccionable o un TXT de hasta 10 MB. El navegador valida que el documento corresponda al acta y extrae los campos administrativos reconocidos. Los campos ambiguos se dejan fuera, con opción de completarlos manualmente.

**Confirmar y guardar** registra los datos seleccionados en la ficha. El servidor compara cada valor con su última observación confirmada, conserva los campos ausentes y registra cualquier novedad en la bitácora con una alerta. El texto copiado y el archivo original nunca se envían al servidor desde este flujo. Los campos editables se conservan como borrador en la pestaña y se limpian después de confirmar o cerrar sesión. La sincronización de otros módulos y las recargas de versión se mantienen fuera de la vista de Protección de Marca mientras está abierta.

El Servicio Web del INPI requiere el alta de un integrador, su vinculación en Autogestión y la delegación de los métodos de consulta. La revisión diaria se limita a la cobertura que permitan esos métodos una vez habilitados. El proyecto no tiene Cron habilitado.

## Fuentes

- [Seguimiento de trámites de marcas](https://www.argentina.gob.ar/inpi/marcas/seguir-el-tramite)
- [Boletines del INPI](https://portaltramites.inpi.gob.ar/Boletines/Index)
- [Autogestión del Servicio Web del INPI](https://portaltramites.inpi.gob.ar/AutogestionWS)
- [Derechos y modelos de la AAIP](https://www.argentina.gob.ar/aaip/datospersonales/derechos)
