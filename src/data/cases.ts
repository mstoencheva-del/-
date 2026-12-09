export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY';

export type GameMode = 'practice' | 'exam';

export type StationId = 1 | 2 | 3 | 4 | 5;

export interface LabBiomarker {
  id: string;
  name: string;
  code: string;
  value: number;
  unit: string;
  refMin: number;
  refMax: number;
  status: 'low' | 'normal' | 'high';
  note: string;
}

export interface BloodGroupSpec {
  abo: '0' | 'A' | 'B' | 'AB';
  rh: '+' | '-';
  label: string;
  antiAReacts: boolean;
  antiBReacts: boolean;
  antiDReacts: boolean;
  compatibleDonors: string[];
  correctDonorOption: string;
  donorOptions: string[];
}

export interface PatientCase {
  id: string;
  code: string;
  name: string;
  age: number;
  sex: 'Ж' | 'М';
  profileTitle: string;
  complaint: string;
  // Station 1: Microscope smear profile
  smearProfile: {
    idealFocus: number; // 0..100
    rbcDensity: 'low' | 'normal';
    wbcDensity: 'normal' | 'elevated';
    pltDensity: 'normal';
    slideDiagnosisQuestion: string;
    slideDiagnosisOptions: string[];
    correctSlideDiagnosisIdx: number;
  };
  // Station 2: Blood group & Lab values
  bloodGroup: BloodGroupSpec;
  biomarkers: LabBiomarker[];
  labDiagnosisQuestion: string;
  labDiagnosisOptions: string[];
  correctLabDiagnosisIdx: number;
  // Station 3: Pulse & Exercise response
  pulseRestBpm: number;
  pulseExerciseBpm: number;
  pulseRecoveryBpm: number;
  pulseRhythm: 'rhythmic' | 'irregular';
  pulseEvaluationQuestion: string;
  pulseEvaluationOptions: string[];
  correctPulseEvaluationIdx: number;
  // Station 4: Blood Pressure (Korotkoff)
  systolicMmHg: number;
  diastolicMmHg: number;
  bpCategoryLabel: string;
  bpCategoryOptions: string[];
  correctBpCategoryIdx: number;
}

export const STATION_META: Array<{
  id: StationId;
  shortTitle: string;
  fullTitle: string;
  maxPoints: number;
}> = [
  {
    id: 1,
    shortTitle: 'Кръвни клетки',
    fullTitle: 'Станция 1: Микроскопия на кръвна натривка',
    maxPoints: 100,
  },
  {
    id: 2,
    shortTitle: 'Изследвания',
    fullTitle: 'Станция 2: Кръвна група и клинична лаборатория',
    maxPoints: 100,
  },
  {
    id: 3,
    shortTitle: 'Пулс и проба',
    fullTitle: 'Станция 3: Артериален пулс и функционална проба',
    maxPoints: 100,
  },
  {
    id: 4,
    shortTitle: 'Кръвно налягане',
    fullTitle: 'Станция 4: Сфигмоманометър (метод на Коротков)',
    maxPoints: 100,
  },
  {
    id: 5,
    shortTitle: 'Сърце и ЕКГ',
    fullTitle: 'Станция 5: Сърдечен цикъл, ЕКГ и кръвообращение',
    maxPoints: 100,
  },
];

export const PATIENT_CASES: PatientCase[] = [
  {
    id: 'athlete',
    code: 'П-104',
    name: 'Анна Петрова',
    age: 22,
    sex: 'Ж',
    profileTitle: 'Лекоатлетка · Профилактичен преглед',
    complaint: 'Няма оплаквания; явява се за годишен спортен медицински преглед.',
    smearProfile: {
      idealFocus: 64,
      rbcDensity: 'normal',
      wbcDensity: 'normal',
      pltDensity: 'normal',
      slideDiagnosisQuestion:
        'Какво показва микроскопската оценка на кръвната натривка при този пациент?',
      slideDiagnosisOptions: [
        'Нормална клетъчна морфология и съотношение на формени елементи',
        'Изразена левкоцитоза (остра бактериална инфекция)',
        'Тежка микроцитна анемия с намален брой еритроцити',
      ],
      correctSlideDiagnosisIdx: 0,
    },
    bloodGroup: {
      abo: 'A',
      rh: '+',
      label: 'A (II) Rh+',
      antiAReacts: true,
      antiBReacts: false,
      antiDReacts: true,
      compatibleDonors: ['A (II) Rh+', 'A (II) Rh-', '0 (I) Rh+', '0 (I) Rh-'],
      correctDonorOption: 'A (II) Rh+ или 0 (I) Rh+',
      donorOptions: [
        'A (II) Rh+ или 0 (I) Rh+',
        'Само B (III) Rh-',
        'AB (IV) Rh+ или B (III) Rh+',
      ],
    },
    biomarkers: [
      {
        id: 'rbc',
        name: 'Еритроцити',
        code: 'RBC',
        value: 4.7,
        unit: 'T/L',
        refMin: 3.9,
        refMax: 5.3,
        status: 'normal',
        note: 'Добър кислороден пренос',
      },
      {
        id: 'hgb',
        name: 'Хемоглобин',
        code: 'HGB',
        value: 141,
        unit: 'g/L',
        refMin: 120,
        refMax: 160,
        status: 'normal',
        note: 'Физиологична норма',
      },
      {
        id: 'wbc',
        name: 'Левкоцити',
        code: 'WBC',
        value: 6.2,
        unit: 'G/L',
        refMin: 4.0,
        refMax: 10.0,
        status: 'normal',
        note: 'Без данни за възпаление',
      },
      {
        id: 'plt',
        name: 'Тромбоцити',
        code: 'PLT',
        value: 265,
        unit: 'G/L',
        refMin: 150,
        refMax: 400,
        status: 'normal',
        note: 'Нормална хемостаза',
      },
      {
        id: 'chol',
        name: 'Общ холестерол',
        code: 'CHOL',
        value: 4.1,
        unit: 'mmol/L',
        refMin: 3.0,
        refMax: 5.2,
        status: 'normal',
        note: 'Оптимален липиден статус',
      },
      {
        id: 'crp',
        name: 'C-реактивен протеин',
        code: 'CRP',
        value: 1.2,
        unit: 'mg/L',
        refMin: 0,
        refMax: 5.0,
        status: 'normal',
        note: 'Липсва остра възпалителна реакция',
      },
    ],
    labDiagnosisQuestion: 'Кое заключение отговаря на лабораторния профил?',
    labDiagnosisOptions: [
      'Всички хематологични и биохимични показатели са в референтни граници',
      'Налична е дислипидемия и повишен възпалителен маркер CRP',
      'Установява се понижен хемоглобин с риск от хипоксия',
    ],
    correctLabDiagnosisIdx: 0,
    pulseRestBpm: 56,
    pulseExerciseBpm: 112,
    pulseRecoveryBpm: 62,
    pulseRhythm: 'rhythmic',
    pulseEvaluationQuestion:
      'Пулс в покой 56 уд/мин и бързо възстановяване след 20 клякания при спортист означават:',
    pulseEvaluationOptions: [
      'Добра сърдечна тренираност (физиологична спортна брадикардия и висок ударен обем)',
      'Тежка сърдечна недостатъчност',
      'Предсърдно мъждене и неадекватна адаптация',
    ],
    correctPulseEvaluationIdx: 0,
    systolicMmHg: 112,
    diastolicMmHg: 72,
    bpCategoryLabel: 'Оптимално АН (< 120/80)',
    bpCategoryOptions: [
      'Оптимално АН (< 120/80)',
      'Хипотония (< 90/60)',
      'Високо нормално АН (130–139 / 85–89)',
      'Артериална хипертония I степен (≥ 140/90)',
    ],
    correctBpCategoryIdx: 0,
  },
  {
    id: 'hypertension',
    code: 'П-218',
    name: 'Борис Димитров',
    age: 46,
    sex: 'М',
    profileTitle: 'Офисен служител · Главоболие и напрежение',
    complaint: 'Оплаква се от сутрешно тилно главоболие, заседнал начин на живот и стрес.',
    smearProfile: {
      idealFocus: 42,
      rbcDensity: 'normal',
      wbcDensity: 'elevated',
      pltDensity: 'normal',
      slideDiagnosisQuestion:
        'Какво наблюдавате при внимателно оглеждане на кръвната натривка?',
      slideDiagnosisOptions: [
        'Нормален брой еритроцити с леко увеличен брой бели кръвни клетки (левкоцити)',
        'Тежка тромбоцитопения без видими тромбоцити',
        'Критично нисък брой еритроцити (бледи хипохромни клетки)',
      ],
      correctSlideDiagnosisIdx: 0,
    },
    bloodGroup: {
      abo: '0',
      rh: '-',
      label: '0 (I) Rh-',
      antiAReacts: false,
      antiBReacts: false,
      antiDReacts: false,
      compatibleDonors: ['0 (I) Rh-'],
      correctDonorOption: 'Само 0 (I) Rh- (универсален донор, но приема само 0 Rh-)',
      donorOptions: [
        'Само 0 (I) Rh- (универсален донор, но приема само 0 Rh-)',
        'Всички кръвни групи (AB, A, B, 0)',
        'A (II) Rh+ или B (III) Rh+',
      ],
    },
    biomarkers: [
      {
        id: 'rbc',
        name: 'Еритроцити',
        code: 'RBC',
        value: 5.1,
        unit: 'T/L',
        refMin: 4.4,
        refMax: 5.9,
        status: 'normal',
        note: 'В референтна граница',
      },
      {
        id: 'hgb',
        name: 'Хемоглобин',
        code: 'HGB',
        value: 152,
        unit: 'g/L',
        refMin: 135,
        refMax: 175,
        status: 'normal',
        note: 'В референтна граница',
      },
      {
        id: 'wbc',
        name: 'Левкоцити',
        code: 'WBC',
        value: 11.4,
        unit: 'G/L',
        refMin: 4.0,
        refMax: 10.0,
        status: 'high',
        note: 'Лека левкоцитоза (реактивна)',
      },
      {
        id: 'plt',
        name: 'Тромбоцити',
        code: 'PLT',
        value: 290,
        unit: 'G/L',
        refMin: 150,
        refMax: 400,
        status: 'normal',
        note: 'Нормално кръвосъсирване',
      },
      {
        id: 'chol',
        name: 'Общ холестерол',
        code: 'CHOL',
        value: 6.5,
        unit: 'mmol/L',
        refMin: 3.0,
        refMax: 5.2,
        status: 'high',
        note: 'Повишен риск от атеросклероза',
      },
      {
        id: 'ldl',
        name: 'LDL-холестерол („лош“)',
        code: 'LDL',
        value: 4.4,
        unit: 'mmol/L',
        refMin: 0,
        refMax: 3.0,
        status: 'high',
        note: 'Натрупване на плаки в артериите',
      },
    ],
    labDiagnosisQuestion: 'Кой е основният сърдечносъдов рисков фактор в изследванията?',
    labDiagnosisOptions: [
      'Хиперхолестеролемия (висок общ и LDL-холестерол) с атеросклеротичен риск',
      'Тежка желязодефицитна анемия',
      'Остра хипогликемия и тромбоцитопения',
    ],
    correctLabDiagnosisIdx: 0,
    pulseRestBpm: 84,
    pulseExerciseBpm: 138,
    pulseRecoveryBpm: 106,
    pulseRhythm: 'rhythmic',
    pulseEvaluationQuestion:
      'Повишеният пулс в покой (84 уд/мин) и бавното възстановяване след клякания показват:',
    pulseEvaluationOptions: [
      'Намален функционален резерв и нужда от дозирано кардио натоварване',
      'Перфектна спортна адаптация',
      'Тежка хипотония',
    ],
    correctPulseEvaluationIdx: 0,
    systolicMmHg: 146,
    diastolicMmHg: 94,
    bpCategoryLabel: 'Артериална хипертония I степен (≥ 140/90)',
    bpCategoryOptions: [
      'Оптимално АН (< 120/80)',
      'Нормално АН (120–129 / 80–84)',
      'Артериална хипертония I степен (≥ 140/90)',
      'Хипотония (< 90/60)',
    ],
    correctBpCategoryIdx: 2,
  },
  {
    id: 'anemia',
    code: 'П-309',
    name: 'Елена Стоянова',
    age: 31,
    sex: 'Ж',
    profileTitle: 'Учителка · Отпадналост и замайване',
    complaint: 'Бърза умора при изкачване на стълби, бледост и леко замайване при ставане.',
    smearProfile: {
      idealFocus: 76,
      rbcDensity: 'low',
      wbcDensity: 'normal',
      pltDensity: 'normal',
      slideDiagnosisQuestion:
        'Каква особеност се забелязва в еритроцитите под микроскоп?',
      slideDiagnosisOptions: [
        'Понижена гъстота и по-бледи еритроцити (белег за нисък хемоглобин / анемия)',
        'Масивно струпване на левкоцити и нормални еритроцити',
        'Напълно нормална гъстота без промени',
      ],
      correctSlideDiagnosisIdx: 0,
    },
    bloodGroup: {
      abo: 'B',
      rh: '+',
      label: 'B (III) Rh+',
      antiAReacts: false,
      antiBReacts: true,
      antiDReacts: true,
      compatibleDonors: ['B (III) Rh+', 'B (III) Rh-', '0 (I) Rh+', '0 (I) Rh-'],
      correctDonorOption: 'B (III) Rh+ или 0 (I) Rh+',
      donorOptions: [
        'B (III) Rh+ или 0 (I) Rh+',
        'A (II) Rh+ или AB (IV) Rh+',
        'Само AB (IV) Rh-',
      ],
    },
    biomarkers: [
      {
        id: 'rbc',
        name: 'Еритроцити',
        code: 'RBC',
        value: 3.3,
        unit: 'T/L',
        refMin: 3.9,
        refMax: 5.3,
        status: 'low',
        note: 'Понижен брой еритроцити',
      },
      {
        id: 'hgb',
        name: 'Хемоглобин',
        code: 'HGB',
        value: 94,
        unit: 'g/L',
        refMin: 120,
        refMax: 160,
        status: 'low',
        note: 'Намален капацитет за пренос на O₂',
      },
      {
        id: 'fe',
        name: 'Серумно желязо',
        code: 'Fe',
        value: 6.1,
        unit: 'µmol/L',
        refMin: 10.7,
        refMax: 32.2,
        status: 'low',
        note: 'Железен дефицит',
      },
      {
        id: 'wbc',
        name: 'Левкоцити',
        code: 'WBC',
        value: 5.8,
        unit: 'G/L',
        refMin: 4.0,
        refMax: 10.0,
        status: 'normal',
        note: 'В референтна граница',
      },
      {
        id: 'plt',
        name: 'Тромбоцити',
        code: 'PLT',
        value: 245,
        unit: 'G/L',
        refMin: 150,
        refMax: 400,
        status: 'normal',
        note: 'Нормално кръвосъсирване',
      },
      {
        id: 'chol',
        name: 'Общ холестерол',
        code: 'CHOL',
        value: 4.3,
        unit: 'mmol/L',
        refMin: 3.0,
        refMax: 5.2,
        status: 'normal',
        note: 'В референтна граница',
      },
    ],
    labDiagnosisQuestion: 'Каква е клиничната интерпретация на кръвната картина?',
    labDiagnosisOptions: [
      'Желязодефицитна анемия (понижени RBC, хемоглобин и серумно желязо)',
      'Атеросклероза с висок холестерол',
      'Остра вирусна инфекция с левкопения',
    ],
    correctLabDiagnosisIdx: 0,
    pulseRestBpm: 94,
    pulseExerciseBpm: 146,
    pulseRecoveryBpm: 118,
    pulseRhythm: 'rhythmic',
    pulseEvaluationQuestion:
      'Защо сърцето на пациента бие по-учестено в покой (94 уд/мин)?',
    pulseEvaluationOptions: [
      'Компенсаторна тахикардия — сърцето изпомпва по-бързо кръвта заради по-ниския хемоглобин',
      'Поради прекалено високо кръвно налягане',
      'Заради повишен брой тромбоцити',
    ],
    correctPulseEvaluationIdx: 0,
    systolicMmHg: 92,
    diastolicMmHg: 58,
    bpCategoryLabel: 'Хипотония (понижено АН ≤ 95/60)',
    bpCategoryOptions: [
      'Оптимално АН (< 120/80)',
      'Хипотония (понижено АН ≤ 95/60)',
      'Високо нормално АН (130–139 / 85–89)',
      'Артериална хипертония I степен (≥ 140/90)',
    ],
    correctBpCategoryIdx: 1,
  },
];

export interface CellStructureTask {
  id: string;
  cellName: string;
  latinName: string;
  question: string;
  options: string[];
  correctIdx: number;
}

export const CELL_THEORY_TASKS: CellStructureTask[] = [
  {
    id: 'rbc-fn',
    cellName: 'Еритроцити',
    latinName: 'Червени кръвни клетки',
    question: 'Коя структурна особеност на зрелите еритроцити увеличава обема за хемоглобин?',
    options: [
      'Двойновдлъбната форма и липса на клетъчно ядро',
      'Сегментирано ядро и способност за амебовидно движение',
      'Гранули с ензими за кръвосъсирване',
    ],
    correctIdx: 0,
  },
  {
    id: 'wbc-fn',
    cellName: 'Левкоцити',
    latinName: 'Бели кръвни клетки',
    question: 'Каква е основната защитна функция на левкоцитите (неутрофили и лимфоцити)?',
    options: [
      'Имунна защита — фагоцитоза на бактерии и синтез на антитела',
      'Пренос на кислород от алвеолите към тъканите',
      'Поддържане на осмотичното налягане в плазмата',
    ],
    correctIdx: 0,
  },
  {
    id: 'plt-fn',
    cellName: 'Тромбоцити',
    latinName: 'Кръвни плочки',
    question: 'В кой жизненоважен процес участват тромбоцитите при увреждане на кръвоносен съд?',
    options: [
      'Хемостаза и кръвосъсирване (образуване на тромбоцитна запушалка и фибрин)',
      'Транспорт на въглероден диоксид под формата на карбоксихемоглобин',
      'Отделяне на хормона адреналин',
    ],
    correctIdx: 0,
  },
];

export interface CirculationNode {
  id: string;
  label: string;
  bloodType: 'venous' | 'arterial' | 'exchange';
  hint: string;
}

export const CIRCULATION_SEQUENCE: CirculationNode[] = [
  {
    id: 'rv',
    label: 'Дясна камера',
    bloodType: 'venous',
    hint: 'Изтласква венозна кръв към белите дробове',
  },
  {
    id: 'pa',
    label: 'Белодробна артерия',
    bloodType: 'venous',
    hint: 'Единствената артерия, носеща венозна кръв',
  },
  {
    id: 'lungs',
    label: 'Бели дробове (алвеоли)',
    bloodType: 'exchange',
    hint: 'Отдава CO₂ и насища кръвта с O₂',
  },
  {
    id: 'pv',
    label: 'Белодробни вени',
    bloodType: 'arterial',
    hint: 'Връщат артериална (обогатена на O₂) кръв към сърцето',
  },
  {
    id: 'la',
    label: 'Ляво предсърдие',
    bloodType: 'arterial',
    hint: 'Приема артериалната кръв от малкия кръг',
  },
  {
    id: 'lv',
    label: 'Лява камера',
    bloodType: 'arterial',
    hint: 'Най-мощният миокард — дава начало на големия кръг',
  },
  {
    id: 'aorta',
    label: 'Аорта → Тъкани и органи',
    bloodType: 'arterial',
    hint: 'Разпределя кислород и хранителни вещества по тялото',
  },
];

export interface EcgPhaseQuestion {
  id: string;
  phaseName: string;
  duration: string;
  prompt: string;
  options: string[];
  correctIdx: number;
}

export const ECG_PHASE_QUESTIONS: EcgPhaseQuestion[] = [
  {
    id: 'p-wave',
    phaseName: 'Систола на предсърдията (0.1 s)',
    duration: '0.1 s',
    prompt: 'Коя вълна на ЕКГ отразява възбуждането и съкращението на предсърдията?',
    options: ['P зъбец (АВ клапи отворени)', 'QRS комплекс (АВ клапи затворени)', 'T вълна (Обща диастола)'],
    correctIdx: 0,
  },
  {
    id: 'qrs-wave',
    phaseName: 'Систола на камерите (0.3 s)',
    duration: '0.3 s',
    prompt: 'Какво е състоянието на сърдечните клапи по време на QRS комплекса и изтласкването?',
    options: [
      'Атриовентрикуларните клапи са затворени (I тон), полулунните са отворени',
      'Атриовентрикуларните клапи са отворени, полулунните са затворени',
      'Всички клапи са напълно отворени едновременно',
    ],
    correctIdx: 0,
  },
  {
    id: 't-wave',
    phaseName: 'Обща диастола (0.4 s)',
    duration: '0.4 s',
    prompt: 'Какво се случва със сърдечните кухини по време на общата диастола (след T вълната)?',
    options: [
      'Миокардът се отпуска, полулунните клапи се затварят (II тон) и сърцето се пълни пасивно',
      'Камерите изтласкват кръв в аортата под максимално налягане',
      'Предсърдията се съкращават рязко при затворени АВ клапи',
    ],
    correctIdx: 0,
  },
];
