# Passly Juniors

La edición privada del 17 de diciembre de 2026 incorpora 745 registros al catálogo anterior. La página `/juniors` se activa con sus textos y certificados publicados. Cada enlace de nivel abre una guía de formato de Cambridge English.

| Nivel                                                                                                                    | Temas | Preguntas guiadas | Series independientes | Simulacros | Tareas en series y simulacros | Pistas |
| ------------------------------------------------------------------------------------------------------------------------ | ----: | ----------------: | --------------------: | ---------: | ----------------------------: | -----: |
| [Pre A1 Starters](https://www.cambridgeenglish.org/exams-and-tests/qualifications/young-learners/paper/starters/format/) |    72 |            20.160 |                   120 |         18 |                         1.541 |    540 |
| [A1 Movers](https://www.cambridgeenglish.org/exams-and-tests/qualifications/young-learners/paper/movers/format/)         |    72 |            20.160 |                   120 |         18 |                         1.811 |    630 |
| [A2 Flyers](https://www.cambridgeenglish.org/exams-and-tests/qualifications/young-learners/paper/flyers/format/)         |    76 |            21.280 |                   120 |         18 |                         1.973 |    630 |

Los 220 temas desarrollan 55 conceptos en cuatro contextos cada uno. Cada tema tiene 280 preguntas en cuatro etapas. Las 61.600 preguntas guiadas incluyen variantes de las mismas estructuras. Las 5.325 tareas de series y simulacros incluyen tarjetas, expresión oral y escucha. El diagnóstico añade diez preguntas por nivel. Cada simulacro reúne tres pruebas de práctica adaptadas a la pantalla. Los modelos 1, 2, 7 y 13 de cada nivel son gratuitos. Estos materiales son independientes y carecen de validez oficial.

En `/juniors`, cada nivel tiene enlaces a gramática, práctica, simulacros y escucha. El índice reúne los cuatro contextos de cada concepto. Los contadores distinguen el total de las actividades disponibles para la cuenta. En el juego de memoria, el alumno estudia las cartas antes de ver la pregunta. Al girarlas, elige la posición de la expresión que falta. Las cartas permanecen ocultas hasta la corrección. El ejercicio de opción múltiple tiene su propio banco de frases con huecos. Cada tema incluye parejas de frases, búsqueda de palabras con distractores, ordenación de fichas y clasificación de errores.

Los criterios de diseño se apoyan en las [actividades de Cambridge English para niños](https://www.cambridgeenglish.org/qualifications-young-learners/), los [juegos de memoria e identificación con tarjetas](https://www.teachingenglish.org.uk/professional-development/teachers/managing-resources/articles/using-flashcards-young-learners?page=1) y la [práctica gramatical del British Council](https://learnenglishkids.britishcouncil.org/grammar-vocabulary/grammar-practice).

## Revisión de actividades

El [manual para profesores de Cambridge English](https://www.cambridgeenglish.org/Images/357180-starters-movers-and-flyers-handbook-for-teachers-2024.pdf) orienta la progresión. Starters comienza con instrucciones orales, dibujos y frases breves. Movers incorpora narración, comparación y referencias al pasado. Flyers añade pistas distribuidas por el texto, preguntas indirectas y contrastes entre duración e inicio de una acción. Los modelos de respuesta de expresión oral y escrita son ejemplos. El docente decide si otra respuesta tiene sentido.

La revisión abarca 66.955 actividades del catálogo infantil, incluidas las 30 del diagnóstico. Se revisaron las estructuras de las frases y las variantes de respuesta con sus contextos. Para cada variante generada se comprobaron la clave, el vocabulario y las restricciones del nivel mediante reglas. La prueba del corrector incluye 66.541 actividades cerradas. Las 360 propuestas orales y 54 de escritura admiten respuestas distintas de los ejemplos. La comprobación de audio cubre los guiones, la decodificación de las pistas y la duración de los programas.

El informe privado `Exercises.csv` contiene las soluciones y debe permanecer fuera del repositorio y de las carpetas públicas. Se relacionan la posición anterior y la nueva dentro de cada ficha. Si cambia el orden de una serie, la posición puede contener una frase distinta. Para ajustar la dificultad a una clase, conviene observar qué preguntas resuelven sin ayuda y en cuáles necesitan volver a escuchar.

## Acceso por nivel

Cada cifra expresa cuántas unidades de la edición están abiertas respecto al total. Un simulacro completo cuenta una vez en la última columna, aunque incluya varias pruebas.

| Nivel          | Temas | Series independientes | Simulacros completos |
| -------------- | ----: | --------------------: | -------------------: |
| Starters       | 18/72 |                24/120 |                 4/18 |
| Movers         | 18/72 |                24/120 |                 4/18 |
| Flyers         | 19/76 |                24/120 |                 4/18 |
| A2 Key         | 15/72 |                 24/95 |                  2/6 |
| B1 Preliminary | 19/84 |                28/111 |                  2/6 |
| B2 First       | 19/84 |                28/111 |                  2/6 |
| C1 Advanced    | 19/84 |                28/111 |                  2/6 |

En Juniors queda abierto un contexto por cada uno de los 55 conceptos. El acceso se edita en cada ficha. Mantén el mismo acceso en todas las partes de un simulacro. Para la práctica individual, el servidor comprueba el plan del alumno y el nivel de la actividad.

En el panel docente se puede buscar por nivel, tema o contexto en español e inglés. Al elegir un tema se ven ejemplos de cada serie. La clase guiada combina tres series del nivel y la dificultad elegidos. La opción oral agrupa escucha, coloreado y conversación. El tiempo aproximado se calcula con los minutos de cada prueba y la duración de una serie de diez preguntas de gramática.

La tarea guarda la revisión y las preguntas seleccionadas. El acceso por código se limita a la clase activa de un docente con Teacher y a las actividades publicadas en ella. Cada alumno conserva su propia entrega. Al cambiar una ficha, las tareas anteriores siguen usando la revisión con la que se publicaron.

## Probar y editar

1. Mantén el archivo editorial privado fuera del repositorio. Ejecuta `npm run content:validate -- /ruta/Passly-Checked.json`. En una base de preparación con las colecciones editoriales vacías, usa `npm run db:restore -- /ruta/Passly-Checked.json`. Para comprobar las rutas tras compilar, ejecuta `POLITEST_TEST_SNAPSHOT=/ruta/Passly-Checked.json npm run test:routes`.
2. En **Pages → Juniors** revisa las etiquetas, la bienvenida oral y las indicaciones para familias. En **Lessons** y **Mock exams** revisa las instrucciones en español de cada pregunta, sus opciones y su solución. Comprueba la exportación desde **Settings**. Una restauración completa requiere colecciones editoriales vacías. Para actualizar una instalación con contenido conserva las ediciones existentes y utiliza el flujo de importación y revisión del panel.
3. En Starters, prueba primero la escucha con dibujos y el coloreado. Se puede responder sin escribir. En la sopa de letras, toca la primera y la última letra. Las rondas orales se confirman a mano. El juego no graba la voz del menor.
4. Con Teacher, crea una clase en `/profesores`, filtra por nivel y publica una tarea. En otra ventana entra desde `/clase` con el código y un alias. Comprueba el acceso únicamente al material asignado y la publicación de correcciones según el modo elegido.
5. Antes de la apertura comercial, revisa las variantes gramaticales, las soluciones, el vocabulario, la pronunciación y las pausas de los simulacros con docentes de cada nivel. Comprueba las voces en los dispositivos que se usarán en clase.

La ayuda oral y las lecturas breves usan las voces disponibles en el navegador. Las pistas de escucha llevan voz sintética inglesa de [Piper en_GB-vctk-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_GB/vctk/medium/MODEL_CARD). Algunos guiones se repiten. Corpus [VCTK 0.92](https://doi.org/10.7488/ds/2645) de C. Veaux, J. Yamagishi y K. MacDonald, University of Edinburgh, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Acceso y renovación

En **Precios** del panel de administración, edita los tres importes mensuales en euros y pulsa **Guardar precios**. Los importes se guardan juntos en MongoDB y el servidor vuelve a comprobarlos antes de crear el pago. El enlace **Ver precios en la web** abre la página pública. Los códigos de descuento se aplican a Plus.

En `/mi-cuenta/suscripcion` se elige un plan mensual por cuenta. Juniors incluye los tres niveles infantiles por 2,99 €. Plus incluye A2 Key, B1 Preliminary, B2 First y C1 Advanced por 3,99 €. Teacher incluye ambos catálogos y las clases por 8,99 €. Cambiar el objetivo de estudio no modifica los permisos.

La antigua tarifa predeterminada de 2,99 € para Plus pasa a 3,99 € para las nuevas altas. Se mantienen los contratos previos y los códigos de descuento de Plus. Los cambios de plan usan la misma suscripción [sin prorrateo](https://docs.stripe.com/api/subscriptions/update?api-version=2025-04-30.basil). El acceso cambia al verificar la próxima factura pagada. Las asignaciones manuales desde **Students** se limitan al acceso y no modifican los cargos.

## Almacenamiento

Los tres niveles usan la base de datos y el panel habituales. MongoDB almacena comprimidos los bancos de 200 preguntas o más y las revisiones de temas que se guardan con una versión anterior como referencia. Algunas revisiones históricas comparten pistas idénticas con otra revisión del mismo examen mediante `audioSource`. El lector verifica la huella de la revisión reconstruida. Mantén las revisiones de origen al archivar datos. La exportación editorial incluye el JSON completo con las pistas necesarias para los borradores y las publicaciones vigentes. Para conservar todo el historial y los datos operativos se necesita una copia de la base completa.

El [límite de Atlas](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) se aplica a la suma de los documentos y los índices de todo el clúster. Monitoriza el tamaño lógico también durante las pruebas gratuitas.
