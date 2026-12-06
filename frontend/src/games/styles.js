export const EXERCISE_STYLES = [
  { id: 'original', label: 'Оригинальный', description: 'Спокойный зелёный, знакомый вид' },
  { id: 'color', label: 'Яркие карточки', description: 'Кобальт, коралл и цветные акценты' },
  { id: 'night', label: 'Ночной', description: 'Тёмное поле и светящиеся акценты' },
  { id: 'paper', label: 'Тёплая бумага', description: 'Кремовая бумага и терракота' },
];
export const exerciseStyle = value => EXERCISE_STYLES.some(s => s.id === value) ? value : 'original';
