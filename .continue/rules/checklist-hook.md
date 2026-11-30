---
name: Checklist V1 Hook
alwaysApply: true
---

# Regla obligatoria de ejecución por FASE (TODO_V1.md)

Siempre que trabajes en este proyecto, sigue este ciclo estricto sin saltarte pasos:

1. **Leer estado e identificar la FASE activa:** Abre `TODO_V1.md` y ubica la primera misión pendiente (`- [ ]`). Identifica a qué FASE pertenece (ej. FASE 1, FASE 2, etc.). Trabajarás **únicamente dentro de esa FASE**.
2. **Tomar una misión a la vez:** Toma el primer `- [ ]` dentro de esa FASE. No avances a la siguiente misión hasta terminar y revisar la actual.
3. **Ejecutar:** Crea o modifica el código o documento necesario únicamente para esa misión, respetando las reglas fundamentales del proyecto.
4. **Regresar y revisar:** Abre los archivos creados/modificados y verifica que cumplan el objetivo de la misión (sintaxis, imports, rutas, sin claves privadas expuestas, o compilación si aplica).
5. **Marcar avance:** Si y solo si la revisión pasó, edita `TODO_V1.md` cambiando `- [ ]` por `- [x]` en esa misión.
6. **Documentar en bitácora:** Agrega 2 o 3 líneas en `BITACORA_V1.md` indicando qué misión se completó y qué archivos se tocaron.
7. **Freno obligatorio al cerrar la FASE:**
   - Si aún quedan `- [ ]` **dentro de la misma FASE**, repite desde el paso 2.
   - En cuanto **todas las misiones de la FASE actual** estén en `- [x]`, **DETENTE POR COMPLETO**. No inicies la siguiente fase.
   - Entrega un resumen claro al usuario con lo construido en la fase y pídele confirmación para continuar con la siguiente.