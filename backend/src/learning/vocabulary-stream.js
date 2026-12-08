'use strict';
const hub=require('./vocabulary-live-hub'),live=require('./vocabulary-live'),{authenticate}=require('../middleware/auth');
const streams=new Map();
async function currentUser(headers){
 let user,error,passed=false;const req={headers};
 await authenticate(req,{status(n){this.code=n;return this;},json(b){error=Object.assign(Error(b.error),{status:this.code});return this;}},e=>{error=e;passed=true;user=req.user;});
 if(error)throw error;if(!passed||!user)throw Object.assign(Error('Войдите снова'),{status:401});
 if(user.must_change_password)throw Object.assign(Error('Смените временный пароль'),{status:403});
 await require('../services/guardians').assertAllowed(user);return user;
}
async function stream(req,res,id,studentId){
 const first=await live.snapshot(req.user,id,studentId),uid=req.user.id;
 if((streams.get(uid)||0)>=4||[...streams.values()].reduce((a,b)=>a+b,0)>=300)return res.status(429).json({error:'Закройте лишние вкладки онлайн-проверки'});
 streams.set(uid,(streams.get(uid)||0)+1);let closed=false,busy=false,again=false,timer,deadline,unsubscribe;
 const cleanup=()=>{if(closed)return;closed=true;clearInterval(timer);clearTimeout(deadline);unsubscribe?.();const n=(streams.get(uid)||1)-1;if(n)streams.set(uid,n);else streams.delete(uid);};
 res.status(200).set({'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();res.on('close',cleanup);
 const emit=next=>{
  if(closed)return;if(res.writableLength>2e6){cleanup();res.end();return;}
  res.write(`event: snapshot\ndata: ${JSON.stringify(next)}\n\n`);
  clearTimeout(deadline);
  if(next.status==='question'&&next.deadline){const wait=new Date(next.deadline)-new Date(next.server_now);deadline=setTimeout(()=>refresh(),Math.max(20,wait+15));deadline.unref();}
 };
 const refresh=async()=>{if(closed)return;if(busy){again=true;return;}busy=true;
  try{const user=await currentUser(req.headers);emit(await live.snapshot(user,id,studentId));}
  catch(e){if(!closed){res.write(`event: access-error\ndata: ${JSON.stringify({error:e.status?e.message:'Связь с сервером прервана',status:e.status||503})}\n\n`);cleanup();res.end();}}
  finally{busy=false;if(again&&!closed){again=false;void refresh();}}
 };
 emit(first);
 unsubscribe=await hub.subscribe(id,refresh);if(closed){unsubscribe();return;}
 // The second read closes the gap between the first snapshot and LISTEN.
 await refresh();if(closed)return;
 timer=setInterval(()=>{if(!closed){res.write(': heartbeat\n\n');void refresh();}},5000);timer.unref();
}
module.exports={stream};
