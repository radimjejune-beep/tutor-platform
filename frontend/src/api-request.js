// The deadline includes reading JSON, not just receiving response headers.
export async function fetchJson(url,options={},timeoutMs=30000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const res=await fetch(url,{...options,signal:controller.signal});let data;
  try{data=res.status===204?{}:await res.json();}
  catch(error){if(controller.signal.aborted)throw error;if(res.ok)throw Object.assign(Error('Сервер вернул неподходящий ответ. Обновите страницу или проверьте соединение.'),{status:502});data={};}
  return {res,data};
 }catch(error){if(controller.signal.aborted)throw Object.assign(Error('Сервер долго не отвечает. Попробуйте ещё раз'),{status:0});throw error;}
 finally{clearTimeout(timer);}
}
