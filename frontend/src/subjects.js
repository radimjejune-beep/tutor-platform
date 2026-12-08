import {useContext} from 'react';
import {StudySubjectContext} from './study-context';
// subjects.js — предметы: от предмета зависят словарь или термины, озвучка, подсказки
import { useAuth } from './auth';
import { setSpeechLang } from './components/Vocab';

// Иностранные языки: словарь «слово — перевод», карточки и озвучка
const LANGS = {
  'Английский язык': { code: 'EN', speech: 'en-GB', write: 'по-английски' },
  'Турецкий язык': { code: 'TR', speech: 'tr-TR', write: 'по-турецки' },
  'Немецкий язык': { code: 'DE', speech: 'de-DE', write: 'по-немецки' },
  'Французский язык': { code: 'FR', speech: 'fr-FR', write: 'по-французски' },
  'Испанский язык': { code: 'ES', speech: 'es-ES', write: 'по-испански' },
  'Итальянский язык': { code: 'IT', speech: 'it-IT', write: 'по-итальянски' },
  'Китайский язык': { code: 'ZH', speech: 'zh-CN', write: 'по-китайски' },
  'Корейский язык': { code: 'KO', speech: 'ko-KR', write: 'по-корейски' },
  'Японский язык': { code: 'JA', speech: 'ja-JP', write: 'по-японски' },
  'Русский как иностранный': { code: 'RU', speech: 'ru-RU', write: 'по-русски' },
};

export const SUBJECTS = [
  ...Object.keys(LANGS),
  'Математика', 'Физика', 'Химия', 'Биология', 'Информатика', 'Русский язык', 'Литература',
  'История', 'Обществознание', 'География', 'Право', 'Экономика', 'Начальная школа', 'Подготовка к школе', 'Музыка', 'Рисование',
];

// Есть ли для предмета банк заданий (учебники с готовыми заданиями)
export function hasBank(subject) {
  const s = String(subject || 'Английский язык');
  return /англ|франц|матем|геометр|алгебр/i.test(s);
}

// Всё, что зависит от предмета, в одном месте
export function subjectInfo(name) {
  const subject = name || 'Английский язык';
  // Свой язык, которого нет в списке («Польский язык»): тоже словарь, но без озвучки
  const lang = LANGS[subject] || (/язык/i.test(subject) && !/^русский язык$/i.test(subject) ? { code: '', speech: null, write: 'на изучаемом языке' } : null);
  if (lang) {
    return {
      subject, isLang: true, english: subject === 'Английский язык', speech: lang.speech,
      vocabTitle: 'Словарь', item: ['слово', 'слова', 'слов'], meaning: 'перевод', Meaning: 'Перевод',
      dirs: lang.code ? [`${lang.code} → RU`, `RU → ${lang.code}`] : ['Слово → перевод', 'Перевод → слово'],
      prompts: { choose: 'Выберите перевод', type: `Напишите ${lang.write}`, gap: 'Вставьте слово в предложение', listen: 'Послушайте и выберите слово' },
      addHint: 'Слово - перевод - пример. Перевод и пример можно не писать',
      placeholders: { level: 'A2', textbook: 'Учебник, например Speakout A1', goal: 'Свободно говорить в поездках' },
      ...LANG_WORDS,
      pasteExample: 'keen on\tувлекаться\nproud of\tгордиться\nget on well with\tладить с\n\nМожно и так: keen on - увлекаться',
      lessonExample: 'hurry up - поторопиться\nbe late - опоздать',
      about: 'Преподаю язык 5 лет. Готовлю к ОГЭ и ЕГЭ, занимаюсь с детьми с 8 лет. Уроки онлайн, в игровой форме.',
      formulas: false,
    };
  }
  return {
    subject, isLang: false, english: false, speech: null,
    vocabTitle: 'Термины', item: ['термин', 'термина', 'терминов'], meaning: 'определение', Meaning: 'Определение',
    dirs: ['Термин → определение', 'Определение → термин'],
    prompts: { choose: 'Выберите определение', type: 'Напишите термин', gap: 'Вставьте термин в предложение', listen: 'Выберите термин' },
    addHint: 'Термин - определение - пример. Определение и пример можно не писать',
    placeholders: { level: '9 класс', textbook: 'Учебник или программа', goal: 'ОГЭ на 5' },
    ...TERM_WORDS,
    pasteExample: (EXAMPLES[subject] || EXAMPLES._) + '\n\nМожно разделять тире, табуляцией или запятой',
    lessonExample: EXAMPLES[subject] || EXAMPLES._,
    about: `Преподаю ${subject.toLowerCase()} 5 лет. Готовлю к ОГЭ и ЕГЭ, объясняю с нуля и до олимпиадного уровня. Уроки онлайн.`,
    formulas: FORMULA_SUBJECTS.includes(subject),
  };
}

// Слова, которые меняются от предмета: «слово и перевод» у языков, «термин и определение» у остальных
const LANG_WORDS = {
  itemIns: 'словом', meaningIns: 'переводом', meaningGen: 'перевода', items: 'слова', Items: 'Слова',
  myVocab: 'Мой словарь', toVocab: 'в словарь', inVocab: 'в словаре', ofVocab: 'словаря', vocabLower: 'словарь',
};
const TERM_WORDS = {
  itemIns: 'термином', meaningIns: 'определением', meaningGen: 'определения', items: 'термины', Items: 'Термины',
  myVocab: 'Мои термины', toVocab: 'в мои термины', inVocab: 'в моих терминах', ofVocab: 'терминов', vocabLower: 'термины',
};
// Предметы, где в заданиях нужны формулы: дроби, степени, корни, индексы
const FORMULA_SUBJECTS = ['Математика', 'Физика', 'Химия', 'Информатика', 'Экономика', 'Начальная школа'];
const EXAMPLES = {
  'Математика': 'производная - скорость изменения функции\nбиссектриса - луч, который делит угол пополам',
  'Физика': 'сила тока - заряд, проходящий через проводник за единицу времени\nимпульс - произведение массы тела на его скорость',
  'Химия': 'валентность - способность атома образовывать химические связи\nкатализатор - вещество, ускоряющее реакцию',
  'Биология': 'фотосинтез - образование органических веществ на свету\nмитоз - деление клетки с сохранением числа хромосом',
  'История': '1861 - отмена крепостного права\nопричнина - политика Ивана Грозного в 1565-1572 годах',
  'Обществознание': 'инфляция - рост общего уровня цен\nсуверенитет - независимость государства во внутренних и внешних делах',
  'Русский язык': 'причастие - особая форма глагола, отвечает на вопрос «какой?»\nдеепричастие - отвечает на вопросы «что делая?», «что сделав?»',
  'Литература': 'эпитет - образное определение\nметафора - скрытое сравнение',
  'География': 'муссон - ветер, меняющий направление по сезонам\nдельта - низменность в устье реки',
  _: 'термин - определение\nещё термин - его определение',
};

// Предмет текущего ученика (если задан) или репетитора
export function useSubject(studentSubject) {
  const { user, students } = useAuth() || {};
  const study=useContext(StudySubjectContext);
  const info = subjectInfo(studentSubject || study?.subject || (students?.length === 1 ? students[0].subject : null) || user?.subject);
  setSpeechLang(info.speech);
  return info;
}
