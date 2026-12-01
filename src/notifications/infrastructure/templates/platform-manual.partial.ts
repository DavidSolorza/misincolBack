// Bloque HTML reutilizable: Pequeño manual práctico de uso de la plataforma Misincol PDM
export function buildPlatformQuickManualHtml(roleType: 'LIDER' | 'USUARIO' | 'NACIONAL' = 'USUARIO'): string {
  const isLeader = roleType === 'LIDER' || roleType === 'NACIONAL';

  const step2 = isLeader
    ? '<strong>2. Plan de Desarrollo Ministerial (PDM):</strong> En la pestaña de tu equipo crea los <em>Objetivos Estratégicos</em> por pilar (Investigación, Encarnación, Evangelización, Entrenamiento y Autocuidado) y registra sus <em>Actividades Operativas</em> con fechas, presupuesto y responsable.'
    : '<strong>2. Consulta del PDM de tu Misión:</strong> En el panel de tu equipo podrás ver los <em>Objetivos Estratégicos</em>, los 5 pilares ministeriales y el cronograma de <em>Actividades Operativas</em> asignadas.';

  const step3 = isLeader
    ? '<strong>3. Ejecución, Informes y Agenda:</strong> Actualiza el estado de las actividades (<em>Pendiente, En Progreso, Completado</em>), sube <em>Informes de Campo</em> de tu misión y registra acuerdos en <em>Notas y Agenda</em>.'
    : '<strong>3. Actividades, Informes y Agenda:</strong> Revisa las actividades a tu cargo, colabora en los <em>Informes de Campo</em>, consulta o agrega apuntes en <em>Notas y Agenda</em> y atiende las alertas de vencimiento.';

  const step4 = isLeader
    ? '<strong>4. Cierre y Solicitudes de Cambio:</strong> Cuando tu planificación esté lista, pulsa <em>Finalizar Plan</em>. Si luego necesitas modificar presupuestos o actividades con el plan cerrado, envía una <em>Solicitud de Cambio</em> a Coordinación Nacional.'
    : '<strong>4. Alertas y Comunicación:</strong> En la campana superior (<em>Notificaciones</em>) y en tu correo recibirás avisos de tareas próximas a vencer, notas importantes y novedades de tu misión.';

  return `
    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #8B251E; border-radius: 10px; padding: 16px 18px; margin: 18px 0 22px 0; text-align: left;">
      <h3 style="margin: 0 0 10px 0; font-size: 14px; color: #8B251E; text-transform: uppercase; letter-spacing: 0.4px;">
        📘 Guía Rápida: ¿Cómo funciona la plataforma?
      </h3>
      <p style="margin: 0 0 8px 0; font-size: 12.8px; line-height: 1.5; color: #334155;">
        <strong>1. Inicio de Sesión:</strong> Ingresa a la página con tu <strong>Usuario (correo)</strong> y tu <strong>Contraseña / PIN</strong> mostrados arriba, o pulsa el botón inferior para entrar directamente.
      </p>
      <p style="margin: 0 0 8px 0; font-size: 12.8px; line-height: 1.5; color: #334155;">
        ${step2}
      </p>
      <p style="margin: 0 0 8px 0; font-size: 12.8px; line-height: 1.5; color: #334155;">
        ${step3}
      </p>
      <p style="margin: 0; font-size: 12.8px; line-height: 1.5; color: #334155;">
        ${step4}
      </p>
    </div>
  `;
}
