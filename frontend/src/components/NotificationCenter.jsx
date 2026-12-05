import {createContext,useCallback,useEffect,useRef,useState} from 'react';
import {api} from '../api';
import {BRAND} from '../config';
import {useToast} from '../ui';

export const NotificationContext=createContext(null);
export default function NotificationCenter({path,children}){
 const [unread,setUnread]=useState(0),[items,setItems]=useState(null),[error,setError]=useState(''),[openId,setOpenId]=useState(null),[marking,setMarking]=useState(false);
 const epoch=useRef(0),countFlight=useRef(null),listFlight=useRef(null),mutation=useRef(false),toast=useToast();
 const refresh=useCallback(()=>{
  if(countFlight.current)return countFlight.current;
  const version=epoch.current;
  const task=api.unreadCount().then(r=>{if(version===epoch.current)setUnread(r.unread);}).catch(()=>{}).finally(()=>{if(countFlight.current===task)countFlight.current=null;});
  countFlight.current=task;return task;
 },[]);
 const loadItems=useCallback(()=>{
  if(listFlight.current)return listFlight.current;
  const version=epoch.current;setError('');
  const task=api.notifications().then(r=>{if(version===epoch.current){setItems(r.items);setUnread(r.unread);}}).catch(e=>{if(version===epoch.current)setError(e.message||'Не удалось загрузить уведомления.');}).finally(()=>{if(listFlight.current===task)listFlight.current=null;});
  listFlight.current=task;return task;
 },[]);
 const mark=async options=>{
  if(mutation.current)return;
  mutation.current=true;epoch.current++;setMarking(true);setError('');
  try{
   await api.markRead(options);const readAt=new Date().toISOString();
   setItems(list=>(list||[]).map(n=>options.all||options.ids.includes(n.id)?{...n,read_at:n.read_at||readAt}:n));
   setUnread(n=>options.all?0:Math.max(0,n-options.ids.length));
  }catch(e){setError(e.message);toast(e.message||'Не удалось отметить уведомления','error');}
  finally{mutation.current=false;epoch.current++;countFlight.current=null;listFlight.current=null;setMarking(false);refresh();}
 };
 useEffect(()=>()=>{epoch.current++;countFlight.current=null;listFlight.current=null;},[]);
 useEffect(()=>{refresh();},[path,refresh]);
 useEffect(()=>{const visible=()=>{if(document.visibilityState!=='hidden')refresh();},timer=setInterval(visible,60000);document.addEventListener('visibilitychange',visible);window.addEventListener('online',visible);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visible);window.removeEventListener('online',visible);};},[refresh]);
 useEffect(()=>{document.title=unread?`(${unread}) ${BRAND.name}`:BRAND.name;},[unread]);
 return <NotificationContext.Provider value={{unread,items,error,openId,setOpenId,loadItems,marking,readOne:n=>n.read_at?Promise.resolve():mark({ids:[n.id]}),readAll:()=>mark({all:true})}}>{children}</NotificationContext.Provider>;
}
