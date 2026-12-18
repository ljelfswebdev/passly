# Guía del equipo de Passly

## Portada y páginas

El selector de idioma del panel cambia las etiquetas y la navegación. Los textos que escribes mantienen su idioma.

1. Abre **Pages → Homepage / Páginas → Portada** en `/admin/paginas/portada`. Usa **Guests** para visitantes y **Signed-in users** para alumnos con sesión. Cada pestaña tiene su propio titular, introducción, botones, imagen y encuadres de móvil y escritorio.
2. Escribe el texto público en español. En la versión del alumno puedes usar `{nombre}` para su nombre, `{tema}` para la actividad y `{siguiente}` para la indicación de progreso. Sustituye el marcador por texto normal si prefieres un mensaje fijo. Los botones aceptan rutas internas como `/practicar`. El destino `{siguiente}` apunta a la actividad recomendada.
3. Para cambiar la imagen, usa **Upload to Cloudinary**. Se admiten JPEG, PNG y WebP de hasta 3 MB. El servidor valida, procesa y guarda la imagen en WebP. Cada banner conserva su imagen hasta que se publican los cambios. El panel de alumno también utiliza la foto de la versión con sesión. Recuperar la portada original conserva el archivo subido en Cloudinary.
4. En **Page sections** puedes editar u ocultar bloques. **FAQs** permite añadir y quitar filas. La portada, los precios y la página de preguntas frecuentes comparten las respuestas.
5. Revisa la vista previa y pulsa **Publish changes**. Se publican todas las pestañas modificadas de ese editor. Si hay un conflicto, conserva tus cambios en una copia local antes de recargar.
6. En **Pages / Páginas** elige una sección. Los títulos e introducciones de las páginas también alimentan sus metadatos. Mantén `{n}` en los recuentos de planes. Las condiciones de cobro se comprueban por separado. La primera frase de cada instrucción resume el ejercicio en su tarjeta.
7. Para modificar el diagnóstico o los ejemplos, abre la pregunta, comprueba el enunciado y la solución y publica. Las fichas tienen que poder formar todas las respuestas admitidas. Cada intento conserva las preguntas con las que empezó.

## Menús

En **Menus / Menús** elige un menú o pulsa **New menu**. Añade los enlaces, escribe la etiqueta y el destino y usa las flechas para cambiar el orden. Se admiten rutas internas y direcciones HTTPS. En **Menu locations** selecciona el menú para escritorio, móvil y pie. Pueden compartir el mismo menú. Pulsa **Publish changes**.

## Contacto y formularios

1. En **Pages → Contact** edita los textos de `/contacto`. Abre **Forms / Formularios** y elige el formulario en **Form to edit**.
2. Escribe el buzón de destino en **Notification email / Correo de notificaciones** y pulsa **Publish changes**. Cada formulario tiene su propia dirección. El cambio se aplica a nuevos avisos y reintentos. La dirección queda en la configuración privada del sitio.
3. Añade, elimina y ordena los campos. Puedes elegir texto, correo, área de texto, desplegable, casilla o botones de opción. Escribe las opciones una por línea. Edita el aviso de privacidad y el texto de la casilla obligatoria de consentimiento. Usa **Preview form** para revisar los campos y **Preview success popup** para comprobar la confirmación sin enviar una consulta.
4. Para crear otro formulario usa **New form from copy**, cambia el nombre, revisa el destinatario y actívalo. Puedes enlazar su URL directamente desde **Menus** o elegirlo en **Form on the contact page**. Publica antes de compartir el enlace.
5. En **Submissions / Envíos** filtra por formulario, consultas sin leer o fallos de correo. Cada consulta se guarda antes del aviso. El correo contiene un enlace al panel. Abre el registro para leer las respuestas, contactar con el remitente, marcar la consulta como leída o reintentar un aviso fallido.

## Privacidad y cookies

En **Pages → Cookies and consent** edita la política y el aviso. La elección se recuerda 180 días. El enlace del pie permite cambiarla. Las preferencias opcionales del tema y del idioma de las lecciones solo se guardan tras aceptar. Antes de publicar revisa **Privacy**, **Terms** y **Legal notice**. Completa los datos del titular y revisa el plazo de conservación de las consultas.

## Acceso de alumnos

En **Students / Alumnos** busca el correo del alumno. Selecciona **Plus · Full access** para conceder acceso completo o **Free · Limited access** para restringirlo. Pulsa **Save access**. La selección se conserva hasta que la cambies. Para volver al plan de la suscripción elige **Automatic** y guarda. El cambio afecta a los permisos de estudio y deja intactos los cobros de Stripe. Si eliges el plan gratuito mientras hay una suscripción o un pago en curso, el panel pide confirmación.

El rol de administrador permite editar y previsualizar los temas en **Lessons → Preview**. En las páginas de alumnos se comprueba el plan. Prueba un cambio con el panel y la cuenta de alumno en dos perfiles de navegador distintos. Publica el cambio con **Save access** y recarga la lección en la ventana del alumno. La sesión sigue activa. Las cuentas locales con correo de ejemplo bajo `@example.test` se quedan sin verificar y no reciben correos en desarrollo.

## Blog

En `/admin/blog` crea o edita un artículo. Revisa el título, la URL, el extracto, el cuerpo, la categoría, el certificado y la ilustración o portada. Guarda el borrador, publica al instante o programa la salida con fecha y hora de Madrid. Antes de la hora elegida el artículo queda fuera del listado, su URL pública y el mapa del sitio. Archivar lo retira del sitio.

## Publicar una lección

1. En **Temario**, busca Present perfect. Elige **Duplicar** para crear otro tema. Mantén intacta la lección original.
2. Escribe un identificador estable, por ejemplo `g61`, y una URL en minúsculas, por ejemplo `present-perfect-repaso`. Cambiar el identificador de la copia también actualiza las preguntas y sus conjuntos.
3. En **Datos**, selecciona módulo, orden, acceso, dificultad y duración. Revisa objetivos y títulos en ambos idiomas. Comprueba los campos `routes` en la pestaña JSON si se limita a un certificado.
4. En **Bloques**, edita explicaciones, ejemplos, contrastes y errores. Usa los controles de subir y bajar para ordenar las filas. Las plantillas nuevas permiten partir de un tiempo verbal, una comparación, una tabla de preposiciones o vocabulario. Completa los dos idiomas y todas las secciones obligatorias.
5. En **Preguntas**, filtra por etapa. Cambia los ejemplos copiados, el objetivo, la respuesta correcta y las dos explicaciones. Para reemplazar todo el conjunto usa la pestaña **JSON** y pulsa **Aplicar JSON al editor**. Puedes descargar la lección actual con el botón de exportación. En **Practice bank / Banco de práctica** elige una estructura y un contexto. Usa `@` para el vocabulario y `___` para la forma correcta. Revisa las diez combinaciones. En el primer contexto puedes incluir otras respuestas válidas, una por línea. Una alternativa para ordenar palabras necesita el mismo número de fichas.
6. Comprueba la **Vista previa** en español, inglés y en paralelo. Selecciona el ancho móvil para revisar textos largos. Confirma que el ejemplo resuelto no desvela la respuesta de una pregunta puntuable.
7. Pulsa **Revisar cambios**. Si el sistema indica `questions[4].answer`, la clave de la quinta pregunta tiene que coincidir con una de sus opciones. Corrige el valor, vuelve a revisar y confirma el borrador.
8. Desde el registro, pulsa **Enviar a revisión**. Un revisor comprueba el acceso, las dos versiones lingüísticas y las claves. Marca la confirmación y pulsa **Publicar revisión**. Verifica la nueva URL como alumno y revisa el recuento gratuito.

## Importar y recuperar

En **Importar JSON** puedes descargar un ejemplo, exportar el banco actual o cargar un lote. Se aceptan UTF-8, hasta 6 MB y 5.000 registros. El formato `grammar-bank` v1 contiene un array `lessons`. Se aceptan también objetos individuales `lesson`, `paper` y `route` con `schemaVersion` igual a 1. Exporta el registro de referencia desde su página para obtener el formato exacto.

**Solo crear** es el modo predeterminado. **Actualizar por ID estable** exige elegirlo para el lote. El servidor compara identificadores, revisiones y contenido. La vista previa muestra los estados y una muestra de diferencias de campos. Un lote idéntico no genera revisiones. La omisión de un registro no lo elimina.

La opción **Deshacer última importación** está disponible mientras ninguna operación posterior haya cambiado el catálogo. Para corregir una publicación, importa la revisión correcta como borrador y vuelve a pasar por revisión. Los intentos anteriores mantienen su corrección original. No se modifica silenciosamente la puntuación histórica.

Las ediciones del formulario se guardan provisionalmente en la pestaña. Al volver a entrar, selecciona **Recuperar cambios** si corresponde. La importación confirmada es la copia duradera. Evita conservar borradores en dispositivos compartidos.

## Añadir contenido

- Para otra ruta, exporta el JSON de **Certificados**, cambia ID, nombre, URL oficial, condición y filas de competencias. Impórtalo como nuevo y publícalo antes de vincular las lecciones.
- Para otra práctica, exporta el JSON de **Simulacros**. Define `id`, `slug`, `route`, `access`, `minutes`, `description` y `questions`. Prefija cada ID de pregunta con el ID del simulacro y un guion. Usa `group` para agrupar tareas y `passage` para el texto común. La escritura y la expresión oral incluyen `model` y `checklist`. El catálogo las presenta como prácticas por componente.
- En **Mock exams / Simulacros → Questions / Preguntas** puedes cambiar o quitar la imagen de una pregunta. En **Question image / Imagen de la pregunta** los administradores pueden subir archivos y escribir el texto alternativo antes de guardar y revisar el borrador. Las imágenes en Cloudinary se sirven por URL pública. Usa material apto para distribución pública.
- Los conjuntos de una lección se editan en `sets`. Cada nivel reúne dos bloques editoriales de cinco en una única sesión de diez preguntas. El test final tiene diez preguntas propias. Los identificadores de pregunta pertenecen a un único conjunto. Se pueden añadir otras series completas.
- El banco de práctica genera traducción, parejas, ordenación de palabras, corrección, diálogo, clasificación, huecos y elección de respuesta. Hay tres dificultades. El alumnado puede tocar y arrastrar las fichas. Los simulacros también admiten ordenación por escrito, asociación y tareas abiertas.
- En **Avisos**, soporte consulta el identificador y la versión de la pregunta. Corrige la lección mediante una revisión y marca el aviso como resuelto.
- En **Alumnos**, el administrador puede asignar roles a usuarios verificados. El editor crea y modifica, el revisor publica, soporte gestiona incidencias y facturación puede consultar las referencias de Stripe.

## Copias e integraciones en Ajustes

En **Settings → Export all content** descarga una copia privada de las revisiones vigentes, los borradores actuales, los artículos, los textos de las páginas, las preguntas de diagnóstico y las referencias de imagen. Guarda el archivo fuera del proyecto y de cualquier carpeta pública. Incluye las soluciones. Para recuperar también el historial de revisiones, los usuarios, sus intentos y los archivos multimedia, conserva copias independientes de MongoDB y Cloudinary.

El indicador de integraciones muestra si la configuración está presente sin revelar los valores.

La verificación, la recuperación y los avisos de suscripción usan Resend cuando hay credenciales de envío. La página de ayuda enlaza con el formulario de contacto, disponible también para invitados. La copia editorial excluye las consultas y los buzones de aviso. Tras restaurarla, revisa cada destinatario en **Forms**. Las pruebas y la demostración desactivan los envíos y las subidas.

## Cambridge English

Consulta el [inventario y las instrucciones de audio](CONTENIDO.md) para editar los niveles, los componentes y las grabaciones.

## Marketing

Solo las cuentas de administración pueden abrir **Marketing**. La instalación empieza en pausa. En local, en vistas previas y en la demostración se usa un espacio separado sin acceso externo. No introduzcas claves en el panel. El servidor de producción usa `PASSLY_MARKETING_OPENAI_KEY` con permiso de escritura en Responses y el secreto de Vercel `CRON_SECRET`. El estado de las conexiones indica la presencia de configuración. No comprueba la validez de las credenciales con solicitudes facturables.

1. En **Presupuesto y ajustes** deja vacíos los filtros de ciudad y examen para cubrir toda España y los siete niveles. Las búsquedas alternan las regiones prioritarias y guardan el municipio de cada centro. Los borradores de Instagram y Blog rotan por separado entre los siete exámenes. Los materiales de Juniors se dirigen a las familias y al profesorado. Deja los dominios vacíos para buscar en la web pública. Los topes iniciales son 0,50 USD al día y 10 USD al mes. El máximo mensual de la aplicación es 10 USD. Las reservas de 0,33 USD por búsqueda y 0,02 USD por texto se ajustan al recibir el consumo. Un fallo sin confirmación conserva la reserva. Comprueba el gasto real en la plataforma de OpenAI. Los límites del panel se reinician por fecha de Madrid.
2. Pulsa **Activar** para iniciar el turno del día. Cada día se prepara primero un borrador de Instagram. Los lunes se buscan centros y los martes perfiles profesionales. Si el lanzamiento no es en martes, se buscan centros también el primer día. La ampliación añade otra búsqueda de centros los jueves. Los lunes y jueves se prepara un seguimiento si hay permiso y un contacto pendiente. Los miércoles y viernes se preparan artículos si queda cuota. El informe se genera los viernes. La IA solo prepara borradores. Vercel llama a la ruta protegida a partir de las 07:00 UTC cada día. Solo se admite un turno por fecha de Madrid. **Pausar** bloquea los siguientes trabajos y envíos. Las solicitudes ya enviadas al proveedor pueden terminar y consumir saldo. **Pausar solo IA** mantiene los informes. La programación de entradas ya publicadas o programadas en Blog se gestiona por separado.
3. Revisa la fuente de cada registro en **Centros**. La búsqueda añade candidatos, nunca permisos. Registra el correo profesional, la fecha, el canal y el alcance del permiso. Usa **No contactar** para las bajas. Revisa las respuestas en el buzón del remitente. Las notas privadas, los correos y los datos del alumnado no se usan para las solicitudes automáticas a OpenAI. No introduzcas datos personales en el nombre del centro, la ciudad, el tema o las indicaciones de IA.
4. En **Campañas**, cada borrador de IA incluye un resumen privado en inglés. Al cambiar el texto se retiran el resumen y la aprobación anteriores. La aprobación no envía ni publica. Crea y aprueba plantillas de correo, prepara copias para destinatarios concretos y revisa el texto antes de confirmar cada envío. Si el resultado es incierto, comprueba el proveedor antes de repetirlo. Si falta el remitente de producción, abre el borrador aprobado en tu aplicación de correo, confirma allí el envío y archiva el borrador en Passly. Los miércoles y sábados se preparan reels. Los demás días se preparan carruseles. Los carruseles incluyen adivinanzas ilustradas, preguntas con tres opciones y corrección de errores. Cada examen tiene su propia combinación de colores. Desliza o pulsa **Solución** para revisar la segunda imagen. Puedes descargar ambos JPEG de 1080 × 1350 por separado sin conectar una cuenta. Al crear un borrador manual, elige una imagen única, un carrusel o un reel. Pasa los artículos aprobados a borradores de Blog para revisar la categoría, el certificado, el autor y la programación.
5. En **Referidos**, vincula un código de descuento Plus de **Precios** a un colaborador. Los importes estimados aplican el porcentaje actual a los cobros brutos del mes con ese código. Comprueba devoluciones y acuerdos antes de liquidar comisiones. La sugerencia de reinversión no ejecuta gastos. La ampliación añade tareas al calendario sin cambiar los límites.
6. Las colecciones privadas de marketing y los ajustes se excluyen de la copia editorial. Los artículos transferidos a Blog se incluyen como cualquier otra entrada. Al recuperar una base completa, verifica el estado de Marketing y el historial de envíos antes de reactivar la programación.

### Crecimiento en Instagram

En **Calendario** se ven las fechas de Madrid y el ámbito local de cada día. Los lunes se trabaja la gramática B1, los martes una adivinanza de Juniors para familias y docentes, los miércoles un reel B2, los jueves un error habitual, los viernes vocabulario C1, los sábados un reel A2 y los domingos un consejo de examen con práctica gratuita. La ciudad orienta el texto sin garantizar la distribución. Los tres exámenes de Juniors se alternan por semana.

En **Perfiles** se buscan hasta tres perfiles profesionales con URL incluida en las fuentes de búsqueda, dentro del presupuesto y la cuota de centros. Si usas una lista de dominios, incluye instagram.com para esta búsqueda. Comprueba la identidad y el contenido de la cuenta en Instagram. Los estados son anotaciones internas. No se sigue a nadie desde Passly. Las colaboraciones se preparan en español con resumen en inglés y solo se pueden copiar tras aprobar el texto. Confirma que el contacto sea adecuado antes de enviar desde Instagram.

En **Respuestas**, la sincronización lee hasta diez comentarios de cada una de las últimas doce publicaciones realizadas desde Passly. Omite nombres de usuario y oculta patrones de contacto habituales. Cada día se puede preparar una respuesta a una opción o pregunta reconocida sin pasar el comentario original a la IA. Para otras consultas y mensajes directos, elimina los datos personales y pide un borrador manualmente. Al cerrar una consulta se borra el texto y se conserva el identificador para evitar duplicados. No hay envío automático.

En **Resultados** se muestran seguidores y métricas disponibles. Usa el enlace de biografía o el enlace específico de una publicación en una historia. Los enlaces llevan al registro. Con Marketing activo, se cuentan solicitudes al enlace y altas directas sin cookies de seguimiento. Una clave de cuenta seudonimizada vincula el alta a cobros reales positivos en euros. Se cuenta cada comprador una sola vez. Las visitas pueden repetirse y no se atribuyen compras de quienes llegan por otra vía. Los siguientes borradores toman como referencia el título, formato y nivel de las publicaciones con más compradores, registros o guardados y compartidos por cuenta alcanzada con alcance mínimo de 50. No se compran anuncios.

### Instagram

Los reels son vídeos verticales MP4 de 1080 × 1920 y duran 14 segundos. La cuenta atrás de cinco segundos empieza cuando ya se ven las tres opciones. Al final aparece la solución con una explicación en español. Para preparar uno fuera de la rotación, abre **Campañas**, crea un borrador de Instagram y pulsa **Generar reel en español** con la IA activa. También puedes elegir **Reel · test animado** para escribir el contenido a mano. Incluye un único hueco ___ en la frase y copia literalmente la opción correcta en la respuesta.

La IA prepara el pie de foto y cinco hashtags junto con el borrador. Revisa el vídeo, el pie y el resumen privado antes de aprobar. El servidor crea el MP4 al reproducirlo, descargarlo o enviarlo a Instagram, sin otra llamada de IA. El primer renderizado puede tardar unos segundos. Se puede previsualizar y descargar con el marketing apagado. La publicación sigue necesitando una confirmación explícita.

Para conectar una cuenta profesional con Instagram Login, configura en producción `PASSLY_INSTAGRAM_USER_ID` y `PASSLY_INSTAGRAM_TOKEN` con los permisos `instagram_business_basic` e `instagram_business_content_publish`. Para importar estadísticas y comentarios, añade los permisos de estadísticas y de gestión de comentarios de Instagram. Mantén el token vigente y renueva la implementación al cambiarlo. Comprueba que `NEXT_PUBLIC_SITE_URL` sea el dominio público HTTPS. Con Marketing activo, aprueba un borrador, revisa todas las imágenes y el texto y confirma la publicación en la cuenta conectada. El resumen en inglés nunca se envía a Meta. Cada imagen o vídeo se comparte con Meta mediante una URL temporal durante la publicación. Si no se confirma la entrega, comprueba la cuenta antes de volver a intentarlo. Consulta la [documentación de publicación de Meta](https://developers.facebook.com/documentation/instagram-platform/content-publishing).
