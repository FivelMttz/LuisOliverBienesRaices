Lista de Misiones: Implementación Backend Supabase — Luis Oliver Bienes Raíces (v2)
Este documento detalla paso a paso la hoja de ruta técnica completa para transformar el repositorio en una aplicación inmobiliaria de producción conectada a Supabase, respetando las reglas de negocio y la arquitectura del sistema.

🛡️ Reglas Fundamentales y Principios de Desarrollo
[x] Misión 1: Confirmar y aplicar las reglas fundamentales (no modificar diseño visual, no eliminar código funcional sin autorización, no exponer credenciales ni claves privadas en el frontend).
[x] Misión 2: Establecer la regla de desarrollo incremental y reporte por misión (explicar brevemente qué se construyó/modificó al terminar cada misión, avanzando fluidamente por fases).
[x] Misión 3: Garantizar que no se utilice service_role, credenciales administrativas ni permisos simulados únicamente en componentes React.
🔍 FASE 1: Auditoría Técnica del Repositorio
[x] Misión 4: Auditar los archivos de configuración base (package.json, vite.config.ts, tsconfig.json, .env.example, GitHub Actions).
[x] Misión 5: Auditar la estructura de código fuente (src/App.tsx, src/main.tsx, src/services, src/data, src/types, src/components, src/pages, src/components/admin).
[x] Misión 6: Analizar cómo se cargan actualmente las propiedades, cómo funciona el almacenamiento local y el uso de seedData.ts y platformStore.tsx.
[x] Misión 7: Identificar el flujo actual de autenticación, asignación de roles, recepción de leads y almacenamiento de imágenes.
[x] Misión 8: Detectar información sensible o privada expuesta en el código del frontend y funcionalidades simuladas.
[x] Misión 9: Crear el documento docs/architecture-audit.md detallando arquitectura actual, arquitectura objetivo, riesgos, dependencias y plan de migración.
🗄️ FASE 2: Diseño de la Base de Datos PostgreSQL
[x] Misión 10: Diseñar la tabla profiles (id UUID vinculado a auth.users, full_name, email, role ['direccion', 'asesor'], active, timestamps).
[x] Misión 11: Diseñar la tabla pública properties (id, title, slug, description, operation, property_type, price, currency, bedrooms, bathrooms, parking_spaces, construction_area, land_area, city, state, neighborhood, public_address, latitude, longitude, status, featured, agent_id, timestamps).
[x] Misión 12: Diseñar la tabla privada y protegida property_private (property_id, exact_address, owner_name, owner_phone, owner_email, commission_percentage, exclusivity, private_notes).
[x] Misión 13: Diseñar la tabla property_images (id, property_id, storage_path, alt_text, position, is_cover, created_at).
[x] Misión 14: Diseñar la tabla leads (id, property_id, agent_id, name, email, phone, message, source, status ['new', 'contacted', 'appointment', 'qualified', 'closed', 'discarded'], timestamps).
[x] Misión 15: Diseñar la tabla appointments (id, property_id, lead_id, agent_id, scheduled_at, status, notes, created_at).
[x] Misión 16: Diseñar la tabla property_status_history (id, property_id, previous_status, new_status, changed_by, created_at).
[x] Misión 17: Diseñar la tabla settings (id, key, value, updated_at).
[x] Misión 18: Diseñar la tabla analytics_events (id, property_id, event_type, source, created_at).
[x] Misión 19: Generar el documento docs/database-design.md que incluya Diagrama ER, claves primarias, foráneas, índices, restricciones y justificación de cada tabla.
📜 FASE 3: Migraciones SQL Versionadas (supabase/migrations/)
[x] Misión 20: Crear la migración create_profiles con tipos UUID y referencias a auth.users.
[x] Misión 21: Crear la migración create_properties con restricciones CHECK para operaciones, tipos de inmueble y estados.
[x] Misión 22: Crear la migración create_property_private con relación 1:1 protegida hacia properties.
[x] Misión 23: Crear la migración create_property_images configurando índices por propiedad y orden por posición.
[x] Misión 24: Crear la migración create_leads con restricciones de estados y relaciones a propiedades/asesores.
[x] Misión 25: Crear la migración create_appointments para agendamiento de visitas.
[x] Misión 26: Crear la migración create_property_status_history para auditoría de cambios.
[x] Misión 27: Crear las migraciones para settings y analytics_events.
[x] Misión 28: Definir e implementar índices de base de datos para optimizar búsquedas (por ciudad, precio, estado, tipo, operación y asesor).
⚡ FASE 4: Configuración e Integración de Supabase
[x] Misión 29: Instalar la dependencia oficial @supabase/supabase-js.
[x] Misión 30: Crear el cliente centralizado en src/services/supabaseClient.ts validando la existencia obligatoria de variables de entorno.
[x] Misión 31: Crear el archivo .env.example con las plantillas para VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.
🔷 FASE 5: Tipos de TypeScript (src/types/database.types.ts)
[x] Misión 32: Generar los tipos automáticos del esquema usando Supabase CLI en src/types/database.types.ts.
[x] Misión 33: Actualizar el cliente de Supabase para utilizar SupabaseClient<Database> evitando el uso de any.
[x] Misión 34: Adaptar interfaces de dominio existentes para mantener compatibilidad con componentes React.
🛠️ FASE 6: Capa de Servicios Organizada (src/services/)
[x] Misión 35: Crear propertyService.ts (consultas filtradas, búsqueda de texto, paginación, CRUD de inmuebles).
[x] Misión 36: Crear propertyImageService.ts (gestión de URLs y metadatos de imágenes).
[x] Misión 37: Crear leadService.ts (registro de prospectos, actualización de estados, asignación de asesores).
[x] Misión 38: Crear appointmentService.ts (programación y consulta de citas).
[x] Misión 39: Crear profileService.ts (gestión de usuarios internos y roles).
[x] Misión 40: Crear analyticsService.ts (registro y agregación de eventos).
[x] Misión 41: Crear settingsService.ts (configuración del negocio).
🏢 FASE 7: Migración del Catálogo Inmobiliario
[x] Misión 42: Conectar las vistas del catálogo público a PostgreSQL para consumir propiedades con estado published.
[x] Misión 43: Implementar filtros en tiempo real (operación, tipo, ciudad, precio, recámaras, baños, superficie y búsqueda textual).
[x] Misión 44: Implementar manejo de estados de carga, paginación, estado vacío y tratamiento de errores.
[x] Misión 45: Mantener la sincronización del mapa interactivo, tarjetas y vistas de detalle sin alterar la interfaz.
[x] Misión 46: Desacoplar seedData.ts progresivamente asegurando que solo funcione como fallback explícito de desarrollo.
⚙️ FASE 8: Migración del Panel Administrativo
[x] Misión 47: Implementar operaciones CRUD reales de propiedades (crear, editar, cambiar estado a borrador/publicado/vendido/rentado/archivado).
[x] Misión 48: Migrar el módulo de Leads (consulta de solicitudes, cambio de estados, asignación de asesores y seguimiento).
[x] Misión 49: Migrar el módulo de Usuarios (gestión de perfiles, activación/desactivación y asignación de roles).
[x] Misión 50: Migrar el módulo de Configuración (actualización de parámetros del negocio en Supabase).
🔐 FASE 9: Autenticación con Supabase Auth
[x] Misión 51: Implementar flujos con signInWithPassword, signOut, getUser y listener onAuthStateChange.
[x] Misión 52: Crear el contexto de autenticación en React para manejo de sesiones, login, logout y protección de rutas.
[x] Misión 53: Eliminar credenciales y contraseñas de demostración de seedData.ts y localStorage.
[x] Misión 54: Documentar e implementar el procedimiento seguro para la creación de la primera cuenta del rol Dirección.
🔒 FASE 10: Seguridad RLS (Row Level Security)
[x] Misión 55: Implementar políticas RLS para Visitantes (lectura de propiedades publicadas e imágenes públicas; envío de leads).
[x] Misión 56: Implementar políticas RLS para Asesores (lectura/edición de propiedades y leads asignados; gestión de citas propias).
[x] Misión 57: Implementar políticas RLS para Dirección (control total administrativo, comisiones, datos de propietarios y configuración).
[x] Misión 58: Proteger strictly la tabla property_private impidiendo cualquier acceso no autorizado.
[x] Misión 59: Crear funciones SECURITY DEFINER con search_path controlado cuando sea necesario.
🖼️ FASE 11: Supabase Storage para Imágenes
[x] Misión 60: Crear el bucket property-images y definir políticas RLS de lectura y carga.
[x] Misión 61: Implementar la subida de imágenes desde el panel administrativo con validación de tipos MIME y peso máximo.
[x] Misión 62: Implementar el ordenamiento de imágenes en galería y selección de la imagen de portada.
📩 FASE 12: Sistema de Leads y Notificaciones
[x] Misión 63: Conectar el formulario público de contacto para registrar solicitudes directamente en la tabla leads.
[x] Misión 64: Configurar Supabase Edge Functions para envío de correos de notificación mediante Resend o Brevo.
[x] Misión 65: Implementar medidas de seguridad anti-spam en la recepción de solicitudes.
📊 FASE 13: Analítica de Navegación
[x] Misión 66: Implementar la captura de eventos (site_visit, property_view, favorite, whatsapp_click, call_click, lead_submitted).
[x] Misión 67: Crear las vistas y consultas agregadas para el Tablero de Indicadores del panel administrativo.
🔄 FASE 14: Migración de Datos de Inventario
[x] Misión 68: Crear y ejecutar script de migración para poblar PostgreSQL con el inventario inicial validado.
[x] Misión 69: Verificar la correcta asociación de galerías, ubicaciones, precios y estados.
🧪 FASE 15: Pruebas y Control de Calidad
[x] Misión 70: Ejecutar pruebas funcionales de lectura pública, filtros, autenticación y CRUD administrativo.
[x] Misión 71: Verificar el cumplimiento de políticas RLS impidiendo accesos indebidos a datos privados.
[x] Misión 72: Ejecutar npm run lint y npm run build confirmando que no existen errores de compilación ni de TypeScript.
📖 FASE 16: Documentación del Sistema (docs/supabase-setup.md)
[x] Misión 73: Generar docs/supabase-setup.md detallando la instalación de Supabase CLI, vinculación, ejecución de migraciones, generación de tipos, Auth, Storage, Edge Functions y respaldos.

👥 FASE 17: Corrección del Alta de Usuarios (Auth real + profiles)
Origen: el formulario «Equipo → Crear cuenta» sólo guardaba un usuario simulado en localStorage (id `usr-*`, contraseña con hash local). No creaba usuario en `auth.users` ni fila en `public.profiles`, por lo que el nuevo integrante no podía iniciar sesión y no aparecía en la base de datos.
Regla: la creación/actualización de cuentas de Auth se ejecuta SIEMPRE server-side (Edge Function con el secreto `SUPABASE_SERVICE_ROLE_KEY`); el frontend sólo usa la clave pública y el JWT del usuario de Dirección.
[x] Misión 74: Crear la Edge Function `create-staff-user` que valide el JWT del llamador, exija rol `direccion` activo y cree el usuario en `auth.users` + su perfil en `public.profiles`.
[x] Misión 75: Crear el servicio cliente `staffAdminService.ts` que invoque las Edge Functions con la clave pública (sin service_role) y mapee errores legibles.
[x] Misión 76: Conectar `createStaffMember` del `platformStore` (y `AdminTeam`) al servicio remoto, de modo que el alta cree la cuenta real y refresque el equipo desde `profiles`.
[x] Misión 77: Conectar `toggleStaffActive` y `updateStaffRole` del `platformStore` a la Edge Function `update-staff-profile`, y hacer que la lista del equipo se lea de `public.profiles`.
[x] Misión 78: Conectar `resetStaffPassword` a la Edge Function `reset-staff-password` para que el botón «Clave» cambie la contraseña real en Supabase Auth.
[x] Misión 79: Revisar `AdminTeam`/`Equipo` para usar las mutaciones asíncronas (await, estados de carga y mensajes de error legibles) y documentar el despliegue de las Edge Functions.
