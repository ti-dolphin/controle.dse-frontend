export interface ChecklistPendency {
  seguidor: string | null;
  checklist: string;
  itens: { ordem: number; descricao: string | null }[];
}

export interface ChecklistIncompleteError {
  code: "CHECKLIST_INCOMPLETO";
  error: string;
  pendencias: ChecklistPendency[];
}
