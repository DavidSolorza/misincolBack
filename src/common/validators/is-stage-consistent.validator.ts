import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

export const OFFICIAL_PILLAR_LABELS: Record<string, string> = {
  investigacion: '1. Investigación y Diagnóstico de Campo',
  encarnacion: '2. Encarnación y Convivencia en Comunidad',
  evangelizacion: '3. Evangelización',
  entrenamiento: '4. Entrenamiento',
  autocuidado: '5. Autocuidado Integral del Obrero',
};

export const ESSENTIAL_AREA_VALUES = [
  'Investigación',
  'Investigación y Diagnóstico de Campo',
  '1. Investigación y Diagnóstico de Campo',
  'Encarnación',
  'Encarnación y Convivencia en Comunidad',
  '2. Encarnación y Convivencia en Comunidad',
  'Evangelización',
  '3. Evangelización',
  'Entrenamiento',
  '4. Entrenamiento',
  'Autocuidado',
  'Auto-cuidado',
  'Autocuidado Integral del Obrero',
  '5. Autocuidado Integral del Obrero',
  'General',
] as const;

export function normalizeEssentialArea(rawArea?: string): string {
  const clean = (rawArea || '').trim();
  const lower = clean.toLowerCase();
  if (lower.includes('investigaci')) return 'Investigación';
  if (lower.includes('encarnaci')) return 'Encarnación';
  if (lower.includes('evangelizaci')) return 'Evangelización';
  if (lower.includes('entrenamiento')) return 'Entrenamiento';
  if (lower.includes('autocuidado') || lower.includes('auto-cuidado')) return 'Autocuidado';
  return clean || 'Investigación';
}

export const STAGES_BY_AREA_MAP: Record<string, string[]> = {
  Investigación: ['Contacto'],
  Encarnación: [
    'Contacto',
    'Comunicar',
    'Respuesta'
  ],
  Evangelización: [
    'Respuesta',
    'Reunirse',
    'Consolidar',
  ],
  Entrenamiento: [
    'Consolidar',
    'Liderazgo',
    'Desarrollo eclesial'
  ],
  Autocuidado: [
    'Auto-cuidado',
  ],
  'Auto-cuidado': [
    'Auto-cuidado',
  ],
};

export const LEGACY_COMPAT_STAGES = new Set([
  'Investigación Territorial',
  'General',
]);

export function normalizeStageForArea(area?: string, stage?: string): string {
  const canonicalArea = normalizeEssentialArea(area);
  const cleanStage = (stage || '').trim();
  if (!cleanStage) {
    return STAGES_BY_AREA_MAP[canonicalArea]?.[0] || 'Contacto';
  }
  if (LEGACY_COMPAT_STAGES.has(cleanStage)) {
    return STAGES_BY_AREA_MAP[canonicalArea]?.[0] || 'Contacto';
  }
  return cleanStage;
}

@ValidatorConstraint({ name: 'isStageConsistentWithArea', async: false })
export class IsStageConsistentWithAreaConstraint implements ValidatorConstraintInterface {
  validate(stage: string, args: ValidationArguments): boolean {
    if (!stage || typeof stage !== 'string') return false;
    const cleanStage = stage.trim();
    if (LEGACY_COMPAT_STAGES.has(cleanStage)) {
      return true;
    }
    const object = args.object as { essentialArea?: string };
    if (!object.essentialArea) {
      return Object.values(STAGES_BY_AREA_MAP).some((list) => list.includes(cleanStage));
    }
    const canonicalArea = normalizeEssentialArea(object.essentialArea);
    const allowed = STAGES_BY_AREA_MAP[canonicalArea] || [];
    return allowed.includes(cleanStage);
  }

  defaultMessage(args: ValidationArguments): string {
    const object = args.object as { essentialArea?: string };
    const area = object.essentialArea || 'desconocida';
    return `La etapa '$value' no es válida para el área esencial '${area}'.`;
  }
}

export function IsStageConsistentWithArea(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsStageConsistentWithAreaConstraint,
    });
  };
}
