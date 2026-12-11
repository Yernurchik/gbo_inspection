export interface MonitoringReport {
  id: string;
  branch_id: string;
  equipment_id: string;
  room_id: string;
  period: string;
  location: string;
  condition: 'good' | 'attention' | 'faulty';
  notes: string;
  author_id: string | null;
  author_name: string;
  created_at: string;
}
export const conditions: Record<string, string> = {
  good: 'Исправно',
  attention: 'Есть замечания',
  faulty: 'Неисправно',
};
