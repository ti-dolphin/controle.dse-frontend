import React, { useCallback, useEffect, useState } from "react";
import { Box, Button, Checkbox, IconButton, Stack, Tooltip, Typography, useTheme,} from "@mui/material";
import BaseTableToolBar from "../../components/shared/BaseTableToolBar";
import BaseDataTable from "../../components/shared/BaseDataTable";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../../redux/store";
import { useOpportunityColumns } from "../../hooks/oportunidades/useOpportunityColumns";
import { debounce } from "lodash";
import { setLoading, setRows, setSearchTerm, setTotals, setFinalizados, setSelectedStatusIds, setSortModel } from "../../redux/slices/oportunidades/opportunityTableSlice";
import OpportunityService from "../../services/oportunidades/OpportunityService";
import { setFeedback } from "../../redux/slices/feedBackSlice";
import { useNavigate } from "react-router-dom";
import { useOpportunityFilters } from "../../hooks/oportunidades/useOpportunityFilters";
import { useIsMobile } from "../../hooks/useIsMobile";
import { setCreating } from "../../redux/slices/oportunidades/opportunitySlice";
import { OpportunityTableFooter } from "../../components/oportunidades/OpportunityTableFooter";
import { FixedSizeGrid } from "react-window";
import OpportunityCard from "../../components/oportunidades/OpportunityCard";
import { GridCheckCircleIcon } from "@mui/x-data-grid";
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import OpportunityFormModal from "../../components/oportunidades/OpportunityFormModal";
import { BaseAddButton } from "../../components/shared/BaseAddButton";
import OpenWithIcon from "@mui/icons-material/OpenWith";
import { ColumnReorderDialog } from "../../components/shared/ColumnReorderDialog";
import { usePersistedColumnOrder, ColumnPreference } from "../../hooks/table/usePersistedColumnOrder";
import { OpportunityStatus } from "../../models/oportunidades/OpportunityStatus";
const OPPORTUNITY_TABLE_KEY='opportunity-list'

const OpportunityTableComponent = () => {
const dispatch = useDispatch();
const user = useSelector((state: RootState) => state.user.user);
const navigate = useNavigate();
const {loading, rows, searchTerm, finalizados, selectedStatusIds, sortModel } = useSelector((state: RootState) => state.opportunityTable);
const [statusOptions, setStatusOptions] = useState<OpportunityStatus[]>([]);
const { columns: rawColumns } = useOpportunityColumns(
  statusOptions,
  selectedStatusIds || [],
  (statusIds: number[]) => dispatch(setSelectedStatusIds(statusIds))
);
const theme=  useTheme();
const toolbarRef = React.useRef<HTMLDivElement>(null);
const [toolbarHeight, setToolbarHeight] = useState(0);
const [columnFiltersHeight, setColumnFiltersHeight] = useState(0);
const columnFiltersRef = React.useRef<HTMLDivElement>(null);
const { filters, handleChangeFilters, clearFilters , activeFilters} = useOpportunityFilters();
const {isMobile } = useIsMobile();
const gridContainerRef = React.useRef<HTMLDivElement>(null);
const changeSearchTerm = (event: React.ChangeEvent<HTMLInputElement>) => {
  dispatch(setSearchTerm(event.target.value)); 
};
  const [columnOrderDialogOpen, setColumnOrderDialogOpen] = useState(false)

  const { orderedColumns: columns, columnVisibilityModel, saveColumnOrder, removeColumnOrder } = usePersistedColumnOrder(
      OPPORTUNITY_TABLE_KEY,
      user!,
      rawColumns
    );
  
    const handleApplyColumnOrder = (preferences: ColumnPreference[]) => {
      saveColumnOrder(preferences);
    };
  
    const removeSavedColumnOrder = async () => {
      await removeColumnOrder()
      setColumnOrderDialogOpen(false)
    }

const handleChangeSearchTerm = debounce(changeSearchTerm, 500);

const openFormModal = () => {
  dispatch(setCreating(true));
}

const navigateToOppDetails = (id : number ) => { 
  navigate(`/oportunidades/${id}`);
};

const handleCleanFilters = ( ) => {
    clearFilters();
    dispatch(setSelectedStatusIds(statusOptions.map((status) => status.CODSTATUS)));
}

useEffect(() => {
  let active = true;
  OpportunityService.getOppStatusOptions()
    .then((statuses: OpportunityStatus[]) => {
      if (!active) return;
      setStatusOptions(statuses);
      // Só define a seleção padrão (todos) na primeira vez; se o usuário já
      // tinha um filtro de status salvo (voltando de outra tela), preserva ele.
      if (selectedStatusIds === null) {
        dispatch(setSelectedStatusIds(statuses.map((status) => status.CODSTATUS)));
      }
    })
    .catch(() => {
      if (!active) return;
      dispatch(setFeedback({ message: "Erro ao carregar os status das oportunidades", type: "error" }));
      setStatusOptions([]);
      dispatch(setSelectedStatusIds([]));
    });
  return () => { active = false; };
}, [dispatch]);

const fetchData = useCallback(async () => {
  if (user && selectedStatusIds !== null) {
    dispatch(setLoading(true));
    try {
      const { opps, total, totalFatDolphin, totalFatDireto } =
        await OpportunityService.getMany({
          user: user,
          searchTerm,
          filters,
          statusIds: selectedStatusIds.join(","),
          finalizados,
        });
      dispatch(setRows(opps));
      dispatch(
          setTotals({
            total,
            totalFatDolphin,
            totalFatDireto,
          })
        );
      dispatch(setLoading(false));
    } catch (e: any) {
      dispatch(setLoading(false));
      setFeedback({
        message: `Erro ao buscar oportunidades: ${e.message}`,
        type: "error",
      });
    }
  }
}, [dispatch, user, searchTerm, filters, finalizados, selectedStatusIds]);

useEffect(() => {
  fetchData();
}, [fetchData]);

useEffect(()=> {
  if (toolbarRef.current) {
    setToolbarHeight(toolbarRef.current.clientHeight);
  }
  if (columnFiltersRef.current) {
    setColumnFiltersHeight(columnFiltersRef.current.clientHeight);
  }
   //log heihgts
}, [toolbarRef.current, columnFiltersRef.current]);

  return (
    <Box
      sx={{
        flex: 1,
        minHeight: 0,
        width: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <BaseTableToolBar handleChangeSearchTerm={handleChangeSearchTerm}>
          
          {!isMobile && (
            <Button
              variant="contained"
              onClick={handleCleanFilters}
              color="primary"
              sx={{ borderRadius: 0, height: 30, fontSize: "12px" }}
            >
              Limpar filtros
            </Button>
            
          )}
          
          <Tooltip title="Ordenar colunas">
            <IconButton
              onClick={() => setColumnOrderDialogOpen(true)}
              sx={{ color: "primary.main", height: 26, width: 26, borderRadius: 0 }}
            >
              <OpenWithIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <BaseAddButton 
          onClick={openFormModal}
          />
          <OpportunityFormModal />
          <Stack
            direction={"row"}
            alignItems={"center"}
            sx={{ padding: 0, gap: 1 }}
          >
            <Checkbox
              sx={{ padding: 0 }}
              checkedIcon={<CheckCircleIcon />}
              icon={<RadioButtonUncheckedIcon />}
              checked={finalizados}
              onChange={(e) => dispatch(setFinalizados(e.target.checked))}
            />
            <Typography fontSize={"12px"} variant="body2" sx={{ padding: 0 }}>
              Finalizados
            </Typography>
          </Stack>
        </BaseTableToolBar>
        {isMobile ? (
          <Box
            ref={gridContainerRef}
            sx={{ flexGrow: 1, display: "flex", alignItems: "center", mt: 2 }}
          >
            <FixedSizeGrid
              style={{ margin: "auto" }}
              columnWidth={gridContainerRef.current?.offsetWidth || 300}
              rowHeight={310}
              columnCount={1}
              rowCount={rows.length}
              width={gridContainerRef.current?.offsetWidth || 300}
              height={gridContainerRef.current?.offsetHeight || 400}
            >
              {({ columnIndex, rowIndex, style }) => {
                return (
                  <OpportunityCard
                    onClick={() =>
                      navigateToOppDetails(Number(rows[rowIndex].CODOS))
                    }
                    styles={style}
                    row={rows[rowIndex]}
                  />
                );
              }}
            </FixedSizeGrid>
          </Box>
        ) : (
          <BaseDataTable
            sx={{ flex: 1, minHeight: 0 }}
            rows={rows}
            columns={columns}
            columnVisibilityModel={columnVisibilityModel}
            loading={loading}
            disableColumnMenu
            disableColumnFilter
            rowHeight={36}
            onRowClick={(params) => navigateToOppDetails(Number(params.id))}
            getRowId={(row: any) => row.CODOS}
            theme={theme}
            sortModel={sortModel}
            onSortModelChange={(model) => dispatch(setSortModel(model))}
            slots={{
              footer: () => <OpportunityTableFooter />,
            }}
          />
        )}
      </Box>
      <ColumnReorderDialog
        open={columnOrderDialogOpen}
        onClose={(() => {setColumnOrderDialogOpen(false)})}
        columns={columns
          .filter((col) => col.field !== "actions" && col.headerName)
          .map((col) => ({ field: col.field, headerName: col.headerName!, hidden: columnVisibilityModel[col.field] === false }))
        }
        onApply={handleApplyColumnOrder}
        onRemoveSavedOrder={removeSavedColumnOrder}
      />
    </Box>
    
  );
};

export default OpportunityTableComponent;
