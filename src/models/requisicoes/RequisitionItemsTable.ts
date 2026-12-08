export interface RequisitionItemsTableProps {
  tableMaxHeight?: number;
  hideFooter: boolean;
}

export interface RequisitionItemsTableHandle {
  /** Aplica no Redux os valores de células ainda em edição no grid. */
  commitPendingEdits: () => Promise<void>;
}

export interface PatrimonyFormData {
  nome: string;
  descricao: string;
  nserie: string;
  tipo: number;
  valor_compra: number;
  calibracao: number;
  data_proxima_calibracao: string;
  responsavel?: number;
  projeto?: number;
}