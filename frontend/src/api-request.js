// The deadline includes reading JSON, not just receiving response headers.
export async function fetchJson(url,options={},timeoutMs=30000,{fetchImpl=globalThis.fetch}={}){
 const controller=new AbortController();let timer;
 const timeout=()=>Object.assign(Error('Сервер долго не отвечает. Попробуйте ещё раз'),{status:0,code:'NETWORK_TIMEOUT'});
 // Some browser/network failures never settle fetch(), even after abort().
 // The UI deadline must not depend on the browser honouring cancellation.
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(timeout());},timeoutMs);});
 try{
  return await Promise.race([deadline,(async()=>{
  const res=await fetchImpl(url,{...options,signal:controller.signal});let data;
  try{data=res.status===204?{}:await res.json();}
  catch(error){if(controller.signal.aborted)throw error;if(res.ok)throw Object.assign(Error('Сервер вернул неподходящий ответ. Обновите страницу или проверьте соединение.'),{status:502});data={};}
  return {res,data};
  })()]);
 }catch(error){if(controller.signal.aborted)throw timeout();throw error;}
 finally{clearTimeout(timer);}
}
