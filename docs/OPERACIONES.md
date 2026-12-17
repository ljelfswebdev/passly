# Operaciones y recuperación

## Rutas de la aplicación

| URL                                                                                          | Uso                                                                                   |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `/`, `/requisitos`, `/certificados/[slug]`, `/precios`                                       | Portada, acreditación, perfiles de examen y planes                                    |
| `/juniors`                                                                                   | Juegos con voz de Starters, Movers y Flyers                                           |
| `/blog`, `/blog/[slug]`, `/como-practicar`                                                   | Artículos publicados y guía de ejercicios                                             |
| `/diagnostico`, `/gramatica`, `/gramatica/[slug]`                                            | Diagnóstico y lecciones                                                               |
| `/practicar`, `/practicar/[id]`, `/simulacros`, `/simulacros/[slug]`                         | Inicio y recuperación de práctica                                                     |
| `/intentos/[id]`, `/resultados/[id]`                                                         | Reproductor y correcciones del titular                                                |
| `/mi-cuenta`                                                                                 | Resumen, progreso, ejercicios, simulacros, errores, guardados, suscripción y perfil   |
| `/login`, `/registro`, `/verificar`, `/recuperar`, `/restablecer`                            | Identidad y recuperación                                                              |
| `/ayuda`, `/preguntas-frecuentes`, `/condiciones`, `/privacidad`, `/cookies`, `/aviso-legal` | Información y asistencia                                                              |
| `/contacto`, `/formularios/[id]`                                                             | Contacto y formularios activos                                                        |
| `/admin/menus`, `/admin/formularios`, `/admin/envios`, `/admin/alumnos`                      | Navegación, formularios, consultas privadas y acceso de alumnos                       |
| `/admin/paginas`, `/admin/paginas/portada`, `/admin/blog`, `/admin/ajustes`                  | Banners, páginas, recursos, artículos y exportación                                   |
| `/admin`, `/admin/login`                                                                     | Panel y acceso por correo y contraseña. El prefijo se configura mediante `ADMIN_PATH` |

## Datos

Mongoose reutiliza la conexión y restablece las promesas fallidas. Se usa el controlador MongoDB de la conexión para las colecciones y el control de versiones. Los documentos usan claves de texto y un contador `v`. El catálogo cambia de una vez mediante una actualización condicional. Un fallo puede dejar revisiones huérfanas sin exposición pública.

| Colección               | Datos y claves                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| users, sessions         | Correo normalizado único, referencias de cliente y suscripción únicas cuando existen, hash de contraseña, versión de sesión, zona y objetivos. Las sesiones expiran mediante TTL. En alumnos, `tierOverride` permite fijar el acceso manual y `tierChange` identifica el último cambio, la fecha y el administrador. Los datos de facturación se mantienen por separado. |
| attempts                | Índices por titular y fecha. Se congelan las preguntas, el orden, el criterio de evaluación, las respuestas y la revisión. Los invitados tienen una ventana de recuperación de 30 días. La selección gratuita nunca caduca.                                                                                                                                              |
| site                    | El documento main contiene los grupos de campos, el diagnóstico privado y los destinatarios privados de cada formulario en `formRecipients`. La publicación comprueba la versión del documento.                                                                                                                                                                          |
| submissions             | Fecha, versión del formulario, aviso de privacidad, respuestas, consentimiento, lectura y estado del correo. El índice TTL sobre `expireAt` programa el borrado al cumplir doce meses.                                                                                                                                                                                   |
| posts                   | Artículos con claves de URL únicas, versiones y fecha de salida. El servidor filtra por estado y fecha.                                                                                                                                                                                                                                                                  |
| catalogues, revisions   | Punteros de borrador y publicación. Revisión por SHA-256, clave estable y fecha.                                                                                                                                                                                                                                                                                         |
| reports, imports, audit | Avisos por estado, cambios, usuario y revisión anterior. El puntero de auditoría del catálogo identifica la cadena confirmada.                                                                                                                                                                                                                                           |
| media                   | Imágenes públicas de portada, artículos y preguntas, clave de Cloudinary, autor y fecha. Se crea con la primera subida.                                                                                                                                                                                                                                                  |
| events, notifications   | Clave única del evento de Stripe y aviso de cobro fallido por factura.                                                                                                                                                                                                                                                                                                   |
| ratelimits              | Ventanas de solicitudes con TTL. No se utilizan para seleccionar el catálogo.                                                                                                                                                                                                                                                                                            |

Los resúmenes se calculan desde los intentos. Se cuentan blancos en el denominador y se separan las tareas abiertas. Las nuevas sesiones guiadas incluyen diez preguntas. Los intentos antiguos por mitades se agrupan por recorrido. Las pistas excluyen el intento de la tendencia sin ayuda. El repaso se programa por objetivo a 1, 3 y 7 días. El historial de cálculo está limitado a los últimos 10.000 intentos por alumno. La exportación incluye los datos del titular y las respuestas, sin claves de corrección. A escala mayor habrá que añadir paginación por cursor y resúmenes persistentes.

## Almacenamiento de intentos y tareas

La capa de MongoDB comprime automáticamente el campo `questions` de `attempts` y `classWork` al guardar, siempre que reduzca el tamaño. Admite tanto la lista original como BSON comprimido con gzip. Los filtros, los índices, la caducidad, las respuestas y las calificaciones siguen en sus campos habituales. Los listados que excluyen `questions` evitan leer las preguntas y sus soluciones.

Si el identificador de la pregunta y la imagen coinciden exactamente con los de la revisión guardada, el lector recupera la imagen de esa revisión. Conserva las revisiones históricas y sus dependencias de audio junto con las entregas. Para leer los registros completos usa `store().get` o `store().list`. Las consultas directas a MongoDB pueden devolver un valor binario en `questions`.

Todos los servidores que comparten la base necesitan el lector compatible. Antes de volver a una versión anterior del sitio que solo lee listas, hay que restaurar la representación en lista de cada campo comprimido, incluidas las entregas nuevas. Comprueba el historial, la reanudación, la entrega y la corrección en una copia aislada.

Al guardar una respuesta solo se actualizan el progreso y su versión. El botón para avanzar puede enviar la respuesta pendiente y la nueva posición en una sola petición. Las comprobaciones de versión siguen protegiendo contra cambios en otra pestaña.

## Catálogo y registro del profesor

Cada proceso conserva una copia de los documentos principales de `catalogues` y `site`. Consulta su versión en MongoDB antes de reutilizarlos. Utiliza el panel para publicar cambios. Las herramientas de mantenimiento que modifiquen esos documentos deben incrementar `v`. Los permisos, las cuentas y los pagos se consultan por separado.

Con la pestaña visible, el panel consulta cada 15 segundos una huella del progreso de las clases del profesor. Si cambia, actualiza los datos del registro. La consulta espera mientras el profesor edita un formulario. Para comprobar el funcionamiento, abre una clase y verifica que una entrega aparece sin recargar manualmente.

## Grabaciones privadas

Al importar o publicar exámenes con Cloudinary configurado, el servidor guarda las pistas y las locuciones en archivos privados de tipo `raw` con entrega `authenticated`. Solo envía audio. Cada archivo se identifica por el hash SHA-256 de sus datos comprimidos y se comprueba tras la subida. La referencia `audioFile` queda en la revisión de MongoDB. El servidor verifica también el hash de la revisión reconstruida. Conserva los archivos de las revisiones históricas.

Todos los servidores y las herramientas de exportación que lean estas revisiones necesitan las credenciales de Cloudinary y la misma carpeta. Las URL firmadas solo se utilizan en el servidor. En una vista previa con `POLITEST_DISABLE_EXTERNAL=1`, `PASSLY_AUDIO_READ=1` permite únicamente la lectura de las grabaciones privadas. Las pruebas aisladas deben mantener desactivadas las conexiones externas. Una restauración sin Cloudinary conserva los audios dentro de las revisiones de la copia.

## Copia editorial

Descarga una exportación desde el panel de origen en **Settings → Export all content**. Valida el archivo privado con `npm run content:validate -- /ruta/Politest-Catalogue.json` y comprueba la base de destino con `npm run db:check`. En una base de preparación vacía utiliza `npm run db:restore -- /ruta/Politest-Catalogue.json`. El comando rechaza colecciones editoriales ocupadas y entornos de producción. No se ejecuta al arrancar el sitio. Si falla una escritura, verifica el estado y usa una nueva base vacía para repetir el procedimiento. La exportación incluye las grabaciones reconstruidas de las revisiones exportadas y las referencias a las imágenes. Para una recuperación completa, utiliza las copias íntegras de la base y de los recursos en Cloudinary.

Usa una copia actual que incluya también los grupos de formularios, menús, contacto, cuenta y consentimiento. Los destinatarios y las consultas se excluyen de la exportación editorial. Tras restaurar, configura el destinatario de cada formulario en **Forms** antes de abrir la web. Mientras no haya un valor propio se usa `FORM_NOTIFICATION_EMAIL` y después `CONTACT_RECIPIENT_EMAIL`.

## Correo de formularios

El servidor valida los campos y guarda la consulta antes de intentar el envío. El aviso por Resend o SMTP contiene un enlace privado. Verifica que `NEXT_PUBLIC_SITE_URL` sea el dominio del sitio. Si hay un error, revisa la configuración y reintenta el aviso desde **Submissions**. Se permite reintentar un envío pendiente después de dos minutos. El destinatario se toma de la configuración vigente. Dos envíos de la misma solicitud con el mismo identificador y contenido se tratan como una única consulta.

## Stripe y correo

1. Instala las dependencias con npm, configura un producto de desarrollo de Passly con precios mensuales en EUR. Los importes iniciales son 299 céntimos para Juniors, 399 para Plus y 899 para Teacher. Conserva el identificador de precio original para contratos antiguos sin importe registrado. El servidor verifica la tarifa y crea o reutiliza el precio del producto para cada importe. Consulta la [guía de Juniors](JUNIORS.md) y usa las variables de `.env.example`.
2. Configura Stripe Customer Portal con facturas, actualización del método de pago, cancelación al final del periodo y sin cambios a otros productos. Indica su identificador en `STRIPE_PORTAL_CONFIGURATION`. Habilita recibos en Stripe.
3. Configura un endpoint de eventos de instantánea en `/api/stripe/webhook` con la versión `2025-11-17.clover` y su secreto de firma. Prueba `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `invoice.payment_failed`, altas, cambios y bajas de suscripciones, reembolsos y disputas.
4. Programa un POST diario a `/api/billing/reconcile` con cabecera `Authorization` de tipo bearer y `CRON_SECRET` aleatorio. Comprueba que `failed` sea cero. Reintenta los eventos fallidos desde Stripe. Los reembolsos y las disputas quedan señalados para revisión manual.
5. Prueba pago, abandono, autenticación adicional, repetición de eventos, cancelación, reactivación y fin de cobertura antes de activar la configuración comercial. Los datos del portal y la cobertura se vuelven a consultar en Stripe. Una redirección no activa Plus.
6. En producción usa HTTPS, una base dedicada, credenciales ajenas al entorno local, Resend o una conexión SMTP autenticada y un remitente verificado. La activación en vivo requiere `POLITEST_LIVE=yes` y claves de producción. Revisa previamente identidad del titular, impuestos, privacidad, conservación, consentimiento y condiciones de contratación.

## Incidencias

- Si `db:check` indica que la consulta DNS fue rechazada, verifica que la red pueda resolver SRV y TXT de Atlas. Revisa el acceso de red y los permisos sobre la base seleccionada. No publiques la URI en registros.
- Un conflicto de revisión devuelve 409. Recupera la versión actual antes de aplicar el cambio de nuevo. Una entrega repetida devuelve el resultado almacenado.
- Conserva copias de seguridad de toda la base. Comprueba la restauración en una base con nombre independiente antes de modificar el origen. No elimines las revisiones de los intentos históricos.
- Rota `AUTH_SECRET` para invalidar sesiones y enlaces existentes. Sustituye credenciales de pago y firma de forma coordinada con el endpoint correspondiente.
- Para integrar nuevos medios privados usa identificadores de recurso y entrega firmada ligada al acceso del alumno. No guardes claves, soluciones ni archivos de evaluación privados en `public`.
