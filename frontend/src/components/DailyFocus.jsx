import {Link,Icon} from '../ui';
import {time} from '../format';
import {teachingFocus} from '../teacher-assistance.js';
export default function DailyFocus({dashboard:d}) {
  const {primary:action,others}=teachingFocus(d);
  return <section className="daily-focus daily-focus-assistant" aria-label="Следующее действие преподавателя"><div className="daily-focus-copy"><span className="focus-kicker">{action.label}{action.lesson?' · '+time(action.lesson.starts_at):''}</span><h2>{action.title}</h2><p>{action.text}</p>{action.lesson?.previous?.topic&&<p className="focus-context">В прошлый раз: {action.lesson.previous.topic}</p>}<Link className="btn btn-light" to={action.href}><Icon name={action.icon}/>{action.cta}</Link></div>{others.length>0&&<div className="daily-focus-queue" aria-label="Также требует внимания">{others.map(item=><Link key={item.kind} to={item.href}><Icon name={item.icon}/><span><small>{item.label}</small><b>{item.title}</b><span>{item.text}</span></span><span aria-hidden="true">↗</span></Link>)}</div>}</section>;
}
