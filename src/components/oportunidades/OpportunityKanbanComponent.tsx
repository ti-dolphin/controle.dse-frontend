import { Box, Chip, CircularProgress, IconButton, InputAdornment, Stack, TextField, Tooltip, Typography, Button, Menu, MenuItem, Checkbox, ListItemText, Divider, FormControlLabel, } from "@mui/material"
import SearchIcon from "@mui/icons-material/Search"
import CheckIcon from "@mui/icons-material/Check"
import CloseIcon from "@mui/icons-material/Close"
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined"
import FilterAltOutlinedIcon from "@mui/icons-material/FilterAltOutlined"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ControlledBoard, Column as KanbanColumn, KanbanBoard, OnDragEndNotification, moveCard } from '@caldwell619/react-kanban'
import { useDispatch, useSelector } from "react-redux"
import { RootState } from "../../redux/store"
import { setFeedback } from "../../redux/slices/feedBackSlice"
import OpportunityKanbanService from "../../services/oportunidades/OpportunityKanbanService"
import { KanbanCardOpportunity, OpportunityKanbanCardData, OpportunityKanbanColumn } from "../../models/oportunidades/OpportunityKanbanColumn"
import { ChecklistIncompleteError } from "../../models/oportunidades/ChecklistPendency"
import OpportunityCard from "./OpportunityCard"
import ChecklistPendenciesDialog from "./ChecklistPendenciesDialog"
import BaseDeleteDialog from "../shared/BaseDeleteDialog"
import OpportunityKanbanCardDialog from "./OpportunityKanbanCardDialog"
import OpportunityKanbanArchivedCardsDialog from "./OpportunityKanbanArchivedCardsDialog";
import { kanbanGlobalStyles, KANBAN_COLUMN_WIDTH } from "../../styles/oportunidades/kanbanGlobalStyles"
import { ARCHIVED_COLUMN_ID, DELETED_COLUMN_ID, KanbanBoardName, isManualMoveAllowed } from "../../utils/kanbanFlowRules"
import { useKanbanEdgeAutoScroll } from "../../hooks/oportunidades/useKanbanEdgeAutoScroll"
import { formatCardTitle } from "../../utils/oportunidades/formatCardTitle"

interface OpportunityKanbanComponentProps {
  board: KanbanBoardName
}

type ColumnField = "kanban_column_id" | "kanban_column_id_orcamento"

const normalizeSearch = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()

const orderBoardColumns = (board: KanbanBoardName, columns: OpportunityKanbanColumn[]) => {
  if (board !== "Comercial") return columns

  const ordered = columns.filter((column) => ![7, 8, 9].includes(Number(column.id)))
  const releasedIndex = ordered.findIndex((column) => normalizeSearch(column.name) === "liberado")
  const reviewIndex = ordered.findIndex((column) => normalizeSearch(column.name) === "revisao")
  if (releasedIndex !== -1 && reviewIndex !== -1) {
    const releasedColumn = ordered[releasedIndex]
    ordered[releasedIndex] = ordered[reviewIndex]
    ordered[reviewIndex] = releasedColumn
  }
  return ordered
}

const buildBoardData = (
  columns: OpportunityKanbanColumn[],
  cards: KanbanCardOpportunity[],
  followerIds: number[],
  columnField: ColumnField,
  searchTerm: string
): KanbanBoard<OpportunityKanbanCardData> => {
  const search = normalizeSearch(searchTerm)
  const filteredCards = cards.filter((opportunity) =>
    (normalizeSearch(opportunity.NOME || "").includes(search) ||
      normalizeSearch(formatCardTitle(opportunity)).includes(search) ||
      String(opportunity.projeto?.ID ?? "").includes(search)) &&
    (followerIds.length === 0 || opportunity.seguidores.some((seguidor) => followerIds.includes(seguidor.CODPESSOA)))
  )

  return {
    columns: columns.map((column) => ({
      id: column.id,
      title: column.name,
      cards: filteredCards
        .filter((opportunity) => opportunity[columnField] === column.id)
        .map((opportunity) => ({
          id: opportunity.CODOS,
          opportunity,
        })),
    })),
  }
}

const OpportunityKanbanComponent = ({ board }: OpportunityKanbanComponentProps) => {
  const dispatch = useDispatch()
  const user = useSelector((state: RootState) => state.user.user)
  const [showAllOverride, setShowAllOverride] = useState<{ userId: number; checked: boolean } | null>(null)
  const showAllCards = showAllOverride && showAllOverride.userId === user?.CODPESSOA
    ? showAllOverride.checked
    : Number(user?.PERM_ADMINISTRADOR) === 1 || Number(user?.PERM_CRM) === 1
  const requestIdRef = useRef(0)
  const columnField: ColumnField = board === "Comercial" ? "kanban_column_id" : "kanban_column_id_orcamento"
  const [columns, setColumns] = useState<OpportunityKanbanColumn[]>([])
  const [allCards, setAllCards] = useState<KanbanCardOpportunity[]>([])
  const [kanbanBoardData, setKanbanBoardData] = useState<KanbanBoard<OpportunityKanbanCardData>>({ columns: [] })
  const [selectedFollowerIds, setSelectedFollowerIds] = useState<number[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const searchTermRef = useRef("")
  const [followerFilterAnchorEl, setFollowerFilterAnchorEl] = useState<null | HTMLElement>(null)
  const [loading, setLoading] = useState(false)
  const [selectedOpportunity, setSelectedOpportunity] = useState<KanbanCardOpportunity | null>(null)
  const [columnToDelete, setColumnToDelete] = useState<KanbanColumn<OpportunityKanbanCardData> | null>(null)
  const [editingColumnId, setEditingColumnId] = useState<number | null>(null)
  const [editingColumnName, setEditingColumnName] = useState("")
  const [openArchiveDialog, setOpenArchiveDialog] = useState(false)
  const [cardToArchive, setCardToArchive] = useState<KanbanCardOpportunity | null>(null)
  const [cardToDelete, setCardToDelete] = useState<KanbanCardOpportunity | null>(null)
  const [checklistError, setChecklistError] = useState<ChecklistIncompleteError | null>(null)

  useKanbanEdgeAutoScroll(".react-kanban-board")

  const selectedFollowerIdsRef = useRef<number[]>(selectedFollowerIds)
  useEffect(() => {
    selectedFollowerIdsRef.current = selectedFollowerIds
  }, [selectedFollowerIds])

  const followerOptions = useMemo(() => {
    const followersById = new Map<number, string>()
    allCards.forEach((opportunity) => {
      opportunity.seguidores.forEach((seguidor) => {
        followersById.set(seguidor.CODPESSOA, seguidor.NOME)
      })
    })
    return Array.from(followersById, ([CODPESSOA, NOME]) => ({ CODPESSOA, NOME }))
      .sort((a, b) => a.NOME.localeCompare(b.NOME))
  }, [allCards])

  const trueCountByColumn = useMemo(() => {
    const counts = new Map<number, number>()
    allCards.forEach((opportunity) => {
      const columnId = opportunity[columnField]
      if (columnId == null) return
      counts.set(columnId, (counts.get(columnId) ?? 0) + 1)
    })
    return counts
  }, [allCards, columnField])

  const handleToggleFollowerFilter = (codpessoa: number, checked: boolean) => {
    const nextIds = checked
      ? [...selectedFollowerIds, codpessoa]
      : selectedFollowerIds.filter((id) => id !== codpessoa)
    setSelectedFollowerIds(nextIds)
    setKanbanBoardData(buildBoardData(columns, allCards, nextIds, columnField, searchTerm))
  }

  const handleClearFollowerFilter = () => {
    setSelectedFollowerIds([])
    setKanbanBoardData(buildBoardData(columns, allCards, [], columnField, searchTerm))
    setFollowerFilterAnchorEl(null)
  }

  const fetchBoard = useCallback(async () => {
    const requestId = ++requestIdRef.current
    if (!user) return
    setLoading(true)
    try {
      const [fetchedColumns, opps] = await Promise.all([
        OpportunityKanbanService.getColumns(board),
        OpportunityKanbanService.getCards(board, board === "Orçamento" ? showAllCards : undefined),
      ])
      if (requestId !== requestIdRef.current) return
      const orderedColumns = orderBoardColumns(board, fetchedColumns)
      setColumns(orderedColumns)
      setAllCards(opps)
      setKanbanBoardData(buildBoardData(orderedColumns, opps, selectedFollowerIdsRef.current, columnField, searchTermRef.current))
    } catch (error) {
      if (requestId !== requestIdRef.current) return
      dispatch(setFeedback({ message: "Erro ao carregar o kanban de oportunidades", type: "error" }))
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [user, dispatch, board, columnField, showAllCards])

  useEffect(() => {
    fetchBoard()
    return () => { requestIdRef.current += 1 }
  }, [fetchBoard])

  const handleConfirmArchiveCard = async () => {
    if (!cardToArchive) return
    try {
      await OpportunityKanbanService.updateCardColumn(cardToArchive.CODOS, board, ARCHIVED_COLUMN_ID)
      dispatch(setFeedback({ message: "Oportunidade arquivada com sucesso", type: "success" }))
      setCardToArchive(null)
      fetchBoard()
    } catch (error: any) {
      setCardToArchive(null)
      dispatch(setFeedback({ message: error?.response?.data?.error || "Erro ao arquivar oportunidade", type: "error" }))
    }
  }

  const handleConfirmDeleteCard = async () => {
    if (!cardToDelete) return
    try {
      await OpportunityKanbanService.updateCardColumn(cardToDelete.CODOS, board, DELETED_COLUMN_ID)
      dispatch(setFeedback({ message: "Oportunidade excluída com sucesso", type: "success" }))
      setCardToDelete(null)
      fetchBoard()
    } catch (error: any) {
      setCardToDelete(null)
      dispatch(setFeedback({ message: error?.response?.data?.error || "Erro ao excluir oportunidade", type: "error" }))
    }
  }

  const handleCardDragEnd: OnDragEndNotification<OpportunityKanbanCardData> = async (card, source, destination) => {
    if (!source || !destination || destination.toColumnId === undefined) return
    const targetColumnId = Number(destination.toColumnId)
    if (destination.toColumnId !== source.fromColumnId) {
      const canRelease = Number(user?.PERM_CHECAGEM_CRM) === 1 || Number(user?.PERM_ADMINISTRADOR) === 1
      const moveCheck = isManualMoveAllowed(targetColumnId, board, Number(source.fromColumnId), canRelease)
      if (!moveCheck.allowed) {
        dispatch(setFeedback({ message: moveCheck.message, type: "error" }))
        return
      }
    }
    setKanbanBoardData((previousBoard) => moveCard(previousBoard, source, destination))
    if (destination.toColumnId !== source.fromColumnId) {
      setAllCards((previousCards) =>
        previousCards.map((opportunity) =>
          opportunity.CODOS === card.id ? { ...opportunity, [columnField]: targetColumnId } : opportunity
        )
      )
      try {
        await OpportunityKanbanService.updateCardColumn(card.id, board, targetColumnId)
      } catch (error: any) {
        if (error?.response?.data?.code === "CHECKLIST_INCOMPLETO") {
          setChecklistError(error.response.data)
        } else {
          dispatch(setFeedback({ message: error?.response?.data?.error || "Erro ao mover oportunidade", type: "error" }))
        }
        fetchBoard()
      }
    }
  }

  const handleStartEditColumn = (column: KanbanColumn<OpportunityKanbanCardData>) => {
    setEditingColumnId(Number(column.id))
    setEditingColumnName(column.title)
  }

  const handleCancelEditColumn = () => {
    setEditingColumnId(null)
    setEditingColumnName("")
  }

  const handleConfirmRenameColumn = async () => {
    const trimmedName = editingColumnName.trim()
    if (!trimmedName || editingColumnId === null) {
      handleCancelEditColumn()
      return
    }
    try {
      await OpportunityKanbanService.renameColumn(editingColumnId, trimmedName)
      handleCancelEditColumn()
      fetchBoard()
    } catch (error: any) {
      dispatch(setFeedback({ message: error?.response?.data?.error || "Erro ao renomear coluna", type: "error" }))
    }
  }

  const handleConfirmDeleteColumn = async () => {
    if (!columnToDelete) return
    try {
      await OpportunityKanbanService.deleteColumn(Number(columnToDelete.id))
      setColumnToDelete(null)
      fetchBoard()
    } catch (error: any) {
      setColumnToDelete(null)
      dispatch(setFeedback({ message: error?.response?.data?.error || "Erro ao remover coluna", type: "error" }))
    }
  }

  return (
    <Box sx={{ flex: '1 1 0', minHeight: 0, width: '100%', backgroundColor: '#e7eaf6', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {kanbanGlobalStyles}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          padding: '10px 16px',
          backgroundColor: 'white',
          borderBottom: '1px solid rgba(0,0,0,0.1)',
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <TextField
            size="small"
            placeholder="Buscar por nome, projeto ou DSE..."
            value={searchTerm}
            onChange={(event) => {
              const value = event.target.value
              setSearchTerm(value)
              searchTermRef.current = value
              setKanbanBoardData(buildBoardData(columns, allCards, selectedFollowerIds, columnField, value))
            }}
            inputProps={{ "aria-label": "Buscar por nome, número do projeto ou código DSE" }}
            InputProps={{
              startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
            }}
            sx={{ width: { xs: 220, sm: 300 } }}
          />
          {board === "Orçamento" && (
            <FormControlLabel
              control={
                <Checkbox
                  checked={showAllCards}
                  onChange={(_, checked) => {
                    if (user) setShowAllOverride({ userId: user.CODPESSOA, checked })
                  }}
                />
              }
              label="Mostrar todos os cartões"
            />
          )}
          <Button
            variant="outlined"
            startIcon={<FilterAltOutlinedIcon />}
            onClick={(event) => setFollowerFilterAnchorEl(event.currentTarget)}
            disabled={loading || followerOptions.length === 0}
          >
            {selectedFollowerIds.length > 0 ? `Seguidores (${selectedFollowerIds.length})` : "Seguidores"}
          </Button>
          <Menu
            anchorEl={followerFilterAnchorEl}
            open={Boolean(followerFilterAnchorEl)}
            onClose={() => setFollowerFilterAnchorEl(null)}
            PaperProps={{ style: { maxHeight: 320, width: 280 } }}
          >
            {followerOptions.map((follower) => {
              const checked = selectedFollowerIds.includes(follower.CODPESSOA)
              return (
                <MenuItem
                  key={follower.CODPESSOA}
                  dense
                  onClick={() => handleToggleFollowerFilter(follower.CODPESSOA, !checked)}
                >
                  <Checkbox checked={checked} size="small" />
                  <ListItemText primary={follower.NOME} />
                </MenuItem>
              )
            })}
            {selectedFollowerIds.length > 0 && (
              <>
                <Divider />
                <MenuItem onClick={handleClearFollowerFilter} sx={{ color: 'primary.main', justifyContent: 'center' }}>
                  Limpar filtro
                </MenuItem>
              </>
            )}
          </Menu>
        </Box>
        <Button
          variant="outlined"
          onClick={() => setOpenArchiveDialog(true)}
        >
          Arquivados
        </Button>
      </Box>
      <Box sx={{ flex: '1 1 0', minHeight: 0 }}>
      {loading ? (
        <Box sx={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center" }}>
          <CircularProgress />
        </Box>
      ) : (
        <ControlledBoard
          disableColumnDrag
          allowAddColumn={false}
          allowAddCard={false}
          allowRemoveCard={false}
          onCardDragEnd={handleCardDragEnd}
          renderColumnHeader={(column) => (
            <Box
              sx={{
                flexShrink: 0,
                backgroundColor: '#ffffff',
                borderRadius: '8px 8px 0 0',
                padding: '8px 8px 8px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid rgba(0,0,0,0.1)',
              }}
            >
              {editingColumnId === Number(column.id) ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flex: 1 }}>
                  <TextField
                    size="small"
                    autoFocus
                    value={editingColumnName}
                    onChange={(e) => setEditingColumnName(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        e.stopPropagation()
                        handleConfirmRenameColumn()
                      }
                      if (e.key === 'Escape') {
                        e.preventDefault()
                        e.stopPropagation()
                        handleCancelEditColumn()
                      }
                    }}
                    sx={{ flex: 1, '& .MuiOutlinedInput-root': { height: 30, fontSize: 13 } }}
                  />
                  <IconButton size="small" onClick={handleConfirmRenameColumn} sx={{ color: 'primary.main' }}>
                    <CheckIcon fontSize="small" />
                  </IconButton>
                  <IconButton size="small" onClick={handleCancelEditColumn}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Box>
              ) : (
                <Box
                  onClick={() => handleStartEditColumn(column)}
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.5, cursor: 'pointer', overflow: 'hidden' }}
                >
                  <Typography variant="subtitle2" noWrap sx={{ color: 'primary.main', fontWeight: 700 }}>
                    {column.title}
                  </Typography>
                  <EditOutlinedIcon sx={{ fontSize: 14, color: 'primary.main', opacity: 0.4, flexShrink: 0 }} />
                </Box>
              )}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                <Chip
                  size="small"
                  label={column.cards.length}
                  sx={{ backgroundColor: 'primary.light', color: 'primary.main', fontWeight: 700 }}
                />
                <Tooltip title={(trueCountByColumn.get(Number(column.id)) ?? 0) > 0 ? "Mova as oportunidades pra outra coluna antes de excluir" : "Remover coluna"}>
                  <span>
                    <IconButton
                      size="small"
                      disabled={(trueCountByColumn.get(Number(column.id)) ?? 0) > 0}
                      onClick={() => setColumnToDelete(column)}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            </Box>
          )}
          renderCard={(card) => (
            <OpportunityCard
              row={card.opportunity}
              onClick={() => setSelectedOpportunity(card.opportunity)}
              showKanbanDates
              showChecklistStatus={board === "Orçamento"}
              styles={{ width: KANBAN_COLUMN_WIDTH - 24, minHeight: 'auto', maxHeight: 'none', margin: '0 12px 12px 12px' }}
              actions={
                <Stack direction="row" gap={0.5}>
                  <Tooltip title="Arquivar">
                    <IconButton
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation()
                        setCardToArchive(card.opportunity)
                      }}
                    >
                      <ArchiveOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Excluir">
                    <IconButton
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation()
                        setCardToDelete(card.opportunity)
                      }}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              }
            />
          )}
        >
          {kanbanBoardData}
        </ControlledBoard>
      )}
      </Box>
      <ChecklistPendenciesDialog checklistError={checklistError} onClose={() => setChecklistError(null)} />
      <BaseDeleteDialog
        open={!!columnToDelete}
        onConfirm={handleConfirmDeleteColumn}
        onCancel={() => setColumnToDelete(null)}
        title="Remover coluna"
        message={`Tem certeza de que deseja remover a coluna "${columnToDelete?.title}"?`}
      />
      <BaseDeleteDialog
        open={!!cardToArchive}
        onConfirm={handleConfirmArchiveCard}
        onCancel={() => setCardToArchive(null)}
        title="Arquivar oportunidade"
        message="Tem certeza de que deseja arquivar essa oportunidade?"
      />
      <BaseDeleteDialog
        open={!!cardToDelete}
        onConfirm={handleConfirmDeleteCard}
        onCancel={() => setCardToDelete(null)}
        title="Excluir oportunidade"
        message="Tem certeza de que deseja excluir essa oportunidade?"
      />
      <OpportunityKanbanCardDialog
        open={!!selectedOpportunity}
        board={board}
        opportunity={selectedOpportunity}
        onClose={() => {
          setSelectedOpportunity(null)
          fetchBoard()
        }}
      />
      <OpportunityKanbanArchivedCardsDialog
        open={openArchiveDialog}
        board={board}
        onClose={() => setOpenArchiveDialog(false)}
        onUnarchive={() => {
          setOpenArchiveDialog(false)
          fetchBoard()
        }}
      />
    </Box>
  )
}

export default OpportunityKanbanComponent
