import PageLayout from '../components/ui/PageLayout';
import PaginationBar from '../components/ui/PaginationBar';
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import { useAuth } from '../context/AuthContext';
import { agruparActivosPorRango } from '../utils/agruparActivos';
import { filtrarResponsablesPorSede } from '../utils/sedeFiltro';

const GET_TRANSFERENCIAS = gql`
  query GetTransferencias {
    todasTransferencias {
      codTransf
      tipoTransf
      codAsigOr
      codAsigDe
      fechaTransf
      estado
      codOfiRem {
        codOfic
        codDpto
        desDpto
        codPadre {
          codOfic
          codDpto
          desDpto
          codPadre {
            codOfic
            codDpto
            desDpto
          }
        }
      }
      codOfiDest {
        codOfic
        codDpto
        desDpto
        codPadre {
          codOfic
          codDpto
          desDpto
          codPadre {
            codOfic
            codDpto
            desDpto
          }
        }
      }
      inDetTranfSet {
        id
        cantidad
        nroActivo {
          nroActivo
          codActivo
          descripcion
        }
      }
    }
  }
`;

const GET_CATS = gql`
  query GetCats {
    todosActivos {
      nroActivo
      codActivo
      descripcion
      nroIngreso {
        codOficDest {
          codOfic
          codDpto
          desDpto
          codPadre {
            codOfic
            codDpto
            desDpto
            codPadre {
              codOfic
              codDpto
              desDpto
            }
          }
        }
      }
      inDetAsigSet {
        codAsig {
          codAsig
          estado
          codResp
          empleadoResponsable {
            idEmpleado
            nombre
            apellido
            cargo
          }
          codOfic {
            codOfic
            codDpto
            desDpto
            codPadre {
              codOfic
              codDpto
              desDpto
              codPadre {
                codOfic
                codDpto
                desDpto
              }
            }
          }
        }
      }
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
        codPadre {
          codOfic
          codDpto
          desDpto
          codPadre {
            codOfic
            codDpto
            desDpto
          }
        }
      }
    }
    todasAsignaciones {
      codAsig
      estado
      fechaAsig
      codOfic {
        codOfic
        codDpto
        desDpto
        codPadre {
          codOfic
          codDpto
          desDpto
        }
      }
      codResp
    }
    todosResponsables {
      codResp
      codEstprog
      codEmp {
        idEmpleado
        nombre
        apellido
        cargo
        codOfic {
          codOfic
          codDpto
          desDpto
        }
      }
    }
  }
`;

const CREAR_ASIGNACION = gql`
  mutation CrearAsignacion($tipoAsig: Int!, $tipoResp: Int!, $codResp: Int!, $codOfic: Int!, $fechaAsig: Date!) {
    crearAsignacion(tipoAsig: $tipoAsig, tipoResp: $tipoResp, codResp: $codResp, codOfic: $codOfic, fechaAsig: $fechaAsig) {
      asignado {
        codAsig
        fechaAsig
      }
    }
  }
`;

const CREAR_TRANSF = gql`
  mutation CrearTransferencia(
    $tipoTransf: String!, $codOfiRem: Int!, $codOfiDest: Int!, $fechaTransf: Date!,
    $codAsigOr: Int, $codAsigDe: Int
  ) {
    crearTransferencia(
      tipoTransf: $tipoTransf, codOfiRem: $codOfiRem, codOfiDest: $codOfiDest,
      fechaTransf: $fechaTransf, codAsigOr: $codAsigOr, codAsigDe: $codAsigDe
    ) {
      transferido {
        codTransf
        fechaTransf
      }
    }
  }
`;

const EDITAR_TRANSF = gql`
  mutation EditarTransferencia($codTransf: Int!, $estado: String!) {
    editarTransferencia(codTransf: $codTransf, estado: $estado) {
      transferido {
        codTransf
        estado
      }
    }
  }
`;

const ANULAR_TRANSF = gql`
  mutation AnularTransferencia($codTransf: Int!) {
    anularTransferencia(codTransf: $codTransf) {
      transferido {
        codTransf
        estado
      }
    }
  }
`;

const AGREGAR_ACT_TRANSF = gql`
  mutation AgregarActivoTransferencia($codTransf: Int!, $nroActivo: Int!, $cantidad: Int) {
    agregarActivoTransferencia(codTransf: $codTransf, nroActivo: $nroActivo, cantidad: $cantidad) {
      detTranf {
        codTransf {
          codTransf
        }
      }
    }
  }
`;

const estadoLabel: Record<string, string> = {
  'P': 'Pendiente',
  'A': 'Aprobado',
  'C': 'Completado',
  'R': 'Rechazado',
  'B': 'Anulado'
};

const estadoClass: Record<string, string> = {
  'P': 'badge-warning',
  'A': 'badge-success',
  'C': 'badge-info',
  'R': 'badge-danger',
  'B': 'badge-secondary'
};

function getOfficeFullCode(ofic: any): string {
  if (!ofic) return '';
  return String(ofic.codDpto || '').trim();
}

function getOfficeUnifiedCode(ofic: any): string {
  return getOfficeFullCode(ofic);
}

function formatOfficeName(oficina: any): string {
  if (!oficina) return '';
  const code = getOfficeUnifiedCode(oficina) || oficina.codOfic;
  return `[${code}] ${oficina.desDpto || ''}`.trim();
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function formatAsignacion(asig: any, responsables: any[]): string {
  if (!asig) return '';
  const resp = responsables?.find((r: any) => String(r.codResp) === String(asig.codResp));
  const respName = resp ? `${resp.codEmp.nombre} ${resp.codEmp.apellido}` : `Resp ID: ${asig.codResp}`;
  const oficName = asig.codOfic ? asig.codOfic.desDpto : 'Sin oficina';
  return `#${asig.codAsig} — ${respName} (${oficName}, ${asig.fechaAsig})`;
}

// Helper function to resolve the current office of an asset
function getActivoOffice(activo: any) {
  // 1. Check if there's an active assignment
  const activeAsig = activo.inDetAsigSet?.find(
    (det: any) => det.codAsig?.estado === 'A'
  );
  if (activeAsig?.codAsig?.codOfic) {
    return activeAsig.codAsig.codOfic;
  }
  // 2. Fallback to nroIngreso's codOficDest
  if (activo.nroIngreso?.codOficDest) {
    return activo.nroIngreso.codOficDest;
  }
  return null;
}

// Helper function to resolve the current custodian of an asset
function getActivoCustodio(activo: any, responsables?: any[]): { nombre: string; cargo?: string; codResp?: number; codAsig?: number } | null {
  if (!activo) return null;
  const activeAsig = activo.inDetAsigSet?.find(
    (det: any) => det.codAsig?.estado === 'A'
  );
  if (activeAsig?.codAsig) {
    const emp = activeAsig.codAsig.empleadoResponsable;
    if (emp) {
      return {
        nombre: `${emp.nombre} ${emp.apellido}`,
        cargo: emp.cargo || '',
        codResp: activeAsig.codAsig.codResp,
        codAsig: activeAsig.codAsig.codAsig,
      };
    }
    if (activeAsig.codAsig.codResp && responsables) {
      const resp = responsables.find((r: any) => String(r.codResp) === String(activeAsig.codAsig.codResp));
      if (resp?.codEmp) {
        return {
          nombre: `${resp.codEmp.nombre} ${resp.codEmp.apellido}`,
          cargo: resp.codEmp.cargo || '',
          codResp: activeAsig.codAsig.codResp,
          codAsig: activeAsig.codAsig.codAsig,
        };
      }
    }
  }
  return null;
}

export default function Transferencias() {
  const { user } = useAuth();
  const puedeCrear = user?.esAdmin || user?.permisos.includes('solicitar_transferencia');
  const puedeAutorizar = user?.esAdmin || user?.permisos.includes('autorizar_transferencia');

  const [showModal, setShowModal] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; right: number } | null>(null);
  React.useEffect(() => {
    const closeDropdown = () => setOpenDropdownId(null);
    window.addEventListener('click', closeDropdown);
    return () => window.removeEventListener('click', closeDropdown);
  }, []);
  const [reporteTransferencia, setReporteTransferencia] = useState<any>(null);
  const [paginaTransferencias, setPaginaTransferencias] = useState(1);
  const [busquedaTransferencias, setBusquedaTransferencias] = useState('');
  const [campoBusqueda, setCampoBusqueda] = useState('nro');
  const registrosPorPagina = 6;
  const [transfCreada, setTransfCreada] = useState<number | null>(null);
  const [form, setForm] = useState({
    codOfiDest: '',
    fechaTransf: new Date().toISOString().split('T')[0]
  });
  const [nroActivoTransf, setNroActivoTransf] = useState('');
  
  // Selection states for new transfer active list
  const [selectedActivos, setSelectedActivos] = useState<any[]>([]);
  const [selectedLoteIds, setSelectedLoteIds] = useState<string[]>([]);
  const [loteSearch, setLoteSearch] = useState('');

  // Autocomplete search states - Destino
  const [oficinaDestSearch, setOficinaDestSearch] = useState('');
  const [showOficinaDestDropdown, setShowOficinaDestDropdown] = useState(false);

  const [nuevoRespSearch, setNuevoRespSearch] = useState('');
  const [selectedNuevoResp, setSelectedNuevoResp] = useState<any | null>(null);
  const [showNuevoRespDropdown, setShowNuevoRespDropdown] = useState(false);

  // Asset autocomplete search states
  const [activoNewSearch, setActivoNewSearch] = useState('');
  const [showActivoNewDropdown, setShowActivoNewDropdown] = useState(false);

  const [activoExistSearch, setActivoExistSearch] = useState('');
  const [showActivoExistDropdown, setShowActivoExistDropdown] = useState(false);

  const { data, loading, error, refetch } = useQuery(GET_TRANSFERENCIAS);
  const normalizarBusqueda = (valor: any) =>
  String(valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const consultaTransferencias = normalizarBusqueda(busquedaTransferencias);

const transferenciasFiltradas = (data?.todasTransferencias || []).filter((t: any) => {
  if (!consultaTransferencias) return true;

  const estados: Record<string, string> = {
    P: 'Pendiente',
    A: 'Aprobado',
    C: 'Completado',
    R: 'Rechazado',
    B: 'Anulado'
  };

  const camposOficina = (o: any) => [
    o?.codOfic,
    o?.codDpto,
    o?.desDpto,
    o?.codPadre?.codDpto,
    o?.codPadre?.desDpto,
    o?.codPadre?.codPadre?.codDpto,
    o?.codPadre?.codPadre?.desDpto
  ];

  const origen = [formatOfficeName(t.codOfiRem), ...camposOficina(t.codOfiRem)];
  const destino = [formatOfficeName(t.codOfiDest), ...camposOficina(t.codOfiDest)];
  const activos = (t.inDetTranfSet || []).flatMap((d: any) => [d.nroActivo?.codActivo, d.nroActivo?.descripcion, d.nroActivo?.nroSerie]);
  const coincide = (campos: any[]) => campos.some(c => normalizarBusqueda(c).includes(consultaTransferencias));
  const numeroBuscado = consultaTransferencias.replace(/^#/, '');
  switch (campoBusqueda) {
    case 'nro': return String(t.codTransf).includes(numeroBuscado);
    case 'origen': return coincide(origen);
    case 'destino': return coincide(destino);
    case 'asig': return [t.codAsigOr, t.codAsigDe].some(n => String(n) === numeroBuscado);
    case 'activo': return coincide(activos);
    case 'fecha': return String(t.fechaTransf) === consultaTransferencias;
    case 'estado': return normalizarBusqueda(t.estado) === consultaTransferencias;
    default: return coincide([t.codTransf, '#'+t.codTransf, t.codAsigOr, t.codAsigDe, t.fechaTransf, estados[t.estado], ...origen, ...destino, ...activos]);
  }
});

const totalTransferencias = transferenciasFiltradas.length;
const totalPaginas = Math.max(1, Math.ceil(totalTransferencias / registrosPorPagina));
const paginaActual = Math.min(paginaTransferencias, totalPaginas);

const transferenciasVisibles = [...transferenciasFiltradas]
  .sort((a: any, b: any) => Number(b.codTransf) - Number(a.codTransf))
  .slice(
    (paginaActual - 1) * registrosPorPagina,
    paginaActual * registrosPorPagina
  );
  const { data: cats, refetch: refetchCats } = useQuery(GET_CATS);
  const [crearTransf] = useMutation(CREAR_TRANSF);
  const [crearAsignacion] = useMutation(CREAR_ASIGNACION);
  const [editarTransf] = useMutation(EDITAR_TRANSF);
  const [anularTransf] = useMutation(ANULAR_TRANSF);
  const [agregarActivo] = useMutation(AGREGAR_ACT_TRANSF);

  const loteDisponible = React.useMemo<any[]>(() => {
    if (selectedActivos.length === 0 || !cats?.todosActivos) return [];
    const base = selectedActivos[0];
    const baseDesc = (base.descripcion || '').trim().toLowerCase();
    const baseOfic = getActivoOffice(base)?.codOfic ?? null;
    const baseCust = getActivoCustodio(base, cats?.todosResponsables)?.codResp ?? null;

    return cats.todosActivos
      .filter((x: any) => {
        const d = (x.descripcion || '').trim().toLowerCase();
        const o = getActivoOffice(x)?.codOfic ?? null;
        const c = getActivoCustodio(x, cats?.todosResponsables)?.codResp ?? null;
        return d === baseDesc && o === baseOfic && c === baseCust;
      })
      .sort((a: any, b: any) => (a.codActivo || '').localeCompare(b.codActivo || ''));
  }, [selectedActivos, cats?.todosActivos, cats?.todosResponsables]);

  // Add asset select handler for the new transfer form (1 activo o lote igual en el mismo origen)
  const handleSelectAssetForForm = (asset: any) => {
    if (asset) {
      setSelectedActivos([asset]);
      setSelectedLoteIds([String(asset.nroActivo)]);
      setLoteSearch('');
    }
    setActivoNewSearch('');
    setShowActivoNewDropdown(false);
  };

  const handleSelectAssetForExist = (asset: any) => {
    setNroActivoTransf(asset.nroActivo.toString());
    setActivoExistSearch(`${asset.codActivo} — ${asset.descripcion}`);
    setShowActivoExistDropdown(false);
  };

  const handleActivoExistSearchChange = (val: string) => {
    setActivoExistSearch(val);
    setNroActivoTransf('');
    setShowActivoExistDropdown(true);
  };

  const handleRemoveAssetFromForm = (nroActivo: string) => {
    setSelectedActivos(selectedActivos.filter(a => String(a.nroActivo) !== String(nroActivo)));
    setSelectedLoteIds([]);
    setLoteSearch('');
  };

  const formatOfficeShortNivel3 = (o: any) => {
    if (!o) return '';
    const code = getOfficeUnifiedCode(o) || String(o.codOfic);
    return `${code} - ${o.desDpto}`;
  };

  // Autocomplete handlers
  const handleSelectOficinaDest = (o: any) => {
    setForm(prev => ({ ...prev, codOfiDest: o.codOfic.toString() }));
    setOficinaDestSearch(formatOfficeShortNivel3(o));
    setShowOficinaDestDropdown(false);
  };

  const handleOficinaDestSearchChange = (val: string) => {
    setOficinaDestSearch(val);
    setForm(prev => ({ ...prev, codOfiDest: '' }));
    setShowOficinaDestDropdown(true);
  };

  const handleSelectNuevoResp = (r: any) => {
    setSelectedNuevoResp(r);
    setNuevoRespSearch(`${r.codEmp.nombre} ${r.codEmp.apellido}${r.codEmp.cargo ? ` (${r.codEmp.cargo})` : ''}`);
    setShowNuevoRespDropdown(false);
  };

  const handleNuevoRespSearchChange = (val: string) => {
    setNuevoRespSearch(val);
    setSelectedNuevoResp(null);
    setShowNuevoRespDropdown(true);
  };
  // Autocomplete filtering (solo oficinas de nivel 3 cuando se escribe algo)
  const filteredOficinasDest = useMemo(() => {
    const query = oficinaDestSearch.trim().toLowerCase();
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
  }, [cats?.todasOficinas, oficinaDestSearch]);

  const oficinaDestTransfObj = cats?.todasOficinas?.find(
    (o: any) => String(o.codOfic) === String(form.codOfiDest)
  );
  const { lista: respTransfPorSede } = filtrarResponsablesPorSede(
    cats?.todosResponsables || [],
    oficinaDestTransfObj,
    false
  );

  const filteredResponsables = respTransfPorSede.filter((r: any) => {
    if (!r.codEmp) return false;
    const fullName = `${r.codEmp.nombre} ${r.codEmp.apellido}`.toLowerCase();
    const cargo = (r.codEmp.cargo || '').toLowerCase();
    const query = nuevoRespSearch.toLowerCase();

    return fullName.includes(query)
      || cargo.includes(query)
      || String(r.codResp).includes(query);
  });

  const filteredActivosNew = cats?.todosActivos?.filter((a: any) => {
    if (selectedActivos.some(sel => String(sel.nroActivo) === String(a.nroActivo))) return false;
    const code = a.codActivo.toLowerCase();
    const desc = a.descripcion.toLowerCase();
    const query = activoNewSearch.toLowerCase();
    return code.includes(query) || desc.includes(query);
  }) || [];

  const filteredActivosExist = cats?.todosActivos?.filter((a: any) => {
  const transferencia = data?.todasTransferencias?.find(
    (t: any) => String(t.codTransf) === String(transfCreada)
  );

  const yaAgregado = transferencia?.inDetTranfSet?.some(
    (det: any) =>
      String(det.nroActivo?.nroActivo) === String(a.nroActivo)
  );

  if (yaAgregado) return false;

  const code = a.codActivo.toLowerCase();
  const desc = a.descripcion.toLowerCase();
  const query = activoExistSearch.toLowerCase();

  return code.includes(query) || desc.includes(query);
}) || [];

  // Abrir modal para transferencia EXISTENTE
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleAbrirExistente = (codTransf: number) => {
    setTransfCreada(codTransf);
    setNroActivoTransf('');
    setActivoExistSearch('');
    setShowModal(true);
  };

  // Abrir modal para transferencia NUEVA
  const handleNueva = () => {
    setTransfCreada(null);
    setNroActivoTransf('');
    setSelectedActivos([]);
    setOficinaDestSearch('');
    setNuevoRespSearch('');
    setSelectedNuevoResp(null);
    setActivoNewSearch('');
    setActivoExistSearch('');
    setForm({
      codOfiDest: '',
      fechaTransf: new Date().toISOString().split('T')[0]
    });
    setShowModal(true);
  };

  const handleCrear = async () => {
    if (selectedActivos.length !== 1) {
      alert('Debe seleccionar exactamente 1 activo para transferir.');
      return;
    }
    if (!form.codOfiDest) {
      alert('Debe seleccionar la Oficina / Ubicación Destino.');
      return;
    }
    const oficinaDestObj = cats?.todasOficinas?.find((o: any) => String(o.codOfic) === String(form.codOfiDest));
    if (!oficinaDestObj || Number(oficinaDestObj.nivel) !== 3) {
      alert('La Oficina Destino debe ser obligatoriamente de Nivel 3.');
      return;
    }
    if (!selectedNuevoResp) {
      alert('Debe seleccionar al Nuevo Custodio / Funcionario Receptor.');
      return;
    }
    if (!form.fechaTransf) {
      alert('Debe ingresar la Fecha de Traslado.');
      return;
    }

    const activosATransferir = loteDisponible.length > 1
      ? loteDisponible.filter((x: any) => selectedLoteIds.includes(String(x.nroActivo)))
      : selectedActivos;

    if (activosATransferir.length === 0) {
      alert('Debe seleccionar al menos un activo de la lista para transferir.');
      return;
    }

    // Resolve source office, origin custodian, and active assignment for each selected asset
    const assetsWithOffice = activosATransferir.map((asset: any) => {
      const office = getActivoOffice(asset);
      const activeAsig = asset.inDetAsigSet?.find((det: any) => det.codAsig?.estado === 'A')?.codAsig;
      const custodio = getActivoCustodio(asset, cats?.todosResponsables);
      return { asset, office, activeAsig, custodio };
    });

    // Verify all selected assets have a derived source office
    const missingOffice = assetsWithOffice.find((x: any) => !x.office);
    if (missingOffice) {
      alert(`No se pudo determinar la oficina origen del activo ${missingOffice.asset.codActivo}.`);
      return;
    }

    // Group assets by origin (office + active assignment / origin custodian)
    // If assets come from different offices or custodians, they each get their own legal transfer!
    const groups: Record<string, { office: any; activeAsig: any; custodio: any; assets: any[] }> = {};
    assetsWithOffice.forEach((x: any) => {
      const groupKey = `${x.office.codOfic}_${x.activeAsig?.codAsig || '0'}`;
      if (!groups[groupKey]) {
        groups[groupKey] = {
          office: x.office,
          activeAsig: x.activeAsig,
          custodio: x.custodio,
          assets: []
        };
      }
      groups[groupKey].assets.push(x.asset);
    });

    try {
      // 1. Create or ensure Destination Assignment for the recipient in the destination office
      const asigRes = await crearAsignacion({
        variables: {
          tipoAsig: 1, // Normal
          tipoResp: 1, // Empleado
          codResp: parseInt(selectedNuevoResp.codResp),
          codOfic: parseInt(form.codOfiDest),
          fechaAsig: form.fechaTransf
        }
      });
      const newCodAsigDe = asigRes.data?.crearAsignacion?.asignado?.codAsig;

      const createdTransfers: { codTransf: number; origenOffice: string; origenCustodio: string; count: number }[] = [];

      // 2. Perform creation for each origin group
      for (const key of Object.keys(groups)) {
        const group = groups[key];

        const res = await crearTransf({
          variables: {
            tipoTransf: 'T',
            codOfiRem: parseInt(String(group.office.codOfic)),
            codOfiDest: parseInt(form.codOfiDest),
            fechaTransf: form.fechaTransf,
            codAsigOr: group.activeAsig?.codAsig ? parseInt(String(group.activeAsig.codAsig)) : null,
            codAsigDe: newCodAsigDe ? parseInt(String(newCodAsigDe)) : null
          }
        });

        const newCodTransf = res.data?.crearTransferencia?.transferido?.codTransf;
        if (!newCodTransf) throw new Error("No se pudo obtener el ID de la transferencia creada");

        // 3. Attach assets in this group
        for (const asset of group.assets) {
          await agregarActivo({
            variables: {
              codTransf: parseInt(String(newCodTransf)),
              nroActivo: parseInt(String(asset.nroActivo)),
              cantidad: 1
            }
          });
        }

        createdTransfers.push({
          codTransf: newCodTransf,
          origenOffice: group.office.desDpto || `Oficina #${group.office.codOfic}`,
          origenCustodio: group.custodio?.nombre || 'Sin custodio',
          count: group.assets.length
        });
      }

      const respNombre = `${selectedNuevoResp.codEmp.nombre} ${selectedNuevoResp.codEmp.apellido}`;
      const msg = createdTransfers.length === 1
        ? `✅ Transferencia #${createdTransfers[0].codTransf} registrada con éxito hacia ${oficinaDestSearch}.\nCustodio receptor: ${respNombre} (${createdTransfers[0].count} activo/s transferidos).`
        : `✅ Se generaron ${createdTransfers.length} transferencias automáticas por origen hacia ${oficinaDestSearch}:\n` +
          createdTransfers.map(t => `• Transferencia #${t.codTransf}: Origen [${t.origenOffice} · ${t.origenCustodio}] (${t.count} activo/s)`).join('\n') +
          `\nTodos asignados a: ${respNombre}`;

      alert(msg);
      setShowModal(false);
      setSelectedActivos([]);
      setOficinaDestSearch('');
      setNuevoRespSearch('');
      setSelectedNuevoResp(null);
      setActivoNewSearch('');
      setActivoExistSearch('');
      setForm({
        codOfiDest: '',
        fechaTransf: new Date().toISOString().split('T')[0]
      });
      refetch();
    } catch (e: any) {
      alert('Error al registrar las transferencias: ' + e.message);
    }
  };

  const handleAgregar = async () => {
    if (!transfCreada || !nroActivoTransf) {
      alert('Seleccione un activo');
      return;
    }
    try {
      await agregarActivo({
        variables: {
          codTransf: parseInt(String(transfCreada)),
          nroActivo: parseInt(nroActivoTransf),
          cantidad: 1
        }
      });
      alert('Activo agregado a la transferencia #' + transfCreada);
      setShowModal(false);
      setTransfCreada(null);
      setOficinaDestSearch('');
      setNuevoRespSearch('');
      setSelectedNuevoResp(null);
      setActivoNewSearch('');
      setActivoExistSearch('');
      setForm({
        codOfiDest: '',
        fechaTransf: new Date().toISOString().split('T')[0]
      });
      setNroActivoTransf('');
      refetch();
    } catch (e: any) {
      alert('Error: ' + e.message);
    }
  };

  const handleCambiarEstado = async (codTransf: number, nuevoEstado: string) => {
    try {
      await editarTransf({
        variables: {
          codTransf: parseInt(String(codTransf)),
          estado: nuevoEstado
        }
      });
      alert(`Transferencia #${codTransf} actualizada a: ` + (estadoLabel[nuevoEstado] || nuevoEstado));
      refetch();
    } catch (e: any) {
      alert('Error: ' + e.message);
    }
  };

  const handleAnular = async (codTransf: number) => {
    if (!window.confirm('¿Está seguro de que desea ANULAR esta transferencia?')) return;
    try {
      await anularTransf({
        variables: {
          codTransf: parseInt(String(codTransf))
        }
      });
      alert(`Transferencia #${codTransf} anulada.`);
      refetch();
    } catch (e: any) {
      alert('Error: ' + e.message);
    }
  };

  const handleCerrarModal = () => {
    setShowModal(false);
    setTransfCreada(null);
    setSelectedActivos([]);
    setOficinaDestSearch('');
    setNuevoRespSearch('');
    setSelectedNuevoResp(null);
    setActivoNewSearch('');
    setActivoExistSearch('');
    setForm({
      codOfiDest: '',
      fechaTransf: new Date().toISOString().split('T')[0]
    });
    setNroActivoTransf('');
  };

  if (error) return <div className="error">Error: {error.message}</div>;

  return (
    <PageLayout
      title="Transferencias de Activos"
toolbar={
  <div style={{
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    width: '100%',
    padding: '6px 4px'
  }}>
    <div style={{ display: 'flex', alignItems: 'center', width: '390px', maxWidth: '100%', height: '40px', background: '#ffffff', border: '1px solid #94a9bf', borderRadius: '4px', boxSizing: 'border-box' }}>
      <select aria-label='Campo de busqueda' value={campoBusqueda} onChange={e => { setCampoBusqueda(e.target.value); setBusquedaTransferencias(''); setPaginaTransferencias(1); setOpenDropdownId(null); }} style={{ width: '115px', flexShrink: 0, height: '100%', border: 'none', borderRight: '1px solid #cbd5e1', background: '#f1f5f9', color: '#17365d', fontSize: '13px', fontWeight: 600, padding: '0 8px', cursor: 'pointer' }}>
        <option value='nro'>Nro.</option>
        <option value='origen'>Origen</option>
        <option value='destino'>Destino</option>
        <option value='asig'>Asignación</option>
        <option value='activo'>Activo</option>
        <option value='fecha'>Fecha</option>
        <option value='estado'>Estado</option>
        <option value='todos'>Todos</option>
      </select>
      {campoBusqueda === 'estado' ? (
        <select value={busquedaTransferencias} onChange={e => { setBusquedaTransferencias(e.target.value); setPaginaTransferencias(1); setOpenDropdownId(null); }} style={{ flex: 1, minWidth: 0, height: '100%', border: 'none', background: '#ffffff', padding: '0 10px', fontSize: '13px' }}>
          <option value=''>Seleccionar estado...</option>
          <option value='P'>Pendiente</option>
          <option value='A'>Aprobado</option>
          <option value='C'>Completado</option>
          <option value='R'>Rechazado</option>
          <option value='B'>Anulado</option>
        </select>
      ) : (
        <input autoComplete='off' type={campoBusqueda === 'fecha' ? 'date' : 'text'} placeholder={campoBusqueda === 'nro' ? 'Nro. transferencia...' : campoBusqueda === 'asig' ? 'Nro. asignacion...' : campoBusqueda === 'activo' ? 'Codigo o descripcion...' : 'Buscar...'} value={busquedaTransferencias} onChange={e => { setBusquedaTransferencias(e.target.value); setPaginaTransferencias(1); setOpenDropdownId(null); }} style={{ flex: 1, minWidth: 0, width: '100%', height: '100%', padding: '0 10px', border: 'none', background: '#ffffff', fontSize: '13px', boxSizing: 'border-box' }} />
      )}
      <button type='button' title='Limpiar busqueda' aria-label='Limpiar busqueda' onClick={() => { setBusquedaTransferencias(''); setPaginaTransferencias(1); setOpenDropdownId(null); }} style={{ width: '32px', height: '100%', flexShrink: 0, border: 'none', background: '#ffffff', color: '#64748b', fontSize: '20px', cursor: 'pointer' }}>&#215;</button>
    </div>

    {puedeCrear && (
      <button
        onClick={handleNueva}
        style={{
          marginLeft: 'auto',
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
        + Nuevo
      </button>
    )}
  </div>
}
    >
      <div className="table-container" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th style={{ width: '80px' }}>Nro.</th>
              <th>Origen</th>
              <th>Destino</th>
              <th style={{ width: '180px' }}>Asig. Origen / Destino</th>
              <th>Activos Transferidos</th>
              <th style={{ width: '110px' }}>Fecha</th>
              <th style={{ width: '100px' }}>Estado</th>
              <th style={{ width: '240px', textAlign: 'center' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse border-b border-slate-700/30">
                  <td><div className="h-4 bg-slate-700 rounded w-8"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-44"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-44"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-24"></div></td>
                  <td><div className="h-6 bg-slate-700 rounded w-60"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-20"></div></td>
                  <td><div className="h-5 bg-slate-700 rounded-full w-16"></div></td>
                  <td><div className="h-6 bg-slate-700 rounded w-36 ml-auto"></div></td>
                </tr>
              ))
            ) : (
              <>
                {transferenciasFiltradas.length === 0 && (
                  <tr>
                    <td colSpan={8} className="empty" style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                      {busquedaTransferencias.trim()
  ? 'No se encontraron transferencias con esa búsqueda'
  : 'No hay transferencias registradas'}
                    </td>
                  </tr>
                )}
                {transferenciasVisibles.map((t: any) => (
                  <tr key={t.codTransf} className="border-b border-slate-700 hover:bg-slate-700/30 transition">
                <td><strong>#{t.codTransf}</strong></td>
                <td>{formatOfficeName(t.codOfiRem) || '-'}</td>
                <td>{formatOfficeName(t.codOfiDest) || '-'}</td>
                <td>
                  <span style={{ fontSize: '0.8rem', color: '#475569' }}>
                    {t.codAsigOr ? `Asig. #${t.codAsigOr}` : '-'} → {t.codAsigDe ? `Asig. #${t.codAsigDe}` : '-'}
                  </span>
                </td>
                <td>
                  {t.inDetTranfSet && t.inDetTranfSet.length > 0 ? (() => {
                    const agrupados = agruparActivosPorRango(
                      t.inDetTranfSet.map((det: any) => ({
                        codActivo: det.nroActivo?.codActivo,
                        descripcion: det.nroActivo?.descripcion,
                        cantidad: det.cantidad || 1,
                      }))
                    );
                    return (
                      <ul style={{ margin: 0, paddingLeft: '1rem', listStyleType: 'disc', fontSize: '0.78rem', color: '#475569' }}>
                        {agrupados.map((g) => (
                          <li key={g.key} style={{ marginBottom: '2px' }}>
                            <strong style={{ fontFamily: 'monospace', color: '#2563eb' }}>{g.codigoLabel}</strong> — {g.descripcion}
                            {g.cantidad > 1 && <span style={{ marginLeft: '6px', fontWeight: 700, color: '#0f766e' }}>({g.cantidad} unid.)</span>}
                          </li>
                        ))}
                      </ul>
                    );
                  })() : (
                    <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontStyle: 'italic' }}>
                      Sin activos asignados
                    </span>
                  )}
                </td>
                <td>{t.fechaTransf || '-'}</td>
                <td>
                  <span className={`badge ${estadoClass[t.estado] || 'badge-secondary'}`}>
                    {estadoLabel[t.estado] || t.estado}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: '4px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    {puedeAutorizar && t.estado === 'P' && (
                      <>
                        <button
                          className="btn btn-success btn-sm"
                          style={{ padding: '3px 8px', fontSize: '0.75rem', backgroundColor: '#16a34a', color: '#fff', border: 'none' }}
                          onClick={() => handleCambiarEstado(t.codTransf, 'C')}
                        >
                          Aprobar
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          style={{ padding: '3px 8px', fontSize: '0.75rem', backgroundColor: '#dc2626', color: '#fff', border: 'none' }}
                          onClick={() => handleCambiarEstado(t.codTransf, 'R')}
                        >
                          Rechazar
                        </button>
                      </>
                    )}
                    {puedeAutorizar && t.estado === 'A' && (
                      <>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ padding: '3px 8px', fontSize: '0.75rem', backgroundColor: '#2563eb', color: '#fff', border: 'none' }}
                          onClick={() => handleCambiarEstado(t.codTransf, 'C')}
                        >
                          Completar
                        </button>
                        <button
                          className="btn btn-outline-danger btn-sm"
                          style={{ padding: '3px 8px', fontSize: '0.75rem', backgroundColor: 'transparent', border: '1px solid #dc2626', color: '#dc2626' }}
                          onClick={() => handleAnular(t.codTransf)}
                        >
                          Anular
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
              </>
            )}
          </tbody>
        </table>
      </div>
      {!loading && (
        <PaginationBar
          paginaActual={paginaActual}
          totalPaginas={totalPaginas}
          totalRegistros={totalTransferencias}
          mostrando={transferenciasVisibles.length}
          etiqueta="transferencias"
          onPageChange={setPaginaTransferencias}
        />
      )}

      {showModal && (
        <div className="modal-overlay" onClick={handleCerrarModal}>
         <div
  className="modal modal-lg"
  onClick={e => e.stopPropagation()}
  style={transfCreada ? {
    width: '95%',
    maxWidth: '1000px',
    minHeight: 'min(450px, 85vh)',
    maxHeight: '90vh',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column'
  } : undefined}
>
            <h2 className="modal-title">
              {transfCreada ? `Transferencia #${transfCreada} — Agregar Activo` : 'Nueva Transferencia'}
            </h2>

            {!transfCreada ? (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* SECCIÓN 1: ACTIVOS A TRANSFERIR (ORIGEN) */}
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '14px' }}>
                    <div style={{ marginBottom: '10px' }}>
                      <label style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.9rem', display: 'block', marginBottom: '4px' }}>
                        1. Seleccionar Activo a Transferir *
                      </label>
                      <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                        Busque y seleccione el activo. El sistema detectará automáticamente su origen y responsable actual.
                      </p>
                    </div>

                    {selectedActivos.length === 0 && (
                    <div className="autocomplete-container">
                      <input
                        type="text"
                        value={activoNewSearch}
                        onChange={e => {
                          setActivoNewSearch(e.target.value);
                          setShowActivoNewDropdown(true);
                        }}
                        onFocus={() => setShowActivoNewDropdown(true)}
                        onBlur={() => setTimeout(() => setShowActivoNewDropdown(false), 200)}
                        placeholder="Buscar por código de activo o descripción..."
                      />
                      {showActivoNewDropdown && (
                        <ul className="autocomplete-dropdown">
                          {filteredActivosNew.slice(0, 20).map((a: any) => {
                            const office = getActivoOffice(a);
                            const officeCode = office ? (getOfficeUnifiedCode(office) || String(office.codOfic)) : 'Sin origen';
                            const custodio = getActivoCustodio(a, cats?.todosResponsables);
                            const custodioLabel = custodio
                              ? `${custodio.codResp || '-'}${custodio.cargo ? ` - ${custodio.cargo}` : ''}`
                              : null;
                            return (
                              <li
                                key={a.nroActivo}
                                className="autocomplete-item"
                                onMouseDown={(e) => { e.preventDefault(); handleSelectAssetForForm(a); }}
                                style={{ padding: '8px 12px' }}
                              >
                                <strong style={{ color: '#2563eb' }}>{a.codActivo}</strong> — {a.descripcion}
                                <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                                  <span>📍 {officeCode}</span>
                                  {custodioLabel && <span style={{ marginLeft: '10px' }}>👤 {custodioLabel}</span>}
                                </div>
                              </li>
                            );
                          })}
                          {filteredActivosNew.length === 0 && (
                            <li className="autocomplete-no-results">No se encontraron activos disponibles</li>
                          )}
                        </ul>
                      )}
                    </div>
                    )}

                    {selectedActivos.length > 0 && (
                      <div style={{ marginTop: '0.5rem' }}>
                        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {selectedActivos.map((a: any) => {
                            const office = getActivoOffice(a);
                            const officeCode = office ? (getOfficeUnifiedCode(office) || String(office.codOfic)) : 'Sin origen';
                            const custodio = getActivoCustodio(a, cats?.todosResponsables);
                            const custodioLabel = custodio
                              ? `${custodio.codResp || '-'}${custodio.cargo ? ` - ${custodio.cargo}` : ''}`
                              : null;
                            return (
                              <li
                                key={a.nroActivo}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  padding: '8px 12px',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '6px',
                                  background: '#ffffff',
                                  fontSize: '0.8rem'
                                }}
                              >
                                <div>
                                  <div style={{ color: '#1e293b' }}>
                                    <strong style={{ fontFamily: 'monospace', color: '#2563eb', marginRight: '6px' }}>{a.codActivo}</strong>
                                    — {a.descripcion}
                                  </div>
                                  <div style={{ fontSize: '0.72rem', color: '#475569', marginTop: '3px', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                                    <span>📍 <strong>Origen:</strong> {officeCode}</span>
                                    <span>👤 <strong>A cargo:</strong> {custodioLabel || <span style={{ color: '#94a3b8' }}>Sin custodio asignado</span>}</span>
                                  </div>
                                  {loteDisponible.length > 1 && (() => {
                                    const qLote = loteSearch.trim().toLowerCase();
                                    const loteFiltrado = qLote
                                      ? loteDisponible.filter((x: any) => String(x.codActivo || '').toLowerCase().includes(qLote))
                                      : loteDisponible;
                                    const visibles = loteFiltrado.slice(0, 5);
                                    const toggleItem = (id: string) => {
                                      setSelectedLoteIds(prev =>
                                        prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
                                      );
                                    };
                                    const seleccionadosObj = loteDisponible.filter((x: any) =>
                                      selectedLoteIds.includes(String(x.nroActivo))
                                    );
                                    return (
                                    <div style={{
                                      marginTop: '8px',
                                      paddingTop: '8px',
                                      borderTop: '1px dashed #cbd5e1',
                                      fontSize: '0.75rem'
                                    }}>
                                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                                        <span style={{ color: '#0f766e', fontWeight: 700 }}>
                                          Disponibles en este origen: {loteDisponible.length} • Seleccionados: {seleccionadosObj.length}
                                        </span>
                                        <div style={{ display: 'flex', gap: '6px' }}>
                                          <button
                                            type="button"
                                            onClick={() => setSelectedLoteIds(loteDisponible.map((x: any) => String(x.nroActivo)))}
                                            style={{ fontSize: '0.7rem', padding: '2px 7px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e3a5f', cursor: 'pointer', fontWeight: 600 }}
                                          >
                                            Todos
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setSelectedLoteIds([])}
                                            style={{ fontSize: '0.7rem', padding: '2px 7px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', cursor: 'pointer', fontWeight: 600 }}
                                          >
                                            Limpiar
                                          </button>
                                        </div>
                                      </div>

                                      <input
                                        type="text"
                                        value={loteSearch}
                                        onChange={e => setLoteSearch(e.target.value)}
                                        placeholder="Buscar código específico (ej. 0003, 0045)..."
                                        style={{
                                          width: '100%',
                                          padding: '5px 8px',
                                          fontSize: '0.75rem',
                                          borderRadius: '4px',
                                          border: '1px solid #94a3b8',
                                          marginBottom: '6px',
                                          boxSizing: 'border-box'
                                        }}
                                      />

                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', border: '1px solid #e2e8f0', borderRadius: '5px', padding: '6px', background: '#f8fafc' }}>
                                        {visibles.map((item: any) => {
                                          const idStr = String(item.nroActivo);
                                          const checked = selectedLoteIds.includes(idStr);
                                          return (
                                            <label
                                              key={idStr}
                                              style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '8px',
                                                margin: 0,
                                                padding: '3px 6px',
                                                borderRadius: '4px',
                                                cursor: 'pointer',
                                                background: checked ? '#eff6ff' : 'transparent',
                                                fontWeight: checked ? 700 : 500,
                                                color: '#0f172a'
                                              }}
                                            >
                                              <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleItem(idStr)}
                                                style={{ cursor: 'pointer', margin: 0 }}
                                              />
                                              <span style={{ fontFamily: 'monospace', color: '#1d4ed8' }}>{item.codActivo}</span>
                                              {item.nroSerie && <span style={{ color: '#64748b', fontSize: '0.7rem' }}>S/N: {item.nroSerie}</span>}
                                            </label>
                                          );
                                        })}
                                        {visibles.length === 0 && (
                                          <div style={{ color: '#64748b', fontStyle: 'italic', padding: '4px' }}>
                                            No hay códigos que coincidan con "{loteSearch}"
                                          </div>
                                        )}
                                      </div>

                                      {loteFiltrado.length > 5 && (
                                        <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '4px' }}>
                                          Mostrando 5 de {loteFiltrado.length} — escribe arriba para buscar otros códigos.
                                        </div>
                                      )}

                                      {seleccionadosObj.length > 0 && (
                                        <div style={{ marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center', maxHeight: '64px', overflowY: 'auto' }}>
                                          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#334155' }}>A transferir:</span>
                                          {seleccionadosObj.map((sel: any) => (
                                            <span
                                              key={sel.nroActivo}
                                              style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                background: '#dbeafe',
                                                color: '#1e40af',
                                                padding: '1px 6px',
                                                borderRadius: '4px',
                                                fontFamily: 'monospace',
                                                fontSize: '0.7rem',
                                                fontWeight: 700
                                              }}
                                            >
                                              {sel.codActivo}
                                              <button
                                                type="button"
                                                onClick={() => toggleItem(String(sel.nroActivo))}
                                                style={{ background: 'none', border: 'none', color: '#1e40af', cursor: 'pointer', padding: 0, fontWeight: 900, lineHeight: 1 }}
                                                title="Quitar"
                                              >
                                                ×
                                              </button>
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                    );
                                  })()}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAssetFromForm(a.nroActivo)}
                                  style={{
                                    background: '#fee2e2',
                                    border: '1px solid #fca5a5',
                                    color: '#dc2626',
                                    borderRadius: '4px',
                                    padding: '4px 8px',
                                    cursor: 'pointer',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    marginLeft: '12px',
                                    whiteSpace: 'nowrap'
                                  }}
                                >
                                  ✕ Quitar
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* SECCIÓN 2: DESTINO DE LA TRANSFERENCIA */}
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '14px' }}>
                    <div style={{ marginBottom: '10px' }}>
                      <label style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.9rem', display: 'block', marginBottom: '4px' }}>
                        2. Destino de la Transferencia
                      </label>
                      <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                        Indique la oficina receptora, la persona que asumirá la custodia y la fecha del traslado.
                      </p>
                    </div>

                    <div className="form-grid">
                      <div className="form-group">
                        <label>Oficina / Ubicación Destino (Nivel 3) *</label>
                        <div className="autocomplete-container">
                          <input
                            type="text"
                            value={oficinaDestSearch}
                            onChange={e => handleOficinaDestSearchChange(e.target.value)}
                            onFocus={() => {
                              if (oficinaDestSearch.trim().length > 0) {
                                setShowOficinaDestDropdown(true);
                              }
                            }}
                            onBlur={() => setTimeout(() => setShowOficinaDestDropdown(false), 200)}
                            placeholder="Buscar oficina nivel 3 por código (ej: 5-05-02) o nombre..."
                          />
                          {showOficinaDestDropdown && oficinaDestSearch.trim().length > 0 && (
                            <ul className="autocomplete-dropdown">
                              {filteredOficinasDest.slice(0, 30).map((o: any) => (
                                <li
                                  key={o.codOfic}
                                  className="autocomplete-item"
                                  onMouseDown={(e) => { e.preventDefault(); handleSelectOficinaDest(o); }}
                                >
                                  {formatOfficeShortNivel3(o)}
                                </li>
                              ))}
                              {filteredOficinasDest.length === 0 && (
                                <li className="autocomplete-no-results">No se encontraron oficinas de nivel 3</li>
                              )}
                            </ul>
                          )}
                        </div>
                      </div>

                      <div className="form-group">
                        <label>Nuevo Responsable Receptor *</label>
                        <div className="autocomplete-container">
                          <input
                            type="text"
                            value={nuevoRespSearch}
                            onChange={e => handleNuevoRespSearchChange(e.target.value)}
                            onFocus={() => setShowNuevoRespDropdown(true)}
                            onBlur={() => setTimeout(() => setShowNuevoRespDropdown(false), 200)}
                            placeholder="Buscar custodio por nombre o cargo..."
                          />
                          {showNuevoRespDropdown && (
                            <ul className="autocomplete-dropdown">
                              {filteredResponsables.slice(0, 20).map((r: any) => (
                                <li
                                  key={r.codResp}
                                  className="autocomplete-item"
                                  onMouseDown={(e) => { e.preventDefault(); handleSelectNuevoResp(r); }}
                                >
                                  <strong>{r.codEmp.nombre} {r.codEmp.apellido}</strong>
                                  {r.codEmp.cargo && <span style={{ color: '#64748b', fontSize: '0.75rem', marginLeft: '6px' }}>({r.codEmp.cargo})</span>}
                                </li>
                              ))}
                              {filteredResponsables.length === 0 && (
                                <li className="autocomplete-no-results">No se encontraron responsables</li>
                              )}
                            </ul>
                          )}
                        </div>
                      </div>

                      <div className="form-group">
                        <label>Fecha de Traslado *</label>
                        <input
                          type="date"
                          value={form.fechaTransf}
                          onChange={e => setForm({ ...form, fechaTransf: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="modal-actions" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
                  <button className="btn btn-secondary" onClick={handleCerrarModal}>Cancelar</button>
                  <button className="btn btn-primary" onClick={handleCrear}>Confirmar y Crear Transferencia</button>
                </div>
              </>
            ) : (
              <>
                <div className="form-group">
                  <label>Activo *</label>
                  <div className="autocomplete-container">
                    <input
                      type="text"
                      value={activoExistSearch}
                      onChange={e => handleActivoExistSearchChange(e.target.value)}
                      onFocus={() => setShowActivoExistDropdown(true)}
                      onBlur={() => setTimeout(() => setShowActivoExistDropdown(false), 200)}
                      placeholder="Buscar activo por código o descripción..."
                    />
                    {showActivoExistDropdown && (
  <ul className="autocomplete-dropdown" style={{
    position: 'relative',
    maxHeight: '280px',
    overflowY: 'auto',
    width: '100%'
  }}>
                        {filteredActivosExist.slice(0, 20).map((a: any) => {
                          const office = getActivoOffice(a);
                          const officeLabel = office ? formatOfficeName(office) : 'Sin oficina';
                          return (
                            <li
                              key={a.nroActivo}
                              className="autocomplete-item"
                              onMouseDown={(e) => { e.preventDefault(); handleSelectAssetForExist(a); }}
                            >
                              <strong style={{ color: '#2563eb' }}>{a.codActivo}</strong> — {a.descripcion} ({officeLabel})
                            </li>
                          );
                        })}
                        {filteredActivosExist.length === 0 && (
                          <li className="autocomplete-no-results">No se encontraron activos</li>
                        )}
                      </ul>
                    )}
                  </div>
                </div>
               <div className="modal-actions" style={{
  display: 'flex',
  gap: '8px',
  justifyContent: 'flex-end',
  marginTop: 'auto',
  padding: '12px',
  flexShrink: 0
}}>
                  <button className="btn btn-secondary" onClick={handleCerrarModal}>Cerrar</button>
                  <button className="btn btn-primary" onClick={handleAgregar}>Agregar Activo</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </PageLayout>
  );
}