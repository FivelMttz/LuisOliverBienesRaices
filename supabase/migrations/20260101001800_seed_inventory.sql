-- =============================================================================
-- FASE 14 — Misión 68: Seed idempotente del inventario inicial validado
-- =============================================================================
-- Puebla PostgreSQL con el inventario semilla (SEED_PROPERTIES: 15 inmuebles),
-- sus datos privados (property_private), sus imágenes (property_images) y la
-- configuración pública (settings). Fuente de verdad: src/data/seedData.ts.
--
-- Garantías:
-- - IDEMPOTENTE: UUIDs deterministas + ON CONFLICT DO NOTHING. Re-ejecutar no
--   duplica ni sobrescribe datos editados.
-- - No depende de auth.users: agent_id = NULL (staff de seed sin cuenta Auth
--   real; reasignables luego desde el panel de Dirección).
-- - Respeta restricciones: slug en minúsculas, city/state NOT NULL, teléfonos
--   válidos, coordenadas en rango.
-- - Imágenes: storage_path conserva la URL absoluta del seed (mappers.ts las
--   respeta; no requieren bucket para URLs http).
-- =============================================================================

-- 1) Propiedades (inventario público)
insert into public.properties
  (id, title, slug, description, operation, property_type, price, currency,
   bedrooms, bathrooms, parking_spaces, construction_area, land_area,
   city, state, neighborhood, public_address, latitude, longitude,
   status, featured, agent_id, created_at, updated_at)
values
  ('fa239b57-361b-5699-bb4a-c152d7ee180f', 'Lomas 4ta Sección', 'lobr-2026-0001',
   'Residencia contemporánea de dos niveles con acabados en cantera y madera natural, jardín posterior con terraza techada y cocina integral con cubierta de cuarzo.',
   'venta', 'casa', 6950000.00, 'MXN', 3, 3.5, 2, 310.00, 280.00,
   'San Luis Potosí', 'San Luis Potosí', 'Lomas 4ta Sección', 'Lomas 4ta Sección', 22.142200, -101.028500,
   'published', true, null, '2026-11-01T10:00:00Z', '2026-11-24T12:00:00Z'),
  ('2e568a56-a06f-5f03-b266-bb3768728f0c', 'Villa Magna', 'lobr-2026-0002',
   'Departamento luminoso en torre residencial al poniente de San Luis Potosí, con balcón panorámico, elevador privado y acceso controlado las 24 horas.',
   'venta', 'departamento', 3250000.00, 'MXN', 2, 2.0, 2, 120.00, null,
   'San Luis Potosí', 'San Luis Potosí', 'Villa Magna', 'Villa Magna', 22.164500, -101.045200,
   'published', true, null, '2026-11-02T10:00:00Z', '2026-11-23T12:00:00Z'),
  ('934de99e-592d-56c0-abe4-1e65bf0e03f4', 'Alto Lago', 'lobr-2026-0003',
   'Lote residencial plano dentro de privada con casa club, áreas verdes y vigilancia permanente en Alto Lago, listo para proyecto arquitectónico a medida.',
   'venta', 'terreno', 1800000.00, 'MXN', null, null, null, null, 420.00,
   'San Luis Potosí', 'San Luis Potosí', 'Alto Lago', 'Alto Lago', 22.129200, -101.041800,
   'published', true, null, '2026-11-03T10:00:00Z', '2026-11-22T12:00:00Z'),
  ('0fbd4e33-7e65-5fb9-af2a-2c9770c09bc3', 'Club de Golf La Loma', 'lobr-2026-0004',
   'Residencia de autor frente a área verde en Club de Golf La Loma. Doble altura en estancia, paneles solares, estudio en planta baja y terraza con asador.',
   'venta', 'casa', 14500000.00, 'MXN', 4, 4.5, 4, 480.00, 520.00,
   'San Luis Potosí', 'San Luis Potosí', 'Club de Golf', 'Club de Golf', 22.134200, -101.037800,
   'published', true, null, '2026-11-04T10:00:00Z', '2026-11-21T12:00:00Z'),
  ('35c76a39-d059-53a9-b8bb-988684f0bb1b', 'Lomas del Tec', 'lobr-2026-0005',
   'Piso corporativo acondicionado en torre ejecutiva de Lomas del Tec, con recepción, cuatro privados, sala de juntas equipada y control de acceso.',
   'venta', 'oficina', 5200000.00, 'MXN', null, null, 4, 180.00, null,
   'San Luis Potosí', 'San Luis Potosí', 'Lomas del Tec', 'Lomas del Tec', 22.137500, -101.021400,
   'published', true, null, '2026-11-05T10:00:00Z', '2026-11-20T12:00:00Z'),
  ('496aefb5-aa2a-521c-b436-5663d1e29444', 'Zona Industrial', 'lobr-2026-0006',
   'Nave industrial con altura libre de 8.5 m sobre eje estratégico de la Zona Industrial, piso de alta resistencia, andén de carga y patio de maniobras.',
   'venta', 'bodega', 8750000.00, 'MXN', null, null, 6, 1200.00, 1450.00,
   'San Luis Potosí', 'San Luis Potosí', 'Zona Industrial', 'Zona Industrial', 22.104500, -100.918200,
   'published', true, null, '2026-11-06T10:00:00Z', '2026-11-19T12:00:00Z'),
  ('7f5812ec-8ada-5bf8-85e3-7ec7169ad006', 'Villa de Reyes', 'lobr-2026-0007',
   'Terreno de inversión en zona de crecimiento habitacional y corredor industrial de Villa de Reyes, topografía regular y factibilidad inmediata.',
   'venta', 'terreno', 1250000.00, 'MXN', null, null, null, null, 300.00,
   'Villa de Reyes', 'San Luis Potosí', 'Villa de Reyes', 'Villa de Reyes', 21.812400, -100.931200,
   'published', true, null, '2026-11-07T10:00:00Z', '2026-11-18T12:00:00Z'),
  ('66178072-cecc-5b3d-88ae-40c45e821358', 'Himalaya', 'lobr-2026-0008',
   'Departamento amplio de 3 recámaras en Avenida Himalaya, con terraza privada arbolada, cocina equipada y bodega en sótano cerca del Parque Tangamanga I.',
   'venta', 'departamento', 4150000.00, 'MXN', 3, 2.0, 2, 145.00, null,
   'San Luis Potosí', 'San Luis Potosí', 'Himalaya', 'Himalaya', 22.138800, -101.015500,
   'published', true, null, '2026-11-08T10:00:00Z', '2026-11-17T12:00:00Z'),
  ('423b09e4-610e-5b70-8a85-1816d2253fd9', 'Plaza Lomas', 'lobr-2026-0009',
   'Local comercial a pie de calle en corredor de alto flujo en Plaza Lomas, escaparate de cristal templado y cajones directos para clientes.',
   'venta', 'local', 3980000.00, 'MXN', null, null, 3, 120.00, null,
   'San Luis Potosí', 'San Luis Potosí', 'Plaza Lomas', 'Plaza Lomas', 22.143600, -101.019500,
   'published', true, null, '2026-11-09T10:00:00Z', '2026-11-16T12:00:00Z'),
  ('a8023c36-42c6-558d-b0bf-a307ab3b6cbc', 'Pedregal', 'lobr-2026-0010',
   'Residencia en preventa de cantera blanca con patio interior arbolado, recámara principal en planta baja y acabados personalizables.',
   'preventa', 'casa', 9400000.00, 'MXN', 4, 4.0, 3, 380.00, 320.00,
   'San Luis Potosí', 'San Luis Potosí', 'Pedregal', 'Pedregal', 22.126800, -101.031500,
   'published', false, null, '2026-11-10T10:00:00Z', '2026-11-15T12:00:00Z'),
  ('72cb9c14-9881-5c9d-a6a5-b2646ac4a5fc', 'La Loma Residencial', 'lobr-2026-0011',
   'Casa contemporánea con terraza panorámica orientada al poniente, ventanales termoacústicos de piso a techo y jardín con fogatero.',
   'venta', 'casa', 11800000.00, 'MXN', 4, 4.5, 3, 450.00, 400.00,
   'San Luis Potosí', 'San Luis Potosí', 'La Loma Residencial', 'La Loma Residencial', 22.131800, -101.033200,
   'published', false, null, '2026-11-11T10:00:00Z', '2026-11-14T12:00:00Z'),
  ('610eb7ae-ff44-5710-a8da-00b44770133f', 'Departamento Ejecutivo Lomas', 'lobr-2026-0012',
   'Departamento en renta amueblado y equipado en Lomas 4ta Sección, ideal para ejecutivos, incluye mantenimiento y vigilancia 24/7.',
   'renta', 'departamento', 24500.00, 'MXN', 2, 2.0, 2, 115.00, null,
   'San Luis Potosí', 'San Luis Potosí', 'Lomas 4ta Sección', 'Lomas 4ta Sección', 22.144500, -101.024200,
   'published', false, null, '2026-11-12T10:00:00Z', '2026-11-13T12:00:00Z'),
  ('302d7579-c9c4-52ba-ba0e-72084304cf65', 'Oficina Corporativa Carranza', 'lobr-2026-0013',
   'Oficina en renta lista para operar con área abierta colaborativa, dos privados de dirección y cocineta.',
   'renta', 'oficina', 38000.00, 'MXN', null, null, 3, 165.00, null,
   'San Luis Potosí', 'San Luis Potosí', 'Lomas del Tec', 'Lomas del Tec', 22.141200, -101.012400,
   'reserved', false, null, '2026-11-12T12:00:00Z', '2026-11-12T14:00:00Z'),
  ('c84af76d-1ba7-5579-9967-13f4677ff7e4', 'Residencia Parque Tangamanga', 'lobr-2026-0014',
   'Casa recién remodelada a pasos del Parque Tangamanga I, cocina equipada, jardín y estudio independiente.',
   'venta', 'casa', 7850000.00, 'MXN', 3, 3.0, 2, 295.00, 260.00,
   'San Luis Potosí', 'San Luis Potosí', 'Himalaya', 'Himalaya', 22.135500, -101.008500,
   'sold', false, null, '2026-10-20T10:00:00Z', '2026-10-22T12:00:00Z'),
  ('00b47d62-68b1-524b-ae25-9808165fd4e1', 'Bodega Logística Eje 128', 'lobr-2026-0015',
   'Bodega industrial en renta con rampa niveladora, oficinas climatizadas y vigilancia perimetral 24/7.',
   'renta', 'bodega', 68000.00, 'MXN', null, null, 4, 800.00, 950.00,
   'San Luis Potosí', 'San Luis Potosí', 'Zona Industrial', 'Zona Industrial', 22.098500, -100.912500,
   'published', false, null, '2026-11-14T10:00:00Z', '2026-11-15T09:00:00Z')
on conflict (id) do nothing;

-- 2) Datos privados (property_private) — 1:1 con properties
insert into public.property_private
  (property_id, exact_address, owner_name, owner_phone, owner_email,
   commission_percentage, exclusivity, private_notes)
values
  ('fa239b57-361b-5699-bb4a-c152d7ee180f', 'Calle Montes Everest 418 (privado)', 'Propietario Lomas 4ta', '444 812 0011', null, 4.5, true, null),
  ('2e568a56-a06f-5f03-b266-bb3768728f0c', 'Av. Villa Magna 204 Torre B Piso 4 (privado)', 'Familia Mendoza', '444 823 4401', null, 4.0, true, null),
  ('934de99e-592d-56c0-abe4-1e65bf0e03f4', 'Cerrada del Lago Lote 18 Mz 4 (privado)', 'Inversiones Potosí', '444 890 1122', null, 5.0, false, null),
  ('0fbd4e33-7e65-5fb9-af2a-2c9770c09bc3', 'Paseo de los Golfistas 89 (privado)', 'Arq. Hernández', '444 800 5544', null, 4.0, true, null),
  ('35c76a39-d059-53a9-b8bb-988684f0bb1b', 'Av. Eugenio Garza Sada 312 Piso 6 (privado)', 'Grupo Corporativo SLP', '444 811 2233', null, 4.5, true, null),
  ('496aefb5-aa2a-521c-b436-5663d1e29444', 'Eje 124 No. 450 Nave B (privado)', 'Logística Centro Norte', '444 834 9900', null, 3.5, false, null),
  ('7f5812ec-8ada-5bf8-85e3-7ec7169ad006', 'Parcela 42 Camino Real (privado)', 'Desarrollos del Sur', '444 855 1200', null, 5.0, false, null),
  ('66178072-cecc-5b3d-88ae-40c45e821358', 'Av. Himalaya 610 Depto 302 (privado)', 'Ing. Morales', '444 817 3020', null, 4.0, true, null),
  ('423b09e4-610e-5b70-8a85-1816d2253fd9', 'Av. Cordillera de los Alpes 105 Local 4 (privado)', 'Comercial Lomas SA', '444 825 6677', null, 4.5, true, null),
  ('a8023c36-42c6-558d-b0bf-a307ab3b6cbc', 'Privada del Pedregal 24 (privado)', 'Constructora Piedra Blanca', '444 841 7788', null, 4.0, true, null),
  ('72cb9c14-9881-5c9d-a6a5-b2646ac4a5fc', 'Cumbres de la Loma 77 (privado)', 'Familia Garza', '444 899 3311', null, 4.0, true, null),
  ('610eb7ae-ff44-5710-a8da-00b44770133f', 'Sierra Leona 310 Depto 2B (privado)', 'Sra. Castillo', '444 812 8899', null, 8.3, true, null),
  ('302d7579-c9c4-52ba-ba0e-72084304cf65', 'Av. Venustiano Carranza 2140 Piso 3 (privado)', 'Inmobiliaria Carranza', '444 814 5050', null, 8.3, false, null),
  ('c84af76d-1ba7-5579-9967-13f4677ff7e4', 'Cordillera Occidental 190 (privado)', 'Fam. Navarro', '444 820 4433', null, 4.0, true, null),
  ('00b47d62-68b1-524b-ae25-9808165fd4e1', 'Eje 128 No. 112 (privado)', 'Parques Industriales Potosí', '444 831 2000', null, 8.3, false, null)
on conflict (property_id) do nothing;

-- 3) Imágenes (property_images) — portada única por inmueble
insert into public.property_images
  (id, property_id, storage_path, alt_text, position, is_cover)
values
  ('debb8cb1-878d-57f5-83e6-fb69be07e6e4', 'fa239b57-361b-5699-bb4a-c152d7ee180f', 'https://lh3.googleusercontent.com/aida/ALJJyrBsgIm1G8VH5m92qQo4rsI4zXFg9ms83fnjv5oRT5D12IkqpLSUbya_0jxZd49jixe1fHNb8-Crdxh0eqtktVkOvLgjf4IdaWWCE7W78C9l9JARbwDnl0ySWKI6UEdjw8fnqApRhOLYWXYNUN0fpWH77iNVH1ESlUBbrtXyvQlyJysdSCjyxq9KEsZXhszXL9VG551Ro6d2mP8hhYLWa9blR_qUgWkgeVGRRHnieaea7whXlJZud4_eOc8?i=1', 'Lomas 4ta Sección — portada', 0, true),
  ('40ec35e4-3bba-5206-9a49-1f559db4d9a9', 'fa239b57-361b-5699-bb4a-c152d7ee180f', 'https://lh3.googleusercontent.com/aida/ALJJyrAkWjKoKdUCGM7kTXUCirwiy8lhe5560RffnNJYa2SqALbxtu-AGGxcyVOxmrASHyERw1AhXs50ZV84YXngC6YIqR8GGyOtpYTlXNnd5YuBgnwCV004eEulbyavM7kPzPdxyTTH0-IWHEMmW1KXhS-iAFtYAQfwCu6V-5GQ2BYIVVD8ggRoaAxP96UAyQwVLXY_J7s9T-Qfds-2mUQP40ZzFaNUlbvG5hPcvVDOecwOwNbwkyPBPh8HM3cH?i=2', 'Lomas 4ta Sección — interior', 1, false),
  ('9ec4d02d-5657-56b0-8afa-b5cf4381cf78', 'fa239b57-361b-5699-bb4a-c152d7ee180f', 'https://lh3.googleusercontent.com/aida/ALJJyrAXVWebrqQjmrLMntfhYWQzZFYOgHLEpZd68_7lvbnwAN0Wq36gbX25vzDcs00YmB92k9GjJb7kPKZcv_Ru6b7khAUhCTHOKKdznSXHIGhnLoqnmlnFTH3SfwKMFgOU8b_rolI20vv4c6S9vrr1uUMV2onwIH3-OuUOeBZIPtDtxzFBhuCNuX4M5Pxfxob8juHL-O5VXNAr1BdgpufBTsgospQ4flaR0FWKZIA_V6-eam3xN1TLXA?i=3', 'Lomas 4ta Sección — exterior', 2, false),
  ('2ae6c156-d07f-5719-a4c0-f48cbefe12f4', '2e568a56-a06f-5f03-b266-bb3768728f0c', 'https://lh3.googleusercontent.com/aida/ALJJyrB3Uk_Ez14Zt4YBob5AIP2gTaZNecKHoCsiPyqmmy1_e0AkNj8FWjwc6a8fLX0Zl4zmRVUWU2EuISOO-vKzhmshAThLVtz45W9iT1ZYOEAPUQdmUh1ku8pQjyCZ87Dtl52tf4z3dg1Wa6KuDqs2CK-8meoV90fRJIHL_QxpwiTukERXlfVKQRaWDg6oGtVGLMwApSsWD1NzvunzKoQZa3uc0ZQ7TCeg1K_Y_mcVel0uWILMzUVh-YLueGr0GEwBvqc?i=4', 'Villa Magna — portada', 0, true),
  ('6449e26c-50e3-53f2-9b21-eafb5a67c732', '2e568a56-a06f-5f03-b266-bb3768728f0c', 'https://lh3.googleusercontent.com/aida/ALJJyrBHBmSp4atFKj_afOHRumPo-NKoxq9m020iWGfluE0Wf4RHYk9dpK83Tm-z8t7_OnaidfYa0qgJNT0n8hVz1FAvpvsgA9PpO5MjN9mau0c75O4c9U_xDGxNrzdCaX0MArDYWA61ieEbzLNPobYTF48eBhvilzaNGruADnV6qMkupJPDI_ertRbo8vF0fByM1-1A-K7mHY-uUSdJ2IZf1df3BvpG_CzVEi-jrenEU2oGOW-yZ0BecsAyM6NipWCD?i=5', 'Villa Magna — interior', 1, false),
  ('4cff9e07-7bb0-5188-ac73-6cef97300fa0', '934de99e-592d-56c0-abe4-1e65bf0e03f4', 'https://lh3.googleusercontent.com/aida/ALJJyrAYveUZiCg9pGo7zR7BgFKOnfAlYPmp1VlIyM5NjeM09hL5Vn03DbzXWF8KHt7npiNBd3JrthqWgWnAn9sD5W9kg8nENYJgydpjI7cUFoT2Flfx1bTOWNbyNnDtI0LrBuucDh1RKI8VssBdYRb5Xen_kK2zKVFlh4cZdh98ZlEf3oK86g-Mz5dPJ3ebFxyQDS9IMZTW4oVSOOB3aCmi9f5Mrhvf0mSaqZROup8kWmDBj-OdQCqaCc3j9_TBFeZo-SoV?i=6', 'Alto Lago — portada', 0, true),
  ('6112c2fe-0756-595e-940c-1c2343d117bf', '0fbd4e33-7e65-5fb9-af2a-2c9770c09bc3', 'https://lh3.googleusercontent.com/aida/ALJJyrCN3l-OHgYW4EsqM6DQRIV3BboTSELC0bz6Q66W8JEH14qXA5Yq8Woi0vazeI5w95Cq3wCP_zNAprFfsZHro1onpXKM_3NW4L3iv_u0vLS6ZicNsdPNgsZWsHbZ_qOarDTZCHfRqf8fOuBMoNIhF54R3hCCaDD6rpdFYZ0wPJu7pK1qBxjLXTmyQqdTPoLMSxVWfUf7WRYbAtpNAKJFmFsxe3QZI6zOnZRRao2ukswfyT0hINzi-P3ResgTI6Y?i=7', 'Club de Golf La Loma — portada', 0, true),
  ('3b509fc1-38ae-5e99-8f4b-6880f6a5bb15', '0fbd4e33-7e65-5fb9-af2a-2c9770c09bc3', 'https://lh3.googleusercontent.com/aida/ALJJyrAXVWebrqQjmrLMntfhYWQzZFYOgHLEpZd68_7lvbnwAN0Wq36gbX25vzDcs00YmB92k9GjJb7kPKZcv_Ru6b7khAUhCTHOKKdznSXHIGhnLoqnmlnFTH3SfwKMFgOU8b_rolI20vv4c6S9vrr1uUMV2onwIH3-OuUOeBZIPtDtxzFBhuCNuX4M5Pxfxob8juHL-O5VXNAr1BdgpufBTsgospQ4flaR0FWKZIA_V6-eam3xN1TLXA?i=8', 'Club de Golf La Loma — exterior', 1, false),
  ('f0487964-b164-5ae9-9a92-70581a65e204', '35c76a39-d059-53a9-b8bb-988684f0bb1b', 'https://lh3.googleusercontent.com/aida/ALJJyrB5C0AgKTT8Q9PqNisq3nGnxknFXVKQE14v7QjFF6wFDYWBoRgc3iZexI0u_V8c-2YScIlyqS58kC88_LCT4G0z-Xbbc4fCXJOry6Z7NAu5aq4meKuRu-Oj0aG3yObAuexUgZxtumoIGBrw4L7V5Yt1VXc25dyDjgwLVf3T5tIn3Ufvt9c1F9DAanMDT5UGwZugMkT7ENRctIBnAlrsZCgsC6sbDQAJzQjlcN42BYL3ebVv3B6le0vQ3_WUO0jUAWKp?i=9', 'Lomas del Tec — portada', 0, true),
  ('1cb0cb49-beb4-5632-b936-01e04c91ec15', '496aefb5-aa2a-521c-b436-5663d1e29444', 'https://lh3.googleusercontent.com/aida/ALJJyrAie0Ic_iOP9f7Zvh8sevkwffp4siDF5wh6PbrQQacXHwdJLplCMCjKE9YLrjTCWcyTSfOjJcXq3KxdHAeI_UWAN9y4gILILHK526SS28wzkVKBSpztn-bm1lEa52DoDjczHwLhwYnks4ezBgJefwgRQP8Jym-BF4nFcCJCzP-FCMcF6tCvul3sD0Xw2MQC_-FT-lyDf9RQKCAR8lLsINkzbRFW6Fp8cO3-Ur964kz92c5xYfm_INmD-UekPmkpUlgtXRxMQc4?i=10', 'Zona Industrial — portada', 0, true),
  ('e63ac201-d711-5f38-9acc-d438703e6b56', '7f5812ec-8ada-5bf8-85e3-7ec7169ad006', 'https://lh3.googleusercontent.com/aida/ALJJyrDje-w3NfBppFgo27DUctP_khtftfHDO1SVAaNMovD92HJm6QjEoprOwH7BrF5kah4uu7kgDHTYo_zx1z23TGQ2oxlbFN10IUtoqS59icpusnjUDo44tvB81i1hzajoZgzYYt4sN5EfRd8GMT5zvJaOKRkT8fXaTALokiiEQHE2UC3Qas9L8_oSnYm8eKwSB6jRUMa6BF7PzQ-RzldqIC85zZfKTpJ_Aks0raIEOqcxqYBxoYavrCYUyzH07f35FjHKgXY?i=11', 'Villa de Reyes — portada', 0, true),
  ('b492b0a1-f753-5977-9c2c-d952f4b3a6b9', '66178072-cecc-5b3d-88ae-40c45e821358', 'https://lh3.googleusercontent.com/aida/ALJJyrBHBmSp4atFKj_afOHRumPo-NKoxq9m020iWGfluE0Wf4RHYk9dpK83Tm-z8t7_OnaidfYa0qgJNT0n8hVz1FAvpvsgA9PpO5MjN9mau0c75O4c9U_xDGxNrzdCaX0MArDYWA61ieEbzLNPobYTF48eBhvilzaNGruADnV6qMkupJPDI_ertRbo8vF0fByM1-1A-K7mHY-uUSdJ2IZf1df3BvpG_CzVEi-jrenEU2oGOW-yZ0BecsAyM6NipWCD?i=12', 'Himalaya — portada', 0, true),
  ('851fdfbc-9ead-59e2-bfd4-adaca71117c9', '66178072-cecc-5b3d-88ae-40c45e821358', 'https://lh3.googleusercontent.com/aida/ALJJyrB3Uk_Ez14Zt4YBob5AIP2gTaZNecKHoCsiPyqmmy1_e0AkNj8FWjwc6a8fLX0Zl4zmRVUWU2EuISOO-vKzhmshAThLVtz45W9iT1ZYOEAPUQdmUh1ku8pQjyCZ87Dtl52tf4z3dg1Wa6KuDqs2CK-8meoV90fRJIHL_QxpwiTukERXlfVKQRaWDg6oGtVGLMwApSsWD1NzvunzKoQZa3uc0ZQ7TCeg1K_Y_mcVel0uWILMzUVh-YLueGr0GEwBvqc?i=13', 'Himalaya — interior', 1, false),
  ('0a3d0e9f-a5c7-5c04-9362-861a868ec292', '423b09e4-610e-5b70-8a85-1816d2253fd9', 'https://lh3.googleusercontent.com/aida/ALJJyrDOsZt0M5GPvkrhe1qkv6DSjB-N4R6UlvdpJHJtkhx4EPnrXiqu5hPlrDhr-frde2qPIupl5UQirOKdMtC1JGakyibmnaEXjFVMbay52JZchHLu01Au2MuI5xLuitlJkbglKm15awX24nBZRjKIlUPGXalnBhcYRMWsqw40wYbSm69D__jQl-QxftV-S9ds3pCePz_9ZLkEKkUk0jENbiiAl-dYO4MYzBpz7o7mrRyrHuHsKXxEvjiIkjQV27NQ_rvL?i=14', 'Plaza Lomas — portada', 0, true),
  ('c7724e24-2968-566a-bc49-d0dc84b1e457', 'a8023c36-42c6-558d-b0bf-a307ab3b6cbc', 'https://lh3.googleusercontent.com/aida/ALJJyrAkWjKoKdUCGM7kTXUCirwiy8lhe5560RffnNJYa2SqALbxtu-AGGxcyVOxmrASHyERw1AhXs50ZV84YXngC6YIqR8GGyOtpYTlXNnd5YuBgnwCV004eEulbyavM7kPzPdxyTTH0-IWHEMmW1KXhS-iAFtYAQfwCu6V-5GQ2BYIVVD8ggRoaAxP96UAyQwVLXY_J7s9T-Qfds-2mUQP40ZzFaNUlbvG5hPcvVDOecwOwNbwkyPBPh8HM3cH?i=15', 'Pedregal — portada', 0, true),
  ('8b66be24-69f3-51ba-99ea-3730515812ef', 'a8023c36-42c6-558d-b0bf-a307ab3b6cbc', 'https://lh3.googleusercontent.com/aida/ALJJyrBsgIm1G8VH5m92qQo4rsI4zXFg9ms83fnjv5oRT5D12IkqpLSUbya_0jxZd49jixe1fHNb8-Crdxh0eqtktVkOvLgjf4IdaWWCE7W78C9l9JARbwDnl0ySWKI6UEdjw8fnqApRhOLYWXYNUN0fpWH77iNVH1ESlUBbrtXyvQlyJysdSCjyxq9KEsZXhszXL9VG551Ro6d2mP8hhYLWa9blR_qUgWkgeVGRRHnieaea7whXlJZud4_eOc8?i=16', 'Pedregal — interior', 1, false),
  ('2263c2aa-c92a-5ade-9677-d637847380dc', '72cb9c14-9881-5c9d-a6a5-b2646ac4a5fc', 'https://lh3.googleusercontent.com/aida/ALJJyrAXVWebrqQjmrLMntfhYWQzZFYOgHLEpZd68_7lvbnwAN0Wq36gbX25vzDcs00YmB92k9GjJb7kPKZcv_Ru6b7khAUhCTHOKKdznSXHIGhnLoqnmlnFTH3SfwKMFgOU8b_rolI20vv4c6S9vrr1uUMV2onwIH3-OuUOeBZIPtDtxzFBhuCNuX4M5Pxfxob8juHL-O5VXNAr1BdgpufBTsgospQ4flaR0FWKZIA_V6-eam3xN1TLXA?i=17', 'La Loma Residencial — portada', 0, true),
  ('16d9a7dc-00cf-5700-8d88-573c0f75b3c3', '72cb9c14-9881-5c9d-a6a5-b2646ac4a5fc', 'https://lh3.googleusercontent.com/aida/ALJJyrCN3l-OHgYW4EsqM6DQRIV3BboTSELC0bz6Q66W8JEH14qXA5Yq8Woi0vazeI5w95Cq3wCP_zNAprFfsZHro1onpXKM_3NW4L3iv_u0vLS6ZicNsdPNgsZWsHbZ_qOarDTZCHfRqf8fOuBMoNIhF54R3hCCaDD6rpdFYZ0wPJu7pK1qBxjLXTmyQqdTPoLMSxVWfUf7WRYbAtpNAKJFmFsxe3QZI6zOnZRRao2ukswfyT0hINzi-P3ResgTI6Y?i=18', 'La Loma Residencial — exterior', 1, false),
  ('853fe0db-d536-5129-a1ed-66205d2d160b', '610eb7ae-ff44-5710-a8da-00b44770133f', 'https://lh3.googleusercontent.com/aida/ALJJyrB3Uk_Ez14Zt4YBob5AIP2gTaZNecKHoCsiPyqmmy1_e0AkNj8FWjwc6a8fLX0Zl4zmRVUWU2EuISOO-vKzhmshAThLVtz45W9iT1ZYOEAPUQdmUh1ku8pQjyCZ87Dtl52tf4z3dg1Wa6KuDqs2CK-8meoV90fRJIHL_QxpwiTukERXlfVKQRaWDg6oGtVGLMwApSsWD1NzvunzKoQZa3uc0ZQ7TCeg1K_Y_mcVel0uWILMzUVh-YLueGr0GEwBvqc?i=19', 'Departamento Ejecutivo Lomas — portada', 0, true),
  ('0ae930d4-4b2d-53c1-a1a2-e59fc67ed762', '610eb7ae-ff44-5710-a8da-00b44770133f', 'https://lh3.googleusercontent.com/aida/ALJJyrBHBmSp4atFKj_afOHRumPo-NKoxq9m020iWGfluE0Wf4RHYk9dpK83Tm-z8t7_OnaidfYa0qgJNT0n8hVz1FAvpvsgA9PpO5MjN9mau0c75O4c9U_xDGxNrzdCaX0MArDYWA61ieEbzLNPobYTF48eBhvilzaNGruADnV6qMkupJPDI_ertRbo8vF0fByM1-1A-K7mHY-uUSdJ2IZf1df3BvpG_CzVEi-jrenEU2oGOW-yZ0BecsAyM6NipWCD?i=20', 'Departamento Ejecutivo Lomas — interior', 1, false),
  ('67a33007-8807-50f1-abd3-781840c611bd', '302d7579-c9c4-52ba-ba0e-72084304cf65', 'https://lh3.googleusercontent.com/aida/ALJJyrB5C0AgKTT8Q9PqNisq3nGnxknFXVKQE14v7QjFF6wFDYWBoRgc3iZexI0u_V8c-2YScIlyqS58kC88_LCT4G0z-Xbbc4fCXJOry6Z7NAu5aq4meKuRu-Oj0aG3yObAuexUgZxtumoIGBrw4L7V5Yt1VXc25dyDjgwLVf3T5tIn3Ufvt9c1F9DAanMDT5UGwZugMkT7ENRctIBnAlrsZCgsC6sbDQAJzQjlcN42BYL3ebVv3B6le0vQ3_WUO0jUAWKp?i=21', 'Oficina Corporativa Carranza — portada', 0, true),
  ('75f7dcb4-8085-5e8f-a9f8-6e4ea7878786', 'c84af76d-1ba7-5579-9967-13f4677ff7e4', 'https://lh3.googleusercontent.com/aida/ALJJyrBsgIm1G8VH5m92qQo4rsI4zXFg9ms83fnjv5oRT5D12IkqpLSUbya_0jxZd49jixe1fHNb8-Crdxh0eqtktVkOvLgjf4IdaWWCE7W78C9l9JARbwDnl0ySWKI6UEdjw8fnqApRhOLYWXYNUN0fpWH77iNVH1ESlUBbrtXyvQlyJysdSCjyxq9KEsZXhszXL9VG551Ro6d2mP8hhYLWa9blR_qUgWkgeVGRRHnieaea7whXlJZud4_eOc8?i=22', 'Residencia Parque Tangamanga — portada', 0, true),
  ('3bbf0ded-4aef-54d0-a883-b901eb630abb', '00b47d62-68b1-524b-ae25-9808165fd4e1', 'https://lh3.googleusercontent.com/aida/ALJJyrAie0Ic_iOP9f7Zvh8sevkwffp4siDF5wh6PbrQQacXHwdJLplCMCjKE9YLrjTCWcyTSfOjJcXq3KxdHAeI_UWAN9y4gILILHK526SS28wzkVKBSpztn-bm1lEa52DoDjczHwLhwYnks4ezBgJefwgRQP8Jym-BF4nFcCJCzP-FCMcF6tCvul3sD0Xw2MQC_-FT-lyDf9RQKCAR8lLsINkzbRFW6Fp8cO3-Ur964kz92c5xYfm_INmD-UekPmkpUlgtXRxMQc4?i=23', 'Bodega Logística Eje 128 — portada', 0, true)
on conflict (id) do nothing;

-- 4) Configuración pública (settings) — contactos oficiales e imágenes hero
insert into public.settings (key, value)
values
  ('hero_image_url', to_jsonb('https://lh3.googleusercontent.com/aida/ALJJyrAXVWebrqQjmrLMntfhYWQzZFYOgHLEpZd68_7lvbnwAN0Wq36gbX25vzDcs00YmB92k9GjJb7kPKZcv_Ru6b7khAUhCTHOKKdznSXHIGhnLoqnmlnFTH3SfwKMFgOU8b_rolI20vv4c6S9vrr1uUMV2onwIH3-OuUOeBZIPtDtxzFBhuCNuX4M5Pxfxob8juHL-O5VXNAr1BdgpufBTsgospQ4flaR0FWKZIA_V6-eam3xN1TLXA?i=24'::text)),
  ('seller_banner_image_url', to_jsonb('https://lh3.googleusercontent.com/aida/ALJJyrAkWjKoKdUCGM7kTXUCirwiy8lhe5560RffnNJYa2SqALbxtu-AGGxcyVOxmrASHyERw1AhXs50ZV84YXngC6YIqR8GGyOtpYTlXNnd5YuBgnwCV004eEulbyavM7kPzPdxyTTH0-IWHEMmW1KXhS-iAFtYAQfwCu6V-5GQ2BYIVVD8ggRoaAxP96UAyQwVLXY_J7s9T-Qfds-2mUQP40ZzFaNUlbvG5hPcvVDOecwOwNbwkyPBPh8HM3cH?i=25'::text)),
  ('mobile_hero_title', to_jsonb('Encuentra tu próxima propiedad'::text)),
  ('seller_title', to_jsonb('Quiero vender mi propiedad'::text)),
  ('seller_subtitle', to_jsonb('Déjanos tus datos y te contactamos a la brevedad.'::text)),
  ('official_phone', to_jsonb('+52 444 369 7826'::text)),
  ('official_email', to_jsonb('LuisyOliverBienesRaices@gmail.com'::text)),
  ('official_maps_url', to_jsonb('https://maps.app.goo.gl/34vJwSYzFnU37WbA7?i=26'::text))
on conflict (key) do nothing;
