
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { CircuitComponent, ComponentType, Node, SimulationResult, Point, DiodeModel } from './types';
import { solveCircuit } from './services/mnaSolver';
import { 
  PlusIcon, TrashIcon, PlayIcon, PauseIcon, ArrowPathIcon, LightBulbIcon, BoltIcon,
  ExclamationTriangleIcon, CheckCircleIcon, Cog6ToothIcon, AdjustmentsHorizontalIcon,
  PowerIcon, MagnifyingGlassPlusIcon, MagnifyingGlassMinusIcon, LinkIcon, BeakerIcon
} from '@heroicons/react/24/solid';

const GRID_SIZE = 40;

const App: React.FC = () => {
  const [components, setComponents] = useState<CircuitComponent[]>([]);
  const [selectedCompId, setSelectedCompId] = useState<string | null>(null);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [simulation, setSimulation] = useState<(SimulationResult & { error?: string }) | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [time, setTime] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [capacitorVoltages, setCapacitorVoltages] = useState<Map<string, number>>(new Map());

  const updateCircuitLogic = useCallback(() => {
    const newNodes: Node[] = [];
    const pointsMap = new Map<string, string[]>();

    components.forEach(c => {
      const p1K = `${c.p1.x},${c.p1.y}`, p2K = `${c.p2.x},${c.p2.y}`;
      pointsMap.set(p1K, [...(pointsMap.get(p1K) || []), c.id]);
      pointsMap.set(p2K, [...(pointsMap.get(p2K) || []), c.id]);
    });

    let idC = 0;
    pointsMap.forEach((ids, k) => {
      const [x, y] = k.split(',').map(Number);
      newNodes.push({ id: idC++, x, y, connections: ids });
    });

    setNodes(newNodes);
    const result = solveCircuit(components, newNodes, 0.05, capacitorVoltages);
    setSimulation(result);

    if (isRunning && !result.error) {
      const nextCaps = new Map(capacitorVoltages);
      components.filter(c => c.type === ComponentType.CAPACITOR).forEach(cap => {
        const v1 = result.nodeVoltages.get(newNodes.find(n => n.x === cap.p1.x && n.y === cap.p1.y)?.id ?? -1) || 0;
        const v2 = result.nodeVoltages.get(newNodes.find(n => n.x === cap.p2.x && n.y === cap.p2.y)?.id ?? -1) || 0;
        nextCaps.set(cap.id, v1 - v2);
      });
      setCapacitorVoltages(nextCaps);
    }
  }, [components, isRunning, capacitorVoltages]);

  useEffect(() => { updateCircuitLogic(); }, [components, isRunning, updateCircuitLogic]);

  useEffect(() => {
    const animate = () => {
      if (isRunning) setTime(t => t + 0.05);
      requestAnimationFrame(animate);
    };
    const id = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(id);
  }, [isRunning]);

  const addComp = (type: ComponentType) => {
    const id = Math.random().toString(36).substr(2, 5);
    const newC: CircuitComponent = {
      id, type, 
      p1: { x: GRID_SIZE * 2, y: GRID_SIZE * 3 }, 
      p2: { x: GRID_SIZE * 6, y: GRID_SIZE * 3 },
      value: type === ComponentType.BATTERY ? 12 : type === ComponentType.DIODE ? 0.7 : 10,
      secondaryValue: type === ComponentType.BATTERY ? 0 : 0,
      state: true, subType: 'Si',
      diodeModel: type === ComponentType.DIODE || type === ComponentType.LED ? DiodeModel.NEARLY_PERFECT : undefined
    };
    setComponents([...components, newC]);
    setSelectedCompId(id);
  };

  const updateComp = (id: string, up: Partial<CircuitComponent>) => {
    setComponents(prev => prev.map(c => c.id === id ? { ...c, ...up } : c));
  };

  const sel = components.find(c => c.id === selectedCompId);

  return (
    <div className="flex flex-col h-screen bg-slate-900 text-slate-100 select-none font-sans overflow-hidden">
      <header className="p-4 bg-slate-800 border-b border-slate-700 flex justify-between items-center shadow-lg z-20">
        <div className="flex items-center gap-4">
          <BoltIcon className="w-10 h-10 text-blue-500 bg-blue-500/10 p-2 rounded-xl"/>
          <div>
            <h1 className="text-xl font-bold tracking-tight">කර්චොෆ් නියම ගණකය <span className="text-[10px] bg-blue-600 px-2 py-0.5 rounded ml-2">PRO v3.1</span></h1>
            <div className="flex items-center gap-2 mt-1">
               {simulation?.error ? 
                <span className="text-[10px] text-red-400 flex items-center gap-1"><ExclamationTriangleIcon className="w-3 h-3"/> {simulation.error}</span> :
                <span className="text-[10px] text-emerald-400 flex items-center gap-1"><CheckCircleIcon className="w-3 h-3"/> පරිපථය ක්‍රියාකාරීයි</span>
               }
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3 bg-slate-700/50 p-2 rounded-xl border border-slate-600">
            <MagnifyingGlassMinusIcon className="w-4 h-4 text-slate-400"/>
            <input type="range" min="0.5" max="3" step="0.1" value={zoom} onChange={e => setZoom(parseFloat(e.target.value))} className="w-32 accent-blue-500"/>
            <MagnifyingGlassPlusIcon className="w-4 h-4 text-slate-400"/>
            <span className="text-[10px] font-mono text-slate-400 w-8">{(zoom * 100).toFixed(0)}%</span>
          </div>

          <div className="flex gap-3 border-l border-slate-700 pl-6">
            <button onClick={() => setIsRunning(!isRunning)} className={`px-6 py-2 rounded-xl font-bold flex items-center gap-2 transition-all transform active:scale-95 ${isRunning ? 'bg-amber-500 shadow-amber-500/20' : 'bg-emerald-600 shadow-emerald-600/20'} shadow-lg`}>
              {isRunning ? <PauseIcon className="w-5 h-5"/> : <PlayIcon className="w-5 h-5"/>} {isRunning ? 'නවතන්න' : 'පණගන්වන්න'}
            </button>
            <button onClick={() => { setComponents([]); setSelectedCompId(null); setTime(0); }} className="p-2 bg-slate-700 hover:bg-red-600 rounded-xl transition-colors border border-slate-600">
              <TrashIcon className="w-6 h-6"/>
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-28 bg-slate-800 border-r border-slate-700 p-2 flex flex-col gap-2 overflow-y-auto z-10 shadow-2xl">
          <ToolbarItem icon={<BoltIcon/>} onClick={() => addComp(ComponentType.BATTERY)} title="බැටරිය"/>
          <ToolbarItem icon={<div className="font-bold text-xl">R</div>} onClick={() => addComp(ComponentType.RESISTOR)} title="ප්‍රතිරෝධකය"/>
          <ToolbarItem icon={<LightBulbIcon/>} onClick={() => addComp(ComponentType.BULB)} title="බල්බය"/>
          <ToolbarItem icon={<PowerIcon/>} onClick={() => addComp(ComponentType.SWITCH)} title="ස්විචය"/>
          <ToolbarItem icon={<div className="font-mono text-xs font-bold">LED</div>} onClick={() => addComp(ComponentType.LED)} title="එල්.ඊ.ඩී."/>
          <ToolbarItem icon={<div className="font-mono text-xs font-bold">D</div>} onClick={() => addComp(ComponentType.DIODE)} title="ඩයෝඩය"/>
          <ToolbarItem icon={<div className="font-mono text-xs font-bold">C</div>} onClick={() => addComp(ComponentType.CAPACITOR)} title="ධාරිත්‍රකය"/>
          <ToolbarItem icon={<div className="w-8 h-1 bg-slate-300 rounded-full"/>} onClick={() => addComp(ComponentType.WIRE)} title="සන්නායකය"/>
        </aside>

        <main className="flex-1 relative overflow-hidden canvas-grid bg-[#0a0f1e]">
          <svg 
            className="w-full h-full transition-transform duration-75 ease-out" 
            viewBox={`0 0 ${1600 / zoom} ${1200 / zoom}`}
            style={{ cursor: isRunning ? 'default' : 'crosshair' }}
          >
            {components.map(c => (
              <CircuitVisual key={c.id} comp={c} isSelected={selectedCompId === c.id} current={simulation?.branchCurrents.get(c.id) || 0} time={time} onSelect={() => setSelectedCompId(c.id)} onUpdate={(u) => updateComp(c.id, u)}/>
            ))}
            {nodes.map(n => (
              <g key={n.id}>
                <circle cx={n.x} cy={n.y} r={n.connections.length > 2 ? 6 : 4} fill={n.connections.length > 2 ? "#3b82f6" : "#475569"}/>
                <text x={n.x + 10} y={n.y - 10} className="text-[12px] fill-blue-400 font-bold font-mono">N{n.id}</text>
                <text x={n.x + 10} y={n.y + 15} className="text-[10px] fill-slate-500 font-mono italic">{simulation?.nodeVoltages.get(n.id)?.toFixed(2)}V</text>
              </g>
            ))}
          </svg>
        </main>

        <aside className="w-96 bg-slate-800 border-l border-slate-700 p-5 overflow-y-auto flex flex-col gap-6 shadow-2xl z-20">
          <div className="flex items-center gap-2 text-slate-400 font-bold uppercase text-[10px] tracking-widest border-b border-slate-700 pb-3">
            <AdjustmentsHorizontalIcon className="w-4 h-4"/> උපකරණ සැකසුම්
          </div>
          
          {sel ? (
            <div className="space-y-8 animate-in slide-in-from-right-4">
              <div className="p-4 bg-slate-900 rounded-2xl border border-slate-700/50">
                <h3 className="text-blue-400 font-bold flex justify-between items-center text-lg">{sel.type}</h3>
              </div>

              <div className="bg-slate-900/40 p-4 rounded-2xl border border-slate-700">
                <h4 className="text-[10px] text-slate-500 uppercase font-bold mb-4 flex items-center gap-2"><LinkIcon className="w-3 h-3"/> සන්ධි අතර සම්බන්ධය</h4>
                <div className="grid grid-cols-2 gap-4">
                  <NodeSelector label="P1" nodes={nodes} currentPoint={sel.p1} onSelect={(n: any) => updateComp(sel.id, {p1: {x: n.x, y: n.y}})}/>
                  <NodeSelector label="P2" nodes={nodes} currentPoint={sel.p2} onSelect={(n: any) => updateComp(sel.id, {p2: {x: n.x, y: n.y}})}/>
                </div>
              </div>

              <div className="space-y-6">
                {sel.type === ComponentType.BATTERY && (
                  <>
                    <ValControl label="වෝල්ටීයතාවය (V)" val={sel.value} min={0} max={100} step={1} onChange={v => updateComp(sel.id, {value: v})}/>
                    <ValControl label="අභ්‍යන්තර ප්‍රතිරෝධය (r)" val={sel.secondaryValue || 0} min={0} max={50} step={0.5} onChange={v => updateComp(sel.id, {secondaryValue: v})}/>
                  </>
                )}
                {(sel.type === ComponentType.DIODE || sel.type === ComponentType.LED) && (
                  <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-700 space-y-6">
                    <div className="space-y-2">
                      <label className="text-[10px] text-slate-500 font-bold uppercase flex items-center gap-2"><BeakerIcon className="w-3 h-3"/> ඩයෝඩ මාදිලිය (Model Realism)</label>
                      <div className="flex flex-col gap-2">
                        <button onClick={() => updateComp(sel.id, {diodeModel: DiodeModel.PERFECT})} className={`p-3 rounded-xl text-xs font-bold text-left transition-all ${sel.diodeModel === DiodeModel.PERFECT ? 'bg-blue-600' : 'bg-slate-700'}`}>1. සර්වසම ඩයෝඩය (Perfect)</button>
                        <button onClick={() => updateComp(sel.id, {diodeModel: DiodeModel.NEARLY_PERFECT})} className={`p-3 rounded-xl text-xs font-bold text-left transition-all ${sel.diodeModel === DiodeModel.NEARLY_PERFECT ? 'bg-blue-600' : 'bg-slate-700'}`}>2. ආසන්න වශයෙන් සර්වසම (Nearly Perfect)</button>
                        <button onClick={() => updateComp(sel.id, {diodeModel: DiodeModel.REAL})} className={`p-3 rounded-xl text-xs font-bold text-left transition-all ${sel.diodeModel === DiodeModel.REAL ? 'bg-blue-600' : 'bg-slate-700'}`}>3. සැබෑ ඩයෝඩය (Real Diode)</button>
                      </div>
                    </div>
                    {sel.diodeModel !== DiodeModel.PERFECT && (
                      <ValControl label="කැපුම් වෝල්ටීයතාවය (Cut-in V)" val={sel.value} min={0} max={5} step={0.1} onChange={v => updateComp(sel.id, {value: v})}/>
                    )}
                  </div>
                )}
                {/* Other controls... */}
                {sel.type === ComponentType.RESISTOR && <ValControl label="ප්‍රතිරෝධය (Ω)" val={sel.value} min={1} max={5000} step={1} onChange={v => updateComp(sel.id, {value: v})}/>}
              </div>
              
              <button onClick={() => { setComponents(components.filter(c => c.id !== sel.id)); setSelectedCompId(null); }} className="w-full py-3 bg-red-950/40 text-red-400 border border-red-900/50 rounded-2xl font-bold flex items-center justify-center gap-2"><TrashIcon className="w-5 h-5"/> ඉවත් කරන්න</button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-600 opacity-50"><Cog6ToothIcon className="w-16 h-16 animate-pulse"/><p className="text-sm mt-4">සැකසීමට උපකරණයක් තෝරන්න</p></div>
          )}
        </aside>
      </div>
    </div>
  );
};

// ... Sub-components (NodeSelector, ToolbarItem, ValControl, CoordInput, CircuitVisual) remain identical to previous state but using updated themes ...
// (Re-pasting sub-components for completeness)

const NodeSelector = ({label, nodes, currentPoint, onSelect}: any) => {
  const activeNode = nodes.find((n: any) => n.x === currentPoint.x && n.y === currentPoint.y);
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[8px] text-slate-500 uppercase font-bold">{label}</label>
      <select value={activeNode?.id ?? ""} onChange={(e) => {
          const n = nodes.find((node: any) => node.id === parseInt(e.target.value));
          if (n) onSelect(n);
        }} className="bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-blue-300">
        <option value="" disabled>තෝරන්න...</option>
        {nodes.map((n: any) => <option key={n.id} value={n.id}>N{n.id}</option>)}
      </select>
    </div>
  );
};

const ToolbarItem = ({icon, onClick, title}: any) => (
  <button onClick={onClick} className="w-full aspect-square flex flex-col items-center justify-center bg-slate-700/30 hover:bg-blue-600 rounded-2xl transition-all border border-slate-700 group">
    <div className="w-8 h-8 flex items-center justify-center text-slate-300 group-hover:text-white group-hover:scale-110 mb-1">{icon}</div>
    <span className="text-[8px] font-bold text-slate-500 group-hover:text-blue-100 uppercase text-center px-1">{title}</span>
  </button>
);

const ValControl = ({label, val, min, max, step, onChange}: any) => (
  <div className="space-y-3 bg-slate-900/30 p-4 rounded-2xl border border-slate-700/50">
    <div className="flex justify-between items-center"><label className="text-[11px] font-bold text-slate-400">{label}</label><span className="text-sm font-mono text-blue-400 font-bold">{val.toFixed(2)}</span></div>
    <input type="range" min={min} max={max} step={step} value={val} onChange={e => onChange(Number(e.target.value))} className="w-full accent-blue-600 h-1.5 bg-slate-700 rounded-lg"/>
  </div>
);

const CircuitVisual = ({comp, isSelected, current, time, onSelect, onUpdate}: any) => {
  const isD = useRef<string | null>(null);
  const handleM = (e: any, p: string) => { if (e.button !== 0) return; e.stopPropagation(); isD.current = p; onSelect(); };
  useEffect(() => {
    const mm = (e: MouseEvent) => {
      if (!isD.current) return;
      const svg = document.querySelector('svg'); if (!svg) return;
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const loc = pt.matrixTransform(svg.getScreenCTM()!.inverse());
      const sx = Math.round(loc.x/GRID_SIZE)*GRID_SIZE, sy = Math.round(loc.y/GRID_SIZE)*GRID_SIZE;
      if (isD.current === 'p1') onUpdate({p1: {x: sx, y: sy}});
      if (isD.current === 'p2') onUpdate({p2: {x: sx, y: sy}});
      if (isD.current === 'body') {
        const dx = comp.p2.x - comp.p1.x, dy = comp.p2.y - comp.p1.y;
        onUpdate({p1: {x: sx, y: sy}, p2: {x: sx + dx, y: sy + dy}});
      }
    };
    window.addEventListener('mousemove', mm); window.addEventListener('mouseup', () => isD.current = null);
    return () => window.removeEventListener('mousemove', mm);
  }, [comp, onUpdate]);

  const mid = { x: (comp.p1.x+comp.p2.x)/2, y: (comp.p1.y+comp.p2.y)/2 };
  const ang = Math.atan2(comp.p2.y-comp.p1.y, comp.p2.x-comp.p1.x) * 180 / Math.PI;
  const absI = Math.abs(current);
  const scale = 1.4;

  return (
    <g onClick={onSelect} className="cursor-pointer">
      <line x1={comp.p1.x} y1={comp.p1.y} x2={comp.p2.x} y2={comp.p2.y} stroke="transparent" strokeWidth={30} onMouseDown={e => handleM(e, 'body')}/>
      <line x1={comp.p1.x} y1={comp.p1.y} x2={comp.p2.x} y2={comp.p2.y} stroke={isSelected ? '#3b82f6' : '#334155'} strokeWidth={4} strokeLinecap="round"/>
      <g transform={`translate(${mid.x}, ${mid.y}) rotate(${ang}) scale(${scale})`}>
        {comp.type === ComponentType.RESISTOR && <rect x="-20" y="-10" width="40" height="20" rx="4" fill="#1e293b" stroke="#3b82f6" strokeWidth="2.5"/>}
        {comp.type === ComponentType.BATTERY && (
          <g><line x1="-5" y1="-15" x2="-5" y2="15" stroke="#fbbf24" strokeWidth="5"/><line x1="5" y1="-9" x2="5" y2="9" stroke="#fbbf24" strokeWidth="3"/></g>
        )}
        {(comp.type === ComponentType.DIODE || comp.type === ComponentType.LED) && (
          <g>
            <polygon points="-12,-12 -12,12 12,0" fill={comp.type === ComponentType.LED && absI > 0.01 ? "#ef4444" : "#475569"} stroke="#94a3b8" strokeWidth="2"/>
            <line x1="12" y1="-12" x2="12" y2="12" stroke="#94a3b8" strokeWidth="3"/>
          </g>
        )}
        {comp.type === ComponentType.BULB && <circle r="16" fill={absI > 0.01 ? `rgba(253,224,71,${Math.min(0.8, absI/2)})` : '#1e293b'} stroke="#facc15" strokeWidth="2.5"/>}
      </g>
      <text x={mid.x} y={mid.y + 45} textAnchor="middle" className="text-[14px] fill-emerald-400 font-black tracking-tight">{absI > 0.001 ? `${current.toFixed(2)}A` : ''}</text>
      <circle cx={comp.p1.x} cy={comp.p1.y} r={8} fill={isSelected ? '#3b82f6' : '#1e293b'} onMouseDown={e => handleM(e, 'p1')}/>
      <circle cx={comp.p2.x} cy={comp.p2.y} r={8} fill={isSelected ? '#3b82f6' : '#1e293b'} onMouseDown={e => handleM(e, 'p2')}/>
    </g>
  );
};

export default App;
