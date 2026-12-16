# Modificaciones Multi-Tenant y Control de Licencias

Este paquete contiene los 5 archivos actualizados para aislar organizaciones (`organization_id`) y aplicar el control de estados de licencia (`active`, `grace_period`, `suspended`) y topes de cupos activos.

## Archivos incluidos (manteniendo la estructura exacta del proyecto)

1. `components/GuardiaLicencia.tsx` *(nuevo)*:
   - Bloquea el panel administrativo en `grace_period` aclarando que el fichaje de colaboradores sigue operando.
   - Bloquea panel y fichaje en `suspended`.
   - Muestra aviso preventivo cuando faltan 5 días o menos para el vencimiento (`expires_at`).
2. `app/actions/admin.ts` *(modificado)*:
   - Incorpora `organization_id` en `AdminSession`.
   - Filtra todas las lecturas y escrituras (`sucursales`, `empleados`, `fichajes`, `usuarios_admin`, `codigos_alta_sucursal`) por `organization_id`.
   - Valida el estado de licencia y el tope de `max_sucursales` activas.
3. `app/panel/page.tsx` *(modificado)*:
   - Integra `<GuardiaLicencia modo="admin" org={organizacion}>` alrededor de la consola administrativa y muestra el nombre de la organización logueada.
4. `app/actions/kiosco.ts` *(modificado)*:
   - Verifica el estado de licencia al emitir QR dinámicos (`grace_period` permitido, `suspended` bloqueado) y asocia `organization_id` a cada token generado.
5. `app/actions/fichaje.ts` *(modificado)*:
   - Valida `organization_id` y `license_status` en alta de empleado, verificación biométrica, fichaje online y sincronización offline.
   - Impide que un colaborador fiche en el kiosco de otra organización.
   - Verifica el cupo `max_empleados` activos antes de dar de alta un nuevo colaborador.
