// The common lifts, in both languages, for the exercise sheet: suggestions while typing a name, and
// the "choose from a list" screen grouped by muscle. A starting point, never a constraint — any
// name can be typed. `equipment` and `measure` fill in only what is obvious from the lift itself.
import type { Equipment, Measure } from './types.ts';

export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'glutes' | 'core' | 'full';

export const GROUPS: MuscleGroup[] = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core', 'full'];

/** The muscles within each group: the second row of the picker. */
export const MUSCLES = {
  chest: ['upperchest', 'midchest', 'lowerchest'],
  back: ['lats', 'midback', 'traps', 'lowback'],
  shoulders: ['frontdelt', 'sidedelt', 'reardelt'],
  arms: ['biceps', 'triceps', 'forearms'],
  legs: ['quads', 'hams', 'calves'],
  glutes: ['gluteus', 'hipmachines'],
  core: ['abs', 'obliques', 'stability'],
  full: ['power', 'carries', 'conditioning'],
} as const satisfies Record<MuscleGroup, readonly string[]>;

export type Muscle = (typeof MUSCLES)[MuscleGroup][number];

export interface CatalogExercise {
  en: string;
  ru: string;
  group: MuscleGroup;
  muscle: Muscle;
  equipment?: Equipment;
  measure?: Measure;
}

const x = <G extends MuscleGroup>(
  group: G,
  muscle: (typeof MUSCLES)[G][number],
  en: string,
  ru: string,
  extra: Pick<CatalogExercise, 'equipment' | 'measure'> = {},
): CatalogExercise => ({ en, ru, group, muscle, ...extra });
const D = { equipment: 'dumbbells' } as const;
const C = { equipment: 'cable' } as const;
const P = { equipment: 'plates' } as const;

export const CATALOG: CatalogExercise[] = [
  // chest
  x('chest', 'midchest', 'Bench press', 'Жим штанги лежа'),
  x('chest', 'upperchest', 'Incline bench press', 'Жим штанги на наклонной скамье'),
  x('chest', 'lowerchest', 'Decline bench press', 'Жим штанги на скамье с обратным наклоном'),
  x('chest', 'midchest', 'Close-grip bench press', 'Жим штанги узким хватом'),
  x('chest', 'midchest', 'Dumbbell bench press', 'Жим гантелей лежа', D),
  x('chest', 'upperchest', 'Incline dumbbell press', 'Жим гантелей на наклонной скамье', D),
  x('chest', 'midchest', 'Dumbbell fly', 'Разведение гантелей лежа', D),
  x('chest', 'midchest', 'Cable fly', 'Сведение рук в кроссовере', C),
  x('chest', 'midchest', 'Pec deck', 'Сведение рук в тренажере «бабочка»'),
  x('chest', 'midchest', 'Chest press machine', 'Жим от груди в тренажере'),
  x('chest', 'upperchest', 'Incline hammer press', 'Жим в тренажере Хаммер на наклоне', P),
  x('chest', 'lowerchest', 'Dips', 'Отжимания на брусьях'),
  x('chest', 'midchest', 'Push-ups', 'Отжимания от пола'),
  // back
  x('back', 'lats', 'Pull-ups', 'Подтягивания'),
  x('back', 'lats', 'Chin-ups', 'Подтягивания обратным хватом'),
  x('back', 'lats', 'Lat pulldown', 'Тяга верхнего блока', C),
  x('back', 'lats', 'Close-grip lat pulldown', 'Тяга верхнего блока узким хватом', C),
  x('back', 'midback', 'Barbell row', 'Тяга штанги в наклоне'),
  x('back', 'midback', 'Pendlay row', 'Тяга Пендлея'),
  x('back', 'lats', 'Dumbbell row', 'Тяга гантели одной рукой', D),
  x('back', 'midback', 'Chest-supported row', 'Тяга с упором в грудь'),
  x('back', 'midback', 'Seated cable row', 'Тяга нижнего блока', C),
  x('back', 'midback', 'T-bar row', 'Тяга Т-грифа', P),
  x('back', 'lats', 'Straight-arm pulldown', 'Пуловер на блоке', C),
  x('back', 'lowback', 'Deadlift', 'Становая тяга'),
  x('back', 'lowback', 'Rack pull', 'Тяга с плинтов'),
  x('back', 'lowback', 'Back extension', 'Гиперэкстензия'),
  x('back', 'traps', 'Barbell shrug', 'Шраги со штангой'),
  x('back', 'traps', 'Dumbbell shrug', 'Шраги с гантелями', D),
  // shoulders
  x('shoulders', 'frontdelt', 'Overhead press', 'Жим штанги стоя'),
  x('shoulders', 'frontdelt', 'Seated dumbbell press', 'Жим гантелей сидя', D),
  x('shoulders', 'frontdelt', 'Arnold press', 'Жим Арнольда', D),
  x('shoulders', 'frontdelt', 'Shoulder press machine', 'Жим вверх в тренажере'),
  x('shoulders', 'sidedelt', 'Lateral raise', 'Махи гантелями в стороны', D),
  x('shoulders', 'sidedelt', 'Cable lateral raise', 'Отведение руки на блоке', C),
  x('shoulders', 'reardelt', 'Rear delt fly', 'Разведение гантелей в наклоне', D),
  x('shoulders', 'reardelt', 'Reverse pec deck', 'Обратная «бабочка»'),
  x('shoulders', 'reardelt', 'Face pull', 'Тяга каната к лицу', C),
  x('shoulders', 'frontdelt', 'Front raise', 'Подъем гантелей перед собой', D),
  x('shoulders', 'sidedelt', 'Upright row', 'Тяга штанги к подбородку'),
  // arms
  x('arms', 'biceps', 'Barbell curl', 'Подъем штанги на бицепс'),
  x('arms', 'biceps', 'EZ-bar curl', 'Подъем EZ-грифа на бицепс'),
  x('arms', 'biceps', 'Dumbbell curl', 'Подъем гантелей на бицепс', D),
  x('arms', 'biceps', 'Hammer curl', 'Молотковые сгибания', D),
  x('arms', 'biceps', 'Incline dumbbell curl', 'Сгибания с гантелями на наклонной скамье', D),
  x('arms', 'biceps', 'Preacher curl', 'Сгибания на скамье Скотта'),
  x('arms', 'biceps', 'Cable curl', 'Сгибания на блоке', C),
  x('arms', 'biceps', 'Concentration curl', 'Концентрированные сгибания', D),
  x('arms', 'triceps', 'Triceps pushdown', 'Разгибания на блоке', C),
  x('arms', 'triceps', 'Overhead triceps extension', 'Разгибания из-за головы на блоке', C),
  x('arms', 'triceps', 'Skull crusher', 'Французский жим лежа'),
  x('arms', 'triceps', 'Dumbbell overhead extension', 'Французский жим гантели сидя', D),
  x('arms', 'triceps', 'Triceps dips', 'Отжимания на брусьях на трицепс'),
  x('arms', 'forearms', 'Wrist curl', 'Сгибания запястий'),
  x('arms', 'forearms', 'Reverse curl', 'Сгибания штанги обратным хватом'),
  // legs
  x('legs', 'quads', 'Back squat', 'Приседания со штангой'),
  x('legs', 'quads', 'Front squat', 'Фронтальные приседания'),
  x('legs', 'quads', 'Hack squat', 'Гакк-приседания', P),
  x('legs', 'quads', 'Leg press', 'Жим ногами', P),
  x('legs', 'quads', 'Goblet squat', 'Гоблет-приседания', D),
  x('legs', 'quads', 'Bulgarian split squat', 'Болгарские выпады', D),
  x('legs', 'quads', 'Walking lunges', 'Выпады в ходьбе', D),
  x('legs', 'quads', 'Leg extension', 'Разгибания ног в тренажере'),
  x('legs', 'hams', 'Lying leg curl', 'Сгибания ног лежа'),
  x('legs', 'hams', 'Seated leg curl', 'Сгибания ног сидя'),
  x('legs', 'hams', 'Romanian deadlift', 'Румынская тяга'),
  x('legs', 'hams', 'Stiff-leg deadlift', 'Тяга на прямых ногах'),
  x('legs', 'calves', 'Standing calf raise', 'Подъем на носки стоя'),
  x('legs', 'calves', 'Seated calf raise', 'Подъем на носки сидя', P),
  x('legs', 'calves', 'Calf raise on leg press', 'Подъем на носки в жиме ногами', P),
  // glutes
  x('glutes', 'gluteus', 'Hip thrust', 'Ягодичный мост со штангой'),
  x('glutes', 'gluteus', 'Glute bridge', 'Ягодичный мостик'),
  x('glutes', 'gluteus', 'Cable kickback', 'Отведение ноги назад на блоке', C),
  x('glutes', 'hipmachines', 'Hip abduction machine', 'Разведение ног в тренажере'),
  x('glutes', 'hipmachines', 'Hip adduction machine', 'Сведение ног в тренажере'),
  x('glutes', 'gluteus', 'Step-ups', 'Зашагивания на платформу', D),
  x('glutes', 'gluteus', 'Sumo deadlift', 'Становая тяга сумо'),
  x('glutes', 'gluteus', 'Good morning', 'Наклоны со штангой «доброе утро»'),
  // core
  x('core', 'stability', 'Plank', 'Планка', { measure: 's' }),
  x('core', 'obliques', 'Side plank', 'Боковая планка', { measure: 's' }),
  x('core', 'abs', 'Hanging leg raise', 'Подъем ног в висе'),
  x('core', 'abs', 'Cable crunch', 'Скручивания на блоке', C),
  x('core', 'abs', 'Crunch machine', 'Скручивания в тренажере'),
  x('core', 'abs', 'Ab wheel rollout', 'Ролик для пресса'),
  x('core', 'obliques', 'Russian twist', 'Русские скручивания'),
  x('core', 'stability', 'Pallof press', 'Жим Паллофа', C),
  x('core', 'stability', 'Dead bug', 'Мертвый жук'),
  // full body and conditioning
  x('full', 'carries', "Farmer's walk", 'Прогулка фермера', { equipment: 'dumbbells', measure: 'm' }),
  x('full', 'carries', 'Sled push', 'Толкание саней', { equipment: 'plates', measure: 'm' }),
  x('full', 'power', 'Kettlebell swing', 'Махи гирей'),
  x('full', 'power', 'Power clean', 'Взятие на грудь'),
  x('full', 'power', 'Thruster', 'Трастер'),
  x('full', 'conditioning', 'Burpees', 'Берпи'),
  x('full', 'conditioning', 'Rowing machine', 'Гребной тренажер', { measure: 'm' }),
  x('full', 'conditioning', 'Assault bike', 'Велотренажер', { measure: 's' }),
  x('full', 'conditioning', 'Battle ropes', 'Канаты', { measure: 's' }),
];

/** Lower-case, yo (U+0451) as е, punctuation as spaces: "Farmer's walk" and "farmers walk" are the same search. */
export const searchKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/\u0451/g, 'е')
    .replace(/['’]/g, '')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .trim();

/**
 * Catalog entries for what has been typed, best first: a name that starts with it, then one with a
 * word that starts with it, then one that contains it. Either language matches; the result says
 * which, so a Russian query is answered in Russian.
 */
export function searchCatalog(query: string, limit = 6): { item: CatalogExercise; lang: 'en' | 'ru' }[] {
  const q = searchKey(query);
  if (!q) return [];
  const scored: { item: CatalogExercise; lang: 'en' | 'ru'; score: number }[] = [];
  for (const item of CATALOG) {
    let best: { lang: 'en' | 'ru'; score: number } | null = null;
    for (const lang of ['ru', 'en'] as const) {
      const k = searchKey(item[lang]);
      const score = k === q ? -1 : k.startsWith(q) ? 0 : k.split(' ').some((w) => w.startsWith(q)) ? 1 : k.includes(q) ? 2 : null;
      if (score !== null && (!best || score < best.score)) best = { lang, score };
    }
    if (best && best.score >= 0) scored.push({ item, ...best });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit);
}
