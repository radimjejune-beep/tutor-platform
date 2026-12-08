import { API_BASE, getToken } from '../api';

export async function streamWordQuiz(id,studentId,signal,onSnapshot,onAlive){
 const query=studentId?'?student_id='+encodeURIComponent(studentId):'';
 const response=await fetch(`${API_BASE}/api/vocabulary-live/${id}/stream${query}`,{headers:{Authorization:`Bearer ${getToken()}`,Accept:'text/event-stream'},signal,cache:'no-store'});
 if(!response.ok){const body=await response.json().catch(()=>({}));throw Object.assign(Error(body.error||'Не удалось подключить онлайн-проверку'),{status:response.status});}
 if(!response.headers.get('content-type')?.includes('text/event-stream')||!response.body?.getReader)throw Error('Переходим на резервное обновление');
 const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
 try{while(!signal.aborted){const {value,done}=await reader.read();if(done)throw Error('Соединение закрыто');onAlive();buffer+=decoder.decode(value,{stream:true});if(buffer.length>2e6)throw Error('Ответ слишком большой');
  let match;while((match=/\r?\n\r?\n/.exec(buffer))){const frame=buffer.slice(0,match.index).replace(/\r\n/g,'\n');buffer=buffer.slice(match.index+match[0].length);const type=frame.split('\n').find(s=>s.startsWith('event:'))?.slice(6).trim(),data=frame.split('\n').filter(s=>s.startsWith('data:')).map(s=>s.slice(5).trimStart()).join('\n');if(!data)continue;const parsed=JSON.parse(data);if(type==='snapshot')onSnapshot(parsed);else if(type==='access-error')throw Object.assign(Error(parsed.error),{status:parsed.status});}
 }}finally{void reader.cancel().catch(()=>{});}
}
