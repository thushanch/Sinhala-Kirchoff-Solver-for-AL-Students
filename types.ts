
export enum ComponentType {
  BATTERY = 'BATTERY',
  RESISTOR = 'RESISTOR',
  BULB = 'BULB',
  CAPACITOR = 'CAPACITOR',
  WIRE = 'WIRE',
  SWITCH = 'SWITCH',
  DIODE = 'DIODE',
  ZENER = 'ZENER',
  LED = 'LED'
}

export enum DiodeModel {
  PERFECT = 'PERFECT',
  NEARLY_PERFECT = 'NEARLY_PERFECT',
  REAL = 'REAL'
}

export interface Point {
  x: number;
  y: number;
}

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  p1: Point;
  p2: Point;
  value: number; // Main value (Voltage, Resistance, Threshold Voltage)
  secondaryValue?: number; // Internal resistance, Zener voltage, etc.
  state?: boolean; // For switch
  subType?: string; // 'Si', 'Ge'
  diodeModel?: DiodeModel;
}

export interface Node {
  id: number;
  x: number;
  y: number;
  connections: string[];
}

export interface SimulationResult {
  nodeVoltages: Map<number, number>;
  branchCurrents: Map<string, number>;
}
