export type CronPreset = {
  id: string
  label: string
  cron: string
  description: string
}

export const CRON_PRESETS: CronPreset[] = [
  {
    id: "every-5-minutes",
    label: "Cada 5 minutos",
    cron: "*/5 * * * *",
    description: "Ideal para monitoreo frecuente o colas operativas.",
  },
  {
    id: "every-10-minutes",
    label: "Cada 10 minutos",
    cron: "*/10 * * * *",
    description: "Util para sincronizaciones ligeras durante el dia.",
  },
  {
    id: "every-15-minutes",
    label: "Cada 15 minutos",
    cron: "*/15 * * * *",
    description: "Ejecuta cuatro veces por hora.",
  },
  {
    id: "every-30-minutes",
    label: "Cada 30 minutos",
    cron: "*/30 * * * *",
    description: "Comun para conciliaciones y refresco de datos.",
  },
  {
    id: "hourly",
    label: "Cada hora",
    cron: "0 * * * *",
    description: "Ejecuta al minuto 0 de cada hora.",
  },
  {
    id: "every-2-hours",
    label: "Cada 2 horas",
    cron: "0 */2 * * *",
    description: "Bueno para procesos batch de baja urgencia.",
  },
  {
    id: "business-hours-15-minutes",
    label: "Lunes a viernes cada 15 min",
    cron: "*/15 6-18 * * 1-5",
    description: "Opera solo en horario laboral entre 6 AM y 6 PM.",
  },
  {
    id: "business-hours-hourly",
    label: "Lunes a viernes cada hora",
    cron: "0 6-18 * * 1-5",
    description: "Ejecuta al inicio de cada hora en dias habiles.",
  },
  {
    id: "daily-6am",
    label: "Diaria 6:00 AM",
    cron: "0 6 * * *",
    description: "Frecuente para aperturas o validaciones tempranas.",
  },
  {
    id: "daily-8am",
    label: "Diaria 8:00 AM",
    cron: "0 8 * * *",
    description: "Ejecuta todos los dias a las 8:00 AM.",
  },
  {
    id: "daily-noon",
    label: "Diaria 12:00 PM",
    cron: "0 12 * * *",
    description: "Util para cortes intermedios o reportes del mediodia.",
  },
  {
    id: "daily-6pm",
    label: "Diaria 6:00 PM",
    cron: "0 18 * * *",
    description: "Pensada para cierres operativos del final de jornada.",
  },
  {
    id: "daily-11pm",
    label: "Diaria 11:00 PM",
    cron: "0 23 * * *",
    description: "Comun para procesos nocturnos y cargas finales.",
  },
  {
    id: "weekdays-8am",
    label: "Lunes a viernes 8:00 AM",
    cron: "0 8 * * 1-5",
    description: "Ejecuta de lunes a viernes a las 8:00 AM.",
  },
  {
    id: "weekdays-6pm",
    label: "Lunes a viernes 6:00 PM",
    cron: "0 18 * * 1-5",
    description: "Pensada para cierres de negocio entre semana.",
  },
  {
    id: "monday-9am",
    label: "Cada lunes 9:00 AM",
    cron: "0 9 * * 1",
    description: "Ejecuta todos los lunes a las 9:00 AM.",
  },
  {
    id: "friday-5pm",
    label: "Cada viernes 5:00 PM",
    cron: "0 17 * * 5",
    description: "Util para cierres semanales o consolidaciones.",
  },
  {
    id: "saturday-7am",
    label: "Cada sabado 7:00 AM",
    cron: "0 7 * * 6",
    description: "Adecuada para mantenimientos o rutinas de baja demanda.",
  },
  {
    id: "sunday-2am",
    label: "Cada domingo 2:00 AM",
    cron: "0 2 * * 0",
    description: "Ideal para tareas pesadas en ventana de baja actividad.",
  },
  {
    id: "first-day-month-6am",
    label: "Primer dia del mes 6:00 AM",
    cron: "0 6 1 * *",
    description: "Ejecuta el primer dia de cada mes a las 6:00 AM.",
  },
  {
    id: "first-business-day-8am",
    label: "Dias 1-5 del mes 8:00 AM",
    cron: "0 8 1-5 * *",
    description: "Aproxima el inicio de mes para procesos administrativos.",
  },
  {
    id: "mid-month-6am",
    label: "Dia 15 de cada mes 6:00 AM",
    cron: "0 6 15 * *",
    description: "Pensada para cortes quincenales.",
  },
  {
    id: "month-end-11pm",
    label: "Dia 28-31 11:00 PM",
    cron: "0 23 28-31 * *",
    description: "Util para cierres fin de mes cuando el calendario varia.",
  },
]

const CRON_FIELD_PATTERN = /^[\d*/,.-]+$/

export function isValidCronExpression(value: string) {
  const parts = value.trim().split(/\s+/)

  if (parts.length !== 5) {
    return false
  }

  return parts.every((part) => part.length > 0 && CRON_FIELD_PATTERN.test(part))
}

export function findCronPresetByCron(cron: string) {
  return CRON_PRESETS.find((preset) => preset.cron === cron.trim()) ?? null
}
