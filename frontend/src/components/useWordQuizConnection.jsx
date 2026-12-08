import {useCallback,useEffect,useRef,useState} from 'react';
import {api} from '../api';
import {createQuizSync} from '../quiz-sync.js';
import {streamWordQuiz} from './word-quiz-transport.js';

export default function useWordQuizConnection(id,studentId){
 const [state,setState]=useState(null),[error,setError]=useState(null),[network,setNetwork]=useState('connecting'),controller=useRef(null);
 useEffect(()=>{
  setState(null);setError(null);setNetwork('connecting');
  const sync=createQuizSync({read:()=>api.wordQuiz(id,studentId),stream:(signal,snapshot,alive)=>streamWordQuiz(id,studentId,signal,snapshot,alive),onSnapshot:setState,onError:setError,onStatus:setNetwork});controller.current=sync;
  const visible=()=>{if(document.visibilityState!=='hidden')sync.resume();};
  window.addEventListener('online',visible);window.addEventListener('focus',visible);document.addEventListener('visibilitychange',visible);
  return()=>{sync.stop();if(controller.current===sync)controller.current=null;window.removeEventListener('online',visible);window.removeEventListener('focus',visible);document.removeEventListener('visibilitychange',visible);};
 },[id,studentId]);
 const refresh=useCallback(()=>controller.current?.refresh(true),[]);
 return {state,error,network,refresh};
}
