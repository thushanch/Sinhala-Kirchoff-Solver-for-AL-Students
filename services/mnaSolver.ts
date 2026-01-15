
import * as math from 'mathjs';
import { CircuitComponent, ComponentType, Node, SimulationResult, DiodeModel } from '../types';

export function solveCircuit(
  components: CircuitComponent[],
  nodes: Node[],
  dt: number = 0.05,
  capacitorVoltages: Map<string, number>
): SimulationResult & { error?: string } {
  const nodeCount = nodes.length;
  if (nodeCount < 2) {
    return { nodeVoltages: new Map(), branchCurrents: new Map(), error: "පරිපථය සම්පූර්ණ නැත" };
  }

  const nodeToIndex = new Map<number, number>();
  nodes.forEach((n, idx) => nodeToIndex.set(n.id, idx));

  const voltageSources = components.filter(c => 
    c.type === ComponentType.BATTERY && (c.secondaryValue || 0) === 0
  );
  
  // We handle Nearly Perfect diodes as voltage sources if forward biased? 
  // No, easier to use iterative conductance for stability in this UI.
  
  const size = nodeCount + voltageSources.length;
  let A = math.zeros(size, size) as math.Matrix;
  let B = math.zeros(size) as math.Matrix;

  // Simple heuristic for non-linear components: 
  // For diodes, we'll assume they are off, solve, check bias, then re-solve if needed.
  // To keep it real-time and stable, we use a high-conductance/low-conductance approach.
  
  components.forEach(comp => {
    const id1 = getNodeIdAt(comp.p1, nodes);
    const id2 = getNodeIdAt(comp.p2, nodes);
    if (id1 === -1 || id2 === -1) return;

    const idx1 = nodeToIndex.get(id1)!;
    const idx2 = nodeToIndex.get(id2)!;

    switch (comp.type) {
      case ComponentType.RESISTOR:
      case ComponentType.BULB:
        addConductance(A, idx1, idx2, 1 / Math.max(1e-6, comp.value));
        break;
      case ComponentType.WIRE:
        addConductance(A, idx1, idx2, 1e6);
        break;
      case ComponentType.SWITCH:
        addConductance(A, idx1, idx2, comp.state ? 1e6 : 1e-12);
        break;
      case ComponentType.BATTERY:
        if ((comp.secondaryValue || 0) > 0) {
          addConductance(A, idx1, idx2, 1 / comp.secondaryValue!);
        }
        break;
      case ComponentType.CAPACITOR:
        const Geq = comp.value / dt;
        addConductance(A, idx1, idx2, Geq);
        const Ieq = Geq * (capacitorVoltages.get(comp.id) || 0);
        B.set([idx1], (B.get([idx1]) as number) - Ieq);
        B.set([idx2], (B.get([idx2]) as number) + Ieq);
        break;
      case ComponentType.DIODE:
      case ComponentType.LED:
        // Initial guess: Forward biased with high resistance
        addConductance(A, idx1, idx2, 1e-2); 
        break;
    }
  });

  voltageSources.forEach((vSrc, i) => {
    const idx1 = nodeToIndex.get(getNodeIdAt(vSrc.p1, nodes))!;
    const idx2 = nodeToIndex.get(getNodeIdAt(vSrc.p2, nodes))!;
    const vIdx = nodeCount + i;
    A.set([vIdx, idx1], 1);
    A.set([vIdx, idx2], -1);
    A.set([idx1, vIdx], 1);
    A.set([idx2, vIdx], -1);
    B.set([vIdx], vSrc.value);
  });

  for (let j = 0; j < size; j++) A.set([0, j], 0);
  A.set([0, 0], 1);
  B.set([0], 0);

  let x: math.Matrix;
  try {
    x = math.lusolve(A, B) as math.Matrix;
  } catch {
    return { nodeVoltages: new Map(), branchCurrents: new Map(), error: "විවෘත පරිපථයකි" };
  }

  const nodeVoltages = new Map<number, number>();
  nodes.forEach((n, idx) => nodeVoltages.set(n.id, x.get([idx, 0]) as number));

  // Second Pass for Diodes (Simplified Iteration)
  components.forEach(comp => {
    if (comp.type === ComponentType.DIODE || comp.type === ComponentType.LED) {
      const v1 = nodeVoltages.get(getNodeIdAt(comp.p1, nodes)) || 0;
      const v2 = nodeVoltages.get(getNodeIdAt(comp.p2, nodes)) || 0;
      const vForward = v1 - v2;
      const threshold = comp.diodeModel === DiodeModel.PERFECT ? 0 : comp.value;
      
      let isForward = vForward > threshold;
      
      // Update A and B for a more accurate solve in the final pass
      const idx1 = nodeToIndex.get(getNodeIdAt(comp.p1, nodes))!;
      const idx2 = nodeToIndex.get(getNodeIdAt(comp.p2, nodes))!;
      
      if (isForward) {
        let gForward = comp.diodeModel === DiodeModel.REAL ? 10 : 1e5;
        addConductance(A, idx1, idx2, gForward);
        // Offset B for Nearly Perfect 0.7V drop
        if (comp.diodeModel === DiodeModel.NEARLY_PERFECT || comp.diodeModel === DiodeModel.REAL) {
          B.set([idx1], (B.get([idx1]) as number) - (threshold * gForward));
          B.set([idx2], (B.get([idx2]) as number) + (threshold * gForward));
        }
      } else {
        addConductance(A, idx1, idx2, 1e-12);
      }
    }
  });

  // Final Solve
  try {
    x = math.lusolve(A, B) as math.Matrix;
  } catch {
    // Keep first pass if second fails
  }

  nodes.forEach((n, idx) => nodeVoltages.set(n.id, x.get([idx, 0]) as number));

  const branchCurrents = new Map<string, number>();
  components.forEach(comp => {
    const v1 = nodeVoltages.get(getNodeIdAt(comp.p1, nodes)) || 0;
    const v2 = nodeVoltages.get(getNodeIdAt(comp.p2, nodes)) || 0;
    const dV = v1 - v2;

    if (comp.type === ComponentType.BATTERY && (comp.secondaryValue || 0) === 0) {
      const vSrcIdx = voltageSources.findIndex(s => s.id === comp.id);
      branchCurrents.set(comp.id, x.get([nodeCount + vSrcIdx, 0]) as number);
    } else if (comp.type === ComponentType.BATTERY) {
       branchCurrents.set(comp.id, (comp.value - dV) / comp.secondaryValue!);
    } else if (comp.type === ComponentType.SWITCH) {
       branchCurrents.set(comp.id, comp.state ? dV * 1e6 : 0);
    } else if (comp.type === ComponentType.DIODE || comp.type === ComponentType.LED) {
       const threshold = comp.diodeModel === DiodeModel.PERFECT ? 0 : comp.value;
       if (dV > threshold) {
         const g = comp.diodeModel === DiodeModel.REAL ? 10 : 1e5;
         branchCurrents.set(comp.id, (dV - threshold) * g);
       } else {
         branchCurrents.set(comp.id, 0);
       }
    } else {
       const R = comp.type === ComponentType.WIRE ? 1e-6 : comp.value;
       branchCurrents.set(comp.id, dV / Math.max(1e-12, R));
    }
  });

  return { nodeVoltages, branchCurrents };
}

function addConductance(A: math.Matrix, i: number, j: number, G: number) {
  A.set([i, i], (A.get([i, i]) as number) + G);
  A.set([j, j], (A.get([j, j]) as number) + G);
  A.set([i, j], (A.get([i, j]) as number) - G);
  A.set([j, i], (A.get([j, i]) as number) - G);
}

function getNodeIdAt(p: {x: number, y: number}, nodes: Node[]): number {
  return nodes.find(n => n.x === p.x && n.y === p.y)?.id ?? -1;
}
