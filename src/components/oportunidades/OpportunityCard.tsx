import React from "react";
import { Box, Typography, Stack, Avatar, Tooltip, Chip, Card, CardContent, CardActions } from "@mui/material";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import { getDateFromISOstring } from "../../utils";
import { formatCardTitle } from "../../utils/oportunidades/formatCardTitle";

interface OpportunityCardProps {
  row: any;
  styles?: React.CSSProperties;
  onClick?: () => void;
  actions?: React.ReactNode;
  showKanbanDates?: boolean;
  showChecklistStatus?: boolean;
}

const AVATAR_COLORS = ["#e57373", "#f06292", "#ba68c8", "#9575cd", "#7986cb", "#64b5f6", "#4db6ac", "#81c784", "#ffb74d"];

const getInitials = (nome: string) => {
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
};

const getAvatarColor = (nome: string) => {
  let hash = 0;
  for (let i = 0; i < nome.length; i++) hash = nome.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

const formatCardDate = (data?: string | null) => {
  if (!data) return "-";
  const date = getDateFromISOstring(data);
  return date ? date.toLocaleDateString("pt-BR") : "-";
};

const CHECKLIST_STATUS_LABELS: Record<string, string> = { red: "vermelho", yellow: "amarelo", green: "verde" };
const CHECKLIST_STATUS_COLORS: Record<string, string> = { red: "error.main", yellow: "warning.main", green: "success.main" };

const OpportunityCard: React.FC<OpportunityCardProps> = ({
  row,
  styles,
  onClick,
  actions,
  showKanbanDates = false,
  showChecklistStatus = false,
}) => {
  const seguidores: { NOME: string }[] = row?.seguidores ?? [];
  const statusColor = CHECKLIST_STATUS_COLORS[row?.checklist_status] || "error.main";

  return (
    <Card
      elevation={3}
      sx={{
        ...styles,
        margin: "8px auto",
        boxShadow: 2,
        borderRadius: 2,
        overflow: "hidden",
        maxHeight: 300,
        minHeight: 300,
        fontSize: "0.8rem",
        ...(showChecklistStatus && { borderTop: 4, borderTopColor: statusColor }),
      }}
      style={styles}
      onClick={onClick}
    >
      <CardContent
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          padding: "12px",
          fontSize: "0.8rem",
        }}
      >
        <Stack direction="row" alignItems="flex-start" spacing={0.75} sx={{ width: "100%", minWidth: 0 }}>
          {showChecklistStatus && (
            <Tooltip title={`Preenchimento dos checklists: ${CHECKLIST_STATUS_LABELS[row?.checklist_status] || "vermelho"}`}>
              <Box
                aria-label={`Preenchimento dos checklists ${CHECKLIST_STATUS_LABELS[row?.checklist_status] || "vermelho"}`}
                sx={{
                  width: 10,
                  height: 10,
                  flexShrink: 0,
                  marginTop: "4px",
                  borderRadius: "50%",
                  bgcolor: statusColor,
                }}
              />
            </Tooltip>
          )}
          <Typography color="primary" sx={{ whiteSpace: "normal", wordBreak: "break-word", flex: 1, minWidth: 0 }}>
            {formatCardTitle(row)}
          </Typography>
        </Stack>

        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ width: "100%", mt: 1.5 }}>
          {showKanbanDates ? (
            <Stack spacing={0.25}>
              <Typography variant="caption" sx={{ lineHeight: 1.35 }}>
                <Box component="span" sx={{ fontWeight: 700 }}>Data de solicitação:</Box>{" "}
                {formatCardDate(row?.DATASOLICITACAO)}
              </Typography>
              <Typography variant="caption" sx={{ lineHeight: 1.35 }}>
                <Box component="span" sx={{ fontWeight: 700 }}>Data planejada:</Box>{" "}
                {formatCardDate(row?.data_planejada)}
              </Typography>
              {row?.revisao && (
                <>
                  <Typography variant="caption" sx={{ lineHeight: 1.35 }}>
                    <Box component="span" sx={{ fontWeight: 700 }}>Data da revisão {row.revisao.numeroRevisao}:</Box>{" "}
                    {formatCardDate(row.revisao.data_revisao)}
                  </Typography>
                  <Typography variant="caption" sx={{ lineHeight: 1.35 }}>
                    <Box component="span" sx={{ fontWeight: 700 }}>Envio inicial da revisão {row.revisao.numeroRevisao}:</Box>{" "}
                    {formatCardDate(row.revisao.data_envio_inicial)}
                  </Typography>
                </>
              )}
            </Stack>
          ) : row?.data_planejada ? (
            <Chip
              size="small"
              icon={<AccessTimeIcon sx={{ fontSize: 14 }} />}
              label={formatCardDate(row.data_planejada)}
              sx={{ height: 22, fontSize: 11 }}
            />
          ) : (
            <Box />
          )}

          {seguidores.length > 0 && (
            <Stack direction="row" sx={{ ml: "auto" }}>
              {seguidores.map((seguidor, index) => (
                <Tooltip key={seguidor.NOME + index} title={seguidor.NOME}>
                  <Avatar
                    sx={{
                      width: 24,
                      height: 24,
                      fontSize: 11,
                      bgcolor: getAvatarColor(seguidor.NOME),
                      border: "2px solid white",
                      marginLeft: index === 0 ? 0 : "-8px",
                    }}
                  >
                    {getInitials(seguidor.NOME)}
                  </Avatar>
                </Tooltip>
              ))}
            </Stack>
          )}
        </Stack>
      </CardContent>
      {actions && <CardActions>{actions}</CardActions>}
    </Card>
  );
};

export default OpportunityCard;
