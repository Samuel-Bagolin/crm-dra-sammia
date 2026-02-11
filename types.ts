
export type PaymentStatus = 'EM ABERTO' | 'PAGO' | 'PENDENTE';
export type EvolutionLevel = 'Excelente' | 'Bom' | 'Regular' | 'Atenção';

export interface Patient {
  id: string;
  photo?: string;
  name: string;
  dob: string; // ISO format
  motherName: string;
  fatherName: string;
  sessionValue: number;
  notes: string;
  motherPhone: string;
  fatherPhone: string;
  address: string;
  diagnosis?: string;
  school?: string;
  createdAt: string;
}

export interface SessionRecord {
  id: string;
  patientId: string;
  date: string;
  time: string;
  description: string;
  evolution: string;
  evolutionStatus: EvolutionLevel;
  difficulties: string;
  orientations: string;
  nextSteps: string;
}

export interface FinancialRecord {
  id: string;
  patientId: string;
  sessionId: string;
  date: string;
  amount: number;
  status: PaymentStatus;
  receiptImage?: string;
}

export interface AppState {
  patients: Patient[];
  sessions: SessionRecord[];
  financials: FinancialRecord[];
}
