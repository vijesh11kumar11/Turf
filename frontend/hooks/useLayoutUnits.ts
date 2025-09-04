import { useState, useCallback } from 'react';
import type { CanvasUnit } from '../components/layout/FieldCanvas';

export function useLayoutUnits(){
  const [units, setUnits] = useState<CanvasUnit[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback((apiUnits: { _id:string; name:string; kind:'UNIT'|'BUNDLE'; metadata?: any; }[]) => {
    const positioned: CanvasUnit[] = [];
  const withMeta = apiUnits.map(u=> ({ ...u, pos: u.metadata?.position, size: u.metadata?.size }));
    const atomics = withMeta.filter(u=> u.kind==='UNIT');
    const bundles = withMeta.filter(u=> u.kind==='BUNDLE');
    const widthFraction = atomics.length > 0 ? 1/atomics.length : 1;
    atomics.forEach((u,i)=> {
  const fallback = { x:i*widthFraction, y:0, w:widthFraction, h:0.55 };
  const p = u.pos ? { ...fallback, ...u.pos } : fallback;
  const s = u.size ? { w: u.size.w ?? p.w, h: u.size.h ?? p.h } : { w: p.w, h: p.h };
  positioned.push({ id:u._id, name:u.name, kind:'UNIT', ...p, ...s });
    });
    bundles.forEach((u,i)=> {
      const fallback = { x:0.02, y:0.6 + i*0.18, w:0.96, h:0.16 };
  const p = u.pos ? { ...fallback, ...u.pos } : fallback;
  const s = u.size ? { w: u.size.w ?? p.w, h: u.size.h ?? p.h } : { w: p.w, h: p.h };
  positioned.push({ id:u._id, name:u.name, kind:'BUNDLE', ...p, ...s });
    });
    setUnits(positioned);
  },[]);

  const updatePosition = useCallback((id:string, updater: (prev:CanvasUnit)=> Partial<CanvasUnit>)=> {
    setUnits(prev => prev.map(u=> u.id===id? { ...u, ...updater(u)}: u));
  },[]);

  const updateSize = useCallback((id:string, width:number, height:number)=> {
    setUnits(prev => prev.map(u=> u.id===id? { ...u, w: width, h: height }: u));
  },[]);

  const select = useCallback((id:string)=> setSelectedId(id),[]);

  return { units: units.map(u=> ({ ...u, selected: u.id===selectedId })), load, select, selectedId, updatePosition, updateSize };
}
