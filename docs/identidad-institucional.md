# Identidad institucional de CVStudio Argentina

La configuración reside en [js/brand-identity.js](../js/brand-identity.js). El identificador 4841169 corresponde al acta del expediente ante el INPI. La resolución de concesión, cuando esté disponible, es un dato separado.

Para habilitar la denominación registrada, primero verificá la resolución oficial y obtené la autorización para publicar. Luego completá `registration` con su número (`resolutionNumber`) y la fecha de concesión en formato `AAAA-MM-DD` (`grantedOn`). El sitio, los textos comerciales y los documentos que usan la configuración adoptarán la denominación correspondiente. El despliegue de GitHub Pages aplica la misma configuración a los metadatos de las páginas institucionales.

## Firma de desarrollo

Usar la firma en futuras entregas autorizadas. Aplicar el color de enlace y la tipografía del pie de página del sitio correspondiente.

```html
<span>Diseño y desarrollo tecnológico por <a href="https://cvstudio.com.ar/">CVStudio Argentina</a>.</span>
```

Para entregas posteriores a la concesión y a la autorización de uso:

```html
<span>Diseño y desarrollo tecnológico por <a href="https://cvstudio.com.ar/">CVStudio Argentina<sup>®</sup></a>.</span>
```
