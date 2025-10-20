
export interface Check {
  id: number;
  value: number;
  depositDate: string;
  dueDate: string;
  anticipationDays: number;
  discount: number;
  netValue: number;
}

export interface NewCheckInput {
    value: string;
    depositDate: string;
    dueDate: string;
}
