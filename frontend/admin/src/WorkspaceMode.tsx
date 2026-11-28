import {useEffect, useState} from 'react';
import {Button} from '@/components/ui/button';

type Mode='basic'|'advanced';
type SessionWindow=Window & {businessSession?:{user?:{id?:string}|null}};
function preferenceKey(){
  const id=(window as SessionWindow).businessSession?.user?.id;
  return id?'brandtracker.workspace-mode.v1.'+id:null;
}
function loadMode(key:string|null):Mode {
  try{return key&&localStorage.getItem(key)==='advanced'?'advanced':'basic';}catch{return 'basic';}
}
export function WorkspaceMode(){
  const [mode,setMode]=useState<Mode>('basic');
  useEffect(()=>{
    let activeKey:string|null|undefined;
    function sync(){
      const key=preferenceKey();
      if(key===activeKey)return;
      activeKey=key;
      const value=loadMode(key);setMode(value);document.documentElement.dataset.metronicMode=value;
    }
    sync();
    window.addEventListener('brandtracker:page',sync);window.addEventListener('brandtracker:session-changed',sync);
    return ()=>{window.removeEventListener('brandtracker:page',sync);window.removeEventListener('brandtracker:session-changed',sync);};
  },[]);
  function choose(next:Mode){
    const key=preferenceKey();
    if(key)try{localStorage.setItem(key,next);}catch{/* Session-only on restricted storage. */}
    document.documentElement.dataset.metronicMode=next;setMode(next);
  }
  return <div className="bt-mode-picker"><div className="btn-group" role="group" aria-label="Chế độ giao diện">
    <Button type="button" variant="ghost" size="sm" aria-pressed={mode==='basic'} onClick={()=>choose('basic')}>Cơ bản</Button>
    <Button type="button" variant="ghost" size="sm" aria-pressed={mode==='advanced'} onClick={()=>choose('advanced')}>Nâng cao</Button>
  </div>{mode==='advanced'&&<div className="bt-mode-links">
    <a href="/collected" data-nav="collected">Kết quả thu thập</a>
    <a href="/graph" data-nav="graph">Đồ thị bằng chứng</a>
  </div>}</div>;
}
