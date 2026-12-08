import {Children,isValidElement,useId,useLayoutEffect,useRef,useState} from 'react';

const textOf=node=>typeof node==='string'||typeof node==='number'?String(node):Array.isArray(node)?node.map(textOf).join(''):isValidElement(node)?textOf(node.props.children):'';
function optionsOf(children,group='',disabled=false){return Children.toArray(children).flatMap(node=>{
 if(!isValidElement(node))return [];
 if(node.type==='option')return [{value:String(node.props.value??textOf(node.props.children)),text:textOf(node.props.children),disabled:disabled||Boolean(node.props.disabled),group}];
 return optionsOf(node.props.children,node.type==='optgroup'?node.props.label:group,disabled||Boolean(node.props.disabled));
});}
const match=(text,query)=>text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().includes(query.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase());

export default function SmartSelect({children,value,onChange,disabled=false,required=false,id:providedId,className='select',placeholder='Выберите вариант',anchorRef,...props}){
 const generated=useId(),id=providedId||'select-'+generated,button=useRef(null),native=useRef(null),panel=useRef(null),search=useRef(null),reveal=useRef(false);
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[active,setActive]=useState(0),[position,setPosition]=useState({}),[invalid,setInvalid]=useState(false);
 const options=optionsOf(children),chosen=options.find(o=>o.value===String(value??'')),visible=options.filter(o=>match(o.text+' '+o.group,query));
 const available=visible.map((o,i)=>o.disabled?-1:i).filter(i=>i>=0),capable=typeof HTMLElement!=='undefined'&&typeof HTMLElement.prototype.showPopover==='function';
 const close=(focus=true)=>{setOpen(false);if(focus)button.current?.focus({preventScroll:true});};
 const choose=o=>{if(!o||o.disabled)return;native.current.value=o.value;onChange?.({target:native.current,currentTarget:native.current});setInvalid(false);close();};
 const show=()=>{if(disabled)return;reveal.current=true;setQuery('');setActive(Math.max(0,options.findIndex(o=>o.value===String(value??''))));setOpen(true);};
 useLayoutEffect(()=>{
  if(!capable||!panel.current)return;
  const menu=panel.current;
  if(!open){if(menu.matches(':popover-open'))menu.hidePopover();return;}
  const place=()=>{const r=(anchorRef?.current||button.current).getBoundingClientRect(),below=innerHeight-r.bottom-16,above=below<220&&r.top>below,maxHeight=Math.min(360,Math.max(120,above?r.top-24:below)),width=Math.min(Math.max(r.width,260),innerWidth-24);setPosition({position:'fixed',left:Math.max(12,Math.min(r.left,innerWidth-width-12)),top:above?Math.max(12,r.top-maxHeight-8):r.bottom+8,width,maxHeight});};
  place();if(!menu.matches(':popover-open'))menu.showPopover();
  const frame=requestAnimationFrame(()=>{if(options.length>7)search.current?.focus({preventScroll:true});});
  const outside=e=>{if(!button.current.contains(e.target)&&!menu.contains(e.target))close(false);};
  const scroll=e=>{if(!menu.contains(e.target))place();};
  document.addEventListener('pointerdown',outside);window.addEventListener('resize',place);window.addEventListener('scroll',scroll,true);
  return()=>{cancelAnimationFrame(frame);document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',place);window.removeEventListener('scroll',scroll,true);if(menu.matches(':popover-open'))menu.hidePopover();};
 },[open,capable]);
 useLayoutEffect(()=>{if(!open||!reveal.current)return;reveal.current=false;const item=panel.current?.querySelector(`[data-option-index="${active}"]`),list=panel.current?.querySelector('.smart-select-options');if(!item||!list)return;const a=item.getBoundingClientRect(),b=list.getBoundingClientRect();if(a.top<b.top)list.scrollTop-=b.top-a.top;else if(a.bottom>b.bottom)list.scrollTop+=a.bottom-b.bottom;},[active,open,query]);
 const keys=e=>{
  if(!open){if(['ArrowDown','ArrowUp','Enter',' '].includes(e.key)){e.preventDefault();show();}return;}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
  if(e.key==='Tab'){
   const scope=button.current.closest('[role="dialog"]')||document,controls=[...scope.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')].filter(x=>x.tabIndex>=0&&!x.disabled&&x.getClientRects().length&&!panel.current.contains(x)),i=controls.indexOf(button.current),next=controls[i+(e.shiftKey?-1:1)];
   if(next){e.preventDefault();e.stopPropagation();close(false);next.focus();}else close();return;
  }
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
   if((e.key==='Home'||e.key==='End')&&e.target===search.current&&!e.ctrlKey)return;
   e.preventDefault();reveal.current=true;const index=available.indexOf(active),next=e.key==='Home'?available[0]:e.key==='End'?available.at(-1):available[(index+(e.key==='ArrowDown'?1:-1)+available.length)%available.length];setActive(next??-1);
  }else if(e.key==='Enter'){e.preventDefault();choose(visible[active]);}
 };
 if(!capable)return <select {...props} id={id} className={className} value={value??''} onChange={onChange} disabled={disabled} required={required}>{children}</select>;
 const nativeProps=Object.fromEntries(Object.entries(props).filter(([key])=>!key.startsWith('aria-')));
 return <span className="smart-select" data-smart-select>
  <button {...Object.fromEntries(Object.entries(props).filter(([key])=>key.startsWith('aria-')))} id={id} ref={button} type="button" role="combobox" className={`${className} smart-select-trigger`} disabled={disabled} aria-expanded={open} aria-controls={id+'-list'} aria-haspopup="listbox" aria-required={required||undefined} aria-invalid={invalid||undefined} aria-activedescendant={open&&visible[active]?id+'-option-'+active:undefined} onClick={()=>open?close():show()} onKeyDown={keys}><span>{chosen?.text||placeholder}</span><span className="smart-chevron" aria-hidden="true"/></button>
  <select {...nativeProps} ref={native} className="smart-native" tabIndex={-1} aria-hidden="true" value={value??''} onChange={onChange} disabled={disabled} required={required} onInvalid={e=>{e.preventDefault();setInvalid(true);show();button.current.focus();}}>{children}</select>
  <div ref={panel} popover="manual" className="smart-select-panel" style={position} onKeyDown={keys}>
   {options.length>7&&<div className="smart-select-search"><input ref={search} type="search" className="input" value={query} aria-label="Поиск вариантов" placeholder="Найти в списке…" aria-controls={id+'-list'} onChange={e=>{reveal.current=true;setQuery(e.target.value);setActive(0);}}/></div>}
   <div role="listbox" id={id+'-list'} aria-label={props['aria-label']||'Варианты выбора'} className="smart-select-options">
    {!visible.length&&<p className="smart-select-empty" role="status">Подходящих вариантов нет</p>}
    {visible.map((o,i)=><div key={o.value+':'+i}>{o.group&&(i===0||visible[i-1].group!==o.group)&&<div className="smart-select-group">{o.group}</div>}<button id={id+'-option-'+i} data-option-index={i} type="button" role="option" aria-selected={o.value===String(value??'')} aria-disabled={o.disabled||undefined} disabled={o.disabled} tabIndex={-1} className={active===i?'active':''} onPointerMove={e=>{if(e.pointerType!=='touch'&&(e.movementX||e.movementY)){reveal.current=false;setActive(i);}}} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(o)}><span>{o.text}</span>{o.value===String(value??'')&&<span aria-hidden="true">✓</span>}</button></div>)}
   </div><div className="smart-select-footer">↑ ↓ выбрать · Enter подтвердить · Esc закрыть</div>
  </div>
  {invalid&&<span className="smart-select-error" role="alert">Выберите вариант из списка</span>}
 </span>;
}
SmartSelect.fieldControl=true;
