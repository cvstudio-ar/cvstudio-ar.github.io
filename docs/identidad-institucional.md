# Identidad institucional de CVStudio Argentina

La configuración pública reside en [js/brand-identity.js](../js/brand-identity.js). El expediente, la resolución y los demás documentos administrativos se conservan en almacenamiento privado con acceso autorizado, fuera de este repositorio y del artefacto de publicación.

Para habilitar la denominación registrada, primero verificá la resolución oficial y obtené la autorización para publicar el símbolo. Luego activá `publishRegisteredMark`. El sitio, los textos comerciales y los documentos que usan la configuración adoptarán la denominación correspondiente. El despliegue de GitHub Pages aplica la misma configuración a los metadatos de las páginas institucionales.

## Firma de desarrollo

Usar la firma en futuras entregas autorizadas. Aplicar el color de enlace y la tipografía del pie de página del sitio correspondiente.

```html
<span>Diseño y desarrollo tecnológico por <a href="https://cvstudio.com.ar/">CVStudio Argentina</a>.</span>
```

Para entregas posteriores a la concesión y a la autorización de uso:

```html
<span>Diseño y desarrollo tecnológico por <a href="https://cvstudio.com.ar/">CVStudio Argentina<sup>®</sup></a>.</span>
```
