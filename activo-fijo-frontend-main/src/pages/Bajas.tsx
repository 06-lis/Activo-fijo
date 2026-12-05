import PageLayout from '../components/ui/PageLayout';
import PaginationBar from '../components/ui/PaginationBar';
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation } from '@apollo/client';
import { useAuth } from '../context/AuthContext';
import { GET_BAJAS_DATA } from '../graphql/queries';
import {
  CREAR_BAJA_ACT,
  RESOLVER_BAJA_ACT,
  CREAR_MOTIVO_BAJA,
  EDITAR_MOTIVO_BAJA,
  ELIMINAR_MOTIVO_BAJA
} from '../graphql/mutations';

const API_BASE = 'http://localhost:8000';

export default function Bajas() {
  const { user } = useAuth();
  const puedeCrearBaja = user?.esAdmin || user?.permisos.includes('solicitar_baja');
  const puedeCrearMotivo = user?.esAdmin || user?.permisos.includes('crear_motivo_baja');
  const puedeEditarMotivo = user?.esAdmin || user?.permisos.includes('editar_motivo_baja');
  const puedeEliminarMotivo = user?.esAdmin || user?.permisos.includes('eliminar_motivo_baja');

  const [activeTab, setActiveTab] = useState<'bajas' | 'motivos'>('bajas');

  const [showModal, setShowModal] = useState(false);
  const [busquedaBajas, setBusquedaBajas] = useState('');
  const [soloPendientes, setSoloPendientes] = useState(false);
  const [paginaBajas, setPaginaBajas] = useState(1);
  const ITEMS_BAJAS_POR_PAGINA = 7;

  const [form, setForm] = useState({
    nroActivo: '',
    motivo: '',
    codEmpAut: '',
    documento: '',
    fechaBajaTe: new Date().toISOString().split('T')[0],
    fechaBajaEf: '',
    observacion: '',
    codEmpResp: '',
    valorFinal: '',
    unidadTecnica: '',
    nroInforme: '',
    fechaInforme: '',
    destinoFinal: '',
    tipoReposicion: 'NO_APLICA'
  });
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [subiendoBaja, setSubiendoBaja] = useState(false);

  // Modal de Resolución (Aprobar / Rechazar solicitud pendiente)
  const [bajaAResolver, setBajaAResolver] = useState<{ baja: any; accion: 'A' | 'R' } | null>(null);
  const [resolucionForm, setResolucionForm] = useState({
    documento: '',
    fechaBajaEf: new Date().toISOString().split('T')[0],
    observacionResolucion: ''
  });

  // Modal de Acta de Baja imprimible
  const [actaBaja, setActaBaja] = useState<any | null>(null);

  const [showMotivoModal, setShowMotivoModal] = useState(false);
  const [motivoForm, setMotivoForm] = useState({ motivo: '', descripcion: '' });
  const [editingMotivo, setEditingMotivo] = useState<number | null>(null);

  // Autocomplete search states
  const [activoSearch, setActivoSearch] = useState('');
  const [showActivosDropdown, setShowActivosDropdown] = useState(false);
  const [selectedActivos, setSelectedActivos] = useState<any[]>([]);
  const [selectedLoteIds, setSelectedLoteIds] = useState<string[]>([]);
  const [loteSearch, setLoteSearch] = useState('');
  const [progresoBaja, setProgresoBaja] = useState<{ actual: number; total: number } | null>(null);

  const [empAutSearch, setEmpAutSearch] = useState('');
  const [showEmpAutDropdown, setShowEmpAutDropdown] = useState(false);

  const [empRespSearch, setEmpRespSearch] = useState('');
  const [showEmpRespDropdown, setShowEmpRespDropdown] = useState(false);

  const { data, loading, error, refetch } = useQuery(GET_BAJAS_DATA);
  
  const [crearBaja] = useMutation(CREAR_BAJA_ACT);
  const [resolverBaja] = useMutation(RESOLVER_BAJA_ACT);
  const [crearMotivo] = useMutation(CREAR_MOTIVO_BAJA);
  const [editarMotivo] = useMutation(EDITAR_MOTIVO_BAJA);
  const [eliminarMotivo] = useMutation(ELIMINAR_MOTIVO_BAJA);

  const activosBaja = data?.todasBajasDetalladas || [];
  const motivos = data?.todosMotivos || [];

  const activosConBajaPendiente = useMemo(() => {
    return new Set(
      activosBaja
        .filter((b: any) => b.estado === 'P' && b.nroActivo?.nroActivo)
        .map((b: any) => String(b.nroActivo.nroActivo))
    );
  }, [activosBaja]);

  const activosDisponibles = useMemo(() => {
    return (data?.todosActivos || []).filter(
      (a: any) => a.aB !== 'B' && !activosConBajaPendiente.has(String(a.nroActivo))
    );
  }, [data, activosConBajaPendiente]);

  const getMotivoLabel = (motivoCod: string | number) => {
    const found = data?.todosMotivos?.find((m: any) => String(m.motivo) === String(motivoCod));
    return found ? `${found.descripcion}` : `Motivo #${motivoCod}`;
  };

  const esMotivoRoboOSiniestro = useMemo(() => {
    const desc = getMotivoLabel(form.motivo).toLowerCase();
    return /robo|hurto|p[eé]rdida|siniestro|extrav[ií]o/.test(desc);
  }, [form.motivo, data?.todosMotivos]);

  const bajasFiltradas = useMemo(() => {
    const q = busquedaBajas.trim().toLowerCase();
    return activosBaja.filter((b: any) => {
      if (soloPendientes && b.estado !== 'P') return false;
      if (!q) return true;
      const campos = [
        `#${b.nro}`,
        b.nroActivo?.codActivo,
        b.nroActivo?.descripcion,
        b.unidadTecnica,
        b.nroInforme,
        b.documento,
        getMotivoLabel(b.motivo)
      ];
      return campos.some(c => String(c || '').toLowerCase().includes(q));
    });
  }, [activosBaja, busquedaBajas, soloPendientes, data?.todosMotivos]);

  const totalPaginasBajas = Math.max(1, Math.ceil(bajasFiltradas.length / ITEMS_BAJAS_POR_PAGINA));
  const paginaBajasSegura = Math.min(paginaBajas, totalPaginasBajas);
  const bajasPaginadas = bajasFiltradas.slice(
    (paginaBajasSegura - 1) * ITEMS_BAJAS_POR_PAGINA,
    paginaBajasSegura * ITEMS_BAJAS_POR_PAGINA
  );

  const getActivoUbicacionYCustodio = (activo: any) => {
    const activeAsig = activo?.inDetAsigSet?.find((det: any) => det.codAsig?.estado === 'A')?.codAsig;
    const ofic = activeAsig?.codOfic || null;
    const codOfic = ofic?.codOfic ?? null;
    const oficinaLabel = ofic ? `${ofic.codDpto ? `${ofic.codDpto} - ` : ''}${ofic.desDpto || ''}`.trim() : 'Sin asignar';
    const codResp = activeAsig?.codResp ?? null;
    let custodioNombre: string | null = null;
    if (activeAsig?.empleadoResponsable?.nombre) {
      const emp = activeAsig.empleadoResponsable;
      custodioNombre = `${emp.nombre} ${emp.apellido || ''}`.trim();
    } else if (codResp && data?.todosResponsables) {
      const resp = data.todosResponsables.find((r: any) => Number(r.codResp) === Number(codResp));
      if (resp?.codEmp?.nombre) {
        custodioNombre = `${resp.codEmp.nombre} ${resp.codEmp.apellido || ''}`.trim();
      }
    }
    return { codOfic, oficinaLabel, codResp, custodioNombre };
  };

  const loteDisponible = useMemo<any[]>(() => {
    if (selectedActivos.length !== 1) return [];
    const base = selectedActivos[0];
    const baseDesc = (base.descripcion || '').trim().toLowerCase();
    const baseInfo = getActivoUbicacionYCustodio(base);
    return activosDisponibles
      .filter((x: any) => {
        if ((x.descripcion || '').trim().toLowerCase() !== baseDesc) return false;
        const xInfo = getActivoUbicacionYCustodio(x);
        return xInfo.codOfic === baseInfo.codOfic && xInfo.codResp === baseInfo.codResp;
      })
      .sort((a: any, b: any) => String(a.codActivo || '').localeCompare(String(b.codActivo || '')));
  }, [selectedActivos, activosDisponibles, data?.todosResponsables]);

  const handleSelectActivo = (a: any) => {
    const texto = `${a.codGrupo?.desGrupo || ''} ${a.descripcion || ''}`.toLowerCase();
    let sugerida = form.unidadTecnica;
    if (!sugerida) {
      if (/veh[ií]c|autom[oó]v|camion|moto|bus|transporte/.test(texto)) {
        sugerida = 'TALLER CENTRAL';
      } else if (/laborat|microscop|reactivo|centr[ií]fug/.test(texto)) {
        sugerida = 'UTALAB';
      } else if (/libro|bibliot|revista|manual/.test(texto)) {
        sugerida = 'DIBLAT';
      } else if (/edif|inmueble|red|el[eé]ctr|cableado|infraestruct/.test(texto)) {
        sugerida = 'DIEU';
      } else {
        sugerida = 'DSU';
      }
    }
    setSelectedActivos(prev => {
      if (prev.some(item => String(item.nroActivo) === String(a.nroActivo))) return prev;
      return [...prev, a];
    });
    setSelectedLoteIds(prev => (prev.includes(String(a.nroActivo)) ? prev : [String(a.nroActivo)]));
    setLoteSearch('');
    setForm(prev => ({ ...prev, nroActivo: a.nroActivo.toString(), unidadTecnica: sugerida }));
    setActivoSearch('');
    setShowActivosDropdown(false);
  };

  const handleRemoveActivoSeleccionado = (nroActivo: string) => {
    const next = selectedActivos.filter(a => String(a.nroActivo) !== String(nroActivo));
    setSelectedActivos(next);
    setSelectedLoteIds([]);
    setLoteSearch('');
    setForm(prev => ({ ...prev, nroActivo: next[0] ? String(next[0].nroActivo) : '' }));
  };

  const handleSelectEmpAut = (e: any) => {
    setForm(prev => ({ ...prev, codEmpAut: e.idEmpleado.toString() }));
    setEmpAutSearch(`${e.nombre} ${e.apellido} (${e.cargo || 'Sin cargo'})`);
    setShowEmpAutDropdown(false);
  };

  const handleSelectEmpResp = (e: any) => {
    setForm(prev => ({ ...prev, codEmpResp: e.idEmpleado.toString() }));
    setEmpRespSearch(`${e.nombre} ${e.apellido} (${e.cargo || 'Sin cargo'})`);
    setShowEmpRespDropdown(false);
  };

  const getEmpleadoName = (empId: number) => {
    const eObj = data?.todosEmpleados?.find((e: any) => String(e.idEmpleado) === String(empId));
    return eObj ? `${eObj.nombre} ${eObj.apellido} (${eObj.cargo || 'Sin cargo'})` : `ID: ${empId}`;
  };

  const handleSubmit = async () => {
    const activosADarDeBaja =
      selectedActivos.length === 1 && loteDisponible.length > 1
        ? loteDisponible.filter((x: any) => selectedLoteIds.includes(String(x.nroActivo)))
        : selectedActivos;

    if (activosADarDeBaja.length === 0) { alert('Seleccione al menos un activo a dar de baja.'); return; }
    if (!form.motivo) { alert('Seleccione el motivo de baja (D.S. 0181 Art. 235).'); return; }
    if (!form.codEmpAut) { alert('Seleccione el funcionario que autoriza la solicitud.'); return; }
    if (!form.unidadTecnica) { alert('Seleccione la Unidad Técnica o Comisión Evaluadora.'); return; }
    if (!form.nroInforme.trim()) { alert('Ingrese el N° de Informe Técnico o Comisión Sumariante.'); return; }
    if (!form.fechaInforme) { alert('Ingrese la fecha del Informe Técnico.'); return; }
    if (!form.destinoFinal) { alert('Seleccione el Destino Final del bien.'); return; }
    if (!pdfFile) { alert('Debe adjuntar el documento PDF del Informe Técnico / Sumariante.'); return; }
    if (!form.fechaBajaTe) { alert('Ingrese la fecha de solicitud / baja técnica.'); return; }

    setSubiendoBaja(true);
    setProgresoBaja({ actual: 0, total: activosADarDeBaja.length });
    try {
      const formData = new FormData();
      formData.append('file', pdfFile);
      const uploadRes = await fetch(`${API_BASE}/upload_baja/`, {
        method: 'POST',
        body: formData
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok || !uploadData.success) {
        throw new Error(uploadData.error || 'No se pudo subir el PDF del informe técnico.');
      }

      for (let i = 0; i < activosADarDeBaja.length; i++) {
        const asset = activosADarDeBaja[i];
        setProgresoBaja({ actual: i + 1, total: activosADarDeBaja.length });
        const variables: any = {
          nroActivo: parseInt(String(asset.nroActivo)),
          tipoPerAut: 1,
          codEmpAut: parseInt(form.codEmpAut),
          fechaBajaTe: form.fechaBajaTe,
          motivo: form.motivo,
          documento: form.documento || null,
          fechaBajaEf: form.fechaBajaEf || null,
          observacion: form.observacion || null,
          tipoPerResp: form.codEmpResp ? 1 : null,
          codEmpResp: form.codEmpResp ? parseInt(form.codEmpResp) : null,
          valorFinal: form.valorFinal ? parseFloat(form.valorFinal) : null,
          unidadTecnica: form.unidadTecnica,
          nroInforme: form.nroInforme.trim(),
          fechaInforme: form.fechaInforme,
          destinoFinal: form.destinoFinal,
          archivoInforme: uploadData.filePath,
          tipoReposicion: esMotivoRoboOSiniestro ? form.tipoReposicion : 'NO_APLICA'
        };
        await crearBaja({ variables });
      }

      alert(
        activosADarDeBaja.length === 1
          ? 'Solicitud de baja registrada en estado PENDIENTE. Debe ser aprobada con Resolución para ejecutarse.'
          : `Se registraron ${activosADarDeBaja.length} solicitudes de baja en estado PENDIENTE bajo el informe ${form.nroInforme.trim()}.`
      );
      setShowModal(false);
      setPdfFile(null);
      setSelectedActivos([]);
      setSelectedLoteIds([]);
      setLoteSearch('');
      setForm({
        nroActivo: '',
        motivo: '',
        codEmpAut: '',
        documento: '',
        fechaBajaTe: new Date().toISOString().split('T')[0],
        fechaBajaEf: '',
        observacion: '',
        codEmpResp: '',
        valorFinal: '',
        unidadTecnica: '',
        nroInforme: '',
        fechaInforme: '',
        destinoFinal: '',
        tipoReposicion: 'NO_APLICA'
      });
      setActivoSearch('');
      setEmpAutSearch('');
      setEmpRespSearch('');
      refetch();
    } catch (e: any) {
      alert('Error: ' + e.message);
    } finally {
      setSubiendoBaja(false);
      setProgresoBaja(null);
    }
  };

  const handleConfirmarResolucion = async () => {
    if (!bajaAResolver) return;
    const { baja, accion } = bajaAResolver;
    if (accion === 'A' && !resolucionForm.documento.trim()) {
      alert('Debe ingresar el N° de Resolución Administrativa / Rectoral para aprobar la baja.');
      return;
    }
    if (accion === 'R' && !resolucionForm.observacionResolucion.trim()) {
      alert('Indique el motivo del rechazo de la solicitud.');
      return;
    }
    try {
      await resolverBaja({
        variables: {
          nro: Number(baja.nro),
          estado: accion,
          documento: accion === 'A' ? resolucionForm.documento.trim() : null,
          fechaBajaEf: accion === 'A' ? resolucionForm.fechaBajaEf : null,
          observacionResolucion: resolucionForm.observacionResolucion.trim() || null
        }
      });
      alert(
        accion === 'A'
          ? `Baja #${baja.nro} aprobada. El activo fue excluido física y contablemente.`
          : `Solicitud de baja #${baja.nro} rechazada. El activo continúa vigente.`
      );
      setBajaAResolver(null);
      setResolucionForm({
        documento: '',
        fechaBajaEf: new Date().toISOString().split('T')[0],
        observacionResolucion: ''
      });
      refetch();
    } catch (e: any) {
      alert('Error: ' + e.message);
    }
  };

  const handleMotivoSubmit = async () => {
    if (!motivoForm.motivo || !motivoForm.descripcion) {
      alert('Por favor complete todos los campos.');
      return;
    }
    try {
      if (editingMotivo !== null) {
        await editarMotivo({
          variables: {
            motivo: parseInt(motivoForm.motivo),
            descripcion: motivoForm.descripcion
          }
        });
        alert('✅ Motivo editado correctamente');
      } else {
        await crearMotivo({
          variables: {
            motivo: parseInt(motivoForm.motivo),
            descripcion: motivoForm.descripcion
          }
        });
        alert('✅ Motivo registrado correctamente');
      }
      setShowMotivoModal(false);
      setMotivoForm({ motivo: '', descripcion: '' });
      setEditingMotivo(null);
      refetch();
    } catch (e: any) {
      alert('Error: ' + e.message);
    }
  };

  const handleEliminarMotivo = async (motivoCode: number) => {
    if (!window.confirm(`¿Está seguro de eliminar el motivo #${motivoCode}?`)) {
      return;
    }
    try {
      await eliminarMotivo({
        variables: {
          motivo: motivoCode
        }
      });
      alert('✅ Motivo eliminado correctamente');
      refetch();
    } catch (e: any) {
      alert('Error: ' + e.message);
    }
  };

  const filteredActivos = useMemo(() => {
    const query = activoSearch.toLowerCase().trim();
    const baseInfo = selectedActivos.length > 0 ? getActivoUbicacionYCustodio(selectedActivos[0]) : null;
    const selectedIds = new Set(selectedActivos.map(s => String(s.nroActivo)));

    const pool = activosDisponibles.filter((a: any) => {
      if (selectedIds.has(String(a.nroActivo))) return false;
      if (baseInfo) {
        const info = getActivoUbicacionYCustodio(a);
        if (info.codOfic !== baseInfo.codOfic || info.codResp !== baseInfo.codResp) return false;
      }
      return true;
    });

    if (!query) return pool.slice(0, 15);
    return pool.filter((a: any) =>
      a.codActivo.toLowerCase().includes(query) ||
      a.descripcion.toLowerCase().includes(query)
    ).slice(0, 15);
  }, [activosDisponibles, activoSearch, selectedActivos, data?.todosResponsables]);

  const filteredEmpAut = useMemo(() => {
    const query = empAutSearch.toLowerCase().trim();
    const list = data?.todosEmpleados || [];
    if (!query) return list.slice(0, 10);
    return list.filter((e: any) =>
      `${e.nombre} ${e.apellido}`.toLowerCase().includes(query) ||
      (e.cargo && e.cargo.toLowerCase().includes(query))
    ).slice(0, 10);
  }, [data?.todosEmpleados, empAutSearch]);

  const filteredEmpResp = useMemo(() => {
    const query = empRespSearch.toLowerCase().trim();
    const list = data?.todosEmpleados || [];
    if (!query) return list.slice(0, 10);
    return list.filter((e: any) =>
      `${e.nombre} ${e.apellido}`.toLowerCase().includes(query) ||
      (e.cargo && e.cargo.toLowerCase().includes(query))
    ).slice(0, 10);
  }, [data?.todosEmpleados, empRespSearch]);

  const pageActions = useMemo(() => {
    const list = [];
    if (activeTab === 'bajas') {
      if (puedeCrearBaja) {
        list.push({ label: 'Nueva Baja Formal', icon: '+', variant: 'primary' as const, onClick: () => setShowModal(true) });
      }
    } else {
      if (puedeCrearMotivo) {
        list.push({
          label: 'Nuevo Motivo',
          icon: '+',
          variant: 'primary' as const,
          onClick: () => {
            setEditingMotivo(null);
            setMotivoForm({ motivo: '', descripcion: '' });
            setShowMotivoModal(true);
          }
        });
      }
    }
    return list;
  }, [activeTab, puedeCrearBaja, puedeCrearMotivo, refetch]);

  if (error) return <div className="error">Error: {error.message}</div>;

  return (
    <PageLayout
      title="Baja de Activos"
      actions={pageActions}
      toolbar={activeTab === 'bajas' ? (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12, width: '100%', padding: '6px 4px' }}>
          <input
            autoComplete="off"
            type="text"
            value={busquedaBajas}
            onChange={e => { setBusquedaBajas(e.target.value); setPaginaBajas(1); }}
            placeholder="Buscar por código de activo, N° informe, resolución o unidad..."
            style={{
              width: '430px',
              maxWidth: '100%',
              flex: '0 1 430px',
              height: '40px',
              padding: '0 12px',
              fontSize: '14px',
              border: '1px solid #94a9bf',
              borderRadius: '4px',
              boxSizing: 'border-box'
            }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '13px', whiteSpace: 'nowrap' }}>
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={e => { setSoloPendientes(e.target.checked); setPaginaBajas(1); }}
            />
            Ver Solo Pendientes
          </label>
        </div>
      ) : undefined}
    >
      {/* Tabs Institucionales */}
      <div className="tabs" style={{ marginBottom: '16px' }}>
        <button
          onClick={() => setActiveTab('bajas')}
          className={`tab-btn ${activeTab === 'bajas' ? 'active' : ''}`}
        >
          Bajas de Activos
        </button>
        <button
          onClick={() => setActiveTab('motivos')}
          className={`tab-btn ${activeTab === 'motivos' ? 'active' : ''}`}
        >
          Motivos de Baja
        </button>
      </div>

      {activeTab === 'bajas' ? (
        <div className="table-container" style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Nro.</th>
                <th>Activo</th>
                <th>Motivo (D.S. 0181)</th>
                <th>Dictamen Técnico / Sumariante</th>
                <th>Estado</th>
                <th>Resolución / Destino</th>
                <th>Fecha / Valor Final</th>
                <th style={{ textAlign: 'center', minWidth: '210px' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse border-b border-slate-700/30">
                    <td><div className="h-4 bg-slate-700 rounded w-8"></div></td>
                    <td>
                      <div className="h-4 bg-slate-700 rounded w-36 mb-2"></div>
                      <div className="h-3 bg-slate-700/60 rounded w-20"></div>
                    </td>
                    <td><div className="h-5 bg-slate-700 rounded-full w-24"></div></td>
                    <td><div className="h-4 bg-slate-700 rounded w-32"></div></td>
                    <td><div className="h-4 bg-slate-700 rounded w-24"></div></td>
                    <td><div className="h-4 bg-slate-700 rounded w-24"></div></td>
                    <td><div className="h-4 bg-slate-700 rounded w-16"></div></td>
                    <td><div className="h-4 bg-slate-700 rounded w-28"></div></td>
                  </tr>
                ))
              ) : (
                <>
                  {bajasFiltradas.length === 0 && (
                    <tr><td colSpan={8} className="empty">No hay solicitudes o bajas registradas</td></tr>
                  )}
                  {bajasPaginadas.map((b: any) => {
                    const estadoVal = b.estado || 'A';
                    const estadoTexto = estadoVal === 'P' ? 'PENDIENTE' : estadoVal === 'R' ? 'RECHAZADO' : 'BAJA EFECTIVA';
                    const estadoBg = estadoVal === 'P' ? '#fef3c7' : estadoVal === 'R' ? '#fee2e2' : '#dcfce7';
                    const estadoColor = estadoVal === 'P' ? '#92400e' : estadoVal === 'R' ? '#991b1b' : '#166534';
                    return (
                    <tr key={b.nro} className="border-b border-slate-700 hover:bg-slate-700/30 transition">
                      <td><strong>#{b.nro}</strong></td>
                      <td>
                        <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#2563eb' }}>{b.nroActivo?.codActivo ?? '-'}</div>
                        <div style={{ fontSize: '0.75rem', color: '#475569' }}>{b.nroActivo?.descripcion ?? ''}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>{getMotivoLabel(b.motivo)}</div>
                        {b.tipoReposicion && b.tipoReposicion !== 'NO_APLICA' && (
                          <div style={{ fontSize: '0.72rem', color: b.tipoReposicion === 'SIN_REPOSICION' ? '#0f766e' : '#b45309', fontWeight: 600, marginTop: '2px' }}>
                            {b.tipoReposicion === 'SIN_REPOSICION' ? 'Sin reposición (Lib. cargo)' : 'Con reposición'}
                          </div>
                        )}
                      </td>
                      <td>
                        {b.unidadTecnica ? (
                          <div style={{ fontSize: '0.78rem' }}>
                            <span style={{ fontWeight: 700, color: '#1e3a8a', background: '#dbeafe', padding: '2px 6px', borderRadius: '4px', fontSize: '0.72rem' }}>
                              {b.unidadTecnica}
                            </span>
                            {b.nroInforme && (
                              <div style={{ fontFamily: 'monospace', marginTop: '3px', color: '#334155' }}>
                                Inf: {b.nroInforme} {b.fechaInforme ? `(${b.fechaInforme})` : ''}
                              </div>
                            )}
                            {b.archivoInforme && (
                              <div style={{ marginTop: '3px' }}>
                                <a
                                  href={`${API_BASE}${b.archivoInforme}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ fontSize: '0.73rem', color: '#1d4ed8', fontWeight: 700, textDecoration: 'underline' }}
                                >
                                  Ver PDF Informe Técnico
                                </a>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: '#64748b', fontSize: '0.75rem', fontStyle: 'italic' }}>Sin peritaje</span>
                        )}
                      </td>
                      <td>
                        <span style={{ background: estadoBg, color: estadoColor, fontWeight: 700, fontSize: '0.72rem', padding: '3px 8px', borderRadius: '999px', whiteSpace: 'nowrap' }}>
                          {estadoTexto}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.78rem', fontWeight: 600 }}>{b.documento || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Sin resolución aún</span>}</div>
                        {b.destinoFinal && (
                          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>Destino: {b.destinoFinal}</div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>{b.fechaBajaEf || b.fechaBajaTe}</div>
                        <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: '#0f766e', fontWeight: 600 }}>
                          {b.valorFinal !== null && b.valorFinal !== undefined ? `${parseFloat(b.valorFinal).toFixed(2)} Bs.` : '-'}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '5px', justifyContent: 'center', flexWrap: 'wrap' }}>
                          {b.archivoInforme && (
                            <a
                              href={`${API_BASE}${b.archivoInforme}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ padding: '4px 8px', fontSize: '0.74rem', borderRadius: '4px', background: '#1e40af', color: '#fff', textDecoration: 'none', fontWeight: 600 }}
                            >
                              Ver PDF
                            </a>
                          )}
                          {estadoVal === 'P' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setBajaAResolver({ baja: b, accion: 'A' });
                                  setResolucionForm({
                                    documento: b.documento || '',
                                    fechaBajaEf: new Date().toISOString().split('T')[0],
                                    observacionResolucion: ''
                                  });
                                }}
                                style={{ padding: '4px 8px', fontSize: '0.74rem', borderRadius: '4px', background: '#16a34a', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                              >
                                Aprobar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setBajaAResolver({ baja: b, accion: 'R' });
                                  setResolucionForm({
                                    documento: '',
                                    fechaBajaEf: new Date().toISOString().split('T')[0],
                                    observacionResolucion: ''
                                  });
                                }}
                                style={{ padding: '4px 8px', fontSize: '0.74rem', borderRadius: '4px', background: '#dc2626', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                              >
                                Rechazar
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setActaBaja(b)}
                            style={{ padding: '4px 8px', fontSize: '0.74rem', borderRadius: '4px', background: '#0f766e', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                          >
                            Acta
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </>
              )}
            </tbody>
          </table>
          <PaginationBar
            paginaActual={paginaBajasSegura}
            totalPaginas={totalPaginasBajas}
            totalRegistros={bajasFiltradas.length}
            mostrando={bajasPaginadas.length}
            etiqueta="bajas"
            onPageChange={setPaginaBajas}
          />
        </div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Descripción</th>
                {(puedeEditarMotivo || puedeEliminarMotivo) && <th style={{ width: "160px", textAlign: "center" }}>Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse border-b border-slate-700/30">
                    <td><div className="h-4 bg-slate-700 rounded w-8"></div></td>
                    <td><div className="h-4 bg-slate-700 rounded w-60"></div></td>
                    {(puedeEditarMotivo || puedeEliminarMotivo) && (
                      <td style={{ textAlign: "center" }}>
                        <div className="h-6 bg-slate-700 rounded-lg w-24 ml-auto"></div>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <>
                  {data?.todosMotivos?.length === 0 && (
                    <tr>
                      <td colSpan={puedeEditarMotivo || puedeEliminarMotivo ? 3 : 2} className="empty">
                        No hay motivos de baja registrados
                      </td>
                    </tr>
                  )}
                  {motivos.map((m: any) => (
                    <tr key={m.motivo} className="border-b border-slate-700 hover:bg-slate-700/30 transition">
                      <td><strong>#{m.motivo}</strong></td>
                      <td className="text-slate-200">{m.descripcion}</td>
                      {(puedeEditarMotivo || puedeEliminarMotivo) && (
                        <td style={{ textAlign: "center" }}>
                          <div className="btn-group" style={{ justifyContent: 'center', gap: '6px' }}>
                            {puedeEditarMotivo && (
                              <button
                                className="btn btn-warning btn-sm"
                                onClick={() => {
                                  setEditingMotivo(m.motivo);
                                  setMotivoForm({ motivo: m.motivo.toString(), descripcion: m.descripcion });
                                  setShowMotivoModal(true);
                                }}
                              >
                                Editar
                              </button>
                            )}
                            {puedeEliminarMotivo && (
                              <button
                                className="btn btn-danger btn-sm"
                                onClick={() => handleEliminarMotivo(m.motivo)}
                              >
                                Eliminar
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (() => {
        const inputStyle: React.CSSProperties = {
          width: '100%',
          padding: '8px 12px',
          fontSize: '0.85rem',
          color: '#0f172a',
          backgroundColor: '#ffffff',
          border: '1.5px solid #94a3b8',
          borderRadius: '6px',
          boxSizing: 'border-box'
        };
        const labelStyle: React.CSSProperties = {
          display: 'block',
          fontSize: '0.8rem',
          fontWeight: 700,
          color: '#1e293b',
          marginBottom: '5px',
          textTransform: 'none',
          letterSpacing: 'normal'
        };
        const sectionStyle: React.CSSProperties = {
          background: '#ffffff',
          border: '1px solid #cbd5e1',
          borderRadius: '6px',
          marginBottom: '14px'
        };
        const sectionHeaderBarStyle: React.CSSProperties = {
          background: '#0d47a1',
          color: '#ffffff',
          padding: '7px 14px',
          fontSize: '0.78rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.03em',
          borderRadius: '5px 5px 0 0'
        };
        const sectionBodyStyle: React.CSSProperties = {
          padding: '14px 16px'
        };
        return (
        <div className="modal-overlay" onClick={() => !subiendoBaja && setShowModal(false)}>
          <div
            className="modal"
            style={{ maxWidth: '860px', width: '95%', padding: 0, background: '#f8fafc', display: 'flex', flexDirection: 'column', maxHeight: '90vh' }}
            onClick={e => e.stopPropagation()}
          >
            <h2 className="modal-title" style={{ margin: 0, padding: '14px 22px', flexShrink: 0, borderRadius: '8px 8px 0 0' }}>
              Solicitar Baja de Activo — Normativa UAGRM
            </h2>

            <div style={{ padding: '18px 22px', overflowY: 'auto', flex: '1 1 auto' }}>
              {/* SECCIÓN 1 */}
              <div style={sectionStyle}>
                <div style={sectionHeaderBarStyle}>1. Selección de Activos y Causal</div>
                <div style={sectionBodyStyle}>

                <div style={{ marginBottom: '12px' }}>
                  <label style={labelStyle}>Activo(s) *</label>
                  <div className="autocomplete-container">
                    <input
                      type="text"
                      style={inputStyle}
                      value={activoSearch}
                      onChange={e => {
                        setActivoSearch(e.target.value);
                        setShowActivosDropdown(true);
                      }}
                      onFocus={() => setShowActivosDropdown(true)}
                      onBlur={() => setTimeout(() => setShowActivosDropdown(false), 200)}
                      placeholder="Buscar por código o descripción..."
                    />
                    {showActivosDropdown && (
                      <ul className="autocomplete-dropdown">
                        {filteredActivos.map((a: any) => {
                          const info = getActivoUbicacionYCustodio(a);
                          return (
                          <li
                            key={a.nroActivo}
                            className="autocomplete-item"
                            onMouseDown={(e) => { e.preventDefault(); handleSelectActivo(a); }}
                            style={{ padding: '7px 12px' }}
                          >
                            <div>
                              <strong style={{ color: '#2563eb' }}>{a.codActivo}</strong> — {a.descripcion}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                              Ubicación: {info.oficinaLabel}{info.custodioNombre ? ` | A cargo: ${info.custodioNombre}` : ''}
                            </div>
                          </li>
                          );
                        })}
                        {filteredActivos.length === 0 && (
                          <li className="autocomplete-no-results">No se encontraron activos disponibles</li>
                        )}
                      </ul>
                    )}
                  </div>

                  {selectedActivos.length > 0 && (
                    <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {selectedActivos.map((a: any) => {
                        const info = getActivoUbicacionYCustodio(a);
                        return (
                        <div
                          key={a.nroActivo}
                          style={{
                            padding: '8px 12px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            background: '#f8fafc',
                            fontSize: '0.82rem'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <div>
                              <div>
                                <strong style={{ fontFamily: 'monospace', color: '#2563eb' }}>{a.codActivo}</strong> — {a.descripcion}
                              </div>
                              <div style={{ fontSize: '0.73rem', color: '#475569', marginTop: '2px' }}>
                                <strong>Ubicación:</strong> {info.oficinaLabel} &nbsp;|&nbsp; <strong>A cargo:</strong> {info.custodioNombre || 'Sin custodio'}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveActivoSeleccionado(String(a.nroActivo))}
                              style={{ padding: '2px 8px', fontSize: '0.72rem', borderRadius: '4px', border: '1px solid #fca5a5', background: '#fef2f2', color: '#b91c1c', cursor: 'pointer', fontWeight: 600 }}
                            >
                              Quitar
                            </button>
                          </div>

                          {selectedActivos.length === 1 && loteDisponible.length > 1 && (() => {
                            const qLote = loteSearch.trim().toLowerCase();
                            const filtrados = qLote
                              ? loteDisponible.filter((x: any) => String(x.codActivo || '').toLowerCase().includes(qLote))
                              : loteDisponible;
                            return (
                              <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed #cbd5e1', fontSize: '0.76rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                                  <span style={{ color: '#0f766e', fontWeight: 700 }}>
                                    En esta ubicación/custodio: {loteDisponible.length} • Seleccionados: {selectedLoteIds.length}
                                  </span>
                                  <div style={{ display: 'flex', gap: '6px' }}>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedLoteIds(loteDisponible.map((x: any) => String(x.nroActivo)))}
                                      style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#1e3a5f', cursor: 'pointer', fontWeight: 600 }}
                                    >
                                      Todos ({loteDisponible.length})
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedLoteIds([])}
                                      style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', cursor: 'pointer', fontWeight: 600 }}
                                    >
                                      Limpiar
                                    </button>
                                  </div>
                                </div>
                                <input
                                  type="text"
                                  value={loteSearch}
                                  onChange={e => setLoteSearch(e.target.value)}
                                  placeholder="Filtrar código del lote (ej. 0003)..."
                                  style={{ ...inputStyle, padding: '5px 8px', fontSize: '0.76rem', marginBottom: '6px' }}
                                />
                                <div style={{ maxHeight: '130px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '4px', border: '1px solid #cbd5e1', borderRadius: '5px', padding: '6px', background: '#ffffff' }}>
                                  {filtrados.map((item: any) => {
                                    const idStr = String(item.nroActivo);
                                    const checked = selectedLoteIds.includes(idStr);
                                    return (
                                      <label
                                        key={idStr}
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '6px',
                                          margin: 0,
                                          padding: '3px 6px',
                                          borderRadius: '4px',
                                          cursor: 'pointer',
                                          background: checked ? '#eff6ff' : 'transparent',
                                          fontFamily: 'monospace',
                                          fontWeight: checked ? 700 : 500,
                                          fontSize: '0.74rem'
                                        }}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() =>
                                            setSelectedLoteIds(prev =>
                                              prev.includes(idStr) ? prev.filter(x => x !== idStr) : [...prev, idStr]
                                            )
                                          }
                                        />
                                        {item.codActivo}
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={labelStyle}>Causal de Baja (D.S. 0181) *</label>
                    <select
                      style={inputStyle}
                      value={form.motivo}
                      onChange={e => {
                        const val = e.target.value;
                        const desc = getMotivoLabel(val).toLowerCase();
                        const esRobo = /robo|hurto|p[eé]rdida|siniestro|extrav[ií]o/.test(desc);
                        setForm(prev => ({
                          ...prev,
                          motivo: val,
                          unidadTecnica: esRobo ? 'COMISION SUMARIANTE' : prev.unidadTecnica,
                          destinoFinal: esRobo ? 'NO_APLICA_ROBO' : prev.destinoFinal,
                          tipoReposicion: esRobo ? 'SIN_REPOSICION' : 'NO_APLICA'
                        }));
                      }}
                    >
                      <option value="">Seleccionar causal...</option>
                      {data?.todosMotivos?.map((m: any) => (
                        <option key={m.motivo} value={m.motivo.toString()}>
                          #{m.motivo} — {m.descripcion}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>Solicitante / Autorizador *</label>
                    <div className="autocomplete-container">
                      <input
                        type="text"
                        style={inputStyle}
                        value={empAutSearch}
                        onChange={e => {
                          setEmpAutSearch(e.target.value);
                          setForm(prev => ({ ...prev, codEmpAut: '' }));
                          setShowEmpAutDropdown(true);
                        }}
                        onFocus={() => setShowEmpAutDropdown(true)}
                        onBlur={() => setTimeout(() => setShowEmpAutDropdown(false), 200)}
                        placeholder="Buscar funcionario..."
                      />
                      {showEmpAutDropdown && (
                        <ul className="autocomplete-dropdown">
                          {filteredEmpAut.map((e: any) => (
                            <li
                              key={e.idEmpleado}
                              className="autocomplete-item"
                              onMouseDown={(ev) => { ev.preventDefault(); handleSelectEmpAut(e); }}
                            >
                              {e.nombre} {e.apellido} ({e.cargo || 'Sin cargo'})
                            </li>
                          ))}
                          {filteredEmpAut.length === 0 && (
                            <li className="autocomplete-no-results">No se encontraron empleados</li>
                          )}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
                </div>
              </div>

              {/* SECCIÓN 2 */}
              <div style={sectionStyle}>
                <div style={sectionHeaderBarStyle}>2. Dictamen Técnico / Comisión Sumariante *</div>
                <div style={sectionBodyStyle}>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <label style={labelStyle}>Unidad Técnica / Instancia *</label>
                    <select
                      style={inputStyle}
                      value={form.unidadTecnica}
                      onChange={e => setForm({ ...form, unidadTecnica: e.target.value })}
                    >
                      <option value="">Seleccione unidad...</option>
                      <option value="TALLER CENTRAL">Taller Central / Transporte (Vehículos)</option>
                      <option value="DSU">DSU (Computación, Muebles, Aires)</option>
                      <option value="DIEU">DIEU (Infraestructura, Redes, Eléctrico)</option>
                      <option value="UTALAB">UTALAB (Equipos de Laboratorio)</option>
                      <option value="DMMU">DMMU (Mantenimiento Universitario)</option>
                      <option value="DIBLAT">DIBLAT (Bibliotecas / Material)</option>
                      <option value="COMISION SUMARIANTE">Comisión Sumariante / Legal (Robo/Pérdida)</option>
                      <option value="OTRA COMISION">Otra Comisión Especial</option>
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>Destino Final *</label>
                    <select
                      style={inputStyle}
                      value={form.destinoFinal}
                      onChange={e => setForm({ ...form, destinoFinal: e.target.value })}
                    >
                      <option value="">Seleccione destino...</option>
                      <option value="DESTRUCCION">Destrucción / Chatarra</option>
                      <option value="PARTES_DMMU">Partes Recuperables a DMMU</option>
                      <option value="DONACION">Donación / Enajenación</option>
                      <option value="REMATE">Remate / Subasta Pública</option>
                      <option value="NO_APLICA_ROBO">No aplica (Robo / Pérdida)</option>
                      <option value="PENDIENTE">Pendiente de Disposición</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <label style={labelStyle}>N° de Informe *</label>
                    <input
                      type="text"
                      style={inputStyle}
                      value={form.nroInforme}
                      onChange={e => setForm({ ...form, nroInforme: e.target.value })}
                      placeholder="Ej: INF-DSU-042/2026"
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Fecha del Informe *</label>
                    <input
                      type="date"
                      style={inputStyle}
                      value={form.fechaInforme}
                      onChange={e => setForm({ ...form, fechaInforme: e.target.value })}
                    />
                  </div>
                </div>

                {esMotivoRoboOSiniestro && (
                  <div style={{ marginBottom: '12px' }}>
                    <label style={labelStyle}>Dictamen de Responsabilidad *</label>
                    <select
                      style={inputStyle}
                      value={form.tipoReposicion}
                      onChange={e => setForm({ ...form, tipoReposicion: e.target.value })}
                    >
                      <option value="SIN_REPOSICION">SIN Reposición (Liberación de cargo)</option>
                      <option value="CON_REPOSICION">CON Reposición (Con responsabilidad)</option>
                    </select>
                  </div>
                )}

                <div>
                  <label style={labelStyle}>Documento PDF de Respaldo *</label>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={e => setPdfFile(e.target.files?.[0] || null)}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      border: '1.5px dashed #64748b',
                      borderRadius: '6px',
                      background: '#f8fafc',
                      fontSize: '0.82rem',
                      color: '#0f172a',
                      boxSizing: 'border-box'
                    }}
                  />
                  {pdfFile && (
                    <div style={{ fontSize: '0.76rem', color: '#0f766e', marginTop: '4px', fontWeight: 600 }}>
                      Archivo seleccionado: {pdfFile.name}
                    </div>
                  )}
                </div>
                </div>
              </div>

              {/* SECCIÓN 3 */}
              <div style={sectionStyle}>
                <div style={sectionHeaderBarStyle}>3. Datos Adicionales</div>
                <div style={sectionBodyStyle}>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                  <div>
                    <label style={labelStyle}>Fecha de Solicitud *</label>
                    <input
                      type="date"
                      style={inputStyle}
                      value={form.fechaBajaTe}
                      onChange={e => setForm({ ...form, fechaBajaTe: e.target.value })}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Valor Final (Bs.)</label>
                    <input
                      type="number"
                      step="0.01"
                      style={inputStyle}
                      value={form.valorFinal}
                      onChange={e => setForm({ ...form, valorFinal: e.target.value })}
                      placeholder="Automático si se deja vacío"
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <label style={labelStyle}>Empleado Responsable (Opcional)</label>
                  <div className="autocomplete-container">
                    <input
                      type="text"
                      style={inputStyle}
                      value={empRespSearch}
                      onChange={e => {
                        setEmpRespSearch(e.target.value);
                        setForm(prev => ({ ...prev, codEmpResp: '' }));
                        setShowEmpRespDropdown(true);
                      }}
                      onFocus={() => setShowEmpRespDropdown(true)}
                      onBlur={() => setTimeout(() => setShowEmpRespDropdown(false), 200)}
                      placeholder="Buscar empleado..."
                    />
                    {showEmpRespDropdown && (
                      <ul className="autocomplete-dropdown">
                        {filteredEmpResp.map((e: any) => (
                          <li
                            key={e.idEmpleado}
                            className="autocomplete-item"
                            onMouseDown={(ev) => { ev.preventDefault(); handleSelectEmpResp(e); }}
                          >
                            {e.nombre} {e.apellido} ({e.cargo || 'Sin cargo'})
                          </li>
                        ))}
                        {filteredEmpResp.length === 0 && (
                          <li className="autocomplete-no-results">No se encontraron empleados</li>
                        )}
                      </ul>
                    )}
                  </div>
                </div>

                <div>
                  <label style={labelStyle}>Observaciones</label>
                  <textarea
                    value={form.observacion}
                    onChange={e => setForm({ ...form, observacion: e.target.value })}
                    placeholder="Detalle breve adicional (opcional)..."
                    rows={2}
                    style={{ ...inputStyle, resize: 'vertical' }}
                  />
                </div>
                </div>
              </div>
            </div>

            <div className="modal-actions" style={{ margin: 0, padding: '12px 22px', background: '#ffffff', borderTop: '1px solid #cbd5e1', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn btn-secondary" onClick={() => setShowModal(false)} disabled={subiendoBaja}>Cancelar</button>
              <button className="btn btn-danger" onClick={handleSubmit} disabled={subiendoBaja}>
                {subiendoBaja
                  ? progresoBaja && progresoBaja.total > 1
                    ? `Registrando ${progresoBaja.actual} de ${progresoBaja.total}...`
                    : 'Subiendo PDF y registrando...'
                  : 'Enviar Solicitud de Baja'}
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {bajaAResolver && (
        <div className="modal-overlay" onClick={() => setBajaAResolver(null)}>
          <div className="modal" style={{ maxWidth: '540px', width: '92%' }} onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">
              {bajaAResolver.accion === 'A'
                ? `Aprobar Baja #${bajaAResolver.baja.nro} (Exclusión Física y Contable)`
                : `Rechazar Solicitud de Baja #${bajaAResolver.baja.nro}`}
            </h2>
            <div style={{ fontSize: '0.85rem', color: '#334155', marginBottom: '12px', padding: '10px', background: '#f8fafc', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
              <div><strong>Activo:</strong> {bajaAResolver.baja.nroActivo?.codActivo} — {bajaAResolver.baja.nroActivo?.descripcion}</div>
              <div><strong>Dictamen:</strong> {bajaAResolver.baja.unidadTecnica} | Inf: {bajaAResolver.baja.nroInforme}</div>
            </div>

            {bajaAResolver.accion === 'A' ? (
              <div className="space-y-3">
                <div className="form-group">
                  <label>N° de Resolución Administrativa / Rectoral *</label>
                  <input
                    type="text"
                    value={resolucionForm.documento}
                    onChange={e => setResolucionForm(prev => ({ ...prev, documento: e.target.value }))}
                    placeholder="Ej: Resolución Rectoral N° 145/2026"
                  />
                </div>
                <div className="form-group">
                  <label>Fecha de Baja Efectiva *</label>
                  <input
                    type="date"
                    value={resolucionForm.fechaBajaEf}
                    onChange={e => setResolucionForm(prev => ({ ...prev, fechaBajaEf: e.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label>Nota de Resolución (Opcional)</label>
                  <input
                    type="text"
                    value={resolucionForm.observacionResolucion}
                    onChange={e => setResolucionForm(prev => ({ ...prev, observacionResolucion: e.target.value }))}
                    placeholder="Ej: Liberación de cargo de cuenta conforme RE-SABS Art. 35"
                  />
                </div>
              </div>
            ) : (
              <div className="form-group">
                <label>Motivo del Rechazo *</label>
                <textarea
                  rows={3}
                  value={resolucionForm.observacionResolucion}
                  onChange={e => setResolucionForm(prev => ({ ...prev, observacionResolucion: e.target.value }))}
                  placeholder="Explique por qué se rechaza (ej: Informe técnico incompleto o sin firma)..."
                  style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                />
              </div>
            )}

            <div className="modal-actions mt-6">
              <button className="btn btn-secondary" onClick={() => setBajaAResolver(null)}>Cancelar</button>
              <button
                className={`btn ${bajaAResolver.accion === 'A' ? 'btn-success' : 'btn-danger'}`}
                onClick={handleConfirmarResolucion}
              >
                {bajaAResolver.accion === 'A' ? 'Confirmar Baja Efectiva' : 'Confirmar Rechazo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {actaBaja && (() => {
        const causalDesc = getMotivoLabel(actaBaja.motivo).toLowerCase();
        const esRoboOPerdida = /robo|hurto|p[eé]rdida|extrav[ií]o/.test(causalDesc);
        const esSiniestro = /siniestro|incendio|inundaci[oó]n/.test(causalDesc);
        const esLegal = esRoboOPerdida || esSiniestro;
        let incisoArt235 = 'Art. 235';
        if (esRoboOPerdida) incisoArt235 = 'Art. 235 inc. b)';
        else if (esSiniestro) incisoArt235 = 'Art. 235 inc. h)';
        else if (/obsolesc/.test(causalDesc)) incisoArt235 = 'Art. 235 inc. f)';
        else if (/merma/.test(causalDesc)) incisoArt235 = 'Art. 235 inc. c)';
        else if (/desmantel/.test(causalDesc)) incisoArt235 = 'Art. 235 inc. g)';
        else if (/disposici[oó]n|remate|donaci[oó]n|enajen/.test(causalDesc)) incisoArt235 = 'Art. 235 inc. a)';
        else if (/deterioro|vencim|descomp/.test(causalDesc)) incisoArt235 = 'Art. 235 inc. d)';
        else if (/inutiliz|da[nñ]o|antiecon[oó]m/.test(causalDesc)) incisoArt235 = 'Art. 235 inc. e)';

        return (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '24px 16px',
            overflowY: 'auto'
          }}
          onClick={() => setActaBaja(null)}
        >
          <style>{`
            @media print {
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
                ACTA DE BAJA DE ACTIVO FIJO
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
                onClick={() => setActaBaja(null)}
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

          {/* HOJA TIPO CARTA ESTRICTA - MONOCROMÁTICA / FORMAL */}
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
                    DIRECCIÓN ADMINISTRATIVA Y FINANCIERA • DEPARTAMENTO DE ACTIVO FIJO
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    Santa Cruz de la Sierra - Bolivia
                  </div>
                </div>
                <div style={{ textAlign: 'right', borderLeft: '1px solid #cbd5e1', paddingLeft: '16px' }}>
                  <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: 600 }}>CÓDIGO DE TRÁMITE</div>
                  <div style={{ fontSize: '16px', fontWeight: 900, color: '#000000', fontFamily: 'monospace' }}>
                    BAJA-#{actaBaja.nro}
                  </div>
                  <div style={{ fontSize: '11px', color: '#000000', marginTop: '2px' }}>
                    Fecha: <strong>{actaBaja.fechaBajaEf || actaBaja.fechaBajaTe || new Date().toISOString().split('T')[0]}</strong>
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
                  ACTA DE BAJA Y EXCLUSIÓN DE ACTIVO FIJO
                </span>
              </div>

              {/* Ficha de Datos Normativos y Respaldo */}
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
                      <td style={{ width: '24%', padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>RESOLUCIÓN ADM. / RECTORAL:</td>
                      <td style={{ width: '36%', padding: '3px 0', border: 'none', color: '#000000', fontWeight: 600 }}>{actaBaja.documento || 'Pendiente de Resolución'}</td>
                      <td style={{ width: '18%', padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>ESTADO TRÁMITE:</td>
                      <td style={{ width: '22%', padding: '3px 0', border: 'none', color: '#000000', fontWeight: 700 }}>
                        {actaBaja.estado === 'P' ? 'PENDIENTE' : actaBaja.estado === 'R' ? 'RECHAZADO' : 'BAJA EFECTIVA'}
                      </td>
                    </tr>
                    <tr style={{ background: 'transparent', border: 'none' }}>
                      <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>UNIDAD TÉCNICA / COMISIÓN:</td>
                      <td style={{ padding: '3px 0', border: 'none', color: '#000000', fontWeight: 600 }}>{actaBaja.unidadTecnica || '-'}</td>
                      <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>N° INFORME PERICIAL:</td>
                      <td style={{ padding: '3px 0', border: 'none', color: '#000000', fontFamily: 'monospace', fontWeight: 600 }}>
                        {actaBaja.nroInforme || '-'}
                      </td>
                    </tr>
                    <tr style={{ background: 'transparent', border: 'none' }}>
                      <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>CAUSAL (D.S. 0181 {incisoArt235.toUpperCase()}):</td>
                      <td style={{ padding: '3px 0', border: 'none', color: '#000000', fontWeight: 600 }}>{getMotivoLabel(actaBaja.motivo)}</td>
                      <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>FECHA INFORME:</td>
                      <td style={{ padding: '3px 0', border: 'none', color: '#000000' }}>{actaBaja.fechaInforme || '-'}</td>
                    </tr>
                    <tr style={{ background: 'transparent', border: 'none' }}>
                      <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>SOLICITANTE / AUTORIZADOR:</td>
                      <td style={{ padding: '3px 0', border: 'none', color: '#000000' }}>{getEmpleadoName(actaBaja.codEmpAut)}</td>
                      <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>DESTINO FINAL:</td>
                      <td style={{ padding: '3px 0', border: 'none', color: '#000000', fontWeight: 600 }}>{actaBaja.destinoFinal || '-'}</td>
                    </tr>
                    {actaBaja.tipoReposicion && actaBaja.tipoReposicion !== 'NO_APLICA' && (
                      <tr style={{ background: 'transparent', border: 'none' }}>
                        <td style={{ padding: '3px 0', border: 'none', fontWeight: 800, color: '#000000' }}>DICTAMEN RE-SABS ART. 35:</td>
                        <td colSpan={3} style={{ padding: '3px 0', border: 'none', color: '#000000', fontWeight: 700 }}>
                          {actaBaja.tipoReposicion === 'SIN_REPOSICION'
                            ? 'SIN REPOSICIÓN — Liberación de cargo de cuenta (sin indicios de responsabilidad administrativa)'
                            : 'CON REPOSICIÓN — Con responsabilidad administrativa'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Tabla del Activo Fijo dado de Baja */}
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
                      <th style={{ padding: '7px 8px', textAlign: 'center', width: '32px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>N°</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '145px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>CÓDIGO COMPLETO</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', color: '#000000', borderRight: '1px solid #cbd5e1' }}>DESCRIPCIÓN DEL BIEN</th>
                      <th style={{ padding: '7px 8px', textAlign: 'left', width: '125px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>GRUPO CONTABLE</th>
                      <th style={{ padding: '7px 8px', textAlign: 'right', width: '105px', color: '#000000', borderRight: '1px solid #cbd5e1' }}>VALOR FINAL (Bs.)</th>
                      <th style={{ padding: '7px 8px', textAlign: 'center', width: '95px', color: '#000000' }}>FECHA EFECTIVA</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid #cbd5e1', backgroundColor: '#ffffff' }}>
                      <td style={{ padding: '8px', textAlign: 'center', borderRight: '1px solid #e2e8f0', color: '#000000' }}>1</td>
                      <td style={{ padding: '8px', fontWeight: 800, fontFamily: 'Consolas, monospace', color: '#000000', borderRight: '1px solid #e2e8f0', fontSize: '10.5px' }}>
                        {actaBaja.nroActivo?.codActivo || '-'}
                      </td>
                      <td style={{ padding: '8px', borderRight: '1px solid #e2e8f0', color: '#000000', fontWeight: 600 }}>
                        {actaBaja.nroActivo?.descripcion || '-'}
                      </td>
                      <td style={{ padding: '8px', borderRight: '1px solid #e2e8f0', color: '#000000' }}>
                        {actaBaja.nroActivo?.codGrupo?.desGrupo || '-'}
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right', fontFamily: 'Consolas, monospace', fontWeight: 700, borderRight: '1px solid #e2e8f0', color: '#000000' }}>
                        {actaBaja.valorFinal != null ? parseFloat(actaBaja.valorFinal).toFixed(2) : '-'}
                      </td>
                      <td style={{ padding: '8px', textAlign: 'center', color: '#000000' }}>
                        {actaBaja.fechaBajaEf || actaBaja.fechaBajaTe || '-'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Observaciones */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '170px 1fr',
                gap: '8px',
                fontSize: '10.5px',
                border: '1px solid #94a3b8',
                padding: '8px 12px',
                marginBottom: '12px'
              }}>
                <strong>OBSERVACIONES:</strong>
                {String(actaBaja.observacion || '').trim() ? (
                  <span>{String(actaBaja.observacion).trim()}</span>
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
                {esLegal ? (
                  <>
                    <strong>CONSTANCIA NORMATIVA (RE-SABS ART. 35 NUM. II / D.S. 0181 {incisoArt235.toUpperCase()}):</strong> Conforme al Informe N° {actaBaja.nroInforme || '-'} emitido por {actaBaja.unidadTecnica || 'la Comisión Sumariante / Asesoría Legal'} y la Resolución Administrativa/Rectoral citada, se dispone la exclusión física y contable del bien detallado de los registros patrimoniales de la U.A.G.R.M.{' '}
                    {actaBaja.tipoReposicion === 'CON_REPOSICION'
                      ? 'CON REPOSICIÓN por haberse determinado responsabilidad administrativa.'
                      : 'SIN REPOSICIÓN, procediendo a la liberación de cargo de cuenta del funcionario asignado al no existir indicios de responsabilidad administrativa.'}
                  </>
                ) : (
                  <>
                    <strong>CONSTANCIA NORMATIVA (RE-SABS ART. 35 / D.S. 0181 {incisoArt235.toUpperCase()}):</strong> Conforme al Informe Técnico N° {actaBaja.nroInforme || '-'} emitido por {actaBaja.unidadTecnica || 'la unidad técnica evaluadora'} que certifica el estado del bien, y la Resolución Administrativa/Rectoral citada, se dispone la exclusión física y contable de los registros patrimoniales de la U.A.G.R.M. y su disposición final ({actaBaja.destinoFinal || 'conforme a normativa'}).
                  </>
                )}
              </div>
            </div>

            {/* SECCIÓN DE LAS 3 FIRMAS NORMATIVAS OFICIALES */}
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '24px', textAlign: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div style={{ width: '90%', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                    <div style={{ fontWeight: 800, fontSize: '11px', color: '#000000' }}>
                      {esLegal ? 'COMISIÓN SUMARIANTE / LEGAL' : 'DICTAMEN TÉCNICO / PERITAJE'}
                    </div>
                    <div style={{ fontSize: '10px', color: '#475569', marginTop: '2px' }}>{actaBaja.unidadTecnica || (esLegal ? 'Asesoría Legal UAGRM' : 'Unidad Técnica UAGRM')}</div>
                    <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '30px' }}>Firma y Sello</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div style={{ width: '90%', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                    <div style={{ fontWeight: 800, fontSize: '11px', color: '#000000' }}>CONTROL Y FISCALIZACIÓN</div>
                    <div style={{ fontSize: '10px', color: '#475569', marginTop: '2px' }}>Dpto. de Activo Fijo - UAGRM</div>
                    <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '30px' }}>Sello y Visto Bueno</div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div style={{ width: '90%', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                    <div style={{ fontWeight: 800, fontSize: '11px', color: '#000000' }}>AUTORIZACIÓN / LIBERACIÓN</div>
                    <div style={{ fontSize: '10px', color: '#475569', marginTop: '2px' }}>DAEF / Responsable del Bien</div>
                    <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '30px' }}>Firma y Sello Personal</div>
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
      })()}

      {showMotivoModal && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: '500px', width: '90%' }} onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">
              {editingMotivo !== null ? 'Editar Motivo de Baja' : 'Nuevo Motivo de Baja'}
            </h2>
            
            <div className="space-y-4">
              <div className="form-group">
                <label>Código Numérico *</label>
                <input
                  type="number"
                  value={motivoForm.motivo}
                  onChange={e => setMotivoForm({ ...motivoForm, motivo: e.target.value })}
                  placeholder="Ej: 5"
                  disabled={editingMotivo !== null}
                />
              </div>

              <div className="form-group">
                <label>Descripción *</label>
                <input
                  type="text"
                  value={motivoForm.descripcion}
                  onChange={e => setMotivoForm({ ...motivoForm, descripcion: e.target.value })}
                  placeholder="Ej: Obsolescencia Tecnológica"
                />
              </div>
            </div>

            <div className="modal-actions mt-6">
              <button className="btn btn-secondary" onClick={() => setShowMotivoModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleMotivoSubmit}>
                {editingMotivo !== null ? 'Guardar Cambios' : 'Registrar Motivo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </PageLayout>
  );
}