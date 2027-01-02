# Cancionero MarCha

Cancionero web de Marcha Compostela: 1109 canciones (1088 letras, 1058 con acordes), a partir del [cancionero de MarCha](https://sites.google.com/marchacompostela.org/musicamarcha/) y de los cancioneros «Com Paixão», «GVX DAVIDA», el cancionero comentado de la Pascua Joven, las hojas en Word de MarCha y la bandAlegre, el cancionero de Ain Karem (2019), el Cancioneiro ENJS y siete discos de [Ixcís](https://ixcis.org/discografia). La página está en español, portugués y gallego. Es una página estática, sin servidor ni registro, y se puede instalar en el móvil.

## Qué hace

- Buscar por título, autor o acordes (`G Em D`), por momento, por letra inicial y por favoritas.
- Cambiar de tono, poner cejilla (y encontrar la más fácil), notación Do Re Mi o C D E, ♯/♭.
- Diagramas de guitarra, ukelele y piano.
- **Tocar a tiempo**: los acordes avanzan con tempo fijo o siguiendo los cambios que marcas tú sobre el audio, y se comparten con un enlace.
- Listas para celebraciones, ordenables y compartibles por enlace.
- Desplazamiento automático, columnas, tamaño de texto, impresión y diapositivas con la letra.
- Afinador, metrónomo y diccionario de acordes.

## Letras, hojas y audios

La página busca cada archivo primero en este repositorio y, si no está, abre el del Drive público de MarCha:

| Carpeta | Contenido |
| --- | --- |
| `pdf/acordes/` | PDF de letra con acordes. La página lee su texto y coloca cada acorde sobre su sílaba, con cambio de tono. |
| `pdf/letras/` | PDF de solo letra, para descargar. Si la canción no tiene acordes, la página enseña la letra de este archivo. |
| `audios/` | MP3. |

Los audios deben llamarse igual que en Drive (están en `audios/README.md`). El repositorio es público: conviene subir solo obras propias o con permiso de sus autores. GitHub admite 25 MB por archivo desde el navegador y Pages, 1 GB en total.

Como alternativa a `pdf/acordes/`, se puede poner una clave de Google Drive API, restringida a este dominio, en `js/config.js`.

## Añadir una canción

Añadir una línea a `data/canciones.json`. `lang` es el idioma de la canción (`es`, `pt`, `it`, `fr`, `la`…). Las versiones de una misma canción en varios idiomas llevan el mismo `group`: ocupan una sola línea del índice y se cambia de una a otra dentro de la canción. `tags` son las categorías, tomadas del índice temático de GVX DAVIDA, e `ini` es el primer verso, para buscar. `chords`, `lyrics` y `audio` son los identificadores de Drive (la parte del enlace entre `/d/` y `/view`), `files` los nombres de los archivos en las carpetas, `repo` los tipos que ya están en el repositorio (`["chords","lyrics"]`), `listen` un enlace de YouTube (se ve en un visualizador junto a la letra) o a un MP3, y `prog` es la secuencia de acordes:

```json
{"id":"mi-cancion","title":"Mi canción","artist":"Autor","chords":"ID","lyrics":"ID","audio":"ID","repo":["chords"],"files":{"chords":"Mi canción (Autor).pdf","audio":"Mi canción (Autor).mp3"},"tags":["hinos"],"year":"2022-2023","prog":[{"t":"intro","l":["D G D A (2x)"]},{"t":"estrofe","l":["D G"]},{"t":"refrao","l":["G A D"]}]}
```

`t` puede ser `intro`, `estrofe`, `refrao`, `instrumental` o `final`.

## Tutorial

La pestaña Tutorial enseña un vídeo en el idioma de la página. Se indica en `TUTORIAL`, en `js/config.js`, con un enlace de YouTube o un MP4 de la carpeta `videos/` para cada idioma. Si falta uno, sale el de otro idioma con un aviso.

## Desarrollo

`npm start` abre la página en <http://localhost:8080> y `npm test` ejecuta las pruebas. No hay que compilar nada.

`vendor/` contiene [pdf.js](https://mozilla.github.io/pdf.js/) (Apache 2.0). Las fuentes Montserrat y Roboto tienen licencia SIL OFL.

## Marca

El diseño sigue el Manual de la Marca de MarCha: azul oscuro `#312A4E`, lila `#87689B`, naranja `#D37D00`, verde `#869830` y amarillo `#D5A53C`; Montserrat en títulos y Roboto en textos largos. Los trazados de `js/brand.js` son los vectores del manual: no se deben redibujar, deformar ni recolorear (solo azul, blanco o negro).

## Modelo de PDF

`herramientas/adaptar-pdf.mjs` pasa las hojas al modelo con la marca MarCha (una página, dos como máximo, con los acordes en un lateral). El modelo está en `js/hoja.js` y es el mismo que usa la página para descargar en PDF o Word con el tono elegido. Hace falta Node 22:

```
cd herramientas
node adaptar-pdf.mjs --ids agora,alma-misionera --salida /tmp/ejemplos   # unas canciones, en otra carpeta
node adaptar-pdf.mjs --prueba                                            # cuenta las páginas sin escribir nada
node adaptar-pdf.mjs --todos                                             # rehace todos los PDF del repositorio
```
