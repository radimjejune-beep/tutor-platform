export function grammarLanguage(subject) {
  const value = String(subject || '').trim();
  if (/англ|^english$/i.test(value)) return 'Английский язык';
  if (/франц|^french$|^fran[çc]ais$/i.test(value)) return 'Французский язык';
  return null;
}
export function subjectNavigation(nav, subject, teacher = false) {
  return nav.map(item => item.to === '/grammar' && !grammarLanguage(subject) ? { ...item, to: '/notebook', label: teacher ? 'Мои объяснения' : 'Моя тетрадь' } : item);
}
export function availableSubjects(userSubject, students = []) {
  return [...new Set([userSubject, ...students.map(s => s.subject)].map(s => String(s || '').trim()).filter(Boolean))];
}
