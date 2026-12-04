import { useCallback, useEffect, useRef, useState } from "react";
import { Option } from "../../types";
import ClientService from "../../services/ClientService";
import { Client } from "../../models/oportunidades/Client";

interface UseClientOptionsParams {
    onlyDse?: boolean;
    /** Cliente já selecionado, usado para exibir o valor atual sem precisar buscar a lista inteira. */
    seedId?: string | number | null;
    seedName?: string | null;
    /** Quando true, não busca a lista no mount: só quando loadClientOptions for chamado (ex.: abrir o autocomplete). */
    lazy?: boolean;
}

export const useClientOptions = ({
    onlyDse = false,
    seedId = null,
    seedName = null,
    lazy = false,
}: UseClientOptionsParams = {}) => {
    const [options, setOptions] = useState<Option[]>(
        seedId != null ? [{ id: seedId, name: seedName ?? "" }] : []
    );
    const [loading, setLoading] = useState(false);
    const loadedRef = useRef(false);

    useEffect(() => {
        if (loadedRef.current || seedId == null) return;
        setOptions((prev) =>
            prev.some((option) => String(option.id) === String(seedId))
                ? prev
                : [{ id: seedId, name: seedName ?? "" }, ...prev]
        );
    }, [seedId, seedName]);

    const loadOptions = useCallback(async () => {
        if (loadedRef.current) return;
        loadedRef.current = true;
        setLoading(true);
        try {
            const clients = await ClientService.getMany();
            const fetched = clients
                .filter((client: Client) =>
                    !onlyDse || String(client.NOMEFANTASIA ?? "").toLowerCase().includes("dse")
                )
                .map((client: Client) => ({
                    id: client.CODCLIENTE,
                    name: client.NOMEFANTASIA,
                }));
            setOptions(fetched);
        } catch (error) {
            loadedRef.current = false;
            console.error("Erro ao carregar lista de clientes:", error);
        } finally {
            setLoading(false);
        }
    }, [onlyDse]);

    useEffect(() => {
        if (!lazy) {
            loadOptions();
        }
    }, [lazy, loadOptions]);

    return { clientOptions: options, loadClientOptions: loadOptions, clientOptionsLoading: loading };
};
