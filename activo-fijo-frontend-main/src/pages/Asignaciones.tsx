import PageLayout from '../components/ui/PageLayout';
import React, { useState, useMemo, useCallback } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import { useAuth } from '../context/AuthContext';
import { GET_ASIGNACIONES_PAGINADAS } from '../graphql/queries';
import { QRCodeImage, Code39Barcode } from '../utils/barcodes';
import { filtrarResponsablesPorSede } from '../utils/sedeFiltro';
import { getAssetQrUrl } from '../utils/qrConfig';
import { agruparActivosPorRango } from '../utils/agruparActivos';

const GET_CATS = gql`
  query GetCats {
    todosActivos {
      nroActivo
      codActivo
      descripcion
      aB
    }
    todasOficinas {
      codOfic
      codDpto
      desDpto
      nivel
      codPadre {
        codOfic
        codDpto
        desDpto
        nivel
        codPadre {
          codOfic
          codDpto
          desDpto
          nivel
        }
      }
    }
    todosResponsables {
      codResp
      codEstprog
      codEmp {
        idEmpleado
        nombre
        apellido
        numeroDocumento
        cargo
        codOfic {
          codOfic
          codDpto
          desDpto
        }
      }
    }
    todosTiposAsig {
  tipoAsig
  des
  abrev
}
  }
`;
const GET_ASIGNACIONES_ACTIVAS = gql`
  query GetAsignacionesActivas {
    todasAsignacionesPaginadas(
      limit: 10000
      offset: 0
      estado: "A"
    ) {
      totalCount
      results {
        codAsig
        estado
        codOfic {
          codOfic
          codDpto
          desDpto
          nivel
          codPadre {
            codOfic
            codDpto
            desDpto
            nivel
            codPadre {
              codOfic
              codDpto
              desDpto
              nivel
            }
          }
        }
        inDetAsigSet {
          nroActivo {
            nroActivo
            codActivo
            aB
          }
        }
      }
    }
  }
`;
const CREAR_ASIG = gql`
  mutation CrearAsignacion($tipoAsig: Int!, $tipoResp: Int!, $codResp: Int!, $codOfic: Int!, $fechaAsig: Date!) {
    crearAsignacion(tipoAsig: $tipoAsig, tipoResp: $tipoResp, codResp: $codResp, codOfic: $codOfic, fechaAsig: $fechaAsig) {
      asignado {
        codAsig
        fechaAsig
      }
    }
  }
`;

const ASIGNAR_ACTIVO = gql`
  mutation AsignarActivo($codAsig: Int!, $nroActivo: Int!, $cantidad: Int) {
    asignarActivo(codAsig: $codAsig, nroActivo: $nroActivo, cantidad: $cantidad) {
      detAsig {
        codAsig { codAsig }
        nroActivo { codActivo }
      }
    }
  }
`;

const ANULAR_ASIGNACION = gql`
  mutation AnularAsignacion($codAsig: Int!, $fechaFin: Date) {
    anularAsignacion(codAsig: $codAsig, fechaFin: $fechaFin) {
      asignado {
        codAsig
        estado
      }
    }
  }
`;

const CREAR_TIPO_ASIG = gql`
  mutation CrearTipoAsig($tipoAsig: Int!, $des: String!, $abrev: String!) {
    crearTipoAsig(tipoAsig: $tipoAsig, des: $des, abrev: $abrev) {
      tipoAsigObj {
        tipoAsig
        des
        abrev
      }
    }
  }
`;

const ELIMINAR_TIPO_ASIG = gql`
  mutation EliminarTipoAsig($tipoAsig: Int!) {
    eliminarTipoAsig(tipoAsig: $tipoAsig) {
      ok
    }
  }
`;

const EDITAR_TIPO_ASIG = gql`
  mutation EditarTipoAsig(
    $tipoAsig: Int!
    $des: String!
    $abrev: String!
  ) {
    editarTipoAsig(
      tipoAsig: $tipoAsig
      des: $des
      abrev: $abrev
    ) {
      tipoAsigObj {
        tipoAsig
        des
        abrev
      }
    }
  }
`;

// Helper functions for office codes
function getOfficeUnifiedCode(ofic: any): string {
  if (!ofic) return '';
  return String(ofic.codDpto || '').trim();
}

function getOfficeFullCode(ofic: any): string {
  if (!ofic) return '';
  return String(ofic.codDpto || '').trim();
}

const ITEMS_POR_PAGINA = 50;

export default function Asignaciones() {
  const { user } = useAuth();
  const puedeCrear = user?.esAdmin || user?.permisos.includes('crear_asignacion');
  const puedeAnular = user?.esAdmin || user?.permisos.includes('eliminar_asignacion');

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    tipoAsig: '',
    codOfic: '',
    codResp: '',
    fechaAsig: new Date().toISOString().split('T')[0]
  });

  // Autocomplete states inside Modal
  const [oficinaSearch, setOficinaSearch] = useState('');
  const [showOficinasDropdown, setShowOficinasDropdown] = useState(false);

  const [respSearch, setRespSearch] = useState('');
  const [showRespDropdown, setShowRespDropdown] = useState(false);

  const [activoSearch, setActivoSearch] = useState('');
  const [showActivosDropdown, setShowActivosDropdown] = useState(false);

  // Filter state for Office on the Main Table
  const [oficinaFilterSearch, setOficinaFilterSearch] = useState('');
  const [showOficinaFilterDropdown, setShowOficinaFilterDropdown] = useState(false);
  const [oficinaFilterObj, setOficinaFilterObj] = useState<any>(null);

  // Selected assets state for massive assignment
  const [activosSeleccionados, setActivosSeleccionados] = useState<any[]>([]);

  // Batch progress state
  const [guardando, setGuardando] = useState(false);
  const [progreso, setProgreso] = useState({ actual: 0, total: 0 });

  const [paginaActual, setPaginaActual] = useState(1);

  // Tipos de Asignación States
  const [showTiposModal, setShowTiposModal] = useState(false);
  const [formTipoAsig, setFormTipoAsig] = useState({ tipoAsig: '', des: '', abrev: '' });
  const [tipoAsigEditando, setTipoAsigEditando] = useState<number | null>(null);

  // Bulk Print states
  const [printAssetsList, setPrintAssetsList] = useState<any[] | null>(null);
  const [printLocationName, setPrintLocationName] = useState<string>('');

  // Documentos independientes de asignaciones
  const [actaPrintData, setActaPrintData] = useState<{
    asig: any;
    oficinaNombre: string;
    resp: any;
    documentType: 'temporal' | 'acta';
  } | null>(null);

  const { data, loading, error, refetch } = useQuery(GET_ASIGNACIONES_PAGINADAS, {
    variables: {
      limit: ITEMS_POR_PAGINA,
      offset: (paginaActual - 1) * ITEMS_POR_PAGINA,
      search: oficinaFilterObj ? String(oficinaFilterObj.codOfic) : ""
    }
  });
  const { data: cats, refetch: refetchCats } = useQuery(GET_CATS);

const siguienteCodigoTipoAsig = useMemo(() => {
  const codigos = new Set(
    (cats?.todosTiposAsig || []).map((t: any) => Number(t.tipoAsig))
  );

  let codigo = 1;

  while (codigos.has(codigo)) {
    codigo++;
  }

  return codigo;
}, [cats?.todosTiposAsig]);
const {
  data: asignacionesActivasData,
  refetch: refetchAsignacionesActivas
} = useQuery(GET_ASIGNACIONES_ACTIVAS, {
  fetchPolicy: 'network-only'
});

  const [crearAsig] = useMutation(CREAR_ASIG);
  const [asignarActivo] = useMutation(ASIGNAR_ACTIVO);
  const [anularAsignacion] = useMutation(ANULAR_ASIGNACION);
  const [crearTipoAsig] = useMutation(CREAR_TIPO_ASIG);
  const [editarTipoAsig] = useMutation(EDITAR_TIPO_ASIG);
  const [eliminarTipoAsig] = useMutation(ELIMINAR_TIPO_ASIG);

  // ==================== FILTERING & PAGINATION ====================
  const totalCount = data?.todasAsignacionesPaginadas?.totalCount || 0;
  const totalPaginas = Math.ceil(totalCount / ITEMS_POR_PAGINA);
  const paginaActualSegura = Math.min(paginaActual, totalPaginas || 1);
  const asignacionesPaginadas = useMemo(() => data?.todasAsignacionesPaginadas?.results || [], [data]);

  const groupedByPersona = useMemo(() => {
    const map: Record<string, { key: string; label: string; sortName: string; resp: any; list: any[] }> = {};
    asignacionesPaginadas.forEach((a: any) => {
      const resp = cats?.todosResponsables?.find((r: any) => String(r.codResp) === String(a.codResp)) || a.empleadoResponsable;
      const key = a.codResp ? String(a.codResp) : 'sin-responsable';
      if (!map[key]) {
        const emp = resp?.codEmp || resp;
        const fullName = emp?.nombre ? `${emp.nombre} ${emp.apellido || ''}`.trim() : `Responsable ID: ${a.codResp}`;
        const codePrefix = resp?.codEstprog ? `[${resp.codEstprog}] ` : '';
        const cargoSuffix = emp?.cargo ? ` — ${emp.cargo}` : '';
        map[key] = {
          key,
          label: `${codePrefix}${fullName}${cargoSuffix}`,
          sortName: fullName.toLowerCase(),
          resp,
          list: [],
        };
      }
      map[key].list.push(a);
    });
    return Object.values(map).sort((x, y) => x.sortName.localeCompare(y.sortName));
  }, [asignacionesPaginadas, cats?.todosResponsables]);

  // ==================== AUTOCOMPLETE HANDLERS ====================
  // 1. Office Filter Autocomplete
  const handleSelectOficinaFilter = (o: any) => {
    const unified = getOfficeUnifiedCode(o);
    setOficinaFilterObj(o);
    setOficinaFilterSearch(`[${unified}] ${o.desDpto}`);
    setShowOficinaFilterDropdown(false);
    setPaginaActual(1);
  };

  const clearOficinaFilter = () => {
    setOficinaFilterObj(null);
    setOficinaFilterSearch('');
    setShowOficinaFilterDropdown(false);
    setPaginaActual(1);
  };

  const filteredOficinasFilter = useMemo(() => {
    const query = oficinaFilterSearch.trim().toLowerCase();
    if (!query) return [];
    const queryNoHyphen = query.replace(/-/g, '');

    const all = cats?.todasOficinas || [];

    const matches = all.filter((o: any) => {
      const fullCode = getOfficeFullCode(o).toLowerCase();
      const unifiedCode = fullCode.replace(/-/g, '');
      const text = (o.desDpto || '').toLowerCase();
      return (
        fullCode.includes(query) ||
        unifiedCode.includes(queryNoHyphen) ||
        text.includes(query)
      );
    });

    return matches.sort((a: any, b: any) => {
      const codeA = getOfficeFullCode(a).toLowerCase();
      const codeB = getOfficeFullCode(b).toLowerCase();
      const aStarts = codeA.startsWith(query) || codeA.replace(/-/g, '').startsWith(queryNoHyphen);
      const bStarts = codeB.startsWith(query) || codeB.replace(/-/g, '').startsWith(queryNoHyphen);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      return codeA.localeCompare(codeB);
    });
  }, [cats?.todasOficinas, oficinaFilterSearch]);

  // 2. Modal Office Autocomplete
  const handleSelectOficinaModal = (o: any) => {
    const unified = getOfficeUnifiedCode(o);
    setForm(prev => ({ ...prev, codOfic: o.codOfic.toString() }));
    setOficinaSearch(`[${unified}] ${o.desDpto}`);
    setShowOficinasDropdown(false);
  };

  const filteredOficinasModal = useMemo(() => {
    const query = oficinaSearch.trim().toLowerCase();
    if (!query) return [];
    const queryNoHyphen = query.replace(/-/g, '');

    const all = cats?.todasOficinas?.filter((o: any) => Number(o.nivel) === 3) || [];

    const matches = all.filter((o: any) => {
      const fullCode = getOfficeFullCode(o).toLowerCase();
      const unifiedCode = fullCode.replace(/-/g, '');
      const text = (o.desDpto || '').toLowerCase();
      return (
        fullCode.includes(query) ||
        unifiedCode.includes(queryNoHyphen) ||
        text.includes(query)
      );
    });

    return matches.sort((a: any, b: any) => {
      const codeA = getOfficeFullCode(a).toLowerCase();
      const codeB = getOfficeFullCode(b).toLowerCase();
      const aStarts = codeA.startsWith(query) || codeA.replace(/-/g, '').startsWith(queryNoHyphen);
      const bStarts = codeB.startsWith(query) || codeB.replace(/-/g, '').startsWith(queryNoHyphen);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      return codeA.localeCompare(codeB);
    });
  }, [cats?.todasOficinas, oficinaSearch]);

  // 3. Modal Responsible Autocomplete
  const handleSelectRespModal = (r: any) => {
    setForm(prev => ({ ...prev, codResp: r.codResp.toString() }));
    setRespSearch(`[${r.codEstprog}] ${r.codEmp.nombre} ${r.codEmp.apellido}`);
    setShowRespDropdown(false);
  };

  const [mostrarTodosResp, setMostrarTodosResp] = useState(false);

  const oficinaModalObj = cats?.todasOficinas?.find(
    (o: any) => String(o.codOfic) === String(form.codOfic)
  );
  const {
    lista: respModalPorSede,
    filtradoPorSede: respModalFiltradoPorSede,
    sedeNombre: sedeModalNombre,
  } = filtrarResponsablesPorSede(cats?.todosResponsables || [], oficinaModalObj, mostrarTodosResp);

  const filteredResponsiblesModal = respModalPorSede.filter((r: any) => {
    const code = r.codEstprog.toLowerCase();
    const name = `${r.codEmp.nombre} ${r.codEmp.apellido}`.toLowerCase();
    const query = respSearch.toLowerCase();
    return code.includes(query) || name.includes(query);
  });

  // 4. Modal Asset Selection Autocomplete
  const handleSelectActivoModal = (a: any) => {
    if (!activosSeleccionados.some(item => String(item.nroActivo) === String(a.nroActivo))) {
      setActivosSeleccionados(prev => [...prev, a]);
    }
    setActivoSearch('');
    setShowActivosDropdown(false);
  };

  const filteredActivosModal = cats?.todosActivos?.filter((a: any) => {
    if (a.aB === 'B') return false;
    const code = a.codActivo.toLowerCase();
    const desc = a.descripcion.toLowerCase();
    const query = activoSearch.toLowerCase();
    return code.includes(query) || desc.includes(query);
  }) || [];

  // ==================== REAL-TIME ASSET VALIDATION ====================
  // Check if an asset is assigned to another office in an active assignment
  const getAssetAssignmentStatus = useCallback((asset: any) => {
    const currentAsig = asignacionesActivasData?.todasAsignacionesPaginadas?.results?.find((a: any) =>
      a.estado === 'A' &&
      a.inDetAsigSet
        ?.filter((d: any) => d.nroActivo?.aB !== 'B')
        .some((d: any) => String(d.nroActivo?.nroActivo) === String(asset.nroActivo))
    );

    if (currentAsig) {
      const officeName = currentAsig.codOfic?.desDpto || 'Ubicación Desconocida';
      const officeCode = getOfficeUnifiedCode(currentAsig.codOfic);

      if (String(currentAsig.codOfic?.codOfic) === String(form.codOfic)) {
        return {
          status: 'warning',
          message: `Ya asignado a esta oficina`,
          isCritical: true
        };
      } else {
        return {
          status: 'danger',
          message: `Asignado en: ${officeName} [${officeCode}]`,
          isCritical: true
        };
      }
    }

    return {
      status: 'success',
      message: 'Disponible',
      isCritical: false
    };
  }, [asignacionesActivasData, form.codOfic]);

  const hasErrors = useMemo(() => {
    return activosSeleccionados.some(asset => getAssetAssignmentStatus(asset).isCritical);
  }, [activosSeleccionados, getAssetAssignmentStatus]);

  // ==================== ACTIONS HANDLERS ====================
  const handleSeleccionarTipoEditar = (tipo: any) => {
  setTipoAsigEditando(Number(tipo.tipoAsig));

  setFormTipoAsig({
    tipoAsig: String(tipo.tipoAsig),
    des: tipo.des || '',
    abrev: tipo.abrev || ''
  });
};

const handleEditarTipoAsig = async () => {
  if (tipoAsigEditando === null) return;

  if (!formTipoAsig.des.trim() || !formTipoAsig.abrev.trim()) {
    alert('Complete la descripción y la abreviación.');
    return;
  }

  try {
    await editarTipoAsig({
      variables: {
        tipoAsig: tipoAsigEditando,
        des: formTipoAsig.des.trim(),
        abrev: formTipoAsig.abrev.trim()
      }
    });

    alert('Tipo de asignación actualizado correctamente.');

    setTipoAsigEditando(null);
    setFormTipoAsig({ tipoAsig: '', des: '', abrev: '' });

    await refetchCats();
  } catch (e: any) {
    alert('Error al editar tipo de asignación: ' + e.message);
  }
};

  const handleEliminarTipoAsig = async (tipo: any) => {
    const codigo = Number(tipo.tipoAsig);
    if (!window.confirm(`¿Eliminar el tipo #${codigo} (${tipo.des})? Solo se permite si nunca se utilizó en una asignación.`)) return;
    try {
      await eliminarTipoAsig({ variables: { tipoAsig: codigo } });
      if (tipoAsigEditando === codigo) {
        setTipoAsigEditando(null);
        setFormTipoAsig({ tipoAsig: '', des: '', abrev: '' });
      }
      await refetchCats();
      alert('Tipo de asignación eliminado correctamente.');
    } catch (e: any) {
      alert('No se pudo eliminar el tipo: ' + e.message);
    }
  };

  const handleCrearTipoAsig = async () => {
    if (!formTipoAsig.des.trim() || !formTipoAsig.abrev.trim()) {
  alert('Por favor complete la descripción y la abreviación.');
  return;
}
    try {
      await crearTipoAsig({
        variables: {
          tipoAsig: siguienteCodigoTipoAsig,
          des: formTipoAsig.des,
          abrev: formTipoAsig.abrev
        }
      });
      alert('Tipo de asignación creado con éxito.');
      setFormTipoAsig({ tipoAsig: '', des: '', abrev: '' });
      refetchCats();
    } catch (e: any) {
      alert('Error al crear tipo de asignación: ' + e.message);
    }
  };

  const handleCrearAsignaciones = async () => {
    if (!form.codOfic || !form.codResp || !form.tipoAsig || !form.fechaAsig) {
      alert('Por favor complete todos los campos obligatorios (*).');
      return;
    }
    const oficSel = cats?.todasOficinas?.find((o: any) => String(o.codOfic) === String(form.codOfic));
    if (!oficSel || Number(oficSel.nivel) !== 3) {
      alert('La Oficina Destino debe ser obligatoriamente de Nivel 3.');
      return;
    }
    if (activosSeleccionados.length === 0) {
      alert('Por favor agregue al menos un activo a la lista.');
      return;
    }
    if (hasErrors) {
      alert('No se puede realizar la asignación porque uno o más activos ya tienen un custodio vigente. Retire esos activos de la lista antes de continuar.');
    return;
    }

    setGuardando(true);
    setProgreso({ actual: 0, total: activosSeleccionados.length });

    try {
      // 1. Crear el encabezado de asignación
      const res = await crearAsig({
        variables: {
          tipoAsig: parseInt(form.tipoAsig),
          tipoResp: 1, // Tipo de empleado/responsable original
          codResp: parseInt(form.codResp),
          codOfic: parseInt(form.codOfic),
          fechaAsig: form.fechaAsig
        }
      });

      const newCodAsig = res.data?.crearAsignacion?.asignado?.codAsig;
      if (!newCodAsig) throw new Error('No se pudo crear la asignación.');

      // 2. Asociar los activos en lote de manera secuencial
      for (let i = 0; i < activosSeleccionados.length; i++) {
        await asignarActivo({
          variables: {
            codAsig: parseInt(String(newCodAsig)),
            nroActivo: parseInt(activosSeleccionados[i].nroActivo),
            cantidad: 1
          }
        });
        setProgreso({ actual: i + 1, total: activosSeleccionados.length });
      }

      setGuardando(false);
      setShowModal(false);
      setActivosSeleccionados([]);
      setForm({
        tipoAsig: '',
        codOfic: '',
        codResp: '',
        fechaAsig: new Date().toISOString().split('T')[0]
      });
      setOficinaSearch('');
      setRespSearch('');
      await refetchAsignacionesActivas();
      refetch();
      alert('Asignación creada correctamente.');
    } catch (e: any) {
      setGuardando(false);
      alert('Error: ' + e.message);
    }
  };

  const handleAnular = async (codAsig: number) => {
    if (!window.confirm(`¿Está seguro de anular la asignación #${codAsig}? Los activos quedarán liberados.`)) {
      return;
    }

    try {
      await anularAsignacion({
        variables: {
          codAsig: parseInt(String(codAsig)),
          fechaFin: new Date().toISOString().split('T')[0]
        }
      });
      await refetchAsignacionesActivas();
      refetch();
      alert('Asignación anulada.');
    } catch (e: any) {
      alert('Error al anular: ' + e.message);
    }
  };

  const handlePrintOficina = (location: string, list: any[]) => {
    const assetsToPrint: any[] = [];
    list.forEach(asig => {
      if (asig.estado === 'A' && asig.inDetAsigSet) {
        asig.inDetAsigSet
          .filter((det: any) => det.nroActivo?.aB !== 'B')
          .forEach((det: any) => {
            assetsToPrint.push(det.nroActivo);
          });
      }
    });
    if (assetsToPrint.length === 0) {
      alert("No hay activos asignados vigentes en esta oficina.");
      return;
    }
    setPrintLocationName(location);
    setPrintAssetsList(assetsToPrint);
  };

  const abrirNuevo = () => {
    setActivosSeleccionados([]);
    setForm({
      tipoAsig: cats?.todosTiposAsig?.[0]?.tipoAsig?.toString() || '',
      codOfic: '',
      codResp: '',
      fechaAsig: new Date().toISOString().split('T')[0]
    });
    setOficinaSearch('');
    setRespSearch('');
    setActivoSearch('');
    setShowModal(true);
  };

  if (error) return <div className="error">Error: {error.message}</div>;

  return (
    <PageLayout
      title="Asignación de Activos"
      toolbar={
  <div style={{
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    width: '100%',
    padding: '6px 4px'
  }}>
    <div className="autocomplete-container" style={{
      flex: '0 1 450px',
      width: '450px',
      maxWidth: '100%',
      minWidth: 0
    }}>
      <input
        autoComplete="off"
        type="text"
        placeholder="Filtrar por oficina..."
        value={oficinaFilterSearch}
        onChange={e => {
          setOficinaFilterSearch(e.target.value);
          if (!e.target.value) {
            setOficinaFilterObj(null);
            setPaginaActual(1);
          }
          setShowOficinaFilterDropdown(true);
        }}
        onFocus={() => {
          if (oficinaFilterSearch.trim().length > 0) {
            setShowOficinaFilterDropdown(true);
          }
        }}
        onBlur={() => setTimeout(() => setShowOficinaFilterDropdown(false), 200)}
        style={{
          width: '100%',
          height: '40px',
          padding: '0 12px',
          fontSize: '14px',
          border: '1px solid #94a9bf',
          borderRadius: '4px',
          boxSizing: 'border-box'
        }}
      />

      {showOficinaFilterDropdown && oficinaFilterSearch.trim().length > 0 && (
        <ul className="autocomplete-dropdown" style={{
          background: '#ffffff',
          borderColor: '#e2e8f0'
        }}>
          {filteredOficinasFilter.slice(0, 20).map((o: any) => (
            <li
              key={o.codOfic}
              className="autocomplete-item"
              onClick={() => handleSelectOficinaFilter(o)}
            >
              [{getOfficeUnifiedCode(o)}] {o.desDpto}
            </li>
          ))}

          {filteredOficinasFilter.length === 0 && (
            <li className="autocomplete-no-results">
              No se encontraron oficinas
            </li>
          )}
        </ul>
      )}
    </div>

    {oficinaFilterObj && (
      <button
        className="btn btn-secondary"
        onClick={clearOficinaFilter}
      >
        Limpiar Filtro
      </button>
    )}

    {puedeCrear && (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
        marginLeft: 'auto'
      }}>
        <button
          onClick={abrirNuevo}
          style={{
            height: '40px',
            padding: '0 18px',
            background: '#1a3c6e',
            color: '#ffffff',
            border: '1px solid #1a3c6e',
            borderRadius: '4px',
            fontSize: '13px',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          + Nueva Asignación
        </button>

        <button
          onClick={() => {
            setTipoAsigEditando(null);
            setFormTipoAsig({ tipoAsig: '', des: '', abrev: '' });
            setShowTiposModal(true);
          }}
          style={{
            height: '40px',
            padding: '0 18px',
            background: '#ffffff',
            color: '#1a3c6e',
            border: '1px solid #94a9bf',
            borderRadius: '4px',
            fontSize: '13px',
            fontWeight: 700,
            cursor: 'pointer'
          }}
        >
          ▤ Tipos de Asignación
        </button>
      </div>
    )}
  </div>
}
>
      {/* Listado agrupado por Oficina */}
      <div className="space-y-6">
        {loading ? (
          Array.from({ length: 2 }).map((_, gIdx) => (
            <div key={gIdx} className="bg-slate-800 rounded-xl border border-slate-700/60 overflow-hidden shadow-2xl animate-pulse">
              <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-blue-950/20 border-b border-slate-700/80 border-l-8 border-blue-500 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="h-6 w-6 bg-slate-700 rounded-full"></div>
                  <div className="h-5 bg-slate-700 rounded w-64"></div>
                </div>
                <div className="h-6 bg-slate-700 rounded w-24"></div>
              </div>
              <div className="p-6 space-y-3">
                <div className="h-4 bg-slate-700 rounded w-full"></div>
                <div className="h-4 bg-slate-700/70 rounded w-5/6"></div>
                <div className="h-4 bg-slate-700/50 rounded w-4/5"></div>
              </div>
            </div>
          ))
        ) : asignacionesPaginadas.length === 0 ? (
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-12 text-center text-slate-500 shadow-xl">
            No hay asignaciones registradas
          </div>
        ) : (
          groupedByPersona.map(({ key, label, list }) => (
            <div key={key} className="bg-slate-800 rounded-xl border border-slate-700/60 overflow-hidden shadow-2xl transition-all duration-300 hover:shadow-blue-950/20 hover:border-slate-600/80">

              {/* Encabezado por Persona / Custodio */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                  padding: '10px 14px',
                  backgroundColor: '#eaf2fc',
                  borderBottom: '1px solid #cbd5e1'
                }}
              >
                <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                  <span style={{ fontWeight: 700, color: '#17365d' }}>
                    Responsable / Custodio:
                  </span>{' '}
                  <span style={{ color: '#1e293b', fontWeight: 600 }}>
                    {label}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => handlePrintOficina(label, list)}
                    title="Imprimir etiquetas QR y códigos de barras de los activos de este responsable"
                    style={{
                      backgroundColor: '#17365d',
                      color: '#ffffff',
                      border: '1px solid #17365d',
                      borderRadius: '5px',
                      padding: '6px 10px',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Imprimir etiquetas QR / Barras
                  </button>

                  <span style={{ fontSize: '12px', color: '#475569', whiteSpace: 'nowrap' }}>
                    {list.length} {list.length === 1 ? 'asignación' : 'asignaciones'}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-700/50 border-b border-slate-600">
                    <tr>
                      <th className="px-4 py-3 text-slate-300 text-xs font-semibold uppercase tracking-wider w-24">Nro</th>
                      <th className="px-4 py-3 text-slate-300 text-xs font-semibold uppercase tracking-wider">Oficina / Ubicación</th>
                      <th className="px-4 py-3 text-slate-300 text-xs font-semibold uppercase tracking-wider w-36">Tipo</th>
                      <th className="px-4 py-3 text-slate-300 text-xs font-semibold uppercase tracking-wider w-36">Fecha Asig</th>
                      <th className="px-4 py-3 text-slate-300 text-xs font-semibold uppercase tracking-wider">Activos Asignados</th>
                      <th className="px-4 py-3 text-slate-300 text-xs font-semibold uppercase tracking-wider w-28">Estado</th>
                      <th className="px-4 py-3 text-slate-300 text-xs font-semibold uppercase tracking-wider w-28 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((a: any) => {
                      const resp = cats?.todosResponsables?.find((r: any) => String(r.codResp) === String(a.codResp));
                      const office = a.codOfic;
                      const path: string[] = [];
                      let current = office;
                      while (current) {
                        if (current.desDpto) path.unshift(current.desDpto);
                        current = current.codPadre;
                      }
                      const unified = getOfficeUnifiedCode(office);
                      const oficinaLabel = office ? `[${unified || office.codOfic}] ${office.desDpto || path.join(' > ')}` : 'Sin Oficina';
                      return (
                        <tr key={a.codAsig} className="border-b border-slate-700 hover:bg-slate-700/30 transition">
                          <td className="px-4 py-3 font-mono text-blue-400 text-sm">#{a.codAsig}</td>
                          <td className="px-4 py-3 text-slate-300 text-sm" title={path.join(' > ')}>
                            {oficinaLabel}
                          </td>
                            <td className="px-4 py-3 text-slate-300 text-sm">{a.tipoAsig?.des || '-'}</td>
                            <td className="px-4 py-3 text-slate-300 text-sm">{a.fechaAsig || '-'}</td>
                            <td className="px-4 py-3 text-slate-300 text-xs">
                              <div className="flex flex-col gap-1 max-w-md">
                                {(() => {
                                  const activosVigentes = (a.inDetAsigSet || []).filter((d: any) => d.nroActivo?.aB !== 'B');
                                  const agrupados = agruparActivosPorRango(
                                    activosVigentes.map((d: any) => ({
                                      codActivo: d.nroActivo?.codActivo,
                                      descripcion: d.nroActivo?.descripcion,
                                      grupo: d.nroActivo?.codGrupo?.desGrupo,
                                      cantidad: d.cantidad || 1,
                                    }))
                                  );
                                  return agrupados.length > 0 ? agrupados.map((g) => (
                                    <div key={g.key} className="bg-slate-700/50 px-2 py-0.5 rounded border border-slate-600/30 font-mono">
                                      <span className="text-blue-300">[{g.codigoLabel}]</span>{' '}
                                      <span className="inline-block max-w-[200px] truncate align-bottom" title={g.descripcion}>{g.descripcion}</span>
                                      {g.cantidad > 1 && <span className="ml-1 text-emerald-300 font-bold">({g.cantidad} unid.)</span>}
                                    </div>
                                  )) : '-';
                                })()}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-sm">
                              <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                                a.estado === 'A'
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                  : a.estado === 'C'
                                  ? 'bg-blue-500/10 text-blue-600 border border-blue-500/20'
                                  : 'bg-slate-500/10 text-slate-400 border border-slate-600/20'
                              }`}>
                                {a.estado === 'A' ? 'Activo' : a.estado === 'C' ? 'Devuelto' : 'Anulado'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                {([
                                  { type: 'temporal' as const, label: 'Asignación temporal', title: 'Generar la asignación temporal de activos' },
                                  { type: 'acta' as const, label: 'Acta de asignación', title: 'Generar el acta independiente de asignación de activos' }
                                ]).map((documento) => (
                                  <button
                                    key={documento.type}
                                    type="button"
                                    style={{
                                      backgroundColor: documento.type === 'temporal' ? '#1a3c6e' : '#14532d',
                                      color: '#ffffff',
                                      border: `1px solid ${documento.type === 'temporal' ? '#2563eb' : '#15803d'}`,
                                      borderRadius: '6px',
                                      padding: '4px 8px',
                                      fontSize: '10px',
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                                    }}
                                    title={documento.title}
                                    onClick={() => {
                                      const activosAsignados = (a.inDetAsigSet || []).filter((d: any) => d.nroActivo?.aB !== 'B');
                                      const respEmp = resp?.codEmp || resp || a.empleadoResponsable;
                                      if (!respEmp?.nombre) {
                                        window.alert('No se puede generar el documento: la asignación no tiene un responsable identificado.');
                                        return;
                                      }
                                      if (activosAsignados.length === 0) {
                                        window.alert('No se puede generar el documento: la asignación no tiene activos asociados.');
                                        return;
                                      }
                                      setActaPrintData({
                                        asig: a,
                                        oficinaNombre: path.length > 0 ? path.join(' / ') : (office?.desDpto || 'Sin Oficina'),
                                        resp: resp || a.empleadoResponsable,
                                        documentType: documento.type
                                      });
                                    }}
                                  >
                                    {documento.label}
                                  </button>
                                ))}
                                {puedeAnular && a.estado === 'A' && (
                                  <button
                                    type="button"
                                    style={{
                                      backgroundColor: '#fee2e2',
                                      color: '#b91c1c',
                                      border: '1px solid #f87171',
                                      borderRadius: '6px',
                                      padding: '4px 8px',
                                      fontSize: '11px',
                                      fontWeight: 600,
                                      cursor: 'pointer'
                                    }}
                                    onClick={() => handleAnular(a.codAsig)}
                                  >
                                    Anular
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Paginación */}
      {totalPaginas > 1 && (
        <div className="flex items-center justify-between mt-6 bg-slate-800/80 border border-slate-700/60 rounded-2xl px-5 py-4">
          <span className="text-slate-400 text-sm">
            Página {paginaActualSegura} de {totalPaginas}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
              disabled={paginaActualSegura === 1}
              className="px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-slate-300 text-sm hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              Anterior
            </button>
            <button
              onClick={() => setPaginaActual(p => Math.min(totalPaginas, p + 1))}
              disabled={paginaActualSegura === totalPaginas}
              className="px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-slate-300 text-sm hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}

      {/* Modal - Nueva Asignación */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: '800px', width: '90%' }} onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">Nueva Asignación</h2>

            {guardando ? (
              <div className="p-8 text-center">
                <p className="text-blue-400 text-sm mb-3">Registrando asignación...</p>
                <p className="text-white text-lg font-semibold mb-2">Asociando activo {progreso.actual} de {progreso.total}</p>
                <div className="w-full h-2 bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-300"
                    style={{ width: `${(progreso.actual / progreso.total) * 100}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Form grid */}
                <div className="form-grid">
                  <div className="form-group">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <label className="mb-0">Tipo Asignación *</label>
                      <span
                        className="cursor-help text-blue-400 hover:text-blue-300 font-bold font-mono text-[10px] select-none bg-blue-500/10 border border-blue-500/20 w-4 h-4 rounded-full flex items-center justify-center transition-all"
                        title="Tipo formal de la asignación del bien (ej. Individual, Colectiva, Temporal)."
                      >
                        ?
                      </span>
                    </div>
                    <select
                      value={form.tipoAsig}
                      onChange={e => setForm({ ...form, tipoAsig: e.target.value })}
                    >
                      <option value="">Seleccionar...</option>
                      {cats?.todosTiposAsig?.map((t: any) => (
                        <option key={t.tipoAsig} value={t.tipoAsig}>{t.des}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Fecha Asignación *</label>
                    <input
                      type="date"
                      value={form.fechaAsig}
                      onChange={e => setForm({ ...form, fechaAsig: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-grid">
                  <div className="form-group">
                    <label>Oficina Destino *</label>
                    <div className="autocomplete-container">
                      <input
                        type="text"
                        value={oficinaSearch}
                        onChange={e => {
                          setOficinaSearch(e.target.value);
                          setForm(prev => ({ ...prev, codOfic: '' }));
                          setShowOficinasDropdown(true);
                        }}
                        onFocus={() => {
                          if (oficinaSearch.trim().length > 0) {
                            setShowOficinasDropdown(true);
                          }
                        }}
                        onBlur={() => setTimeout(() => setShowOficinasDropdown(false), 200)}
                        placeholder="Buscar oficina por código (ej: 3-02-01) o nombre..."
                      />
                      {showOficinasDropdown && oficinaSearch.trim().length > 0 && (
                        <ul className="autocomplete-dropdown">
                          {filteredOficinasModal.slice(0, 30).map((o: any) => {
                            const unified = getOfficeUnifiedCode(o);
                            return (
                              <li
                                key={o.codOfic}
                                className="autocomplete-item"
                                onClick={() => handleSelectOficinaModal(o)}
                              >
                                [{unified}] {o.desDpto}
                              </li>
                            );
                          })}
                          {filteredOficinasModal.length === 0 && (
                            <li className="autocomplete-no-results">No se encontraron oficinas</li>
                          )}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <label style={{ margin: 0 }}>Responsable *</label>
                      {(respModalFiltradoPorSede || mostrarTodosResp) && oficinaModalObj && (
                        <button
                          type="button"
                          onClick={() => setMostrarTodosResp(v => !v)}
                          style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                        >
                          {mostrarTodosResp ? 'Filtrar por sede' : `${sedeModalNombre} · Ver todos`}
                        </button>
                      )}
                    </div>
                    <div className="autocomplete-container">
                      <input
                        type="text"
                        value={respSearch}
                        onChange={e => {
                          setRespSearch(e.target.value);
                          setForm(prev => ({ ...prev, codResp: '' }));
                          setShowRespDropdown(true);
                        }}
                        onFocus={() => setShowRespDropdown(true)}
                        onBlur={() => setTimeout(() => setShowRespDropdown(false), 200)}
                        placeholder="Buscar responsable por código o nombre..."
                      />
                      {showRespDropdown && (
                        <ul className="autocomplete-dropdown">
                          {filteredResponsiblesModal.slice(0, 15).map((r: any) => (
                            <li
                              key={r.codResp}
                              className="autocomplete-item"
                              onClick={() => handleSelectRespModal(r)}
                            >
                              [{r.codEstprog}] {r.codEmp.nombre} {r.codEmp.apellido}
                            </li>
                          ))}
                          {filteredResponsiblesModal.length === 0 && (
                            <li className="autocomplete-no-results">No se encontraron responsables</li>
                          )}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>

                <hr className="border-slate-700/50" />

                {/* Asset Selection */}
                <div className="form-group">
                  <label>Buscar Activos para Asignar</label>
                  <div className="autocomplete-container">
                    <input
                      type="text"
                      value={activoSearch}
                      onChange={e => {
                        setActivoSearch(e.target.value);
                        setShowActivosDropdown(true);
                      }}
                      onFocus={() => setShowActivosDropdown(true)}
                      onBlur={() => setTimeout(() => setShowActivosDropdown(false), 200)}
                      placeholder="Escribe el código del activo o descripción para buscar..."
                    />
                    {showActivosDropdown && (
                      <ul className="autocomplete-dropdown">
                        {filteredActivosModal.slice(0, 15).map((a: any) => (
                          <li
                            key={a.nroActivo}
                            className="autocomplete-item"
                            onClick={() => handleSelectActivoModal(a)}
                          >
                            [{a.codActivo}] {a.descripcion}
                          </li>
                        ))}
                        {filteredActivosModal.length === 0 && (
                          <li className="autocomplete-no-results">No se encontraron activos</li>
                        )}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Selected assets list */}
                <div>
                  <h3 className="text-slate-300 text-sm font-semibold mb-2">Activos Seleccionados ({activosSeleccionados.length})</h3>
                  <div className="bg-slate-900/50 border border-slate-700/50 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-800 border-b border-slate-700 text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Código</th>
                          <th className="px-3 py-2">Descripción</th>
                          <th className="px-3 py-2">Estado de Ubicación</th>
                          <th className="px-3 py-2 text-right">Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activosSeleccionados.length === 0 && (
                          <tr>
                            <td colSpan={4} className="px-3 py-8 text-center text-slate-500 italic">
                              Ningún activo seleccionado. Use el buscador superior para agregar activos.
                            </td>
                          </tr>
                        )}
                        {activosSeleccionados.map(asset => {
                          const validation = getAssetAssignmentStatus(asset);
                          return (
                            <tr key={asset.nroActivo} className="border-b border-slate-800 hover:bg-slate-800/40">
                              <td className="px-3 py-2 font-mono text-blue-400">{asset.codActivo}</td>
                              <td className="px-3 py-2 text-slate-300">{asset.descripcion}</td>
                              <td className="px-3 py-2">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                                  validation.status === 'success' ? 'bg-emerald-500/10 text-emerald-400' :
                                  validation.status === 'warning' ? 'bg-amber-500/10 text-amber-400' :
                                  'bg-red-500/10 text-red-400'
                                }`}>
                                  {validation.message}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  disabled={guardando}
                                  style={{
                                    backgroundColor: guardando ? '#94a3b8' : '#b91c1c',
                                    color: '#ffffff', border: 'none', borderRadius: '6px',
                                    padding: '6px 12px', fontWeight: 600, fontSize: '12px',
                                    cursor: guardando ? 'not-allowed' : 'pointer'
                                  }}
                                  onClick={() => setActivosSeleccionados(prev => prev.filter(item => String(item.nroActivo) !== String(asset.nroActivo)))}
                                >
                                  Quitar
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {hasErrors && (
                  <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2">
                    <span className="text-xl text-amber-500 font-bold"></span>
                    <span
  style={{
    display: 'block',
    color: '#991b1b',
    backgroundColor: '#fee2e2',
    border: '1px solid #fca5a5',
    borderRadius: '8px',
    padding: '10px 14px',
    fontSize: '13px',
    fontWeight: 600,
    marginTop: '8px'
  }}
>
 ⚠  No se puede registrar la asignación. Uno o más activos ya tienen un custodio vigente. Retírelos de la lista para continuar.
</span>
                    Por favor, remuévalos antes de poder guardar la asignación.
                  </div>
                )}

                {/* Modal footer */}
                <div className="modal-actions">
                  <button className="btn btn-secondary" onClick={() => setShowModal(false)}>
                    Cancelar
                  </button>
                  <button
                    className="btn btn-primary"
                    disabled={hasErrors || activosSeleccionados.length === 0}
                    onClick={handleCrearAsignaciones}
                  >
                    Registrar Asignaciones
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal - Tipos de Asignación */}
      {showTiposModal && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: '720px', width: '92%' }} onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">Administrar Tipos de Asignación</h2>

            {/* Formulario Rápido */}
            <div className="bg-slate-900/40 p-4 border border-slate-700/50 rounded-xl mb-4 space-y-3">
              <h3 className="text-slate-200 text-xs font-semibold uppercase tracking-wider">{tipoAsigEditando !== null ? 'Editar Tipo de Asignación' : 'Nuevo Tipo de Asignación'}</h3>
              <div className="form-grid text-xs">
                <div className="form-group" style={{ marginBottom: '0px' }}>
                <label>Código (Número) *</label>
<input
  type="number"
  value={
    tipoAsigEditando !== null
      ? tipoAsigEditando
      : siguienteCodigoTipoAsig
  }
  readOnly
  style={{
    width: '100%',
    backgroundColor: '#e2e8f0',
    color: '#334155',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    padding: '10px',
    cursor: 'not-allowed',
    boxSizing: 'border-box'
  }}
/>
                </div>
                <div className="form-group" style={{ marginBottom: '0px' }}>
                  <label>Abreviación *</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={formTipoAsig.abrev}
                    onChange={e => setFormTipoAsig({ ...formTipoAsig, abrev: e.target.value })}
                    placeholder="Ej: BIENES EN MANTENIMIENTO"
                    className="w-full bg-slate-950 border border-slate-700 rounded p-1.5 text-white"
                  />
                </div>
              </div>
              <div className="form-group text-xs" style={{ marginBottom: '0px' }}>
                <label>Descripción *</label>
<input
  type="text"
  maxLength={120}
  value={formTipoAsig.des}
  onChange={e => setFormTipoAsig({ ...formTipoAsig, des: e.target.value })}
  placeholder="Ej: ASIGNACIÓN DE BIENES EN MANTENIMIENTO"
  className="w-full bg-slate-950 border border-slate-700 rounded p-1.5 text-white"
/>
              </div>
            </div>

            {/* Listado */}
            <div className="bg-slate-900/50 border border-slate-700/50 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800 border-b border-slate-700 text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Código</th>
                    <th className="px-3 py-2">Descripción</th>
                    <th className="px-3 py-2">Abrev.</th>
                    <th className="px-3 py-2" style={{ textAlign: 'center', width: '150px' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {cats?.todosTiposAsig?.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-4 text-center text-slate-500 italic">
                        No hay tipos de asignación registrados
                      </td>
                    </tr>
                  )}
                  {cats?.todosTiposAsig?.map((t: any) => (
                    <tr key={t.tipoAsig} className="border-b border-slate-800 hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-mono text-blue-400">#{t.tipoAsig}</td>
                      <td className="px-3 py-2 text-slate-200">{t.des}</td>
<td className="px-3 py-2 text-slate-200">{t.abrev}</td>

<td className="px-3 py-2" style={{ whiteSpace: 'nowrap', textAlign: 'center' }}>
  <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', alignItems: 'center' }}>
    <button
      type="button"
      onClick={() => handleSeleccionarTipoEditar(t)}
      style={{
        backgroundColor: '#2563eb',
        color: 'white',
        border: 'none',
        borderRadius: '6px',
        padding: '5px 10px',
        cursor: 'pointer',
        fontSize: '12px',
        fontWeight: 600
      }}
    >
      Editar
    </button>
    <button
      type="button"
      onClick={() => handleEliminarTipoAsig(t)}
      style={{
        backgroundColor: '#b91c1c',
        color: 'white',
        border: 'none',
        borderRadius: '6px',
        padding: '5px 10px',
        cursor: 'pointer',
        fontSize: '12px',
        fontWeight: 600
      }}
    >
      Eliminar
    </button>
  </div>
</td>
</tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="modal-actions mt-4" style={{ marginTop: '1rem' }}>
              <button
  className="btn btn-primary text-xs"
  onClick={
    tipoAsigEditando !== null
      ? handleEditarTipoAsig
      : handleCrearTipoAsig
  }
>
  {tipoAsigEditando !== null ? 'Guardar Cambios' : '+ Registrar Tipo'}
</button>

<button
  className="btn btn-secondary text-xs"
  onClick={() => setShowTiposModal(false)}
>
  Cerrar
</button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Print Modal */}
      {printAssetsList && (
        <BulkLabelModal
          activos={printAssetsList}
          location={printLocationName}
          onClose={() => setPrintAssetsList(null)}
        />
      )}

      {actaPrintData && (
        <FormularioOficialUAGRMModal
          data={actaPrintData}
          onClose={() => setActaPrintData(null)}
        />
      )}
    </PageLayout>
  );
}

// ==================== BULK LABEL PRINTING MODAL ====================
function BulkLabelModal({ activos, location, onClose }: { activos: any[]; location: string; onClose: () => void }) {
const [printMode, setPrintMode] = useState<'qr' | 'barcode'>('qr');
  const [previewIndex, setPreviewIndex] = useState(0);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const getActivoUsefulLife = (act: any): string => {
    const activeReval = act.inDetRevalSet?.find((det: any) => det.estado === 'A');
    if (activeReval) return `${activeReval.vidaUtilAno}a ${activeReval.vidaUtilMes}m`;
    const defaultYears = act.codGrupo?.vidaUtilDefault;
    if (defaultYears !== undefined && defaultYears !== null) return `${defaultYears} años`;
    return 'No definida';
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const getActivoValues = (act: any) => {
    const montoCompra = typeof act.monto === 'number' ? act.monto : (parseFloat(act.monto) || 0);
    const depSet = act.inDepAcumuladaSet || [];
    let depAcum = 0; let valActual = montoCompra;
    if (depSet.length > 0) {
      const sorted = [...depSet].sort((a: any, b: any) => b.nroSerie - a.nroSerie);
      const latest = sorted[0];
      if (latest.acumulada !== undefined && latest.acumulada !== null) depAcum = typeof latest.acumulada === 'number' ? latest.acumulada : (parseFloat(latest.acumulada) || 0);
      if (latest.valorActual !== undefined && latest.valorActual !== null) valActual = typeof latest.valorActual === 'number' ? latest.valorActual : (parseFloat(latest.valorActual) || 0);
    }
    return { montoCompra, depAcum, valActual };
  };

  return (
    <div
      className="modal-overlay"
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
    >
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #bulk-print-container, #bulk-print-container * { visibility: visible !important; }
          #bulk-print-container {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            display: block !important;
            margin: 0 !important;
            padding: 0 !important;
            background: transparent !important;
          }
          .print-label {
  display: flex !important;
  width: 60mm !important;
  height: 30mm !important;
  padding: 3mm !important;
  border: none !important;
  box-shadow: none !important;
  page-break-after: always !important;
  box-sizing: border-box !important;
  margin: 0 !important;
  page-break-inside: avoid !important;
  background: white !important;
}
          .no-print-btn { display: none !important; }
        }
      `}</style>

 <div
  onClick={e => e.stopPropagation()}
  style={{
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    boxShadow: '0 20px 60px rgba(0, 0, 0, 0.35)',
    padding: '24px',
    width: '95%',
    maxWidth: '600px',
    maxHeight: '85vh',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    boxSizing: 'border-box'
  }}
>
        <div className="flex items-center justify-between no-print-btn">
        <div className="flex items-center gap-2 mb-4">
          <span className="text-2xl text-slate-800 font-bold">⎙</span>
          <h2 className="text-xl font-bold text-slate-800">Imprimir {activos.length} Etiquetas</h2>
        </div>
          <div className="flex gap-4">
            <div style={{
  display: 'flex',
  gap: '8px',
  padding: '4px',
  backgroundColor: '#e2e8f0',
  borderRadius: '10px'
}}>
  <button
    type="button"
    onClick={() => setPrintMode('qr')}
    style={{
      padding: '9px 18px',
      borderRadius: '8px',
      border: 'none',
      backgroundColor: printMode === 'qr' ? '#2563eb' : '#ffffff',
      color: printMode === 'qr' ? '#ffffff' : '#334155',
      fontWeight: 700,
      fontSize: '13px',
      cursor: 'pointer'
    }}
  >
    Código QR
  </button>

  <button
    type="button"
    onClick={() => setPrintMode('barcode')}
    style={{
      padding: '9px 18px',
      borderRadius: '8px',
      border: 'none',
      backgroundColor: printMode === 'barcode' ? '#2563eb' : '#ffffff',
      color: printMode === 'barcode' ? '#ffffff' : '#334155',
      fontWeight: 700,
      fontSize: '13px',
      cursor: 'pointer'
    }}
  >
    Código de Barras
  </button>
</div>
            <button className="btn btn-primary px-6" onClick={() => window.print()}>Imprimir ({activos.length})</button>
            <button className="btn btn-secondary px-6" onClick={onClose}>Cerrar</button>
          </div>
        </div>


<div
  className="no-print-btn"
  style={{
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    gap: '15px',
    padding: '10px'
  }}
>
<button
  type="button"
  disabled={previewIndex === 0}
  onClick={() => setPreviewIndex(prev => prev - 1)}
  style={{
    padding: '9px 18px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: previewIndex === 0 ? '#e2e8f0' : '#2563eb',
    color: previewIndex === 0 ? '#94a3b8' : '#ffffff',
    fontWeight: 700,
    fontSize: '13px',
    cursor: previewIndex === 0 ? 'not-allowed' : 'pointer'
  }}
>
  Anterior
</button>

  <span style={{ color: '#1e293b', fontWeight: 'bold' }}>
    Etiqueta {previewIndex + 1} de {activos.length}
  </span>

  <button
  type="button"
  disabled={previewIndex === activos.length - 1}
  onClick={() => setPreviewIndex(prev => prev + 1)}
  style={{
    padding: '9px 18px',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: previewIndex === activos.length - 1 ? '#e2e8f0' : '#2563eb',
    color: previewIndex === activos.length - 1 ? '#94a3b8' : '#ffffff',
    fontWeight: 700,
    fontSize: '13px',
    cursor: previewIndex === activos.length - 1 ? 'not-allowed' : 'pointer'
  }}
>
  Siguiente
</button>
</div>

        <div id="bulk-print-container" className="flex-1 overflow-y-auto bg-slate-100 p-4 rounded-lg flex flex-wrap gap-4 justify-center items-start content-start">
          {activos.map((activo: any, idx: number) => {
            const qrString = getAssetQrUrl(activo.codActivo);

            return (
              <div
  key={idx}
  className="print-label"
  style={{
    display: idx === previewIndex ? 'flex' : 'none',
    width: '320px',
                  height: '160px',
                  border: '2px solid #0f172a',
                  borderRadius: '6px',
                  padding: '8px',
                  boxSizing: 'border-box',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  fontFamily: 'system-ui, sans-serif',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  position: 'relative'
                }}
              >
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1.5px solid #0f172a', paddingBottom: '3px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: '9px', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.3px' }}>U.A.G.R.M.</span>
                    <span style={{ fontSize: '6.5px', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Activos Fijos</span>
                  </div>
                  <span style={{ fontSize: '7.5px', fontWeight: 800, border: '1px solid #0f172a', padding: '1px 3px', borderRadius: '3px', color: '#0f172a' }}>VSIAF 2.0</span>
                </div>

                {/* Main area: Left metadata, Right QR */}
                <div style={{ display: 'flex', flex: 1, gap: '6px', marginTop: '5px', overflow: 'hidden' }}>
                  {/* Left metadata */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '5.5px', textTransform: 'uppercase', color: '#64748b', fontWeight: 800, letterSpacing: '0.2px' }}>Código de Activo</span>
                      <span style={{ fontSize: '9px', fontWeight: 800, color: '#0f172a', fontFamily: 'monospace' }}>{activo.codActivo}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '5.5px', textTransform: 'uppercase', color: '#64748b', fontWeight: 800, letterSpacing: '0.2px' }}>Descripción</span>
                      <span style={{ fontSize: '8px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#1e293b' }} title={activo.descripcion}>
                        {activo.descripcion}
                      </span>
                    </div>
                  </div>

                  {/* Right QR */}
                  {printMode === 'qr' && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <QRCodeImage value={qrString} size={90} />
                    </div>
                  )}
                </div>

                {/* Bottom Barcode */}
                {printMode === 'barcode' && (
                  <div style={{ borderTop: '1px dashed #0f172a', paddingTop: '3px', marginTop: '3px', display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1 }}>
                    <Code39Barcode value={activo.codActivo} height={35} showText={false} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ==================== DOCUMENTOS DE ASIGNACIÓN UAGRM ====================
function FormularioOficialUAGRMModal({
  data,
  onClose
}: {
  data: { asig: any; oficinaNombre: string; resp: any; documentType: 'temporal' | 'acta' };
  onClose: () => void;
}) {
  const { asig, oficinaNombre, resp, documentType } = data;
  const esTemporal = documentType === 'temporal';
  const emp = resp?.codEmp || resp || asig.empleadoResponsable;
  const nombreCompleto = emp ? `${emp.nombre || ''} ${emp.apellido || ''}`.trim() : '';
  const cargo = emp?.cargo ? String(emp.cargo).trim() : '';
  const ci = emp?.numeroDocumento ? String(emp.numeroDocumento).trim() : '';
  const activos = Array.from(
    new Map(
      (asig.inDetAsigSet || [])
        .filter((d: any) => d.nroActivo?.aB !== 'B')
        .map((d: any) => [d.nroActivo?.nroActivo, d])
    ).values()
  );

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        zIndex: 99999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '20px 10px',
        overflowY: 'auto'
      }}
      onClick={onClose}
    >
       <style>{`
        @media screen {
       .preview-hidden {
       display: none !important;
      }
      }

    @media print {
    body * { visibility: hidden !important; }
          @page {
            size: A4 portrait;
            margin: 10mm 12mm;
          }
          body * {
            visibility: hidden !important;
          }
          #hoja-carta-uagrm, #hoja-carta-uagrm * {
            visibility: visible !important;
          }
          #hoja-carta-uagrm {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            background: white !important;
            color: #000000 !important;
          }
          .uagrm-no-print {
            display: none !important;
          }
          .uagrm-activos-tabla th {
            background-color: #f1f5f9 !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .uagrm-activos-tabla thead {
            display: table-header-group;
          }
          .uagrm-activos-tabla tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
      `}</style>

      {/* Barra de Acciones Superior (Solo pantalla) */}
      <div
        className="uagrm-no-print"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '820px',
          background: '#ffffff',
          borderRadius: '8px 8px 0 0',
          padding: '12px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          borderBottom: '1px solid #e2e8f0'
        }}
      >
        <div>
          <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '15px' }}>
            {esTemporal ? 'ASIGNACIÓN TEMPORAL DE ACTIVOS' : 'ACTA DE ASIGNACIÓN DE ACTIVOS'}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            Vista previa para impresión A4 • U.A.G.R.M.
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              backgroundColor: '#0f172a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '8px 16px',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}
          >
            Imprimir / Guardar PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{
              backgroundColor: '#e2e8f0',
              color: '#334155',
              border: 'none',
              borderRadius: '6px',
              padding: '8px 14px',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer'
            }}
          >
            Cerrar
          </button>
        </div>
      </div>

      {/* HOJA TIPO CARTA ESTRICTA - 100% MONOCROMÁTICA / FORMAL */}
      <div
        id="hoja-carta-uagrm"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '820px',
          backgroundColor: '#ffffff',
          color: '#000000',
          padding: '40px 48px',
          fontFamily: "'Segoe UI', Arial, Helvetica, sans-serif",
          boxShadow: '0 10px 25px rgba(0,0,0,0.25)',
          borderRadius: '0 0 8px 8px',
          boxSizing: 'border-box',
          lineHeight: 1.4,
          minHeight: '1020px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }}
      >
        <div>
          {/* Encabezado UAGRM */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #000000', paddingBottom: '10px', marginBottom: '14px' }}>
            <div>
              <div style={{ fontSize: '16px', fontWeight: 900, color: '#000000', letterSpacing: '0.02em', textTransform: 'uppercase' }}>
                UNIVERSIDAD AUTÓNOMA "GABRIEL RENÉ MORENO"
              </div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginTop: '2px' }}>
                DIRECCIÓN ADMINISTRATIVA FINANCIERA • DEPARTAMENTO DE ACTIVO FIJO
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                Santa Cruz de la Sierra - Bolivia
              </div>
            </div>
            <div style={{ textAlign: 'right', borderLeft: '1px solid #cbd5e1', paddingLeft: '16px' }}>
              <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: 600 }}>CÓDIGO DE TRÁMITE</div>
              <div style={{ fontSize: '16px', fontWeight: 900, color: '#000000', fontFamily: 'monospace' }}>
                ASIG-#{asig.codAsig}
              </div>
              <div style={{ fontSize: '11px', color: '#000000', marginTop: '2px' }}>
                Fecha: <strong>{asig.fechaAsig || new Date().toISOString().split('T')[0]}</strong>
              </div>
            </div>
          </div>

          {/* Título de la Hoja */}
          <div style={{ textAlign: 'center', margin: '16px 0 16px 0' }}>
            <span
              style={{
                border: '1.5px solid #000000',
                color: '#000000',
                padding: '5px 22px',
                fontWeight: 900,
                fontSize: '13px',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                display: 'inline-block'
              }}
            >
              {esTemporal ? 'ASIGNACIÓN TEMPORAL DE ACTIVOS' : 'ACTA DE ASIGNACIÓN DE ACTIVOS'}
            </span>
          </div>

          {/* Ficha de Datos del Funcionario y Ubicación */}
          <div style={{
            border: '1px solid #000000',
            padding: '10px 14px',
            backgroundColor: '#ffffff',
            marginBottom: '18px',
            fontSize: '11.5px'
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', border: 'none', background: 'transparent' }}>
              <tbody>
                <tr style={{ background: 'transparent', border: 'none' }}>
                  <td style={{ width: '18%', padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>NOMBRE CUSTODIO:</td>
                  <td style={{ width: '42%', padding: '3px 0', border: 'none', color: '#000000', fontWeight: 600 }}>{nombreCompleto || '-'}</td>
                  <td style={{ width: '16%', padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>C.I. / DOCUMENTO:</td>
                  <td style={{ width: '24%', padding: '3px 0', border: 'none', color: '#000000', fontWeight: 600 }}>{ci || '-'}</td>
                </tr>
                <tr style={{ background: 'transparent', border: 'none' }}>
                  <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>CARGO:</td>
                  <td style={{ padding: '3px 0', border: 'none', color: '#000000' }}>{cargo || '-'}</td>
                  <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>CÓD. RESPONSABLE:</td>
                  <td style={{ padding: '3px 0', border: 'none', color: '#000000', fontWeight: 600 }}>{resp?.codEstprog || (asig.codResp ? String(asig.codResp) : '-')}</td>
                </tr>
                <tr style={{ background: 'transparent', border: 'none' }}>
                  <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>UNIDAD / UBICACIÓN:</td>
                  <td colSpan={3} style={{ padding: '3px 0', border: 'none', color: '#000000', fontWeight: 600 }}>
                    {oficinaNombre}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Tabla de Activos Fijos Asignados */}
          <div style={{ marginBottom: '18px' }}>
            <table
              className="uagrm-activos-tabla"
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '11px',
                border: '1px solid #000000',
                backgroundColor: '#ffffff'
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1.5px solid #000000' }}>
                  <th style={{ padding: '7px 8px', textAlign: 'center', width: '28px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>N°</th>
                  <th style={{ padding: '7px 8px', textAlign: 'left', width: esTemporal ? '150px' : '130px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>CÓDIGO COMPLETO</th>
                  {esTemporal ? (
                    <>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '55px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>UNIDAD</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', color: '#000000', borderRight: '1px solid #cbd5e1' }}>DESCRIPCIÓN</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '95px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>MARCA / MODELO</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '80px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>SERIE</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '75px', color: '#000000' }}>ESTADO</th>
                    </>
                  ) : (
                    <>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '55px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>CANT.</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', color: '#000000', borderRight: '1px solid #cbd5e1' }}>DESCRIPCIÓN</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '100px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>MARCA / MODELO</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '90px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>SERIE</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '75px', color: '#000000' }}>ESTADO</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {activos.map((d: any, idx: number) => {
                  const activo = d.nroActivo || {};
                  const codigo = activo.codActivo ? String(activo.codActivo).trim() : '';
                  const descripcion = activo.descripcion ? String(activo.descripcion).trim() : '';
                  const grupo = activo.codGrupo?.desGrupo ? String(activo.codGrupo.desGrupo).trim() : '';
                  const unidad = activo.codUnidad?.desUnidad ? String(activo.codUnidad.desUnidad).trim() : '';
                  const marca = activo.codMarca?.desMarca ? String(activo.codMarca.desMarca).trim() : '';
                  const modelo = activo.codModelo?.desModelo ? String(activo.codModelo.desModelo).trim() : '';
                  const serie = activo.nroSerie ? String(activo.nroSerie).trim() : '';
                  const estado = activo.codEstado?.desEstado ? String(activo.codEstado.desEstado).trim() : '';
                  return (
                    <tr key={activo.nroActivo || `${codigo}-${idx}`} style={{ borderBottom: '1px solid #cbd5e1', backgroundColor: '#ffffff' }}>
                      <td style={{ padding: '7px 8px', textAlign: 'center', borderRight: '1px solid #e2e8f0', color: '#000000' }}>
                        {idx + 1}
                      </td>
                      <td style={{ padding: '7px 8px', fontWeight: 800, fontFamily: 'Consolas, monospace', color: '#000000', borderRight: '1px solid #e2e8f0', fontSize: '10.5px' }}>
                        {codigo || '-'}
                      </td>
                      {esTemporal ? (
                        <>
                          <td style={{ padding: '7px 8px', borderRight: '1px solid #e2e8f0', color: '#000000' }}>{unidad || '-'}</td>
                          <td style={{ padding: '7px 8px', borderRight: '1px solid #e2e8f0', color: '#000000' }}>
                            <div style={{ fontWeight: 600 }}>{descripcion || '-'}</div>
                          </td>
                          <td style={{ padding: '7px 8px', borderRight: '1px solid #e2e8f0', color: '#000000' }}>{[marca, modelo].filter(Boolean).join(' / ') || '-'}</td>
                          <td style={{ padding: '7px 8px', borderRight: '1px solid #e2e8f0', color: '#000000' }}>{serie || '-'}</td>
                          <td style={{ padding: '7px 8px', color: '#000000' }}>{estado || '-'}</td>
                        </>
                      ) : (
                        <>
                          <td style={{ padding: '7px 8px', textAlign: 'center', borderRight: '1px solid #e2e8f0', fontWeight: 700, color: '#000000' }}>{d.cantidad || 1}</td>
                          <td style={{ padding: '7px 8px', borderRight: '1px solid #e2e8f0', color: '#000000' }}>
                            <div style={{ fontWeight: 600 }}>{descripcion || '-'}</div>
                          </td>
                          <td style={{ padding: '7px 8px', borderRight: '1px solid #e2e8f0', color: '#000000' }}>{[marca, modelo].filter(Boolean).join(' / ') || '-'}</td>
                          <td style={{ padding: '7px 8px', borderRight: '1px solid #e2e8f0', color: '#000000' }}>{serie || '-'}</td>
                          <td style={{ padding: '7px 8px', color: '#000000' }}>{estado || '-'}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
                {activos.length === 0 && (
                  <tr>
                    <td colSpan={esTemporal ? 7 : 7} style={{ padding: '16px', textAlign: 'center', color: '#64748b', fontStyle: 'italic' }}>
                      No se han detallado activos en esta asignación.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: '170px 1fr',
            gap: '8px',
            fontSize: '10.5px',
            border: '1px solid #94a3b8',
            padding: '8px 12px',
            marginBottom: '12px'
          }}>
            <strong>TOTAL DE ACTIVOS:</strong>
            <span>{activos.length}</span>
            <strong>OBSERVACIONES:</strong>
            {String(asig.observaciones || asig.obs || '').trim() ? (
              <span>{String(asig.observaciones || asig.obs || '').trim()}</span>
            ) : (
              <span style={{ display: 'inline-block', minHeight: '14px', borderBottom: '1px dotted #94a3b8', width: '100%' }}>&nbsp;</span>
            )}
          </div>

          {/* Constancia institucional */}
          <div style={{
            fontSize: '9.5px',
            color: '#000000',
            backgroundColor: '#ffffff',
            border: '1px solid #94a3b8',
            padding: '8px 12px',
            marginBottom: '36px',
            textAlign: 'justify',
            lineHeight: 1.35
          }}>
            {esTemporal ? (
              <>
                <strong>DEVOLUCIÓN Y CONSTANCIA:</strong> El funcionario receptor se hace responsable de la custodia y devolución de los activos asignados temporalmente cuando exista retiro, transferencia o finalización de la asignación.
              </>
            ) : (
              <>
                <strong>CONSTANCIA DE RECEPCIÓN Y RESPONSABILIDAD:</strong> El funcionario receptor deja constancia de haber recibido los activos detallados y asume su custodia, conservación y uso conforme a las responsabilidades establecidas por la U.A.G.R.M.
              </>
            )}
          </div>
        </div>

        {/* SECCIÓN DE LAS 3 FIRMAS NORMATIVAS OFICIALES - UNIFORMES Y MONOCROMÁTICAS */}
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '24px', textAlign: 'center' }}>
            {/* Firma 1: Entregué */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: '90%', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                <div style={{ fontWeight: 800, fontSize: '11px', color: '#000000' }}>ENTREGUÉ CONFORME</div>
                <div style={{ fontSize: '10px', color: '#475569', marginTop: '2px' }}>Custodio Saliente / Encargado</div>
                <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '30px' }}>Firma y Aclaración</div>
              </div>
            </div>

            {/* Firma 2: Recibí */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: '90%', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                <div style={{ fontWeight: 800, fontSize: '11px', color: '#000000' }}>RECIBÍ CONFORME</div>
                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#000000', marginTop: '2px' }}>{nombreCompleto || '-'}</div>
                <div style={{ fontSize: '9.5px', color: '#475569' }}>C.I.: {ci || '-'}</div>
                <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '26px' }}>Firma y Sello Personal</div>
              </div>
            </div>

            {/* Firma 3: Control y Fiscalización Dpto. Activo Fijo */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: '90%', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                <div style={{ fontWeight: 800, fontSize: '11px', color: '#000000' }}>CONTROL Y FISCALIZACIÓN</div>
                <div style={{ fontSize: '10px', color: '#475569', marginTop: '2px' }}>Dpto. de Activo Fijo - UAGRM</div>
                <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '30px' }}>Sello y Visto Bueno</div>
              </div>
            </div>
          </div>

          {/* Pie de Página */}
          <div style={{
            marginTop: '28px',
            borderTop: '1px solid #cbd5e1',
            paddingTop: '6px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '9px',
            color: '#64748b'
          }}>
            <div>Sistema Integrado de Gestión de Activos Fijos • U.A.G.R.M.</div>
            <div>Impresión autorizada: {new Date().toLocaleDateString()} {new Date().toLocaleTimeString()}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
