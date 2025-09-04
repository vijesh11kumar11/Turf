import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import Svg, { Rect, Line, Text as SvgText, G, Circle, Path } from 'react-native-svg';
import { PanResponder } from 'react-native';

export interface CanvasUnit {
  id: string;
  name: string;
  kind: 'UNIT' | 'BUNDLE';
  x: number; // 0..1 relative
  y: number; // 0..1
  w: number; // 0..1 width
  h: number; // 0..1 height
  color?: string;
  selected?: boolean;
}

interface FieldCanvasProps {
  units: CanvasUnit[];
  onSelect: (id: string) => void;
  onMove?: (id:string, pos:{ x:number; y:number }) => void;
  onResize?: (id:string, size:{ w:number; h:number }) => void;
  width?: number;
  height?: number;
  heatmapEnabled?: boolean;
  heatmapCounts?: Record<string, number>; // unitId -> slotCount
  slotsByUnit?: Record<string, Array<{ status:string; startTime:string; endTime:string; price?:number; isSpecialPrice?:boolean; reasonText?:string; blockedByBundle?:string; blockedByUnits?:string[] }>>; // daily slots
  showTimeBlocks?: boolean;
  conflictUnits?: Set<string>; // units with bundle conflicts
  onHourPress?: (unitId:string, hour:number) => void;
  onHourQuickAction?: (unitId:string, hour:number) => void; // double-tap quick action
}

const palette = ['#2d8bff','#ff8b2d','#3cc769','#b65cff','#ffcc33'];

const HANDLE_SIZE = 14;
const FieldCanvas: React.FC<FieldCanvasProps> = ({ units, onSelect, onMove, onResize, width=340, height=180, heatmapEnabled=false, heatmapCounts, slotsByUnit, showTimeBlocks=false, conflictUnits, onHourPress, onHourQuickAction }) => {
  // All hooks must be called unconditionally at the top level
  const lastTapRef = React.useRef<{ key:string; time:number }|null>(null);
  const footballTapRef = React.useRef<number>(0);
  const badmintonTapRef = React.useRef<number>(0);
  const cricketTapRef = React.useRef<number>(0);
  let maxCount = 0;
  if(heatmapEnabled && heatmapCounts){
    Object.values(heatmapCounts).forEach(c=> { if(c>maxCount) maxCount = c; });
  }
  const heatColor = (count:number) => {
    if(maxCount<=0) return '#1c3552';
    const ratio = Math.min(1, count / maxCount);
    // interpolate from green (#2ecc71) through amber (#f1c40f) to red (#e74c3c)
    const stops = [
      { r:0x2e, g:0xcc, b:0x71, p:0 },
      { r:0xf1, g:0xc4, b:0x0f, p:0.5 },
      { r:0xe7, g:0x4c, b:0x3c, p:1 }
    ];
    let a = stops[0], b = stops[2];
    if(ratio < 0.5){ a = stops[0]; b = stops[1]; } else { a = stops[1]; b = stops[2]; }
    const localT = ratio < 0.5 ? ratio/0.5 : (ratio-0.5)/0.5;
    const r = Math.round(a.r + (b.r - a.r)*localT);
    const g = Math.round(a.g + (b.g - a.g)*localT);
    const bl = Math.round(a.b + (b.b - a.b)*localT);
    return `rgb(${r},${g},${bl})`;
  };
  // Build a pan responder per unit (lightweight; could optimize later)
  // Detect simple football pattern (Half A, Half B, Full bundle) ONLY when not in edit (no move/resize handlers)
  const halfAUnit = !onMove && !onResize ? units.find(u=> /half\s*A/i.test(u.name)) : undefined;
  const halfBUnit = !onMove && !onResize ? units.find(u=> /half\s*B/i.test(u.name)) : undefined;
  const fullUnit  = !onMove && !onResize ? units.find(u=> u.kind==='BUNDLE' && /full/i.test(u.name)) : undefined;
  const footballMode = !!(halfAUnit && halfBUnit && fullUnit);

  if(footballMode){
    // Compute original bounding box from halves
    const minX = Math.min(halfAUnit!.x, halfBUnit!.x);
    const minY = Math.min(halfAUnit!.y, halfBUnit!.y);
    const maxX = Math.max(halfAUnit!.x + halfAUnit!.w, halfBUnit!.x + halfBUnit!.w);
    const maxY = Math.max(halfAUnit!.y + halfAUnit!.h, halfBUnit!.y + halfBUnit!.h);
    const origW = (maxX - minX) * width;
    const origH = (maxY - minY) * height;
    // Center the rendered field within provided canvas ignoring original offset
    const fieldW = origW;
    const fieldH = origH;
    const fieldX = (width - fieldW) / 2;
    const fieldY = (height - fieldH) / 2;
    const lineColor = '#ffffff';
    const halfMidX = fieldX + fieldW/2;
    const halfASelected = !!halfAUnit?.selected;
    const halfBSelected = !!halfBUnit?.selected;
    const fullSelected  = !!fullUnit?.selected;
    // Dimensions (relative approximations to FIFA lines)
    const penaltyAreaDepth = fieldW * 0.18;
    const penaltyAreaHeight = fieldH * 0.62;
    const goalAreaDepth = fieldW * 0.06;
    const goalAreaHeight = fieldH * 0.36;
    const penaltySpotOffset = penaltyAreaDepth * 0.55; // distance from goal line
    const centerY = fieldY + fieldH/2;
    const stripeCount = 8;
    const stripeW = fieldW / stripeCount;
    // Double‑tap full selection anywhere on field background
  const handleFieldTap = () => {
      const now = Date.now();
      if(now - footballTapRef.current < 320){
    // double tap toggles full selection
    onSelect(fullUnit!.id);
      }
      footballTapRef.current = now;
    };
    return (
      <View style={{ width, height, alignSelf:'center' }}>
        <Svg width={width} height={height}>
          {/* Grass base with subtle stripes */}
          <Rect x={fieldX} y={fieldY} width={fieldW} height={fieldH} rx={20} ry={20} fill="#0f5d1f" stroke={fullSelected? '#ffeb3b':'#ffffff'} strokeWidth={fullSelected?4:2} onPress={handleFieldTap} />
          {Array.from({length: stripeCount},(_,i)=> (
            <Rect key={i} x={fieldX + i*stripeW} y={fieldY} width={stripeW} height={fieldH} fill={i%2?'rgba(255,255,255,0.03)':'rgba(0,0,0,0.05)'} rx={i===0?20:0} ry={i===0?20:0} />
          ))}
          {/* Half division & center circle */}
          <Line x1={halfMidX} y1={fieldY} x2={halfMidX} y2={fieldY+fieldH} stroke={lineColor} strokeWidth={2} />
          <Circle cx={halfMidX} cy={centerY} r={fieldH*0.10} stroke={lineColor} strokeWidth={2} fill="none" />
          <Circle cx={halfMidX} cy={centerY} r={2.5} fill={lineColor} />
          {/* Left penalty area */}
          <Rect x={fieldX} y={centerY - penaltyAreaHeight/2} width={penaltyAreaDepth} height={penaltyAreaHeight} stroke={lineColor} strokeWidth={2} fill="none" />
          <Rect x={fieldX} y={centerY - goalAreaHeight/2} width={goalAreaDepth} height={goalAreaHeight} stroke={lineColor} strokeWidth={2} fill="none" />
          <Circle cx={fieldX + penaltySpotOffset} cy={centerY} r={2.5} fill={lineColor} />
          {/* Right penalty area */}
          <Rect x={fieldX + fieldW - penaltyAreaDepth} y={centerY - penaltyAreaHeight/2} width={penaltyAreaDepth} height={penaltyAreaHeight} stroke={lineColor} strokeWidth={2} fill="none" />
            <Rect x={fieldX + fieldW - goalAreaDepth} y={centerY - goalAreaHeight/2} width={goalAreaDepth} height={goalAreaHeight} stroke={lineColor} strokeWidth={2} fill="none" />
          <Circle cx={fieldX + fieldW - penaltySpotOffset} cy={centerY} r={2.5} fill={lineColor} />
          {/* Corner arcs */}
          <Path d={`M ${fieldX} ${fieldY+10} A 10 10 0 0 1 ${fieldX+10} ${fieldY}`} stroke={lineColor} strokeWidth={2} fill="none" />
          <Path d={`M ${fieldX+fieldW-10} ${fieldY} A 10 10 0 0 1 ${fieldX+fieldW} ${fieldY+10}`} stroke={lineColor} strokeWidth={2} fill="none" />
          <Path d={`M ${fieldX} ${fieldY+fieldH-10} A 10 10 0 0 0 ${fieldX+10} ${fieldY+fieldH}`} stroke={lineColor} strokeWidth={2} fill="none" />
          <Path d={`M ${fieldX+fieldW-10} ${fieldY+fieldH} A 10 10 0 0 0 ${fieldX+fieldW} ${fieldY+fieldH-10}`} stroke={lineColor} strokeWidth={2} fill="none" />
          {/* Half selection overlays */}
          {halfASelected && !fullSelected && (
            <Rect x={fieldX} y={fieldY} width={fieldW/2} height={fieldH} fill="rgba(255,255,255,0.18)" />
          )}
          {halfBSelected && !fullSelected && (
            <Rect x={halfMidX} y={fieldY} width={fieldW/2} height={fieldH} fill="rgba(255,255,255,0.18)" />
          )}
          {fullSelected && (
            <Rect x={fieldX} y={fieldY} width={fieldW} height={fieldH} fill="rgba(255,255,255,0.10)" />
          )}
          {/* Tap regions for halves (transparent) */}
          <Rect x={fieldX} y={fieldY} width={fieldW/2} height={fieldH} fill="transparent" onPress={()=> onSelect(halfAUnit!.id)} />
          <Rect x={halfMidX} y={fieldY} width={fieldW/2} height={fieldH} fill="transparent" onPress={()=> onSelect(halfBUnit!.id)} />
          {/* Full court badge (clamped inside canvas) */}
          {(() => {
            const badgeW=88, badgeH=24; const badgeX = fieldX + fieldW/2 - badgeW/2; const rawY = fieldY - 30; const badgeY = rawY < 4 ? 4 : rawY; const labelY = badgeY + (badgeH/2) + 4;
            return (
              <>
                <Rect x={badgeX} y={badgeY} width={badgeW} height={badgeH} rx={12} ry={12} fill={fullSelected? '#ffeb3b':'#2e7d32'} stroke="#ffffff" strokeWidth={1.5} onPress={()=> onSelect(fullUnit!.id)} />
                <SvgText x={fieldX + fieldW/2} y={labelY} fontSize={11} fontWeight={'600'} fill={fullSelected? '#1b5e20':'#ffffff'} textAnchor='middle'>Full Court</SvgText>
              </>
            );
          })()}
          {/* Half labels (only in split mode) */}
          <SvgText x={fieldX + fieldW/4} y={centerY} fontSize={14} fontWeight={'700'} fill="#ffffff" textAnchor='middle'>Half A</SvgText>
          <SvgText x={fieldX + 3*fieldW/4} y={centerY} fontSize={14} fontWeight={'700'} fill="#ffffff" textAnchor='middle'>Half B</SvgText>
        </Svg>
      </View>
    );
  }

  // SINGLE TURF MODE (no halves yet) --------------------------------------
  const singleTurfUnit = !onMove && !onResize ? units.find(u=> /turf/i.test(u.name) && u.kind==='UNIT') : undefined;
  const hasHalves = units.some(u=> /half\s*A/i.test(u.name)) || units.some(u=> /half\s*B/i.test(u.name));
  if(singleTurfUnit && !hasHalves){
    const pitchW = width * 0.80;
    const pitchH = height * 0.70;
    const pitchX = (width - pitchW)/2;
    const pitchY = (height - pitchH)/2;
    const lineColor = '#ffffff';
    const selected = !!singleTurfUnit.selected;
    const centerX = pitchX + pitchW/2;
    const centerY = pitchY + pitchH/2;
    const innerPad = 12; // inside white boundary
    const innerX = pitchX + innerPad;
    const innerY = pitchY + innerPad;
    const innerW = pitchW - innerPad*2;
    const innerH = pitchH - innerPad*2;
    const penaltyDepth = innerW * 0.18;
    const penaltyHeight = innerH * 0.62;
    const goalPostH = innerH * 0.28;
    const goalPostW = 5;
    const postY = centerY - goalPostH/2;
    const circleR = innerH * 0.16;
    return (
      <View style={{ width, height, alignSelf:'center' }}>
        <Svg width={width} height={height}>
          {/* Soft outer shadow container */}
          <Rect x={pitchX-6} y={pitchY-6} width={pitchW+12} height={pitchH+12} rx={26} ry={26} fill="#0b1d2b" opacity={0.55} />
          {/* Pitch background */}
          <Rect x={pitchX} y={pitchY} width={pitchW} height={pitchH} rx={22} ry={22} fill="#165d27" stroke={selected? '#ffeb3b':'#0d2f20'} strokeWidth={selected?4:2} onPress={()=> onSelect(singleTurfUnit.id)} />
          {/* Outer white boundary */}
          <Rect x={innerX} y={innerY} width={innerW} height={innerH} rx={14} ry={14} stroke={lineColor} strokeWidth={2} fill="none" />
          {/* Mid line */}
          <Line x1={centerX} y1={innerY} x2={centerX} y2={innerY+innerH} stroke={lineColor} strokeWidth={2} />
          {/* Center circle */}
          <Circle cx={centerX} cy={centerY} r={circleR} stroke={lineColor} strokeWidth={2} fill="none" />
          {/* Penalty areas */}
          <Rect x={innerX} y={centerY - penaltyHeight/2} width={penaltyDepth} height={penaltyHeight} stroke={lineColor} strokeWidth={2} fill="none" />
          <Rect x={innerX + innerW - penaltyDepth} y={centerY - penaltyHeight/2} width={penaltyDepth} height={penaltyHeight} stroke={lineColor} strokeWidth={2} fill="none" />
          {/* Goal posts */}
          <Rect x={innerX - goalPostW/2} y={postY} width={goalPostW} height={goalPostH} fill="#d8e6de" rx={2} ry={2} />
          <Rect x={innerX + innerW - goalPostW/2} y={postY} width={goalPostW} height={goalPostH} fill="#d8e6de" rx={2} ry={2} />
        </Svg>
      </View>
    );
  }

  // BADMINTON MODE ---------------------------------------------------------
  const badmintonUnits = !onMove && !onResize ? units.filter(u=> /^court\s*\d+$/i.test(u.name)) : [];
  const badmintonBundle = !onMove && !onResize ? units.find(u=> u.kind==='BUNDLE' && /all\s*courts/i.test(u.name)) : undefined;
  const badmintonMode = badmintonUnits.length>=2 && !!badmintonBundle;
  if(badmintonMode){
    const count = badmintonUnits.length;
    // Outer padding to give breathing room
    const outerPad = 16;
    const fieldX = outerPad;
    const fieldY = outerPad;
    const fieldW = width - outerPad*2;
    const fieldH = height - outerPad*2;
    // Inner margin inside container before courts start
    const innerPadX = 12;
    const innerPadY = 10;
    const usableW = fieldW - innerPadX*2;
    const usableH = fieldH - innerPadY*2;
    const laneGap = Math.min(18, Math.max(10, usableW * 0.02));
    const courtW = (usableW - laneGap*(count-1)) / count;
    const courtH = usableH;
    const courtsBaseX = fieldX + innerPadX;
    const courtsBaseY = fieldY + innerPadY;
    const centerLineY = fieldY + courtH/2;
    const bundleSelected = !!badmintonBundle?.selected;
    const handleBackgroundTap = () => {
      const now = Date.now();
      if(now - badmintonTapRef.current < 320){
        onSelect(badmintonBundle!.id);
      }
      badmintonTapRef.current = now;
    };
    return (
      <View style={{ width, height, alignSelf:'center' }}>
        <Svg width={width} height={height}>
          {/* Hall background */}
          <Rect x={0} y={0} width={width} height={height} rx={18} ry={18} fill="#0d1c2b" />
          {/* Courts container */}
          <Rect x={fieldX} y={fieldY} width={fieldW} height={fieldH} rx={20} ry={20} fill="#1a4d50" stroke={bundleSelected? '#ffeb3b':'#2dd4bf'} strokeWidth={bundleSelected?4:2} onPress={handleBackgroundTap} />
          {/* Subtle floor stripes */}
          {Array.from({length:8},(_,i)=> (
            <Rect key={i} x={fieldX} y={fieldY + i*(fieldH/8)} width={fieldW} height={fieldH/8} fill={i%2? 'rgba(255,255,255,0.025)':'rgba(0,0,0,0.06)'} />
          ))}
          {/* Courts */}
          {badmintonUnits.sort((a,b)=> a.name.localeCompare(b.name,undefined,{numeric:true})).map((u, idx)=> {
            const x = courtsBaseX + idx*(courtW + laneGap);
            const selected = !!u.selected || bundleSelected; // highlight all when bundle selected
      return (
              <G key={u.id}>
                {/* Outer boundary */}
        <Rect x={x} y={courtsBaseY} width={courtW} height={courtH} rx={12} ry={12} fill={selected? 'rgba(255,255,255,0.10)':'rgba(255,255,255,0.05)'} stroke={selected? '#ffffff':'#b2ebf2'} strokeWidth={selected?3:1.6} onPress={()=> onSelect(u.id)} />
                {/* Inner markings (simplified) */}
                <Line x1={x+8} y1={courtsBaseY + courtH/2} x2={x+courtW-8} y2={courtsBaseY + courtH/2} stroke="#ffffff" strokeWidth={2} />
                <Line x1={x+courtW/2} y1={courtsBaseY+8} x2={x+courtW/2} y2={courtsBaseY+courtH-8} stroke="#ffffff" strokeDasharray="6 6" strokeOpacity={0.45} strokeWidth={1.4} />
                <Rect x={x+12} y={courtsBaseY+12} width={courtW-24} height={courtH-24} stroke="#ffffff" strokeWidth={1} fill="none" />
                {/* Title */}
                <SvgText x={x + courtW/2} y={courtsBaseY + courtH/2 - 8} fontSize={10} fontWeight={'600'} fill="#ffffff" textAnchor='middle'>{u.name}</SvgText>
              </G>
            );
          })}
          {/* Bundle badge (kept fully visible) */}
          {(() => {
            const badgeW=110, badgeH=24; const badgeX = width/2 - badgeW/2; const rawY = fieldY - 30; const badgeY = rawY < 4 ? 4 : rawY; const labelY = badgeY + (badgeH/2) + 5;
            return (
              <>
                <Rect x={badgeX} y={badgeY} width={badgeW} height={badgeH} rx={12} ry={12} fill={bundleSelected? '#ffeb3b':'#0d9488'} stroke="#ffffff" strokeWidth={1.5} onPress={()=> onSelect(badmintonBundle!.id)} />
                <SvgText x={width/2} y={labelY} fontSize={11} fontWeight={'600'} fill={bundleSelected? '#10302d':'#ffffff'} textAnchor='middle'>All Courts</SvgText>
              </>
            );
          })()}
        </Svg>
      </View>
    );
  }

  // CRICKET NETS MODE ------------------------------------------------------
  const cricketUnits = !onMove && !onResize ? units.filter(u=> /^net\s*\d+$/i.test(u.name)) : [];
  const cricketBundle = !onMove && !onResize ? units.find(u=> u.kind==='BUNDLE' && /all\s*nets/i.test(u.name)) : undefined;
  const cricketMode = cricketUnits.length>=2 && !!cricketBundle;
  if(cricketMode){
    const count = cricketUnits.length;
    const outerPadX = 22; const outerPadY = 14;
    const fieldX = outerPadX; const fieldY = outerPadY;
    const fieldW = width - outerPadX*2; const fieldH = height - outerPadY*2;
    const innerPadX = 14; const innerPadY = 10;
    const usableW = fieldW - innerPadX*2; const usableH = fieldH - innerPadY*2;
    const laneGap = Math.min(16, Math.max(8, usableW*0.015));
    const laneW = (usableW - laneGap*(count-1)) / count;
    const laneH = usableH;
    const lanesBaseX = fieldX + innerPadX; const lanesBaseY = fieldY + innerPadY;
    const bundleSelected = !!cricketBundle?.selected;
  const handleTap = () => { const now=Date.now(); if(now - cricketTapRef.current < 320){ onSelect(cricketBundle!.id); } cricketTapRef.current = now; };
    return (
      <View style={{ width, height, alignSelf:'center' }}>
        <Svg width={width} height={height}>
          <Rect x={0} y={0} width={width} height={height} rx={18} ry={18} fill="#06131d" />
          <Rect x={fieldX} y={fieldY} width={fieldW} height={fieldH} rx={18} ry={18} fill="#0d4a24" stroke={bundleSelected? '#ffeb3b':'#34d399'} strokeWidth={bundleSelected?4:2} onPress={handleTap} {...(Platform.OS==='web'? {cursor:'pointer'}: {})} />
          {/* Subtle lateral shading */}
          {Array.from({length:6},(_,i)=> (
            <Rect key={i} x={fieldX} y={fieldY + i*(fieldH/6)} width={fieldW} height={fieldH/6} fill={i%2? 'rgba(255,255,255,0.02)':'rgba(0,0,0,0.05)'} />
          ))}
          {cricketUnits.sort((a,b)=> a.name.localeCompare(b.name,undefined,{numeric:true})).map((u, idx)=> {
            const x = lanesBaseX + idx*(laneW + laneGap);
            const selected = !!u.selected || bundleSelected; // highlight all when bundle selected
            const stumpBoxH = laneH * 0.10;
            return (
              <G key={u.id}>
                <Rect x={x} y={lanesBaseY} width={laneW} height={laneH} fill={selected? 'rgba(255,255,255,0.09)':'rgba(255,255,255,0.04)'} stroke={selected? '#ffffff':'#6ee7b7'} strokeWidth={selected?3:1.4} onPress={()=> onSelect(u.id)} rx={10} ry={10} {...(Platform.OS==='web'? {cursor:'pointer'}: {})} />
                {/* Center pitch strip */}
                <Rect x={x + laneW*0.28} y={lanesBaseY} width={laneW*0.44} height={laneH} fill={'rgba(255,255,255,0.05)'} />
                {/* Stumps area */}
                <Rect x={x + laneW*0.34} y={lanesBaseY + laneH - stumpBoxH - 6} width={laneW*0.32} height={stumpBoxH} fill="#1e824c" stroke="#ffffff" strokeWidth={1} rx={6} ry={6} />
                <Line x1={x + laneW*0.40} y1={lanesBaseY + laneH - stumpBoxH - 8} x2={x + laneW*0.60} y2={lanesBaseY + laneH - stumpBoxH - 8} stroke="#ffffff" strokeWidth={2} />
                <SvgText x={x + laneW/2} y={lanesBaseY + 18} fontSize={10} fontWeight={'600'} fill="#ffffff" textAnchor='middle'>{u.name}</SvgText>
              </G>
            );
          })}
          {/* Bundle badge (kept inside) */}
          {(() => {
            const badgeW=100, badgeH=22; const badgeX = width/2 - badgeW/2; const rawY = fieldY - 26; const badgeY = rawY < 4 ? 4 : rawY; const labelY = badgeY + (badgeH/2) + 1;
            return (
              <>
                <Rect x={badgeX} y={badgeY} width={badgeW} height={badgeH} rx={11} ry={11} fill={bundleSelected? '#ffeb3b':'#166534'} stroke="#ffffff" strokeWidth={1.5} onPress={()=> onSelect(cricketBundle!.id)} {...(Platform.OS==='web'? {cursor:'pointer'}: {})} />
                <SvgText x={width/2} y={labelY} fontSize={10} fontWeight={'600'} fill={bundleSelected? '#1c1917':'#ffffff'} textAnchor='middle'>All Nets</SvgText>
              </>
            );
          })()}
        </Svg>
      </View>
    );
  }

  // --- Generic (builder/edit) mode with free-form units ---
  // Custom web drag/resize implementation (avoids PanResponder on SVG)
  const isEditMode = !!(onMove || onResize);
  const webDragState = React.useRef<{
    type:'move'|'resize';
    unitId:string;
    startClientX:number;
    startClientY:number;
    origX:number; origY:number; origW:number; origH:number;
  }|null>(null);
  const containerRef = React.useRef<View|null>(null);

  React.useEffect(()=> {
    if(Platform.OS!=='web') return; // native handled by PanResponder paths already in SVG (below) but disabled earlier
    const el = (containerRef.current as any)?._node || (containerRef.current as any);
    if(!el) return;
    const handlePointerMove = (e:PointerEvent) => {
      if(!webDragState.current) return;
      const ds = webDragState.current;
      // Prevent selecting text/images while dragging
      e.preventDefault();
      const dx = e.clientX - ds.startClientX;
      const dy = e.clientY - ds.startClientY;
      if(ds.type==='move' && onMove){
        const newX = Math.min(Math.max(0, (ds.origX + dx)/width), 1 - ds.origW);
        const newY = Math.min(Math.max(0, (ds.origY + dy)/height), 1 - ds.origH);
        onMove(ds.unitId, { x:newX, y:newY });
      } else if(ds.type==='resize' && onResize){
        const newW = Math.min(1 - ds.origX, Math.max(0.08, (ds.origW + dx)/width));
        const newH = Math.min(1 - ds.origY, Math.max(0.08, (ds.origH + dy)/height));
        onResize(ds.unitId, { w:newW, h:newH });
      }
    };
    const handlePointerUp = () => { webDragState.current = null; };
    window.addEventListener('pointermove', handlePointerMove, { passive:false });
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onMove, onResize, width, height]);

  return (
    <View ref={containerRef} style={{ width, height, alignSelf:'center', position:'relative' }}>
      <Svg width={width} height={height}>
        <Rect x={0} y={0} width={width} height={height} rx={14} ry={14} fill="#102033" stroke="#1e3d60" strokeWidth={2} />
        {units.map((u, idx)=> {
          const x = u.x * width; const y = u.y * height; const w = u.w * width; const h = u.h * height;
          const baseFill = u.color || palette[idx % palette.length];
          const fill = heatmapEnabled && heatmapCounts ? heatColor(heatmapCounts[u.id]||0) : baseFill;
          const responder = PanResponder.create(
            Platform.OS==='web'
              ? {
                  onStartShouldSetPanResponder: () => false, // disable drag on web to avoid warnings
                }
              : {
                  onStartShouldSetPanResponder: () => true,
                  onPanResponderGrant: () => onSelect(u.id),
                  onPanResponderMove: (_evt, gesture) => {
                    if(!onMove) return;
                    const newX = Math.min(Math.max(0, (x + gesture.dx)/width), 1 - u.w);
                    const newY = Math.min(Math.max(0, (y + gesture.dy)/height), 1 - u.h);
                    onMove(u.id, { x:newX, y:newY });
                  },
                  onPanResponderTerminationRequest: () => true,
                  onPanResponderRelease: ()=>{},
                }
          );
          // Resize handle (bottom-right) pan responder
          const resizeResponder = PanResponder.create(
            Platform.OS==='web'
              ? { onStartShouldSetPanResponder: () => false }
              : {
                  onStartShouldSetPanResponder: () => true,
                  onPanResponderGrant: () => onSelect(u.id),
                  onPanResponderMove: (_evt, gesture) => {
                    if(!onResize) return;
                    const newW = Math.min(1 - u.x, Math.max(0.08, (w + gesture.dx)/width));
                    const newH = Math.min(1 - u.y, Math.max(0.08, (h + gesture.dy)/height));
                    onResize(u.id, { w: newW, h: newH });
                  },
                  onPanResponderTerminationRequest: () => true,
                  onPanResponderRelease: ()=>{}
                }
          );
          // Avoid passing responder props on web (RN Web warns unknown event handler props on Svg)
          const panHandlers: any = Platform.OS==='web'? {} : (responder as any).panHandlers;
          const resizeHandlers: any = Platform.OS==='web'? {} : (resizeResponder as any).panHandlers;
          // Compute simple hourly occupancy map if requested
          let hourStatuses: string[] = [];
      const hourMeta: Record<number,string|undefined> = {};
      if(showTimeBlocks && slotsByUnit && slotsByUnit[u.id]){
            hourStatuses = Array.from({length:24},()=> 'available');
            slotsByUnit[u.id].forEach(s=> {
              const stHour = new Date(s.startTime).getHours();
              if(stHour>=0 && stHour<24){
                // precedence: booked > closed > reserved > available
                if(s.status==='booked') hourStatuses[stHour] = 'booked';
                else if(s.status==='reserved' && hourStatuses[stHour] !== 'booked') hourStatuses[stHour]='reserved';
                else if(s.status==='closed' && !['booked','reserved'].includes(hourStatuses[stHour])) {
                  // Distinguish closure caused by bundle/child booking vs explicit rule closure
                  if(s.blockedByBundle || (Array.isArray(s.blockedByUnits) && s.blockedByUnits.length)) hourStatuses[stHour]='blocked';
                  else hourStatuses[stHour]='closed';
                }
                else if(s.isSpecialPrice && !['booked','reserved','closed','blocked'].includes(hourStatuses[stHour])) hourStatuses[stHour]='special';
        if(s.reasonText && !hourMeta[stHour]) hourMeta[stHour] = s.reasonText;
              }
            });
          }
          const conflict = conflictUnits?.has(u.id);
          return (
            <React.Fragment key={u.id}>
              <Rect
                x={x} y={y} width={w} height={h}
                fill={fill}
                opacity={u.kind==='BUNDLE'?0.25:0.55}
                stroke={conflict? '#ff5252' : (u.selected? '#ffffff': (u.kind==='BUNDLE'? '#ffbf47':'#0a1624'))}
                strokeDasharray={u.kind==='BUNDLE'? '6 4': undefined}
                strokeWidth={u.selected?3: (u.kind==='BUNDLE'?2.5:2)}
                onPress={() => onSelect(u.id)}
                {...panHandlers}
                rx={6} ry={6}
              />
              {u.selected && (
                <Rect
                  x={x + w - HANDLE_SIZE}
                  y={y + h - HANDLE_SIZE}
                  width={HANDLE_SIZE}
                  height={HANDLE_SIZE}
                  fill="#1976d2"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                  rx={4}
                  ry={4}
                  {...resizeHandlers}
                />
              )}
              {u.kind==='BUNDLE' && (
                <>
                  <Rect x={x+4} y={y+4} width={24} height={14} rx={4} ry={4} fill="#ffbf47" opacity={0.9} />
                  <SvgText x={x+16} y={y+15} fontSize={9} fill="#1c2537" fontWeight={'700'} textAnchor="middle">B</SvgText>
                </>
              )}
              {u.kind==='BUNDLE' && (
                <G>
                  {Array.from({length: Math.ceil(w/12)+2},(_,i)=> {
                    const sx = x + i*12;
                    return <Line key={i} x1={sx} y1={y} x2={sx- h*0.6} y2={y + h} stroke="#ffbf47" strokeWidth={0.5} strokeOpacity={0.35} />
                  })}
                </G>
              )}
              {conflict && (
                <Line x1={x} y1={y} x2={x+w} y2={y+h} stroke="#ff5252" strokeWidth={2} strokeDasharray="6 6" />
              )}
              {showTimeBlocks && hourStatuses.length>0 && (
                hourStatuses.map((hs,hi)=> {
                  const blockWidth = w/24;
                  const bx = x + hi*blockWidth;
                  let c = 'rgba(255,255,255,0.08)';
                  if(hs==='booked') c='#d32f2f';
                  else if(hs==='reserved') c='#ff9800';
                  else if(hs==='blocked') c='#8d6e63'; // blocked by bundle/child booking
                  else if(hs==='closed') c='#607d8b';
                  else if(hs==='special') c='rgba(52,152,219,0.55)'; // blue tint for special price
                  const keyId = u.id+'-'+hi;
                  const reason = hourMeta[hi];
                  return (
                    <G key={keyId}>
                      <Rect
                        x={bx}
                        y={y}
                        width={blockWidth-0.5}
                        height={h}
                        fill={c}
                        rx={2}
                        ry={2}
                        onPress={() => {
                          const now = Date.now();
                          const key = u.id+':'+hi;
                          if(lastTapRef.current && lastTapRef.current.key===key && (now - lastTapRef.current.time) < 320){
                            onHourQuickAction && onHourQuickAction(u.id, hi);
                            lastTapRef.current = null;
                          } else {
                            lastTapRef.current = { key, time: now };
                            onHourPress && onHourPress(u.id, hi);
                          }
                        }}
                      />
                      {reason && (hs==='closed' || hs==='blocked') && (
                        <SvgText
                          x={bx + (blockWidth-0.5)/2}
                          y={y + h/2}
                          fontSize={7}
                          fill="#ffcc80"
                          fontWeight={'600'}
                          textAnchor="middle"
                        >{reason.length>14? reason.slice(0,13)+'…': reason}</SvgText>
                      )}
                      {hs==='special' && (
                        <Rect
                          x={bx + (blockWidth-0.5) - 10}
                          y={y+2}
                          width={8}
                          height={8}
                          rx={2}
                          ry={2}
                          fill="#0d47a1"
                        />
                      )}
                      {hs==='special' && (
                        <SvgText
                          x={bx + (blockWidth-0.5) - 6}
                          y={y+8}
                          fontSize={7}
                          fill="#fff"
                          fontWeight={'700'}
                          textAnchor="middle"
                        >₹</SvgText>
                      )}
                    </G>
                  );
                })
              )}
              <SvgText
                x={x + w/2}
                y={y + h/2}
                fill="#fff"
                fontSize={12}
                fontWeight={'600'}
                textAnchor="middle"
              >{u.name}</SvgText>
            </React.Fragment>
          );
        })}
        <Line x1={width/2} y1={0} x2={width/2} y2={height} stroke="#13324f" strokeDasharray="4 6" />
      </Svg>
  {Platform.OS==='web' && isEditMode && units.map((u)=> {
        const x = u.x * width; const y = u.y * height; const w = u.w * width; const h = u.h * height;
        return (
          <View
            key={u.id}
    // Cast as any to allow web-only cursor property without TS friction in RN types
    style={{ position:'absolute', left:x, top:y, width:w, height:h, cursor:'move' } as any}
            onPointerDown={(e:any)=> {
              if(!onMove) return;
              webDragState.current = { type:'move', unitId:u.id, startClientX:e.clientX, startClientY:e.clientY, origX:x, origY:y, origW:w, origH:h };
              onSelect(u.id);
            }}
            pointerEvents="box-none"
          />
        );
      })}
      {Platform.OS==='web' && isEditMode && units.filter(u=> u.selected).map(u=> {
        const x = u.x * width; const y = u.y * height; const w = u.w * width; const h = u.h * height;
        return (
          <View
            key={u.id+'-resize'}
    style={{ position:'absolute', left:x + w - HANDLE_SIZE, top:y + h - HANDLE_SIZE, width:HANDLE_SIZE, height:HANDLE_SIZE, cursor:'nwse-resize', backgroundColor:'transparent' } as any}
            onPointerDown={(e:any)=> {
              if(!onResize) return;
              webDragState.current = { type:'resize', unitId:u.id, startClientX:e.clientX, startClientY:e.clientY, origX:x, origY:y, origW:w, origH:h };
            }}
          />
        );
      })}
    </View>
  );
};

export default FieldCanvas;

const styles = StyleSheet.create({});
