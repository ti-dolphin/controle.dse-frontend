import {
  GridCellModes,
  GridCellModesModel,
  GridCellParams,
  GridCloseIcon,
  GridColumnResizeParams,
  GridRowHeightParams,
  GridRowModel,
  GridRowSelectionModel,
  gridEditRowsStateSelector,
  useGridApiRef,
} from "@mui/x-data-grid";
import React, { useCallback, useEffect, useState, useMemo } from "react";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { useRequisitionItemColumns } from "../../hooks/requisicoes/useRequisitionItemColumns";
import { RequisitionItem } from "../../models/requisicoes/RequisitionItem";
import { calculateUnitPriceWithTaxes, formatCurrency } from "../../utils";
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Typography,
  useTheme,
  ListItem,
  ListItemButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from "@mui/material";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../../redux/store";
import RequisitionItemService from "../../services/requisicoes/RequisitionItemService";
import BaseDataTable from "../shared/BaseDataTable";
import BaseTableToolBar from "../shared/BaseTableToolBar";
import { debounce, keyBy, orderBy } from "lodash";
import { setFeedback } from "../../redux/slices/feedBackSlice";
import { useRequisitionItemPermissions } from "../../hooks/requisicoes/useRequisitionITemPermissions";
import {
  removeItem,
  replaceItem,
  setCurrentQuoteIdSelected,
  setItems,
  setProductsAdded,
  setRefresh,
  setSelectedQuote,
  setUpdatingChildReqItems,
  setUpdatingRecentProductsQuantity,
  setViewingItemAttachment,
  setItemSettingMlCode,
  setItemLinkingQuote,
} from "../../redux/slices/requisicoes/requisitionItemSlice";
import QuoteService from "../../services/requisicoes/QuoteService";
import { useNavigate, useParams } from "react-router-dom";
import { Quote } from "../../models/requisicoes/Quote";
import { QuoteItemService } from "../../services/requisicoes/QuoteItemService";
import {
  setAddingReqItems,
  setQuoteItems,
} from "../../redux/slices/requisicoes/quoteItemSlice";

import {
  setRefreshRequisition,
  updateRequisitionField,
} from "../../redux/slices/requisicoes/requisitionSlice";
import { toggleRefreshReqComments } from "../../redux/slices/requisicoes/requisitionCommentSlice";
import {
  formatDateStringtoISOstring,
  formatDateToISOstring,
  getDateFromISOstring,
  getDateKey,
  normalizeOcValue,
  normalizeText,
} from "../../utils";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import RequisitionTrackingDialog from "../mercadoLivre/RequisitionTrackingDialog";
import MlCodeDialog from "../mercadoLivre/MlCodeDialog";
import RequisitionService from "../../services/requisicoes/RequisitionService";
import UpdateChildReqItemsDialog from "./UpdateChildReqItemsDialog";
import { useIsMobile } from "../../hooks/useIsMobile";
import RequisitionItemAttachmentList from "./RequisitionItemAttachmentList";
import {
  setItemsToAttend,
  setNotAttendedItems,
} from "../../redux/slices/requisicoes/attenItemsSlice";
import { useUserOptions } from "../../hooks/useUserOptions";
import { useProjectOptions } from "../../hooks/projectOptionsHook";
import { usePatrimonyTypeOptions } from "../../hooks/patrimonios/usePatrimonyTypeOptions";
import { PatrimonyService } from "../../services/patrimonios/PatrimonyService";
import MovementationService from "../../services/patrimonios/MovementationService";
import ElegantInput from "../shared/ui/Input";
import OptionsField from "../shared/ui/OptionsField";
import StickyHorizontalScrollbar from "../shared/StickyHorizontalScrollbar";
import {
  RequisitionItemsTableProps,
  RequisitionItemsTableHandle,
  PatrimonyFormData,
} from "../../models/requisicoes/RequisitionItemsTable";

// Maior preço unitário com impostos entre as cotações disponíveis do item,
// esteja ele marcado ou não. Retorna 0 quando nenhum valor foi preenchido.
const getHighestQuotedPrice = (item: RequisitionItem): number =>
  (item.items_cotacao ?? []).reduce((highest: number, option: any) => {
    if (!option || Number(option.indisponivel) > 0) return highest;
    const price = calculateUnitPriceWithTaxes(
      Number(option.preco_unitario || 0),
      Number(option.IPI || 0),
      Number(option.ST || 0)
    );
    return price > highest ? price : highest;
  }, 0);

const RequisitionItemsTable = React.forwardRef<
  RequisitionItemsTableHandle,
  RequisitionItemsTableProps
>(({
  tableMaxHeight,
  hideFooter,
}, ref) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const theme = useTheme();
  const { id_requisicao } = useParams();

  const { requisition, refreshRequisition } = useSelector(
    (state: RootState) => state.requisition
  );
  const attendingItems = useSelector(
    (state: RootState) => state.attendingItemsSlice.attendingItems
  );
  const quote = useSelector((state: RootState) => state.quote.quote);
  const quoteItems = useSelector(
    (state: RootState) => state.quoteItem.quoteItems
  );
  const addingReqItems = useSelector(
    (state: RootState) => state.quoteItem.addingReqItems
  );
  const user = useSelector((state: RootState) => state.user.user);
  const {
    items,
    newItems,
    pendingNewItems,
    updatingRecentProductsQuantity,
    refresh,
    currentQuoteIdSelected,
    selectedQuote,
    updatingChildReqItems,
    viewingItemAttachment,
    viewingItemAttachmentType,
    itemSettingMlCode,
  } = useSelector((state: RootState) => state.requisitionItem);

  const itemLinkingQuote = useSelector(
    (state: RootState) => state.requisitionItem.itemLinkingQuote
  )

  const { isMobile } = useIsMobile();
  const gridApiRef = useGridApiRef();
  const permissionsFromHook = useRequisitionItemPermissions(user, requisition);
  const { userOptions } = useUserOptions();
  const { projectOptions } = useProjectOptions();
  const { patirmonyTypeOptions } = usePatrimonyTypeOptions();
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [quotesTotal, setQuotesTotal] = useState<Quote[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [cellModesModel, setCellModesModel] = React.useState<GridCellModesModel>({});
  const [selectionModel, setSelectionModel] = React.useState<GridRowSelectionModel>([]);
  const [quoteItemsSelected, setQuoteItemsSelected] = useState<Map<number, number>>(new Map());
  const [loading, setLoading] = useState(false);
  const [blockFields, setBlockFields] = useState(false);
  const [selectingCheapest, setSelectingCheapest] = useState(false);
  const [quoteListOpen, setQuoteListOpen] = useState<boolean>(false);
  const [patrimonyDialogOpen, setPatrimonyDialogOpen] = useState(false);
  const [selectedPatrimonyItem, setSelectedPatrimonyItem] = useState<RequisitionItem | null>(null);
  const [savingPatrimony, setSavingPatrimony] = useState(false);
  const [createdPatrimonyItemIds, setCreatedPatrimonyItemIds] = useState<Set<number>>(new Set());
  const [patrimonyFormData, setPatrimonyFormData] = useState<PatrimonyFormData>({
    nome: "",
    descricao: "",
    nserie: "",
    tipo: 0,
    valor_compra: 0,
    calibracao: 0,
    data_proxima_calibracao: "",
    responsavel: undefined,
    projeto: undefined,
  });

  const [trackingDialogOpen, setTrackingDialogOpen] = useState(false);
  const [dialogSelectQuoteForUpdate, setDialogSelectQuoteForUpdate] = useState(false)
  const [selectedQuotesForUpdate, setSelectedQuotesForUpdate] = useState<number[]>([]);
  const [updatingSelectedQuotes, setUpdatingSelectedQuotes] = useState(false);

  const codigosMl = useMemo(
    () => [
      ...new Set(
        items
          .flatMap((item: any) => item.codigos_ml ?? [])
          .map((codigo: any) => String(codigo.codigo_ml ?? "").trim())
          .filter((codigo: string) => codigo !== "")
      ),
    ],
    [items]
  );

  const palavrasChavePorCodigo = useMemo(() => {
    const map: Record<string, string[]> = {};
    items.forEach((item: any) => {
      const codigosPorId: Record<number, string> = {};
      (item.codigos_ml ?? []).forEach((codigo: any) => {
        codigosPorId[codigo.id_codigo_ml] = String(codigo.codigo_ml ?? "").trim();
      });
      (item.palavras_chave_ml ?? []).forEach((palavra: any) => {
        if (palavra.id_codigo_ml === null || palavra.id_codigo_ml === undefined)
          return;
        const key = codigosPorId[palavra.id_codigo_ml];
        if (!key) return;
        map[key] = [...(map[key] || []), palavra.palavra_chave];
      });
    });
    return map;
  }, [items]);

  const itensComPalavraChave = useMemo(
    () =>
      items
        .filter(
          (item: any) =>
            (item.palavras_chave_ml ?? []).length > 0 &&
            (item.codigos_ml ?? []).length === 0
        )
        .map((item: any) => ({
          produto_descricao: item.produto_descricao || "",
          palavras: item.palavras_chave_ml.map((p: any) => p.palavra_chave),
        })),
    [items]
  );

  const itemsRef = React.useRef(items);
  const pendingRowUpdates = React.useRef<Map<number, number>>(new Map());
  const fetchSeqRef = React.useRef(0);

  const permissions = useMemo(() => {
    if (!requisition?.status) {
      return { editItemFieldsPermitted: false, createQuotePermitted: false };
    }
    
    const isBuyer = Number(user?.PERM_COMPRADOR) === 1;
    const isReceivingStep = requisition.status?.nome?.toLowerCase() === "recebimento" || requisition.status?.nome?.toLowerCase() === "lançar nf"

    if (isBuyer && isReceivingStep) {
      return {
        editItemFieldsPermitted: true,
        createQuotePermitted: permissionsFromHook.createQuotePermitted,
      };
    }
    
    return permissionsFromHook;

  }, [permissionsFromHook, requisition?.status, user]);
  const { editItemFieldsPermitted, createQuotePermitted } = permissions;
  const canSelectCheapest = [
    "em cotacao",
    "aprovacao gerente",
    "aprovacao diretoria",
    "comprar",
  ].includes(normalizeText(requisition.status?.nome)) &&
    !addingReqItems && !updatingRecentProductsQuantity && !attendingItems;

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const handleDeleteItem = useCallback(
    async (id_item_requisicao: number) => {
      setBlockFields(true);
      try {
        const updatedItems = itemsRef.current.filter(
          (item) => item.id_item_requisicao !== id_item_requisicao
        );
        dispatch(removeItem(id_item_requisicao));
        await RequisitionItemService.delete(id_item_requisicao);
        dispatch(setRefreshRequisition(!refreshRequisition));
        dispatch(
          setProductsAdded(
            updatedItems.map((item: RequisitionItem) => item.id_produto)
          )
        );
        setBlockFields(false);
        return;
      } catch (e: any) {
        dispatch(setRefreshRequisition(!refreshRequisition));
        dispatch(
          setFeedback({ message: "Erro ao excluir itens", type: "error" })
        );
        setBlockFields(false);
      }
    },
    [dispatch, refreshRequisition]
  );

  const handleFillOCS = useCallback(
    async (ocValue: number) => {
      try {
        await RequisitionItemService.updateOCS(
          selectionModel as number[],
          ocValue
        );
        setSelectionModel([]);
        dispatch(setRefresh(!refresh));
      } catch (e: any) {
        dispatch(
          setFeedback({ message: "Erro ao preencher OC", type: "error" })
        );
      }
    },
    [dispatch, refresh, selectionModel]
  );

  const handleFillShippingDate = useCallback(
    async (date: string) => {
      if (!date) {
        dispatch(
          setFeedback({
            message: "Data inválida ou no formato errado",
            type: "error",
          })
        );
        return;
      }
      if (date) {
        const isoDate = formatDateStringtoISOstring(date);
        try {
          await RequisitionItemService.updateShippingDate(
            selectionModel as number[],
            isoDate
          );
          setSelectionModel([]);
          dispatch(setRefresh(!refresh));
        } catch (e) {
          dispatch(
            setFeedback({
              message: "Erro ao preencher data de entrega",
              type: "error",
            })
          );
        }
      }
    },
    [dispatch, refresh, selectionModel]
  );

  const recalculateQuoteItemsTotals = useCallback(async () => {
    try {
      const { custo_total_itens, custo_total_frete, custo_desconto } =
        await RequisitionItemService.recalculateQuoteItemsTotals(
          Number(id_requisicao)
        );
      dispatch(
        updateRequisitionField({ field: "custo_total_itens", value: custo_total_itens })
      );
      dispatch(
        updateRequisitionField({ field: "custo_total_frete", value: custo_total_frete })
      );
      dispatch(
        updateRequisitionField({ field: "custo_desconto", value: custo_desconto })
      );
    } catch (error: any) {
      dispatch(
        setFeedback({
          message: "Erro ao recalcular o total da requisição",
          type: "error",
        })
      );
    }
  }, [dispatch, id_requisicao]);

  const debouncedRecalculateTotals = useMemo(
    () => debounce(recalculateQuoteItemsTotals, 2000),
    [recalculateQuoteItemsTotals]
  );

  useEffect(
    () => () => {
      debouncedRecalculateTotals.flush();
    },
    [debouncedRecalculateTotals]
  );

  useEffect(() => {
    const fetchQuotes = async() => {
      if (!itemLinkingQuote && !dialogSelectQuoteForUpdate)  return
      try {
        const data = await QuoteService.getMany({
          id_requisicao: requisition.ID_REQUISICAO
        })
        setQuotes(data)
      } catch (error) {
        dispatch(
          setFeedback({
            message: 'Erro ao buscar as cotações',
            type: 'error'
          })
        )
      }
    }
    fetchQuotes()
  }, [itemLinkingQuote, dialogSelectQuoteForUpdate, requisition.ID_REQUISICAO, dispatch])

  const handleChangeQuoteItemsSelected = useCallback(
    async (
      e: React.ChangeEvent<HTMLInputElement>,
      id_item_cotacao: number,
      id_item_requisicao: number
    ) => {
      const isChecking = e.target.checked;

      if (!isChecking && requisition.status?.nome.toLowerCase() !== "em cotação") {
        dispatch(
          setFeedback({
            message: "Apenas itens em cotação podem ser removidos",
            type: "error",
          })
        );
        return;
      }

      const nextSelectedQuoteItem = isChecking ? id_item_cotacao : null;
      setBlockFields(true);

      try {
        await RequisitionItemService.updateQuoteItemsSelected(
          id_item_requisicao,
          nextSelectedQuoteItem
        );
        setQuoteItemsSelected((previous) => {
          const next = new Map(previous);
          if (nextSelectedQuoteItem) {
            next.set(id_item_requisicao, nextSelectedQuoteItem);
          } else {
            next.delete(id_item_requisicao);
          }
          return next;
        });
        const currentItem = itemsRef.current.find(
          (item) => item.id_item_requisicao === id_item_requisicao
        );
        if (currentItem) {
          dispatch(
            replaceItem({
              id_item_requisicao,
              updatedItem: {
                ...currentItem,
                id_item_cotacao: nextSelectedQuoteItem ?? undefined,
              },
            })
          );
        }
        debouncedRecalculateTotals();
      } catch (error: any) {
        dispatch(
          setFeedback({
            message: "Erro ao atualizar fornecedor selecionado",
            type: "error",
          })
        );
      } finally {
        setBlockFields(false);
      }
    },
    [requisition, dispatch, debouncedRecalculateTotals]
  );

  const handleSelectAllSupplier = useCallback(async (quoteId: number) => {
    if (!Number.isInteger(quoteId) || quoteId <= 0 || !editItemFieldsPermitted) return;
    setBlockFields(true);
    try {
      const { selectedItems } = await RequisitionItemService.selectQuoteItemsBySupplier(
        Number(id_requisicao),
        quoteId
      );
      setQuoteItemsSelected((previous) => {
        const next = new Map(previous);
        selectedItems.forEach((item) => {
          const itemId = Number(item.id_item_requisicao);
          if (item.id_item_cotacao) {
            next.set(itemId, Number(item.id_item_cotacao));
          } else {
            next.delete(itemId);
          }
        });
        return next;
      });
      selectedItems.forEach((item) => {
        const currentItem = itemsRef.current.find(
          (candidate) => Number(candidate.id_item_requisicao) === Number(item.id_item_requisicao)
        );
        if (currentItem) {
          dispatch(replaceItem({
            id_item_requisicao: item.id_item_requisicao,
            updatedItem: { ...currentItem, id_item_cotacao: item.id_item_cotacao ?? undefined },
          }));
        }
      });
      debouncedRecalculateTotals();
    } catch (error: any) {
      dispatch(setFeedback({
        message: error.response?.data?.error || "Erro ao selecionar itens do fornecedor",
        type: "error",
      }));
    } finally {
      setBlockFields(false);
    }
  }, [id_requisicao, editItemFieldsPermitted, dispatch, debouncedRecalculateTotals]);

  const handleCopySelectedItems = useCallback(async () => {
    const selectedIds = new Set(selectionModel.map((id) => Number(id)));
    const selectedItems = itemsRef.current.filter((item) =>
      selectedIds.has(item.id_item_requisicao)
    );
    if (selectedItems.length === 0) return;

    const formatDate = (value?: string | null) => {
      if (!value) return "";
      const date = getDateFromISOstring(value);
      return date ? date.toLocaleDateString("pt-BR") : "";
    };
    const sanitize = (value: any) =>
      String(value ?? "").replace(/[\t\r\n]+/g, " ").trim();
    const formatNumber = (value: any) =>
      value === null || value === undefined || value === ""
        ? ""
        : String(value).replace(".", ",");

    // Cotações presentes entre os itens selecionados: um bloco de colunas por
    // fornecedor, igual ao comparativo já exibido nas colunas dinâmicas da tabela.
    const quoteIds = Array.from(
      new Set(
        selectedItems.flatMap((item: any) =>
          (item.items_cotacao || []).map((quoteItem: any) =>
            Number(quoteItem.id_cotacao)
          )
        )
      )
    ).sort((a, b) => a - b);

    let fornecedorByQuoteId = new Map<number, string>();
    if (quoteIds.length > 0) {
      try {
        const quotes = await QuoteService.getAllQuotesByReq(Number(id_requisicao));
        fornecedorByQuoteId = new Map(
          quotes.map((quote: Quote) => [Number(quote.id_cotacao), quote.fornecedor])
        );
      } catch {
        // segue copiando os itens; as colunas de cotação usam "Cotação <id>" como rótulo
      }
    }

    const header = [
      "ID",
      "Cód. Produto",
      "Descrição",
      "QTD",
      "Valor alvo unitário",
      "Data de necessidade",
      "Data entrega",
      "Unidade",
      "OC",
      ...quoteIds.flatMap((quoteId) => {
        const fornecedor = fornecedorByQuoteId.get(quoteId) || `Cotação ${quoteId}`;
        return [
          `${fornecedor} - Preço unit.`,
          `${fornecedor} - Qtd cotada`,
          `${fornecedor} - Indisponível`,
        ];
      }),
    ];
    const rows = selectedItems.map((item: any) => {
      const productCode = String(
        item.produto_codigo || item.produto?.codigo || ""
      ).trim();
      const isNonRegistered = productCode === "06.001.04.0002";
      const description = isNonRegistered && item.observacao
        ? item.observacao
        : item.produto_descricao || item.produto?.descricao;

      const quoteColumns = quoteIds.flatMap((quoteId) => {
        const quoteItem = (item.items_cotacao || []).find(
          (candidate: any) => Number(candidate.id_cotacao) === quoteId
        );
        if (!quoteItem) return ["", "", ""];
        const priceWithTaxes = calculateUnitPriceWithTaxes(
          Number(quoteItem.preco_unitario || 0),
          Number(quoteItem.IPI || 0),
          Number(quoteItem.ST || 0)
        );
        return [
          formatNumber(priceWithTaxes),
          formatNumber(quoteItem.quantidade_cotada),
          quoteItem.indisponivel ? "Sim" : "Não",
        ];
      });

      return [
        item.id_item_requisicao,
        sanitize(productCode),
        sanitize(description),
        formatNumber(item.quantidade),
        formatNumber(item.target_price),
        formatDate(item.data_necessidade),
        formatDate(item.data_entrega),
        sanitize(item.produto_unidade || item.produto?.unidade),
        sanitize(item.oc),
        ...quoteColumns,
      ].join("\t");
    });

    try {
      await navigator.clipboard.writeText(
        [header.join("\t"), ...rows].join("\n")
      );
      dispatch(
        setFeedback({
          message: `${selectedItems.length} ${
            selectedItems.length === 1 ? "item copiado" : "itens copiados"
          }`,
          type: "success",
        })
      );
    } catch {
      dispatch(
        setFeedback({ message: "Erro ao copiar itens", type: "error" })
      );
    }
  }, [dispatch, selectionModel, id_requisicao]);

  const toolbarRef = React.useRef<HTMLDivElement>(null);
  const tableWrapperRef = React.useRef<HTMLDivElement>(null);
  const [isHorizontallyScrolled, setIsHorizontallyScrolled] = useState(false);
  // Largura que o usuário define manualmente ao arrastar a borda da coluna.
  // Sem isso, qualquer novo render de `columns` (ex.: ao rolar a tabela na
  // horizontal, o que alterna isHorizontallyScrolled) reaplicava a largura
  // calculada a partir do conteúdo e desfazia o ajuste manual do usuário.
  const [columnWidthOverrides, setColumnWidthOverrides] = useState<Record<string, number>>({});

  useEffect(() => {
    setColumnWidthOverrides({});
  }, [id_requisicao]);

  const handleColumnWidthChange = useCallback((params: GridColumnResizeParams) => {
    setColumnWidthOverrides((previous) => ({
      ...previous,
      [params.colDef.field]: params.width,
    }));
  }, []);

  const { columns, isDinamicField, dinamicColumns, getObservationRowHeight } = useRequisitionItemColumns(
    addingReqItems,
    editItemFieldsPermitted,
    handleDeleteItem,
    handleFillOCS,
    handleFillShippingDate,
    handleChangeQuoteItemsSelected,
    handleSelectAllSupplier,
    quoteItemsSelected,
    selectionModel as number[],
    blockFields,
    isHorizontallyScrolled,
    columnWidthOverrides
  );

  const getRowHeight = useCallback(
    (params: GridRowHeightParams) =>
      isMobile ? null : getObservationRowHeight(params.model),
    [isMobile, getObservationRowHeight]
  );

  const currentStep = normalizeText(requisition.status?.nome);
  const [purchaseColumnsExpanded, setPurchaseColumnsExpanded] = useState(
    () => currentStep !== "em cotacao"
  );

  useEffect(() => {
    setPurchaseColumnsExpanded(currentStep !== "em cotacao");
  }, [currentStep, requisition.ID_REQUISICAO]);

  const collapsibleColumnFields = useMemo(() => {
    const firstIndex = columns.findIndex((column) => column.field === "target_price");
    const lastIndex = columns.findIndex((column) => column.field === "oc");
    if (firstIndex < 0 || lastIndex < firstIndex) return [];
    return columns.slice(firstIndex, lastIndex + 1).map((column) => column.field);
  }, [columns]);

  const columnVisibilityModel = useMemo(
    () => Object.fromEntries(
      collapsibleColumnFields.map((field) => [field, purchaseColumnsExpanded])
    ),
    [collapsibleColumnFields, purchaseColumnsExpanded]
  );

  const [supplierFilter, setSupplierFilter] = useState<string | null>(null);


  const filteredItems = useMemo(() => {
    if (!supplierFilter) return items;
    return items.filter((item: any) => {
      const selectedQuoteItemId =
        quoteItemsSelected.get(item.id_item_requisicao) ?? item.id_item_cotacao;
      if (!selectedQuoteItemId) return false;
      return item.items_cotacao?.some(
        (qi: any) =>
          Number(qi.id_cotacao) === Number(supplierFilter) &&
          Number(qi.id_item_cotacao) === Number(selectedQuoteItemId)
      );
    });
  }, [items, supplierFilter, quoteItemsSelected]);

  // Itens com valor cotado primeiro (do mais caro ao mais barato), vazios por último.
  const sortedItems = useMemo(
    () => orderBy(filteredItems, [getHighestQuotedPrice], ["desc"]),
    [filteredItems]
  );

  // autoHeight desliga a virtualização de linhas do DataGrid; acima de 30
  // linhas forçamos altura fixa para manter a tabela virtualizada e fluida.
  const effectiveMaxHeight = tableMaxHeight ?? (filteredItems.length > 30 ? 600 : undefined);
  const shouldUseAutoHeight = effectiveMaxHeight === undefined;

  const exceptionForBuyer = (field: string) => {
    if (!requisition.status) return;
    if (field !== "oc" && field !== "data_entrega") return false;
    const ocStatus = requisition.status?.nome.toLowerCase() === "comprar";
    const buyer = Number(user?.PERM_COMPRADOR) == 1;
    return ocStatus && buyer;
  };

  const isNonRegisteredItem = useCallback((row: any) => {
    const productCode = String(row?.produto_codigo || row?.produto?.codigo || "").trim();
    return productCode === "06.001.04.0002";
  }, []);

  const isCellEditable = useCallback(
    (params: GridCellParams) => {
      if (blockFields) return false;
      if (params.field === "produto_unidade") {
        return isNonRegisteredItem(params.row) || (updatingRecentProductsQuantity && !String(params.row.produto?.unidade || "").trim());
      }
      return Boolean(params.colDef.editable);
    },
    [isNonRegisteredItem, blockFields, updatingRecentProductsQuantity]
  );

  const mobileColumns = () => {
    const mobile = [
      "produto_descricao",
      ...(updatingRecentProductsQuantity ? ["produto_unidade"] : []),
      "quantidade",
      "total_linha",
      "actions",
    ];
    const filtered = columns.filter((column) => mobile.includes(column.field) || isDinamicField?.(column.field));
    filtered.forEach((column) => {
      if (column.field !== "actions") {
        column.minWidth = 160;
      }
    });
    return filtered;
  };
  const handleCellClick = (params: GridCellParams, event: React.MouseEvent) => {
    if (isDinamicField && isDinamicField(params.field)) {
      return;
    }

  const currentStatus = requisition.status?.nome?.toLowerCase();
    if (
      params.field === 'target_price' &&
      (currentStatus !== 'em edição' && currentStatus !== 'validação')
    ) {
      dispatch(
        setFeedback({
          message: `O campo selecionado não é editável`,
          type: "error",
        })
      );
      return;
    }

    if (params.field === "__check__") return;
    if (params.field === "actions") return;

    if (!params.isEditable) {
      dispatch(
        setFeedback({
          message: `O campo selecionado não é editável`,
          type: "error",
        })
      );
      return;
    }
    if (exceptionForBuyer(params.field)) {
      if (
        (event.target as any).nodeType === 1 &&
        !event.currentTarget.contains(event.target as Element)
      ) {
        return;
      }
      setCellModesModel((prevModel) => {
        return {
          ...Object.keys(prevModel).reduce(
            (acc, id) => ({
              ...acc,
              [id]: Object.keys(prevModel[id]).reduce(
                (acc2, field) => ({
                  ...acc2,
                  [field]: { mode: GridCellModes.View },
                }),
                {}
              ),
            }),
            {}
          ),
          [params.id]: {
            ...Object.keys(prevModel[params.id] || {}).reduce(
              (acc, field) => ({
                ...acc,
                [field]: { mode: GridCellModes.View },
              }),
              {}
            ),
            [params.field]: { mode: GridCellModes.Edit },
          },
        };
      });
      return;
    }
    if (!editItemFieldsPermitted) {
      dispatch(
        setFeedback({
          message: `Você não tem permissão para editar este campo`,
          type: "error",
        })
      );
      return;
    }
    if (
      (event.target as any).nodeType === 1 &&
      !event.currentTarget.contains(event.target as Element)
    ) {
      return;
    }
    setCellModesModel((prevModel) => {
      return {
        ...Object.keys(prevModel).reduce(
          (acc, id) => ({
            ...acc,
            [id]: Object.keys(prevModel[id]).reduce(
              (acc2, field) => ({
                ...acc2,
                [field]: { mode: GridCellModes.View },
              }),
              {}
            ),
          }),
          {}
        ),
        [params.id]: {
          ...Object.keys(prevModel[params.id] || {}).reduce(
            (acc, field) => ({
              ...acc,
              [field]: { mode: GridCellModes.View },
            }),
            {}
          ),
          [params.field]: { mode: GridCellModes.Edit },
        },
      };
    });
  };
  const handleCellModesModelChange = React.useCallback(
    (newModel: GridCellModesModel) => {
      setCellModesModel(newModel);
    },
    []
  );
  const performUpdateOnDatabase = React.useCallback(
    async (newRow: GridRowModel, oldRow: GridRowModel, payload: any) => {
      const rowId = newRow.id_item_requisicao;
      const pending = pendingRowUpdates.current;
      pending.set(rowId, (pending.get(rowId) || 0) + 1);
      try {
        await RequisitionItemService.updateFields(rowId, payload);
        const remaining = (pending.get(rowId) || 1) - 1;
        if (remaining <= 0) {
          pending.delete(rowId);
        } else {
          pending.set(rowId, remaining);
        }
      } catch (e: any) {
        const remaining = (pending.get(rowId) || 1) - 1;
        if (remaining <= 0) {
          pending.delete(rowId);
          dispatch(
            replaceItem({
              id_item_requisicao: rowId,
              updatedItem: oldRow as RequisitionItem,
            })
          );
        } else {
          pending.set(rowId, remaining);
        }
        dispatch(
          setFeedback({
            message: `Erro ao atualizar item da requisição: ${e.message}`,
            type: "error",
          })
        );
      }
    },
    [dispatch]
  );

  // Aceita vírgula ou ponto como separador decimal; entrada inválida mantém
  // o valor anterior.
  const parseTargetPrice = (value: any, previousValue: any) => {
    if (value === null || value === undefined || String(value).trim() === "") {
      return null;
    }
    if (typeof value === "number") {
      return value;
    }
    const parsed = Number(String(value).trim().replace(",", "."));
    return isNaN(parsed) ? previousValue ?? null : parsed;
  };

  const parseQuantidade = (value: any, previousValue: any) => {
    if (value === null || value === undefined || String(value).trim() === "") {
      return previousValue;
    }
    if (typeof value === "number") {
      return value;
    }
    const parsed = Number(String(value).trim().replace(",", "."));
    return isNaN(parsed) ? previousValue : parsed;
  };

  const processRowUpdate = React.useCallback(
    async (newRow: GridRowModel, oldRow: GridRowModel) => {
      if (!attendingItems) {
        // O editor de datas do grid devolve Date; normaliza para ISO para
        // manter o mesmo formato que o servidor retorna. O preço alvo chega
        // como texto (editor livre para aceitar vírgula) e vira número aqui.
        const normalizedRow: GridRowModel = {
          ...newRow,
          quantidade: parseQuantidade(newRow.quantidade, oldRow.quantidade),
          target_price: parseTargetPrice(newRow.target_price, oldRow.target_price),
          data_necessidade:
            newRow.data_necessidade instanceof Date
              ? formatDateToISOstring(newRow.data_necessidade)
              : newRow.data_necessidade,
          data_entrega:
            newRow.data_entrega instanceof Date
              ? formatDateToISOstring(newRow.data_entrega)
              : newRow.data_entrega,
        };
        const productCode = String(
          normalizedRow.produto_codigo || normalizedRow.produto?.codigo || ""
        ).trim();

        const quantidadeChanged = normalizedRow.quantidade !== oldRow.quantidade;
        const targetPriceChanged = normalizedRow.target_price !== oldRow.target_price;
        const dataNecessidadeChanged =
          getDateKey(normalizedRow.data_necessidade) !== getDateKey(oldRow.data_necessidade);
        const dataEntregaChanged =
          getDateKey(normalizedRow.data_entrega) !== getDateKey(oldRow.data_entrega);
        const ocChanged = normalizeOcValue(normalizedRow.oc) !== normalizeOcValue(oldRow.oc);
        const observacaoChanged =
          String(normalizedRow.observacao ?? "") !== String(oldRow.observacao ?? "");
        const produtoUnidadeChanged =
          (productCode === "06.001.04.0002" || (updatingRecentProductsQuantity && !String(oldRow.produto?.unidade || "").trim())) &&
          normalizedRow.produto_unidade !== oldRow.produto_unidade;

        if (quantidadeChanged && normalizedRow.quantidade < 0) {
          dispatch(
            setFeedback({
              message: `Quantidade solicitada não pode ser negativa`,
              type: "error",
            })
          );
          return oldRow;
        }
        // Sair da célula sem alterar nada não deve disparar PUT.
        const hasChanges =
          quantidadeChanged ||
          targetPriceChanged ||
          dataNecessidadeChanged ||
          dataEntregaChanged ||
          ocChanged ||
          observacaoChanged ||
          produtoUnidadeChanged;
        if (!hasChanges) {
          return oldRow;
        }

        // Manda só os campos que mudaram nesta edição, não a linha inteira.
        // id_item_requisicao já vai na URL, não precisa duplicar no corpo.
        const payload: any = {
          alterado_por: user?.CODPESSOA,
        };
        if (quantidadeChanged) {
          payload.quantidade = normalizedRow.quantidade;
          payload.oldQuantity = oldRow.quantidade;
        }
        if (targetPriceChanged) payload.target_price = normalizedRow.target_price;
        if (dataNecessidadeChanged) payload.data_necessidade = normalizedRow.data_necessidade;
        if (dataEntregaChanged) payload.data_entrega = normalizedRow.data_entrega;
        if (ocChanged) payload.oc = normalizedRow.oc;
        if (observacaoChanged) payload.observacao = normalizedRow.observacao;
        if (produtoUnidadeChanged) payload.produto_unidade = normalizedRow.produto_unidade;

        if (Number(normalizedRow.id_item_requisicao) < 0) {
          const updatedItem = { ...normalizedRow } as RequisitionItem;
          dispatch(replaceItem({ id_item_requisicao: normalizedRow.id_item_requisicao, updatedItem }));
          return updatedItem;
        }

        if (quantidadeChanged) {
          // Sem estado otimista: a quantidade dispara recálculo de cotação e
          // totais no servidor, então só refletimos na tela depois que ele
          // confirma. A tabela já fica travada (blockFields) nesse meio tempo.
          setBlockFields(true);
          try {
            // O servidor só devolve o que ele mesmo decide (quantidade_alterada,
            // dependente do status da requisição); o resto da linha já é
            // conhecido localmente e não muda com uma edição de quantidade.
            const { quantidade_alterada } = await RequisitionItemService.update(
              normalizedRow.id_item_requisicao,
              payload
            );
            const updatedItem: RequisitionItem = {
              ...normalizedRow,
              quantidade_alterada,
            } as RequisitionItem;
            dispatch(
              replaceItem({
                id_item_requisicao: normalizedRow.id_item_requisicao,
                updatedItem,
              })
            );
            dispatch(toggleRefreshReqComments());
            return updatedItem;
          } catch (e: any) {
            dispatch(
              setFeedback({
                message: `Erro ao atualizar item da requisição: ${e.message}`,
                type: "error",
              })
            );
            return oldRow;
          } finally {
            setBlockFields(false);
          }
        }

        fetchSeqRef.current++;
        dispatch(
          replaceItem({
            id_item_requisicao: normalizedRow.id_item_requisicao,
            updatedItem: normalizedRow as RequisitionItem,
          })
        );
        performUpdateOnDatabase(normalizedRow, oldRow, payload);
        return normalizedRow;
      }

      if (newRow.quantidade_atendida < 0) {
        dispatch(
          setFeedback({
            message: `Quantidade atendida não pode ser negativa`,
            type: "error",
          })
        );
        return oldRow;
      }

      // O atendimento usa o saldo do item, também usado para iniciar a
      // quantidade atendida, e não o saldo geral do cadastro do produto.
      if (Number(newRow.quantidade_disponivel) < Number(newRow.quantidade_atendida)) {
        dispatch(
          setFeedback({
            message: `Quantidade atendida não pode ser maior do que a disponível em estoque`,
            type: "error",
          })
        );
        return oldRow;
      }
      if (newRow.quantidade_atendida > newRow.quantidade) {
        dispatch(
          setFeedback({
            message: `Quantidade atendida não deve ser maior que quantidade solicitada`,
            type: "error",
          })
        );
        return oldRow;
      }
      dispatch(
        replaceItem({
          id_item_requisicao: newRow.id_item_requisicao,
          updatedItem: newRow as RequisitionItem,
        })
      );
      return newRow;
    },
    [attendingItems, dispatch, performUpdateOnDatabase, user?.CODPESSOA]
  );

  // Ao clicar fora da célula, o grid só aplica a edição depois de uma nova
  // renderização, que acontece após o clique de botões externos. Por isso a
  // fonte de verdade aqui é o estado de edição do próprio grid, e não o
  // cellModesModel, que já pode estar em "view" sem o valor ter sido salvo.
  const commitPendingEdits = useCallback(async () => {
    const editRows = gridEditRowsStateSelector(gridApiRef.current.state);
    for (const [rowId, fields] of Object.entries(editRows)) {
      const oldRow = gridApiRef.current.getRow(rowId);
      if (!oldRow) continue;
      const newRow = Object.entries(fields).reduce<GridRowModel>(
        (row, [field, cellProps]) => ({ ...row, [field]: cellProps.value }),
        oldRow
      );
      await processRowUpdate(newRow, oldRow);
    }
  }, [gridApiRef, processRowUpdate]);

  React.useImperativeHandle(ref, () => ({ commitPendingEdits }), [commitPendingEdits]);

  const getTotalFromQuotes = async () => {
    let quotes = await QuoteService.getAllQuotesByReq(Number(id_requisicao));
    quotes = quotes.map((quote: any) => {
      return {
        total: quote.valor_total_itens
      };
    });

    setQuotesTotal(quotes);
  }

  const syncCreatedPatrimonyItems = useCallback(
    async (currentItems: RequisitionItem[]) => {
      if (!currentItems || currentItems.length === 0) {
        setCreatedPatrimonyItemIds(new Set());
        return;
      }

      try {
        const patrimonies = await PatrimonyService.getMany();
        const currentItemIds = new Set<number>(
          currentItems.map((item) => Number(item.id_item_requisicao))
        );

        const createdIds = new Set<number>(
          patrimonies
            .map((patrimony: any) => Number(patrimony?.id_item || 0))
            .filter((itemId: number) => itemId > 0 && currentItemIds.has(itemId))
        );

        setCreatedPatrimonyItemIds(createdIds);
      } catch (_error) {
        // Não bloqueia tela em caso de falha de sincronização.
      }
    },
    []
  );

  const isPatrimonyItemCreated = useCallback(
    (item: any) => {
      const itemId = Number(item?.id_item_requisicao || 0);

      return createdPatrimonyItemIds.has(itemId);
    },
    [createdPatrimonyItemIds]
  );

  const handleOpenPatrimonyDialog = useCallback(
    (item: RequisitionItem) => {
      setSelectedPatrimonyItem(item);
      setPatrimonyFormData({
        nome: item.produto_descricao || "",
        descricao: item.observacao || item.produto_descricao || "",
        nserie: "",
        tipo: 0,
        valor_compra: 0,
        calibracao: 0,
        data_proxima_calibracao: "",
        responsavel: undefined,
        projeto: requisition?.ID_PROJETO ? Number(requisition.ID_PROJETO) : undefined,
      });
      setPatrimonyDialogOpen(true);
    },
    [requisition?.ID_PROJETO]
  );

  const handleClosePatrimonyDialog = () => {
    setPatrimonyDialogOpen(false);
    setSelectedPatrimonyItem(null);
  };

  const handleCreatePatrimony = async () => {
    if (!selectedPatrimonyItem) {
      return;
    }

    if (
      !patrimonyFormData.nome ||
      !patrimonyFormData.descricao ||
      !patrimonyFormData.tipo ||
      !patrimonyFormData.projeto ||
      !patrimonyFormData.responsavel
    ) {
      dispatch(
        setFeedback({
          type: "error",
          message: "Preencha nome, descrição, tipo, projeto e responsável.",
        })
      );
      return;
    }

    if (
      patrimonyFormData.calibracao === 1 &&
      !patrimonyFormData.data_proxima_calibracao
    ) {
      dispatch(
        setFeedback({
          type: "error",
          message: "Preencha a data da próxima calibração.",
        })
      );
      return;
    }

    setSavingPatrimony(true);

    try {
      const createdPatrimony = await PatrimonyService.create({
        nome: patrimonyFormData.nome,
        descricao: patrimonyFormData.descricao,
        nserie: patrimonyFormData.nserie,
        valor_compra: patrimonyFormData.valor_compra,
        tipo: patrimonyFormData.tipo,
        calibracao: patrimonyFormData.calibracao,
        data_proxima_calibracao:
          patrimonyFormData.calibracao === 1
            ? patrimonyFormData.data_proxima_calibracao
            : null,
        id_produto: Number(selectedPatrimonyItem.id_produto),
        id_item: Number(selectedPatrimonyItem.id_item_requisicao),
      });

      await MovementationService.create({
        id_patrimonio: createdPatrimony.id_patrimonio,
        id_responsavel: Number(patrimonyFormData.responsavel),
        id_projeto: Number(patrimonyFormData.projeto),
      });

      setCreatedPatrimonyItemIds((previous) => {
        const next = new Set(previous);
        next.add(Number(selectedPatrimonyItem.id_item_requisicao));
        return next;
      });

      dispatch(
        setFeedback({
          type: "success",
          message: "Patrimônio criado com sucesso.",
        })
      );
      handleClosePatrimonyDialog();
    } catch (error: any) {
      dispatch(
        setFeedback({
          type: "error",
          message:
            error?.response?.data?.mensagem ?? "Erro ao criar patrimônio.",
        })
      );
    } finally {
      setSavingPatrimony(false);
    }
  };

  const getRowClassName = useCallback((params: any) => {
    const item = params.row;
    const classes: string[] = [];
    const currentStatus = normalizeText(requisition.status?.nome);
    const isCadPatrimonioStep = currentStatus === "cadastrar patrimonio";
    const patrimonyType = Number(item?.produto?.tipo_produto_patrimonio ?? 0);
    const isPatrimonyItem = patrimonyType === 1 || patrimonyType === 2;
    const patrimonyCreated = isPatrimonyItemCreated(item);

    if (isCadPatrimonioStep && isPatrimonyItem) {
      classes.push(patrimonyCreated ? "item-patrimonio-green" : "item-patrimonio-blue");
    }

    // Na etapa "Comprar", o comprador vê em amarelo (mesma cor da requisição
    // parada há 2 dias) os itens que tiveram a quantidade alterada.
    const isBuyer = Number(user?.PERM_COMPRADOR) === 1;
    if (
      currentStatus === "comprar" &&
      isBuyer &&
      Number(item?.quantidade_alterada) === 1
    ) {
      classes.push("item-quantity-changed");
    }

    if (quotesTotal.length === 0) {
      return classes.join(" ");
    }

    if (!item.items_cotacao || item.items_cotacao.length === 0) {
      return classes.join(" ");
    }

    const hasAnyPrice = item.items_cotacao.some(
      (quoteItem: any) => quoteItem && quoteItem.preco_unitario > 0 && !quoteItem.indisponivel
    );

    if (!hasAnyPrice) {
      classes.push("item-without-quote");
    }

    return classes.join(" ");
  }, [quotesTotal, requisition.status?.nome, isPatrimonyItemCreated, user?.PERM_COMPRADOR]);

  const handleRowClick = (params: any) => {
    const row = params?.row as RequisitionItem;
    const currentStatus = normalizeText(requisition.status?.nome);
    const isCadPatrimonioStep = currentStatus === "cadastrar patrimonio";
    const patrimonyType = Number(row?.produto?.tipo_produto_patrimonio ?? 0);
    const isPatrimonyItem = patrimonyType === 1 || patrimonyType === 2;

    if (!(isCadPatrimonioStep && isPatrimonyItem)) {
      return;
    }

    if (isPatrimonyItemCreated(row)) {
      return;
    }

    handleOpenPatrimonyDialog(row);
  };

  const createQuoteFromSelectedItems = async () => {
    const quote: Quote = await QuoteService.create({
      id_requisicao: requisition.ID_REQUISICAO,
      fornecedor: "",
      observacao: "",
      descricao: "",
      valor_frete: 0,
      itemIds: selectionModel,
    });
    if (quote) {
      navigate(`cotacao/${quote.id_cotacao}`);
    }
  };

  const updateQuoteBySelectedItems = async (quoteIds: number[]) => {
    const selectedQuotes = quotes.filter((q) => quoteIds.includes(q.id_cotacao));
    if (selectedQuotes.length === 0 || selectionModel.length === 0) return;

    setUpdatingSelectedQuotes(true);
    const updatedQuoteIds: number[] = [];

    try {
      for (const selectedQuote of selectedQuotes) {
        const updatedQuote = await QuoteItemService.updateQuoteItens({
          id_requisicao: requisition.ID_REQUISICAO,
          itemIds: selectionModel,
          id_cotacao: selectedQuote.id_cotacao,
        });

        if (!updatedQuote) throw new Error("A cotação não foi atualizada.");
        updatedQuoteIds.push(selectedQuote.id_cotacao);
      }

      setDialogSelectQuoteForUpdate(false);
      setSelectedQuotesForUpdate([]);
    } catch {
      dispatch(
        setFeedback({
          message: `Não foi possível atualizar todas as cotações. ${updatedQuoteIds.length} de ${selectedQuotes.length} já foram atualizadas; confirme novamente para tentar concluir.`,
          type: "error",
        })
      );
    } finally {
      setUpdatingSelectedQuotes(false);
    }
  }

  const handleAddItemsToRequisition = async () => {
    if (quote) {
      try {
        const newQuoteItems = selectionModel.map((id_item_requisicao) => ({
          id_cotacao: quote.id_cotacao,
          id_item_requisicao,
          quantidade_solicitada:
            items.find((item) => item.id_item_requisicao === id_item_requisicao)
              ?.quantidade || 0,
          quantidade_cotada:
            items.find((item) => item.id_item_requisicao === id_item_requisicao)
              ?.quantidade || 0,
          descricao_item: "",
          preco_unitario: 0,
        }));

        const incrementedQuoteItems = await QuoteItemService.create(
          newQuoteItems
        );
        dispatch(setQuoteItems(incrementedQuoteItems));
        dispatch(setAddingReqItems(false));
        dispatch(
          setFeedback({
            message: "Itens adicionados com sucesso à cotação",
            type: "success",
          })
        );
      } catch (e: any) {
        dispatch(
          setFeedback({ message: "Erro ao adicionar itens", type: "error" })
        );
      }
    }
  };
  const handleChangeSelection = async (
    newRowSelectionModel: GridRowSelectionModel
  ) => {
    if (addingReqItems) {
      const itemsInQuoteItems = quoteItems.map(
        (item) => item.id_item_requisicao
      );
      if (itemsInQuoteItems.includes(Number(newRowSelectionModel[0]))) {
        dispatch(
          setFeedback({
            message: "Vocé nao pode selecionar itens que ja estao na cotação",
            type: "error",
          })
        );
        return;
      }
    }
    setSelectionModel(newRowSelectionModel);
  };
  const changeSearchTerm = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setSearchTerm(value.toLowerCase());
    },
    []
  );
  const debouncedHandleChangeSearchTerm = useMemo(
    () => debounce(changeSearchTerm, 500),
    [changeSearchTerm]
  );
  useEffect(
    () => () => debouncedHandleChangeSearchTerm.cancel(),
    [debouncedHandleChangeSearchTerm]
  );
  const fetchData = useCallback(async () => {
    setLoading(true);
    if (updatingRecentProductsQuantity && pendingNewItems.length > 0) {
      dispatch(setItems(pendingNewItems));
      setLoading(false);
      return;
    }
    const seq = ++fetchSeqRef.current;
    try {
      const params = newItems.length > 0 ? {
        id_requisicao: requisition.ID_REQUISICAO,
        id_item_requisicao: { in: [...newItems] },
        searchTerm,
      } : {
        id_requisicao: requisition.ID_REQUISICAO,
        searchTerm,
      };

      const data = await RequisitionItemService.getMany(params);

      if (seq !== fetchSeqRef.current) {
        setLoading(false);
        return;
      }
      let nextItems = data;
      if (pendingRowUpdates.current.size > 0) {
        nextItems = data.map((item: RequisitionItem) => {
          if (!pendingRowUpdates.current.has(item.id_item_requisicao)) {
            return item;
          }
          const localItem = itemsRef.current.find(
            (local) => local.id_item_requisicao === item.id_item_requisicao
          );
          return localItem ?? item;
        });
      }
      dispatch(setItems(nextItems));
      if (attendingItems) {
        dispatch(
          setItems(
            data
              .map((item) => {
                let quantidade_atendida =
                  item.quantidade > (item.quantidade_disponivel || 0)
                    ? item.quantidade_disponivel
                    : item.quantidade;
                return {
                  ...item,
                  quantidade_atendida,
                };
              })
              .filter((item) => item.quantidade_disponivel)
          )
        );
      }
      defineSelectedQuoteItemsMap(data);
      dispatch(setProductsAdded(data.map((item) => item.id_produto)));
      setLoading(false);
    } catch (e) {
      setLoading(false);
      dispatch(
        setFeedback({
          message: "Erro ao buscar itens da requisição",
          type: "error",
        })
      );
    }
  }, [dispatch, requisition.ID_REQUISICAO, searchTerm, newItems, pendingNewItems, updatingRecentProductsQuantity]);

  const defineSelectedQuoteItemsMap = (items: RequisitionItem[]) => {
    items.forEach((item) => {
      if (item.id_item_cotacao) {
        quoteItemsSelected.set(item.id_item_requisicao, item.id_item_cotacao);
      }
    });
  };

  const handleSelectCheapest = async () => {
    if (!canSelectCheapest || !editItemFieldsPermitted || loading || blockFields) return;

    setSelectingCheapest(true);
    setBlockFields(true);
    let updatedCount = 0;
    try {
      // Compare all quotation options, including items hidden by table filters.
      const allItems = await RequisitionItemService.getMany({
        id_requisicao: requisition.ID_REQUISICAO,
      });
      for (const item of allItems) {
        let cheapestId: number | undefined;
        let cheapestPrice = Infinity;
        for (const option of item.items_cotacao ?? []) {
          if (!option || Number(option.indisponivel) > 0 ||
              option.preco_unitario == null) continue;
          const unitPrice = Number(option.preco_unitario);
          const price = calculateUnitPriceWithTaxes(
            unitPrice, Number(option.IPI || 0), Number(option.ST || 0)
          );
          if (!Number.isFinite(unitPrice) || unitPrice <= 0 ||
              !Number.isFinite(price) || price <= 0) continue;
          // Preserve the current supplier when the lowest prices are tied.
          if (price < cheapestPrice || (price === cheapestPrice &&
              Number(option.id_item_cotacao) === Number(item.id_item_cotacao))) {
            cheapestPrice = price;
            cheapestId = Number(option.id_item_cotacao);
          }
        }
        if (!cheapestId || cheapestId === Number(item.id_item_cotacao)) continue;
        const result = await RequisitionItemService.updateQuoteItemsSelected(
          item.id_item_requisicao, cheapestId
        );
        if (!result.updated) throw new Error("Falha ao salvar seleção");
        updatedCount += 1;
      }
      dispatch(setFeedback({
        message: updatedCount > 0
          ? `Cotação mais barata selecionada para ${updatedCount} item(ns).`
          : "Nenhuma alteração necessária: os menores preços válidos já estão selecionados ou não há opções disponíveis.",
        type: "success",
      }));
    } catch {
      dispatch(setFeedback({
        message: `Não foi possível concluir a seleção. ${updatedCount} item(ns) atualizado(s). Tente novamente.`,
        type: "error",
      }));
    } finally {
      if (updatedCount > 0) {
        debouncedRecalculateTotals.cancel();
        await recalculateQuoteItemsTotals();
      }
      await fetchData();
      setBlockFields(false);
      setSelectingCheapest(false);
    }
  };

  const handleChangeQuoteSelected = useCallback(async () => {
    if (currentQuoteIdSelected) {
      const quote: Partial<Quote> = await QuoteService.getById(
        currentQuoteIdSelected
      );
      if (quote && quote.items) {
        const quoteItems = quote.items.map((item) => item.id_item_cotacao);
        const itemIds = items
          .filter((item) => quoteItems.includes(item.id_item_cotacao || 0))
          .map((item) => item.id_item_requisicao);
        setSelectionModel(itemIds);
        dispatch(setSelectedQuote(quote));
        return;
      }
    }
    setSelectionModel([]);
  }, [currentQuoteIdSelected, quoteItems]);

  const handleLinkItemToQuote = async(quoteId: number) => {
    if (!itemLinkingQuote) return

    try {
      await QuoteItemService.linkItemToQuote({
        id_item_requisicao: itemLinkingQuote,
        id_cotacao: quoteId
      })

      dispatch(
        setFeedback({
          message: "Item vinculado à cotação com sucesso",
          type: "success",
        })
      );
      dispatch(setItemLinkingQuote(null));
      dispatch(setRefresh(!refresh));
    } catch (err: any) {
      const message =
        err.response?.data?.error ||
        err.message ||
        "Erro ao vincular o item à cotação";
    
      dispatch(
        setFeedback({
          message,
          type: "error",
        })
      );
    }

  }

  const shouldShowCreateParcialReqBtn = () => {
    const allowedStatus = [
      "em cotação",
      "requisitado",
      "validação",
      "aprovação gerente",
      "aprovação diretoria",
      "comprar",
    ];
    return (
      !addingReqItems &&
      !updatingRecentProductsQuantity &&
      items.length > 0 &&
      !attendingItems &&
      editItemFieldsPermitted &&
      allowedStatus.includes(requisition.status?.nome?.toLowerCase() || "")
    );
  };

  const shouldShowAttendItemsBtn = () => {
    return attendingItems && selectionModel.length > 0;
  };

  const handleAttendItems = () => {
    const selectedItems = items.filter((item) =>
      selectionModel.includes(item.id_item_requisicao)
    );
    const selectedIds = selectedItems.map((item) => item.id_item_requisicao);
    dispatch(setItemsToAttend(selectedItems));
    dispatch(
      setNotAttendedItems(
        items.filter((item) => !selectedIds.includes(item.id_item_requisicao))
      )
    );
    dispatch(
      setItems(
        items.filter((item) => selectedIds.includes(item.id_item_requisicao))
      )
    );
    setSelectionModel([]);
  };

  const handleCellKeyDown = useCallback(
    (params: GridCellParams, event: React.KeyboardEvent) => {
      if (
        event.key === "Tab" &&
        params.field === "quantidade" &&
        updatingRecentProductsQuantity
      ) {
        event.preventDefault();
        const visibleRows = gridApiRef.current.getSortedRows();
        const rowIndex = visibleRows.findIndex(
          (row) => row.id_item_requisicao === params.id
        );
        let nextRowIndex = event.shiftKey ? rowIndex - 1 : rowIndex + 1;
        if (nextRowIndex < 0 || nextRowIndex >= visibleRows.length) return;
        const nextRowId = visibleRows[nextRowIndex].id_item_requisicao;
        gridApiRef.current.setCellFocus(nextRowId, "quantidade");
      }
    },
    [gridApiRef, updatingRecentProductsQuantity]
  );

  const clearDialogSelectQuotes = () => {
    if (updatingSelectedQuotes) return;
    dispatch(setItemLinkingQuote(null))
    setDialogSelectQuoteForUpdate(false)
    setSelectedQuotesForUpdate([]);
  }

  const handleDialogSelectQuotes = (id_cotacao) => {
    if (itemLinkingQuote) handleLinkItemToQuote(id_cotacao)
  }

  const toggleQuoteForUpdate = (quoteId: number, checked: boolean) => {
    setSelectedQuotesForUpdate((current) =>
      checked
        ? current.includes(quoteId)
          ? current
          : [...current, quoteId]
        : current.filter((id) => id !== quoteId)
    );
  };

  useEffect(() => {
    if (requisition) {
      fetchData();
    }
  }, [
    dispatch,
    requisition.ID_REQUISICAO,
    fetchData,
    updatingRecentProductsQuantity,
    refresh,
  ]);

  useEffect(() => {
    handleChangeQuoteSelected();
  }, [handleChangeQuoteSelected]);

  useEffect(() => {
    if (id_requisicao) {
      getTotalFromQuotes();
    }
  }, [id_requisicao]);

  const isCadPatrimonioStep =
    normalizeText(requisition.status?.nome) === "cadastrar patrimonio";
  const itemIdsKey = useMemo(
    () => items.map((item) => item.id_item_requisicao).join(","),
    [items]
  );
  useEffect(() => {
    if (!isCadPatrimonioStep) return;
    syncCreatedPatrimonyItems(itemsRef.current);
  }, [isCadPatrimonioStep, itemIdsKey, syncCreatedPatrimonyItems]);

  return (
    <Box>
      {selectionModel.length > 0 && (
        <Box sx={{ p: 1, display: "flex", gap: 1 }}>
          {!addingReqItems &&
            !updatingRecentProductsQuantity &&
            createQuotePermitted && (
              <Button
                variant="contained"
                onClick={createQuoteFromSelectedItems}
              >
                Criar cotação
              </Button>
            )}
            {!addingReqItems &&
            !updatingRecentProductsQuantity &&
            createQuotePermitted && (
              <Button
                variant="contained"
                onClick={() => setDialogSelectQuoteForUpdate(true)}
              >
                Atualizar cotação
              </Button>
            )}
          {shouldShowCreateParcialReqBtn() && (
            <Button
              variant="contained"
              onClick={() => {
                dispatch(setUpdatingChildReqItems(true));
              }}
            >
              Criar requisição parcial
            </Button>
          )}

          {shouldShowAttendItemsBtn() && (
            <Button variant="contained" onClick={() => handleAttendItems()}>
              atender
            </Button>
          )}
          <Button
            variant="outlined"
            startIcon={<ContentCopyIcon />}
            onClick={handleCopySelectedItems}
          >
            Copiar itens
          </Button>
        </Box>
      )}
      {(codigosMl.length > 0 || itensComPalavraChave.length > 0) && (
        <Box sx={{ display: "flex", justifyContent: "flex-end", px: 1, pb: 1 }}>
          <Button
            variant="outlined"
            startIcon={<LocalShippingIcon />}
            onClick={() => setTrackingDialogOpen(true)}
          >
            Rastrear compras ({codigosMl.length + itensComPalavraChave.length})
          </Button>
        </Box>
      )}
      <BaseTableToolBar
        ref={toolbarRef}
        handleChangeSearchTerm={debouncedHandleChangeSearchTerm}
      >
        {canSelectCheapest && (
          <Button
            variant="outlined"
            size="small"
            disabled={!editItemFieldsPermitted || loading || blockFields}
            onClick={handleSelectCheapest}
          >
            {selectingCheapest ? "Selecionando..." : "Selecionar menores preços"}
          </Button>
        )}
      </BaseTableToolBar>
      <Box
        ref={tableWrapperRef}
        sx={{
          height: effectiveMaxHeight ? effectiveMaxHeight : "auto",
          overflowX: "auto",
          // O próprio DataGrid já rola verticalmente (com o header fixo); um
          // segundo scroll vertical aqui, neste wrapper, só duplicava a
          // rolagem sem manter os headers fixos.
          overflowY: "hidden",
          "& .MuiDataGrid-scrollbar--horizontal": {
            position: "sticky",
            bottom: 0,
            zIndex: 3,
            backgroundColor: (theme) => theme.palette.background.paper,
          },
          '& .item-without-quote': {
            backgroundColor: '#ffebee !important',
            '&:hover': {
              backgroundColor: '#ffcdd2 !important',
            },
          },
          '& .item-patrimonio-blue': {
            backgroundColor: '#cfe8ff !important',
            '&:hover': {
              backgroundColor: '#b7dcff !important',
            },
          },
          '& .item-patrimonio-green': {
            backgroundColor: '#d8f5d0 !important',
            '&:hover': {
              backgroundColor: '#c5ecb9 !important',
            },
          },
          '& .item-quantity-changed': {
            backgroundColor: '#fff3cc !important',
            '&:hover': {
              backgroundColor: '#ffe9a8 !important',
            },
          },
        }}
      >
        {(dinamicColumns.length > 0 || (!isMobile && collapsibleColumnFields.length > 0)) && (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              px: 1,
              py: 0.5,
              flexWrap: "wrap",
              position: "sticky",
              top: 0,
              zIndex: 2,
              bgcolor: "background.paper",
              borderBottom: "1px solid",
              borderColor: "divider",
            }}
          >
            {dinamicColumns.map((col) => {
              const isSelected = supplierFilter === (col.field as string);
              return (
                <Box
                  key={col.field as string}
                  onClick={() =>
                    setSupplierFilter(isSelected ? null : (col.field as string))
                  }
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 0.5,
                    cursor: "pointer",
                    border: "1px solid",
                    borderColor: isSelected ? "primary.main" : "divider",
                    borderRadius: 1,
                    px: 1,
                    py: 0.25,
                    bgcolor: isSelected ? "primary.50" : "transparent",
                    "&:hover": { bgcolor: "action.hover" },
                  }}
                >
                  {isSelected ? (
                    <CheckCircleIcon sx={{ fontSize: 14, color: "primary.main" }} />
                  ) : (
                    <RadioButtonUncheckedIcon sx={{ fontSize: 14, color: "primary.main" }} />
                  )}
                  <Typography
                    fontSize="0.7rem"
                    color="primary.main"
                    fontWeight={isSelected ? "bold" : "normal"}
                  >
                    {col.headerName}
                  </Typography>
                </Box>
              );
            })}
            {!isMobile && collapsibleColumnFields.length > 0 && (
              <IconButton
                size="small"
                color="primary"
                sx={{ ml: dinamicColumns.length > 0 ? 3 : 0 }}
                aria-expanded={purchaseColumnsExpanded}
                aria-label={`${purchaseColumnsExpanded ? "Recolher" : "Expandir"} colunas de Valor alvo unitário até OC`}
                title={`${purchaseColumnsExpanded ? "Recolher" : "Expandir"} colunas de Valor alvo unitário até OC`}
                onClick={() => setPurchaseColumnsExpanded((expanded) => !expanded)}
              >
                {purchaseColumnsExpanded ? <RemoveIcon fontSize="small" /> : <AddIcon fontSize="small" />}
              </IconButton>
            )}
          </Box>
        )}
        <BaseDataTable
          apiRef={gridApiRef}
          density="compact"
          getRowId={(row: any) => row.id_item_requisicao}
          loading={loading || blockFields}
          theme={theme}
          disableColumnMenu
          rowHeight={60}
          getRowHeight={getRowHeight}
          rows={sortedItems}
          checkboxSelection
          onRowSelectionModelChange={handleChangeSelection}
          rowSelectionModel={selectionModel}
          disableRowSelectionOnClick
          columns={isMobile ? mobileColumns() : columns}
          columnBufferPx={columns.reduce(
            (total, column) => total + (column.width ?? column.minWidth ?? 150),
            0
          )}
          columnVisibilityModel={columnVisibilityModel}
          isCellEditable={isCellEditable}
          cellModesModel={cellModesModel}
          onCellModesModelChange={handleCellModesModelChange}
          onCellClick={handleCellClick}
          onColumnWidthChange={handleColumnWidthChange}
          processRowUpdate={processRowUpdate}
          // A versão MIT do DataGrid limita a 100 linhas por página e não permite
          // desligar a paginação. Com paginationMode="server" o grid exibe todas
          // as linhas recebidas sem fatiar, mantendo todos os itens numa só página.
          paginationMode="server"
          rowCount={filteredItems.length}
          hideFooterPagination
          hideFooter={hideFooter}
          autoHeight={shouldUseAutoHeight}
          onCellKeyDown={handleCellKeyDown}
          getRowClassName={getRowClassName}
          onRowClick={handleRowClick}
          showCellVerticalBorder
          sx={
            isMobile
              ? {}
              : {
                  "& .MuiDataGrid-columnHeader[data-field='produto_descricao']": {
                    position: "sticky",
                    left: 0,
                    zIndex: 5,
                    backgroundColor: "background.paper",
                    boxShadow: "2px 0 4px rgba(0, 0, 0, 0.12)",
                  },
                  "& .MuiDataGrid-cell[data-field='produto_descricao']": {
                    position: "sticky",
                    left: 0,
                    zIndex: 1,
                    backgroundColor: "background.paper",
                    boxShadow: "2px 0 4px rgba(0, 0, 0, 0.12)",
                  },
                }
          }
        />
      </Box>
      <StickyHorizontalScrollbar
        wrapperRef={tableWrapperRef}
        onHorizontalScrollChange={setIsHorizontallyScrolled}
      />
      {addingReqItems && (
        <Box sx={{ display: "flex", justifyContent: "flex-end", p: 2 }}>
          <Button variant="contained" onClick={handleAddItemsToRequisition}>
            Adicionar itens
          </Button>
        </Box>
      )}

      <RequisitionTrackingDialog
        open={trackingDialogOpen}
        onClose={() => setTrackingDialogOpen(false)}
        codigos={codigosMl}
        itensComPalavraChave={itensComPalavraChave}
        palavrasChavePorCodigo={palavrasChavePorCodigo}
      />

      <MlCodeDialog
        item={
          items.find(
            (item: RequisitionItem) =>
              item.id_item_requisicao === itemSettingMlCode
          ) || null
        }
        onClose={() => dispatch(setItemSettingMlCode(null))}
      />

      {updatingChildReqItems && (
        <UpdateChildReqItemsDialog
          open={updatingChildReqItems}
          onClose={() => dispatch(setUpdatingChildReqItems(false))}
          id_requisicao={Number(id_requisicao)}
          items={items.filter((item) =>
            selectionModel.includes(item.id_item_requisicao)
          )}
          allItems={items}
        />
      )}

      <Dialog
        open={viewingItemAttachment !== null}
        onClose={() => dispatch(setViewingItemAttachment(null))}
        fullWidth
        maxWidth="md"
      >
        <IconButton
          onClick={() => dispatch(setViewingItemAttachment(null))}
          sx={{
            color: "error.main",
            height: 30,
            width: 30,
            position: "absolute",
            top: 4,
            right: 4,
            boxShadow: 3,
          }}
        >
          <GridCloseIcon />
        </IconButton>
        <DialogTitle>
          {viewingItemAttachmentType === 2
            ? "Anexos de Nota Fiscal"
            : "Lista de Anexos"}
        </DialogTitle>
        <DialogContent>
          <RequisitionItemAttachmentList />
        </DialogContent>
      </Dialog>

      <Dialog
        open={patrimonyDialogOpen}
        onClose={handleClosePatrimonyDialog}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>
          Cadastrar Patrimônio
          {selectedPatrimonyItem?.produto_descricao
            ? ` - ${selectedPatrimonyItem.produto_descricao}`
            : ""}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 1, display: "flex", flexDirection: "column", gap: 1 }}>
            <ElegantInput
              label="Nome"
              required
              value={patrimonyFormData.nome}
              onChange={(event) =>
                setPatrimonyFormData((previous) => ({
                  ...previous,
                  nome: event.target.value,
                }))
              }
            />
            <ElegantInput
              label="Descrição"
              required
              value={patrimonyFormData.descricao}
              onChange={(event) =>
                setPatrimonyFormData((previous) => ({
                  ...previous,
                  descricao: event.target.value,
                }))
              }
            />
            <ElegantInput
              label="Nº de série"
              value={patrimonyFormData.nserie}
              onChange={(event) =>
                setPatrimonyFormData((previous) => ({
                  ...previous,
                  nserie: event.target.value,
                }))
              }
            />
            <ElegantInput
              label="Valor de compra"
              type="number"
              value={patrimonyFormData.valor_compra}
              onChange={(event) =>
                setPatrimonyFormData((previous) => ({
                  ...previous,
                  valor_compra: Number(event.target.value || 0),
                }))
              }
            />
            <OptionsField
              label="Tipo"
              required
              options={patirmonyTypeOptions}
              value={patrimonyFormData.tipo}
              onChange={(optionIdSelected) =>
                setPatrimonyFormData((previous) => ({
                  ...previous,
                  tipo: Number(optionIdSelected),
                }))
              }
            />
            <OptionsField
              label="Projeto"
              required
              options={projectOptions}
              value={patrimonyFormData.projeto}
              optionHeight={60}
              onChange={(optionIdSelected) =>
                setPatrimonyFormData((previous) => ({
                  ...previous,
                  projeto: Number(optionIdSelected),
                }))
              }
            />
            <OptionsField
              label="Responsável"
              required
              options={userOptions}
              value={patrimonyFormData.responsavel}
              onChange={(optionIdSelected) =>
                setPatrimonyFormData((previous) => ({
                  ...previous,
                  responsavel: Number(optionIdSelected),
                }))
              }
            />
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <input
                id="cadastro-patrimonio-calibracao"
                type="checkbox"
                checked={patrimonyFormData.calibracao === 1}
                onChange={(event) =>
                  setPatrimonyFormData((previous) => ({
                    ...previous,
                    calibracao: event.target.checked ? 1 : 0,
                    data_proxima_calibracao: event.target.checked
                      ? previous.data_proxima_calibracao
                      : "",
                  }))
                }
              />
              <label htmlFor="cadastro-patrimonio-calibracao">Calibração</label>
            </Box>
            {patrimonyFormData.calibracao === 1 && (
              <ElegantInput
                label="Data da próxima calibração"
                type="date"
                required
                value={patrimonyFormData.data_proxima_calibracao}
                onChange={(event) =>
                  setPatrimonyFormData((previous) => ({
                    ...previous,
                    data_proxima_calibracao: event.target.value,
                  }))
                }
              />
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClosePatrimonyDialog} color="inherit">
            Cancelar
          </Button>
          <Button
            onClick={handleCreatePatrimony}
            variant="contained"
            disabled={savingPatrimony}
          >
            {savingPatrimony ? "Salvando..." : "Criar Patrimônio"}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={itemLinkingQuote !== null || dialogSelectQuoteForUpdate}
        onClose={clearDialogSelectQuotes}
        maxWidth="md" fullWidth
      >
        {itemLinkingQuote && (
          <DialogTitle color="primary.main">Vincular na cotação</DialogTitle>
        )}

        {dialogSelectQuoteForUpdate && (
          <DialogTitle color="primary.main">Escolha a cotação para atualizar os itens</DialogTitle>
        )}
        <DialogContent sx={{
            backgroundColor: "background.default",
          }}>
            <IconButton
                onClick={clearDialogSelectQuotes}
                color="error"
                disabled={updatingSelectedQuotes}
                sx={{ position: "absolute", top: 0, right: 0 }}
              >
                <CloseIcon />
            </IconButton>
          {dialogSelectQuoteForUpdate ? (
            <TableContainer
              component={Box}
              sx={{ mt: 1, maxHeight: 420, overflowX: "auto" }}
            >
              <Table size="small" aria-label="Cotações para atualizar">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox" />
                    <TableCell sx={{ fontWeight: 600 }}>Nº da cotação</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Fornecedor</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      Valor da cotação
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {quotes.map((q) => (
                    <TableRow key={q.id_cotacao} hover>
                      <TableCell padding="checkbox">
                        <Checkbox
                          checked={selectedQuotesForUpdate.includes(q.id_cotacao)}
                          onChange={(event) =>
                            toggleQuoteForUpdate(q.id_cotacao, event.target.checked)
                          }
                          inputProps={{
                            "aria-label": `Atualizar cotação ${q.id_cotacao}`,
                          }}
                        />
                      </TableCell>
                      <TableCell>{q.id_cotacao}</TableCell>
                      <TableCell>{q.fornecedor || "—"}</TableCell>
                      <TableCell align="right" sx={{ color: "success.main" }}>
                        {formatCurrency(Number(q.valor_total || 0))}
                      </TableCell>
                    </TableRow>
                  ))}
                  {quotes.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} align="center">
                        Nenhuma cotação encontrada.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Box sx={{ mt: 1, display: "flex", flexDirection: "column", gap: 1 }}>
              {quotes.map((q) => (
                <ListItem
                  key={q.id_cotacao}
                  sx={{
                    backgroundColor: "white",
                    borderRadius: 1,
                    elevation: 1,
                    padding: 1,
                    maxWidth: 360,
                  }}
                >
                  <ListItemButton onClick={() => handleDialogSelectQuotes(q.id_cotacao)}>
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                      <Stack direction="column" gap={1}>
                        <Box>
                          <Stack direction="row" gap={1}>
                            <Typography fontFamily="Poppins" fontWeight="bold">
                              nº da cotação:
                            </Typography>
                            <Typography sx={{ color: "text.secondary" }}>
                              {q.id_cotacao}
                            </Typography>
                          </Stack>
                          <Stack direction="row" gap={1}>
                            <Typography fontFamily="Poppins" fontWeight="bold">
                              Fornecedor:
                            </Typography>
                            <Typography sx={{ color: "text.secondary" }}>
                              {q.fornecedor}
                            </Typography>
                          </Stack>
                          <Stack direction="row" gap={1}>
                            <Typography fontFamily="Poppins" fontWeight="bold">
                              Valor da cotação:
                            </Typography>
                            <Typography color="green">
                              {formatCurrency(Number(q.valor_total || 0))}
                            </Typography>
                          </Stack>
                        </Box>
                      </Stack>
                    </Box>
                  </ListItemButton>
                </ListItem>
              ))}
            </Box>
          )}
        </DialogContent>
        {dialogSelectQuoteForUpdate && (
          <DialogActions>
            <Button
              onClick={() => updateQuoteBySelectedItems(selectedQuotesForUpdate)}
              variant="contained"
              disabled={updatingSelectedQuotes || selectedQuotesForUpdate.length === 0}
            >
              {updatingSelectedQuotes ? "Atualizando..." : "Confirmar"}
            </Button>
          </DialogActions>
        )}
      </Dialog>
    </Box>
  );
});

export default RequisitionItemsTable;
