// One controller per room. Stream failures fall back to bounded HTTP reads;
// mutations are never automatically repeated.
export function createQuizSync({read,stream,onSnapshot,onStatus=()=>{},onError=()=>{},now=Date.now,pollMs=2000,idleMs=12000,retryMs=600}){
 let stopped=false,fatal=false,epoch=0,readEpoch=0,inflight=null,abort=null,retry,tick,backoff=retryMs,lastStream=0,lastState=0,streamReady=false,revision=-1,serverTime=-1,status='';
 const setStatus=next=>{if(!stopped&&status!==next){status=next;onStatus(next);}};
 const accept=next=>{
  if(stopped)return;const rev=Number(next.revision),at=Date.parse(next.server_now);
  if(rev<revision||rev===revision&&Number.isFinite(at)&&at<serverTime)return;
  revision=rev;serverTime=Number.isFinite(at)?at:serverTime;lastState=now();onSnapshot(next);onError(null);
 };
 const denied=e=>{if([401,403,404].includes(e?.status)){fatal=true;epoch++;abort?.abort();clearTimeout(retry);setStatus('denied');onError(e);return true;}return false;};
 const refresh=async(force=true)=>{
  if(stopped)return;
  if(fatal&&!force)return;if(force)fatal=false;
  if(inflight&&!force)return inflight.promise;
  const seq=++readEpoch;
  const promise=(async()=>{try{const snapshot=await Promise.resolve().then(read);if(stopped||seq!==readEpoch)return;accept(snapshot);setStatus(streamReady?'live':'poll');}
   catch(error){if(!stopped&&seq===readEpoch&&!denied(error)){setStatus('reconnecting');onError(error);}}
   finally{if(inflight?.seq===seq)inflight=null;}
  })();inflight={seq,promise};return promise;
 };
 const schedule=()=>{clearTimeout(retry);if(!stopped&&!fatal){retry=setTimeout(connect,backoff);backoff=Math.min(8000,backoff*2);}};
 const connect=()=>{
  if(stopped||fatal)return;clearTimeout(retry);const generation=++epoch;abort?.abort();const owned=new AbortController();abort=owned;lastStream=now();streamReady=false;
  Promise.resolve().then(()=>stream(owned.signal,next=>{if(stopped||generation!==epoch)return;lastStream=now();streamReady=true;backoff=retryMs;accept(next);setStatus('live');},()=>{if(generation===epoch)lastStream=now();})).then(()=>{
   if(!stopped&&generation===epoch){streamReady=false;setStatus('poll');schedule();}
  }).catch(error=>{if(stopped||generation!==epoch)return;streamReady=false;if(!denied(error)){setStatus('poll');void refresh(false);schedule();}});
 };
 const pulse=()=>{
  if(stopped||fatal)return;
  if(abort&&now()-lastStream>idleMs){epoch++;abort.abort();abort=null;streamReady=false;setStatus('reconnecting');schedule();}
  if(!streamReady||now()-lastState>idleMs)void refresh(false);
 };
 setStatus('connecting');void refresh(false);connect();tick=setInterval(pulse,pollMs);
 return {
  refresh,
  resume(){if(stopped)return;fatal=false;backoff=retryMs;void refresh(true);connect();},
  stop(){stopped=true;epoch++;readEpoch++;abort?.abort();clearInterval(tick);clearTimeout(retry);},
 };
}
