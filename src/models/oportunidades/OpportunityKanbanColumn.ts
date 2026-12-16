import { Card as KanbanCard } from "@caldwell619/react-kanban";

export interface OpportunityKanbanColumn {
  id: number;
  name: string;
}

export interface ArchivedOpportunity {
  CODOS: number;
  NOME: string;
  projeto: { ID: number };
  adicional: { NUMERO: number };
  cliente: { NOMEFANTASIA: string };
}

export interface KanbanCardFollower {
  CODPESSOA: number;
  NOME: string;
}

export interface KanbanCardOpportunity extends ArchivedOpportunity {
  kanban_column_id: number;
  kanban_column_id_orcamento: number | null;
  data_planejada: string | null;
  DATASOLICITACAO: string | null;
  DATAINICIO: string | null;
  checklist_status: "red" | "yellow" | "green";
  seguidores: KanbanCardFollower[];
  revisao: KanbanCardLatestReview | null;
}

export interface KanbanCardLatestReview {
  numeroRevisao: number;
  data_revisao: string | null;
  data_envio_inicial: string | null;
}

export interface OpportunityKanbanCardData extends KanbanCard {
  id: number;
  opportunity: KanbanCardOpportunity;
}
