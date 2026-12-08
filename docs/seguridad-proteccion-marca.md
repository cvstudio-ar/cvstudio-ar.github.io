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

Las tareas programadas, consultas automáticas al INPI, verificaciones automáticas de DNS y TLS, correo, notificaciones push e informes periódicos quedan pendientes. El proyecto no tiene Cron habilitado. La consulta inicial se hizo en la fuente oficial sin inferir estado, concesión ni plazos que el resultado no informó.

## Fuentes

- [Seguimiento de trámites de marcas](https://www.argentina.gob.ar/inpi/marcas/seguir-el-tramite)
- [Boletines del INPI](https://portaltramites.inpi.gob.ar/Boletines/Index)
- [Derechos y modelos de la AAIP](https://www.argentina.gob.ar/aaip/datospersonales/derechos)
