# Comprobaciones de Politest

## Pruebas realizadas el 14 de diciembre de 2026

| Área | Resultado |
| --- | --- |
| Código | ESLint, Prettier, comprobación de JavaScript y compilación de producción de Next con Webpack |
| Contenido | 60 temas, 2.400 preguntas guiadas y 48.000 preguntas de práctica generadas. Se comprueban las claves de las ocho modalidades y la unicidad de 94.200 pares de frases base, incluidas tarjetas y opciones de distracción. Reglas para claves, opciones, idiomas, conjuntos, etapas, identificadores y duplicados. Veinte prácticas parciales, seis gratuitas |
| Pruebas unitarias | 53 superadas con datos sintéticos y también con la copia editorial. El informe de cobertura de Node sobre los archivos cargados contabiliza 91,16 % de líneas y 90,67 % de funciones. No equivale a cobertura del navegador |
| Desplegables | React Select compartido en la web, la cuenta y el panel. ESLint rechaza controles nativos. Se comprueban etiquetas, campos y valores en las rutas compiladas. En el navegador se probaron los cuatro filtros de Gramática a 1280 y 390 px con ratón y teclado, el envío conjunto y el restablecimiento |
| Servicios | Pruebas de envío de correo, validación de imágenes y carga de portada con respuestas simuladas de Resend y Cloudinary |
| Navegación móvil | Cabecera y menú a pantalla completa en 320, 375, 390, 430 y 768 px y en horizontal a 844 × 390 px. Enlaces, foco, teclado, cierre con Escape y cambio a escritorio |
| Cabecera fija | Se comprobó la ocultación al bajar, la aparición al subir y la posición del índice de la lección a 1366 px. En móvil a 390 px se verificó el recorrido completo, incluida la apertura del menú a mitad de página y el cierre con Escape y el botón sin perder la posición |
| Animación y confirmación | Se comprobaron los tiempos escalonados de las tarjetas de portada, la aparición del título al desplazarse y el centrado del icono, el título y la respuesta a 390 y 1280 px. La vista previa del panel devolvió el foco a su botón al cerrarse |
| Acceso al panel | Se comprobaron la entrada con correo y contraseña, el rechazo de contraseñas incorrectas y de cuentas de alumno y la redirección de `/admin/login` a `/admin` con sesión activa |
| Aprendizaje | Sesiones guiadas de diez preguntas, recuperación de bloques antiguos, práctica por tema y nivel, repetición voluntaria de series terminadas, temporizador ajustable, normalización, respuestas en blanco, pistas, corrección, acceso cruzado, revisión concurrente e intento caducado |
| Contraseñas | Alumno en Perfil y administrador en Ajustes. Se comprobó el rechazo de la contraseña actual incorrecta y de la confirmación distinta, la renovación de la sesión actual, la revocación de las demás y la invalidación de enlaces anteriores. Recuperación con correos capturados en memoria, enlaces de un solo uso de 30 minutos, contraseñas anterior y nueva y retorno al acceso correspondiente. Queda pendiente la entrega real de Resend. |
| Cuenta | Registro después de un diagnóstico de invitado, conservación del resultado, ocho vistas de cuenta, cierre de sesión, comprobación de token de un uso y revocación por cambio de contraseña |
| CMS | Publicación de las dos portadas en un almacén de prueba y comprobación de las respuestas con y sin sesión. Se comprueban el control de permisos, las imágenes, los conflictos de revisión, la programación de artículos, la exportación, la restauración en memoria y el rechazo de una segunda restauración |
| Formularios | Comprobación de los siete tipos de campo, consentimiento obligatorio, direcciones independientes por formulario, reintento tras error del proveedor, cambios simultáneos de lectura, bloqueo de duplicados y ausencia de destinatarios en el contenido público y la copia editorial |
| Panel y contacto | En un servidor de prueba se confirmó el cambio de destinatario tras publicar, el acceso manual Plus, el envío desde móvil y el diálogo de éxito. Se comprobaron los botones de cookies, la persistencia y el cambio de decisión desde el pie |
| Bloqueo de Plus | Se probaron el tema g05 y sus ejercicios con invitado, alumno gratuito, Plus, acceso manual y administrador. El servidor rechaza el inicio de sesiones restringidas. Tras retirar el permiso, la API del reproductor conserva el identificador del intento entregado sin devolver sus preguntas |
| Acceso manual | Control de permisos, Plus, gratuito y automático, confirmación para restringir un plan de pago y conservación de la información de Stripe |
| Suscripción | Objetos simulados de Stripe. Identidad del cliente, producto, precio, importe, moneda, entorno, sesiones concurrentes, entrega repetida de eventos, cancelación, vencimiento y acceso a un simulacro iniciado |
| Rutas compiladas | Solicitudes en memoria al servidor Next. Verificación de H1, envoltorio de secciones, aislamiento de soluciones, páginas de alumno y panel. Datos efímeros |
| Identidad | Búsqueda del nombre anterior, identificadores de aplicación y configuración de base obsoletos sin coincidencias |
| Revisión visual | 105 vistas HTML en modo claro y oscuro con el contenido exportado y cuentas ficticias, incluida una vista del menú móvil abierto. Anchos de 320, 375, 390, 768, 1024, 1280, 1440 y 1920 px. Comparación de 1280 y 390 px |

## Rendimiento de la portada

Pruebas de la versión de producción en un servidor local. Chrome 158 en una ventana de incógnito, Lighthouse 13.5.0, navegación con limitación simulada y almacenamiento limpio. La copia del contenido publicado se cargó en memoria con 35 ms de latencia añadida por lectura. El correo y los pagos estaban desactivados. Estas medidas no representan el rendimiento de un despliegue con Atlas, red pública y CDN.

| Dispositivo | Rendimiento | Accesibilidad | Buenas prácticas | SEO | LCP | Bloqueo total | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Escritorio | 100 | 100 | 100 | 100 | 0,73 s | 49 ms | 0 |
| Móvil, primera prueba | 99 | 100 | 100 | 100 | 1,57 s | 77 ms | 0 |
| Móvil, segunda prueba | 95 | 100 | 100 | 100 | 1,53 s | 247 ms | 0 |
| Móvil, tercera prueba | 96 | 100 | 100 | 100 | 2,54 s | 149 ms | 0 |

La mediana de rendimiento en móvil fue 96. Se excluyeron las trazas sin inicio de navegación que Chrome no pudo puntuar.

- En la prueba de navegación se recorrieron dos veces los seis enlaces del menú de escritorio. La mediana del tiempo entre el clic y la aparición del nuevo título al 50 % de opacidad pasó de 260 a 68 ms. Esta medición precede a los últimos ajustes de precarga y a la carga diferida de la demostración.
- En la compilación final, la respuesta sin comprimir de componentes de servidor de Gramática bajó de 145.155 a 26.694 bytes. El servidor sigue comprobando la versión de la sesión, el usuario y el nivel de acceso en cada solicitud. Las revisiones inmutables se conservan en una caché acotada por almacén.
- La cabecera aparece durante el ejercicio. Se comprobó la salida con el teclado y el menú de 390 px. La opción de guardar abrió la página seleccionada. En la portada se comprobaron la apertura del temporizador y el uso de una ficha al llegar a la demostración.

## Límites de esta revisión

- La aplicación local leyó de MongoDB los 82 registros publicados y sus revisiones sin discrepancias. Se verificaron nueve artículos, 23 grupos de campos, diez preguntas de diagnóstico y ocho ejemplos. La publicación de prueba y la restauración se ensayaron en memoria. Se verificaron el destinatario del formulario de contacto en la instalación de desarrollo y su ausencia en el contenido público. No se ha restaurado una segunda instancia real de Atlas.
- El informe HTML contiene vistas estáticas. La prueba interactiva de los filtros se hizo en la aplicación local. Quedan pendientes la revisión visual completa de las demás páginas y la validación manual con lector de pantalla.
- Se confirmó la presencia local del SDK de Stripe. La lógica de suscripciones se probó con datos simulados. Quedan las pruebas externas de Stripe y su portal, la entrega real por Resend y la subida real de archivos a Cloudinary.
- El primer administrador está creado en la base de desarrollo. La prueba de inicio de sesión con contraseña utiliza datos ficticios. La redirección del panel se comprobó también con una sesión real activa.
- La publicación comercial está pendiente de revisión de textos, condiciones, privacidad, impuestos, gestión de medios privados, grabaciones y exámenes integrales.

## Comprobación manual recomendada antes de abrir al público

1. En una instalación limpia con MongoDB accesible, ejecuta `npm ci` y `npm run db:check`. Si la base está vacía, restaura la copia privada siguiendo [Operaciones](OPERACIONES.md). Arranca con `npm run dev` y confirma las revisiones. Reinicia y comprueba que las ediciones se mantienen.
2. Usa dos navegadores, uno en modo privado. Verifica que los temas y simulacros gratuitos de cada catálogo coincidan con la tabla de precios. Asigna Plus en **Students**, recarga la misma sesión y comprueba el acceso completo de A2 a C1. Repite con Juniors y confirma que cada plan mantiene bloqueado el material de pago del otro catálogo. Restaura **Automatic** y verifica de nuevo la restricción. Verifica el aislamiento de intentos privados.
3. Recorre el diagnóstico con teclado. Recarga durante un ejercicio, repite una pregunta, corta la conexión y comprueba la recuperación. Activa el reloj de un simulacro y comprueba que salir no detenga el tiempo.
4. Inspecciona las vistas en los anchos objetivo, con zoom de 200 %, movimiento reducido y lector de pantalla. Comprueba la posición del foco al abrir y cerrar un diálogo y la ausencia de desplazamiento lateral involuntario.
5. Repite el flujo editorial de [la guía](ADMIN.md). Comprueba la plantilla, la corrección de una respuesta, el nuevo enlace y el intento anterior.
6. En modo de pruebas de Stripe verifica autenticación adicional, abandono, caducidad, cobro, retraso de webhook, pago fallido, recuperación, facturas, cancelación, reactivación y recompra al terminar el acceso. Verifica los mensajes en un buzón de pruebas.

