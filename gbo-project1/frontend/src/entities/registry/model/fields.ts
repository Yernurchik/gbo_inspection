import type { RecordType } from './types';
export type FieldDefinition = [
  key: string,
  label: string,
  type?: 'text' | 'select' | 'rooms' | 'date' | 'tel' | 'email' | 'number' | 'textarea',
  options?: Record<string, string> | null,
  required?: boolean,
];
export const kinds: Record<string, string> = {
  measurement: 'Средство измерения',
  testing: 'Испытательное оборудование',
};
export const statuses: Record<string, string> = {
  active: 'В эксплуатации',
  repair: 'На ремонте',
  reserve: 'В резерве',
  retired: 'Списано',
};
export const recordLabels: Record<RecordType, string> = {
  equipment: 'Оборудование',
  personnel: 'Персонал',
  room: 'Помещения',
};
export const fields: Record<RecordType, FieldDefinition[]> = {
  equipment: [
    ['kind', 'Вид оборудования', 'select', kinds],
    ['model', 'Модель'],
    ['inventory', 'Инвентарный номер', 'text', null, true],
    ['serial', 'Заводской номер'],
    ['manufacturer', 'Производитель'],
    ['year', 'Год выпуска'],
    ['range', 'Диапазон измерений'],
    ['accuracy', 'Класс точности / погрешность'],
    ['room_id', 'Помещение', 'rooms'],
    ['location', 'Место установки'],
    ['responsible', 'Ответственный'],
    ['status', 'Состояние', 'select', statuses],
    ['verification_date', 'Дата поверки / аттестации', 'date'],
    ['verification_due', 'Следующая поверка / аттестация', 'date'],
    ['commissioned', 'Ввод в эксплуатацию', 'date'],
    ['notes', 'Примечание', 'textarea'],
  ],
  personnel: [
    ['position', 'Должность', 'text', null, true],
    ['phone', 'Телефон', 'tel'],
    ['email', 'Электронная почта', 'email'],
    ['education', 'Образование'],
    ['specialization', 'Квалификация / специализация'],
    ['hired', 'Дата приёма', 'date'],
    ['training', 'Последнее обучение / программа'],
    ['training_date', 'Дата обучения', 'date'],
    ['training_due', 'Следующее обучение', 'date'],
    ['certificate', 'Номер сертификата'],
    ['certificate_due', 'Сертификат действителен до', 'date'],
    ['notes', 'Примечание', 'textarea'],
  ],
  room: [
    ['number', 'Номер помещения'],
    ['area', 'Площадь, м²', 'number'],
    ['purpose', 'Назначение'],
    ['address', 'Адрес / этаж'],
    [
      'ownership',
      'Основание пользования',
      'select',
      { owned: 'Собственность', rented: 'Аренда', other: 'Другое' },
    ],
    ['contract_due', 'Договор действителен до', 'date'],
    ['conditions', 'Условия среды / требования'],
    ['notes', 'Примечание', 'textarea'],
  ],
};
