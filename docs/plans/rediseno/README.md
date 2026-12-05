# Hito: rediseño

Lo que queda tras llevar el editor, la cola y el primer uso a los boards del diseño
(`docs/DESIGN.md`). La parte visual ya está entregada; lo pendiente son fallos de conducta y
mensajes que la revisión con la app abierta destapó.

| Plan                                                   | Entrega                                                                                     | Prerrequisitos                  | Estado    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------- | --------- |
| [pulido-cola-y-errores.md](pulido-cola-y-errores.md)   | La cola retoma al reabrir, el error de memoria de GPU se nombra y se reintenta por bloques, la vista previa dice por qué falló, las cifras usan JetBrains Mono empaquetada, y la ampliación se elige por tamaño (720p a 4K) y la interpolación por fotogramas, con tope de 4K y 60 fps | `main` con el rediseño fusionado | hecho     |
| [pasadas-en-disco-y-flujos.md](pasadas-en-disco-y-flujos.md) | Un modelo en la tarjeta a la vez: cada pasada se guarda en disco sin pérdida, el disco lleno tiene nombre y los flujos se ajustan a lo que cabe | `pulido-cola-y-errores.md` fusionado | en curso  |
