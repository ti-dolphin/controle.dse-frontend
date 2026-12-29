import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import { ChecklistIncompleteError } from "../../models/oportunidades/ChecklistPendency";

interface ChecklistPendenciesDialogProps {
  checklistError: ChecklistIncompleteError | null;
  onClose: () => void;
}

const ChecklistPendenciesDialog = ({ checklistError, onClose }: ChecklistPendenciesDialogProps) => (
  <Dialog open={!!checklistError} onClose={onClose} maxWidth="sm" fullWidth scroll="paper">
    <DialogTitle>Checklist incompleto</DialogTitle>
    <DialogContent dividers>
      <Typography variant="body2">{checklistError?.error}</Typography>
      {checklistError?.pendencias.map((pendency, index) => (
        <Box key={index} sx={{ mt: 2 }}>
          <Typography variant="subtitle2" color="primary.main" fontWeight="bold">
            {pendency.seguidor || "Seguidor sem nome"} — {pendency.checklist} ({pendency.itens.length})
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 3 }}>
            {pendency.itens.map((item) => (
              <Typography key={item.ordem} component="li" variant="body2">
                {item.descricao || `Item ${item.ordem} (não cadastrado neste checklist)`}
              </Typography>
            ))}
          </Box>
        </Box>
      ))}
    </DialogContent>
    <DialogActions>
      <Button variant="contained" onClick={onClose}>Entendi</Button>
    </DialogActions>
  </Dialog>
);

export default ChecklistPendenciesDialog;
