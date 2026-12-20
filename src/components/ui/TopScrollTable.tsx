import React, {useEffect, useRef, useState} from 'react';

export function TopScrollTable({children}:{children:React.ReactNode}) {
  const top=useRef<HTMLDivElement>(null);
  const viewport=useRef<HTMLDivElement>(null);
  const content=useRef<HTMLDivElement>(null);
  const [width,setWidth]=useState(0);
  useEffect(()=>{
    const measure=()=>setWidth(viewport.current?.scrollWidth||0);
    measure();
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):null;
    if(content.current)observer?.observe(content.current);
    if(viewport.current)observer?.observe(viewport.current);
    window.addEventListener('resize',measure);
    return ()=>{observer?.disconnect();window.removeEventListener('resize',measure)};
  },[]);
  return <div className="min-w-0 max-w-full">
    <div ref={top} role="region" aria-label="Report horizontal scroll" tabIndex={0}
      className="h-5 overflow-x-auto overflow-y-hidden print:hidden"
      onScroll={()=>{if(viewport.current&&top.current&&viewport.current.scrollLeft!==top.current.scrollLeft)viewport.current.scrollLeft=top.current.scrollLeft}}>
      <div style={{width,height:1}}/>
    </div>
    <div ref={viewport} className="overflow-x-auto bg-white border border-slate-300 print:border-0"
      onScroll={()=>{if(top.current&&viewport.current&&top.current.scrollLeft!==viewport.current.scrollLeft)top.current.scrollLeft=viewport.current.scrollLeft}}>
      <div ref={content} className="w-max min-w-full">{children}</div>
    </div>
  </div>;
}
