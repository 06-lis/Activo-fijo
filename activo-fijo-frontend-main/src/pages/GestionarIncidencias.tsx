import BuscadorInteligente, { coincideBusqueda } from '../components/ui/BuscadorInteligente';
import PageLayout from '../components/ui/PageLayout';
import PaginationBar from '../components/ui/PaginationBar';
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import { useAuth } from '../context/AuthContext';
import { TODAS_INCIDENCIAS } from '../graphql/queries';
import { ATENDER_INCIDENCIA, REPORTAR_INCIDENCIA } from '../graphql/mutations';
import { showToast } from '../utils/toast';
import { ensureCsrfCookie } from '../utils/csrf';

const GET_DATOS_MODAL_INCIDENCIA = gql`
  query GetDatosModalIncidencia {
    todosActivos(soloActivos: true) {
      nroActivo
      codActivo
      descripcion
      inDetAsigSet {
        codAsig {
          estado
          codOfic {
            codDpto
            desDpto
          }
          empleadoResponsable {
            idEmpleado
            nombre
            apellido
          }
        }
      }
    }
    todosEmpleados {
      idEmpleado
      nombre
      apellido
      cargo
      numeroDocumento
    }
  }
`;

interface ActivoItem {
  nroActivo: number;
  codActivo: string;
  descripcion: string;
  inDetAsigSet?: any[];
}

interface EmpleadoItem {
  idEmpleado: number;
  nombre: string;
  apellido: string;
  cargo: string;
  numeroDocumento: string;
}

export default function GestionarIncidencias() {
  const { user } = useAuth();
  const puedeAtender = user?.esAdmin || (user?.permisos?.includes('atender_incidencia') ?? true);

  const { data, loading, error, refetch } = useQuery(TODAS_INCIDENCIAS, {
    fetchPolicy: 'cache-and-network',
  });

  const { data: modalData } = useQuery(GET_DATOS_MODAL_INCIDENCIA, {
    fetchPolicy: 'cache-and-network',
  });

  const [atenderIncidencia] = useMutation(ATENDER_INCIDENCIA, {
    refetchQueries: [{ query: TODAS_INCIDENCIAS }],
  });

  const [reportarIncidenciaMutation] = useMutation(REPORTAR_INCIDENCIA, {
    refetchQueries: [{ query: TODAS_INCIDENCIAS }],
  });

  const incidencias = data?.todasIncidencias || [];
  const activos: ActivoItem[] = modalData?.todosActivos || [];
  const empleados: EmpleadoItem[] = modalData?.todosEmpleados || [];

  // Filtro de estado
  const [filtroEstado, setFiltroEstado] = useState<string>('TODOS');
  const [filtroBusqueda, setFiltroBusqueda] = useState<string>('');
  const [campoIncidencia, setCampoIncidencia] = useState('todos');

  // Modal de atención de incidencia
  const [incidenciaAAtender, setIncidenciaAAtender] = useState<any>(null);
  const [editObs, setEditObs] = useState('');
  const [atendiendo, setAtendiendo] = useState(false);

  // Modal para reportar nueva incidencia
  const [modalAbierto, setModalAbierto] = useState(false);
  const [nroActivoSel, setNroActivoSel] = useState<number | ''>('');
  const [searchActivoTerm, setSearchActivoTerm] = useState('');
  const [showActivoDropdown, setShowActivoDropdown] = useState(false);
  const [idEmpleadoSel, setIdEmpleadoSel] = useState<number | ''>('');
  const [descripcionReporte, setDescripcionReporte] = useState('');
  const [evidenciaFile, setEvidenciaFile] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [paginaActual, setPaginaActual] = useState(1);
  const ITEMS_POR_PAGINA = 8;

  const estadoLabel: Record<string, string> = {
    P: 'Pendiente',
    A: 'Atendida',
    C: 'Cerrada',
  };

  // Filtrado de incidencias
  const incidenciasFiltradas = useMemo(() => {
    return incidencias.filter((inc: any) => {
      const matchEstado = filtroEstado === 'TODOS' || inc.estado === filtroEstado;
      const term = filtroBusqueda.trim().toLowerCase();
      if (!term) return matchEstado;

      const cod = (inc.nroActivo?.codActivo || '').toLowerCase();
      const desc = (inc.descripcion || '').toLowerCase();
      const actDesc = (inc.nroActivo?.descripcion || '').toLowerCase();
      const emp = `${inc.idEmpleado?.nombre || ''} ${inc.idEmpleado?.apellido || ''}`.toLowerCase();

      return matchEstado && coincideBusqueda({ activo: `${cod} ${actDesc}`, funcionario: emp, descripcion: desc }, campoIncidencia, term);
    });
  }, [incidencias, filtroEstado, filtroBusqueda, campoIncidencia]);

  const totalPaginas = Math.max(1, Math.ceil(incidenciasFiltradas.length / ITEMS_POR_PAGINA));
  const paginaSegura = Math.min(paginaActual, totalPaginas);
  const incidenciasPaginadas = incidenciasFiltradas.slice(
    (paginaSegura - 1) * ITEMS_POR_PAGINA,
    paginaSegura * ITEMS_POR_PAGINA
  );

  // Filtrado predictivo de activos para el modal (muestra todos los activos vigentes con scroll)
  const activosFiltradosModal = useMemo(() => {
    const term = searchActivoTerm.trim().toLowerCase();
    const sorted = [...activos].sort((a, b) => String(a.codActivo || '').localeCompare(String(b.codActivo || '')));
    if (!term) return sorted;
    return sorted.filter(a => {
      const asig = a.inDetAsigSet?.find((d: any) => d.codAsig?.estado === 'A')?.codAsig;
      const emp = asig?.empleadoResponsable;
      const cust = emp ? `${emp.nombre || ''} ${emp.apellido || ''}`.toLowerCase() : '';
      const ofic = asig?.codOfic ? `${asig.codOfic.codDpto || ''} ${asig.codOfic.desDpto || ''}`.toLowerCase() : '';
      return (
        a.codActivo.toLowerCase().includes(term) ||
        a.descripcion.toLowerCase().includes(term) ||
        cust.includes(term) ||
        ofic.includes(term)
      );
    });
  }, [activos, searchActivoTerm]);

  const handleResolverIncidencia = async (nuevoEstado: 'A' | 'C') => {
    if (!incidenciaAAtender) return;
    if (nuevoEstado === 'C' && !editObs.trim()) {
      alert('Indique el motivo del rechazo en las observaciones.');
      return;
    }
    setAtendiendo(true);
    try {
      await atenderIncidencia({
        variables: {
          nroIncidencia: incidenciaAAtender.nroIncidencia,
          estado: nuevoEstado,
          observacionAtencion: editObs.trim() || null,
        },
      });
      showToast(nuevoEstado === 'A' ? 'Incidencia marcada como atendida.' : 'Incidencia rechazada.');
      setIncidenciaAAtender(null);
      setEditObs('');
      refetch();
    } catch (err: any) {
      alert('Error al actualizar incidencia: ' + err.message);
    } finally {
      setAtendiendo(false);
    }
  };

  const handleGuardarIncidencia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nroActivoSel) {
      alert('Seleccione el activo sobre el cual reporta la incidencia.');
      return;
    }
    if (!descripcionReporte.trim()) {
      alert('Ingrese una descripción clara del daño o falla detectada.');
      return;
    }

    setGuardando(true);
    try {
      let evidenciaUrl: string | undefined = undefined;
      if (evidenciaFile) {
        const formData = new FormData();
        formData.append('file', evidenciaFile);
        const csrfToken = await ensureCsrfCookie();
        const res = await fetch('/upload_ingreso_image/', {
          method: 'POST',
          credentials: 'include',
          headers: csrfToken ? { 'X-CSRFToken': csrfToken } : undefined,
          body: formData,
        });
        const dataUp = await res.json();
        if (!res.ok || !dataUp.success) {
          throw new Error(dataUp.error || 'No se pudo subir la imagen de evidencia.');
        }
        evidenciaUrl = dataUp.filePath;
      }

      await reportarIncidenciaMutation({
        variables: {
          nroActivo: Number(nroActivoSel),
          descripcion: descripcionReporte.trim(),
          evidenciaFoto: evidenciaUrl,
          idEmpleado: idEmpleadoSel ? Number(idEmpleadoSel) : undefined,
        },
      });

      showToast('Incidencia reportada correctamente.');
      setModalAbierto(false);
      setNroActivoSel('');
      setSearchActivoTerm('');
      setIdEmpleadoSel('');
      setDescripcionReporte('');
      setEvidenciaFile(null);
      refetch();
    } catch (err: any) {
      alert('Error al reportar la incidencia: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  if (loading && !data) {
    return (
      <PageLayout title="Gestión de Incidencias" subtitle="Cargando...">
        <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>Cargando incidencias...</div>
      </PageLayout>
    );
  }

  if (error) {
    return (
      <PageLayout title="Gestión de Incidencias" subtitle="Error">
        <div style={{ padding: '2rem', textAlign: 'center', color: '#b91c1c' }}>{error.message}</div>
      </PageLayout>
    );
  }

  const conteoPendientes = incidencias.filter((i: any) => i.estado === 'P').length;
  const conteoAtendidas = incidencias.filter((i: any) => i.estado === 'A' || i.estado === 'C').length;

  return (
    <PageLayout
      title="Gestión de Incidencias"
      subtitle="Atención de reportes de fallas, daños y mantenimiento de activos"
      actions={[
        {
          label: 'Reportar Nueva Incidencia',
          icon: '+',
          variant: 'primary',
          onClick: () => setModalAbierto(true),
        },
      ]}
    >
      {/* Tarjetas de Resumen */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '.3px' }}>Total Registradas</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#1a3c6e', marginTop: '4px' }}>{incidencias.length}</div>
        </div>

        <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ fontSize: '0.72rem', color: '#b45309', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '.3px' }}>Pendientes</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#d97706', marginTop: '4px' }}>{conteoPendientes}</div>
        </div>

        <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ fontSize: '0.72rem', color: '#15803d', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '.3px' }}>Atendidas / Cerradas</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#16a34a', marginTop: '4px' }}>{conteoAtendidas}</div>
        </div>
      </div>

      {/* Barra de Filtros y Búsqueda */}
      <div
        style={{
          background: 'var(--bg-white)',
          border: '1px solid var(--border)',
          borderRadius: '8px',
          padding: '1rem',
          marginBottom: '1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        }}
      >
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {[
            { id: 'TODOS', label: 'Todas' },
            { id: 'P', label: 'Pendientes' },
            { id: 'A', label: 'Atendidas' },
            { id: 'C', label: 'Cerradas' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFiltroEstado(tab.id)}
              style={{
                padding: '6px 12px',
                borderRadius: '4px',
                fontSize: '0.78rem',
                fontWeight: 600,
                border: '1px solid',
                borderColor: filtroEstado === tab.id ? '#1a3c6e' : '#cbd5e1',
                background: filtroEstado === tab.id ? '#1a3c6e' : '#ffffff',
                color: filtroEstado === tab.id ? '#ffffff' : '#475569',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ minWidth: '260px', flex: 1, maxWidth: '400px' }}>
          <BuscadorInteligente valor={filtroBusqueda} onCambio={v => { setFiltroBusqueda(v); setPaginaActual(1); }} placeholder="Buscar incidencia..." campo={campoIncidencia} criterios={[{ value: "todos", label: "Todos" }, { value: "activo", label: "Activo" }, { value: "funcionario", label: "Funcionario" }, { value: "descripcion", label: "Descripción" }]} onCampo={v => { setCampoIncidencia(v); setFiltroBusqueda(''); setPaginaActual(1); }} />
        </div>
      </div>

      {/* Tabla de Incidencias */}
      <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead>
            <tr style={{ background: '#f8fafc', color: '#334155', textAlign: 'left', borderBottom: '1px solid #cbd5e1' }}>
              <th style={{ padding: '10px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', width: '70px' }}>N° Inc.</th>
              <th style={{ padding: '10px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', width: '180px' }}>Activo Fijo</th>
              <th style={{ padding: '10px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', width: '180px' }}>Funcionario que Reporta</th>
              <th style={{ padding: '10px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Descripción de la Falla</th>
              <th style={{ padding: '10px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', width: '100px' }}>Fecha</th>
              <th style={{ padding: '10px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', width: '100px' }}>Estado</th>
              <th style={{ padding: '10px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', width: '120px', textAlign: 'center' }}>Acción</th>
            </tr>
          </thead>
          <tbody>
            {incidenciasFiltradas.length === 0 && (
              <tr>
                <td colSpan={7} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                  No se encontraron incidencias registradas con los criterios seleccionados.
                </td>
              </tr>
            )}
            {incidenciasPaginadas.map((inc: any) => (
              <tr key={inc.nroIncidencia} style={{ borderBottom: '1px solid #e2e8f0' }}>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontWeight: 700, color: '#1a3c6e' }}>
                  INC-{inc.nroIncidencia}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' }}>
                    {inc.nroActivo?.codActivo}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    {inc.nroActivo?.descripcion}
                  </div>
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <div style={{ fontWeight: 600, color: '#1e293b' }}>
                    {inc.idEmpleado?.nombre} {inc.idEmpleado?.apellido}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    C.I.: {inc.idEmpleado?.numeroDocumento || '-'}
                  </div>
                </td>
                <td style={{ padding: '10px 12px', color: '#1e293b' }}>
                  <div>{inc.descripcion}</div>
                  {inc.evidenciaFoto && (
                    <div style={{ marginTop: '4px' }}>
                      <a
                        href={inc.evidenciaFoto.startsWith('http') ? inc.evidenciaFoto : (inc.evidenciaFoto.startsWith('/') ? inc.evidenciaFoto : `/${inc.evidenciaFoto}`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ fontSize: '0.75rem', color: '#2563eb', textDecoration: 'underline', fontWeight: 600 }}
                      >
                        Ver Foto de Evidencia
                      </a>
                    </div>
                  )}
                  {inc.observacionAtencion && (
                    <div style={{ marginTop: '4px', fontSize: '0.74rem', color: '#0369a1', background: '#f0f9ff', padding: '2px 6px', borderRadius: '4px', display: 'inline-block' }}>
                      Nota de atención: {inc.observacionAtencion}
                    </div>
                  )}
                </td>
                <td style={{ padding: '10px 12px', color: '#64748b', fontSize: '0.78rem' }}>
                  {inc.fechaReporte || '-'}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background:
                        inc.estado === 'P'
                          ? '#fef3c7'
                          : inc.estado === 'A'
                          ? '#dcfce7'
                          : '#f1f5f9',
                      color:
                        inc.estado === 'P'
                          ? '#b45309'
                          : inc.estado === 'A'
                          ? '#15803d'
                          : '#475569',
                    }}
                  >
                    {estadoLabel[inc.estado] || inc.estado}
                  </span>
                </td>
                <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                  {inc.estado === 'P' && puedeAtender ? (
                    <button
                      onClick={() => {
                        setIncidenciaAAtender(inc);
                        setEditObs(inc.observacionAtencion || '');
                      }}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '4px',
                        background: '#1a3c6e',
                        color: '#ffffff',
                        border: 'none',
                        fontWeight: 600,
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                      }}
                    >
                      Atender
                    </button>
                  ) : (
                    <span style={{ fontSize: '0.78rem', color: '#64748b', fontFamily: 'monospace' }}>
                      {inc.fechaResolucion || inc.fechaReporte || '-'}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PaginationBar
        paginaActual={paginaSegura}
        totalPaginas={totalPaginas}
        totalRegistros={incidenciasFiltradas.length}
        mostrando={incidenciasPaginadas.length}
        etiqueta="incidencias"
        onPageChange={setPaginaActual}
      />

      {/* Modal Centrado para Atender Incidencia */}
      {incidenciaAAtender && (
        <div
          onClick={() => !atendiendo && setIncidenciaAAtender(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: '8px',
              maxWidth: '580px',
              width: '100%',
              boxShadow: '0 12px 28px rgba(0,0,0,0.2)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                background: '#0d47a1',
                color: '#ffffff',
                padding: '14px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.4px' }}>
                Atender Incidencia INC-{incidenciaAAtender.nroIncidencia}
              </h3>
              <button
                type="button"
                onClick={() => !atendiendo && setIncidenciaAAtender(null)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', fontSize: '1.2rem', cursor: 'pointer', lineHeight: 1 }}
              >
                ×
              </button>
            </div>

            <div style={{ padding: '18px 20px' }}>
              <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '12px 14px', marginBottom: '14px', fontSize: '0.84rem', color: '#1e293b' }}>
                <div style={{ marginBottom: '4px' }}>
                  <strong>Activo:</strong>{' '}
                  <span style={{ fontFamily: 'monospace', color: '#1d4ed8', fontWeight: 700 }}>{incidenciaAAtender.nroActivo?.codActivo}</span> — {incidenciaAAtender.nroActivo?.descripcion}
                </div>
                <div style={{ marginBottom: '4px' }}>
                  <strong>Reportado por:</strong> {incidenciaAAtender.idEmpleado?.nombre} {incidenciaAAtender.idEmpleado?.apellido} ({incidenciaAAtender.fechaReporte})
                </div>
                <div style={{ marginBottom: incidenciaAAtender.evidenciaFoto ? '6px' : 0 }}>
                  <strong>Detalle de la falla:</strong> {incidenciaAAtender.descripcion}
                </div>
                {incidenciaAAtender.evidenciaFoto && (
                  <div>
                    <a
                      href={incidenciaAAtender.evidenciaFoto.startsWith('http') ? incidenciaAAtender.evidenciaFoto : (incidenciaAAtender.evidenciaFoto.startsWith('/') ? incidenciaAAtender.evidenciaFoto : `/${incidenciaAAtender.evidenciaFoto}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#1d4ed8', fontWeight: 700, textDecoration: 'underline', fontSize: '0.8rem' }}
                    >
                      Ver Foto de Evidencia
                    </a>
                  </div>
                )}
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#1e293b', marginBottom: '6px' }}>
                  Observación Técnica / Resolución
                </label>
                <textarea
                  rows={3}
                  value={editObs}
                  onChange={e => setEditObs(e.target.value)}
                  placeholder="Describa el diagnóstico técnico, reparación realizada o motivo de cierre/rechazo..."
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    border: '1.5px solid #94a3b8',
                    borderRadius: '6px',
                    fontSize: '0.85rem',
                    color: '#0f172a',
                    background: '#ffffff',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                <button
                  type="button"
                  disabled={atendiendo}
                  onClick={() => handleResolverIncidencia('C')}
                  style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', background: '#dc2626', color: '#ffffff', fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer' }}
                >
                  Rechazar
                </button>
                <button
                  type="button"
                  disabled={atendiendo}
                  onClick={() => handleResolverIncidencia('A')}
                  style={{ padding: '8px 18px', borderRadius: '6px', border: 'none', background: '#16a34a', color: '#ffffff', fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer' }}
                >
                  Marcar Atendida
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Reportar Nueva Incidencia */}
      {modalAbierto && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '8px',
              maxWidth: '560px',
              width: '100%',
              boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                background: '#1a3c6e',
                color: '#ffffff',
                padding: '1rem 1.25rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.4px' }}>
                Reportar Nueva Incidencia
              </h3>
              <button
                onClick={() => setModalAbierto(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ffffff',
                  fontSize: '1.2rem',
                  cursor: 'pointer',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGuardarIncidencia} style={{ padding: '1.25rem' }}>
              {/* Selección de Activo */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Activo Fijo Afectado *
                </label>
                <div className="autocomplete-container">
                  <input
                    type="text"
                    value={searchActivoTerm}
                    onChange={e => {
                      setSearchActivoTerm(e.target.value);
                      setNroActivoSel('');
                      setShowActivoDropdown(true);
                    }}
                    onFocus={() => setShowActivoDropdown(true)}
                    onBlur={() => setTimeout(() => setShowActivoDropdown(false), 200)}
                    placeholder="Buscar activo por código o descripción..."
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      fontSize: '0.84rem',
                      background: '#f8fafc',
                    }}
                  />
                  {showActivoDropdown && (
                    <ul className="autocomplete-dropdown">
                      {activosFiltradosModal.map(a => {
                        const asig = a.inDetAsigSet?.find((d: any) => d.codAsig?.estado === 'A')?.codAsig;
                        const ofic = asig?.codOfic ? `${asig.codOfic.codDpto ? `${asig.codOfic.codDpto} - ` : ''}${asig.codOfic.desDpto}` : 'Sin asignar';
                        const emp = asig?.empleadoResponsable;
                        const cust = emp ? `${emp.nombre} ${emp.apellido}` : null;
                        return (
                        <li
                          key={a.nroActivo}
                          className="autocomplete-item"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setNroActivoSel(Number(a.nroActivo));
                            setSearchActivoTerm(`${a.codActivo} — ${a.descripcion}`);
                            if (emp?.idEmpleado && !idEmpleadoSel) {
                              setIdEmpleadoSel(Number(emp.idEmpleado));
                            }
                            setShowActivoDropdown(false);
                          }}
                        >
                          <div><strong>{a.codActivo}</strong> — {a.descripcion}</div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            Ubicación: {ofic}{cust ? ` | A cargo: ${cust}` : ''}
                          </div>
                        </li>
                        );
                      })}
                      {activosFiltradosModal.length === 0 && (
                        <li className="autocomplete-no-results">No se encontraron activos</li>
                      )}
                    </ul>
                  )}
                </div>
              </div>

              {/* Selección de Funcionario */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Funcionario que Reporta (opcional)
                </label>
                <select
                  value={idEmpleadoSel}
                  onChange={e => setIdEmpleadoSel(e.target.value ? Number(e.target.value) : '')}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    fontSize: '0.84rem',
                    background: '#f8fafc',
                  }}
                >
                  <option value="">-- Asignar automáticamente por custodio o usuario --</option>
                  {empleados.map(e => (
                    <option key={e.idEmpleado} value={e.idEmpleado}>
                      {e.nombre} {e.apellido} ({e.cargo || 'Funcionario'}) — C.I. {e.numeroDocumento || 'S/N'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Descripción de la Incidencia */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Descripción Detallada del Problema *
                </label>
                <textarea
                  value={descripcionReporte}
                  onChange={e => setDescripcionReporte(e.target.value)}
                  rows={3}
                  required
                  placeholder="Detalle la falla, rotura, desperfecto o necesidad de mantenimiento..."
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    fontSize: '0.84rem',
                    background: '#f8fafc',
                  }}
                />
              </div>

              {/* Evidencia Fotográfica */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Foto de Evidencia (Opcional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => setEvidenciaFile(e.target.files?.[0] || null)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    border: '1px dashed #94a3b8',
                    borderRadius: '6px',
                    fontSize: '0.82rem',
                    background: '#f8fafc',
                    boxSizing: 'border-box',
                  }}
                />
                {evidenciaFile && (
                  <div style={{ fontSize: '0.75rem', color: '#0f766e', marginTop: '4px', fontWeight: 600 }}>
                    Imagen seleccionada: {evidenciaFile.name}
                  </div>
                )}
              </div>

              {/* Botones de acción */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  style={{
                    padding: '8px 16px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    background: '#ffffff',
                    color: '#475569',
                    fontWeight: 600,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando || !nroActivoSel || !descripcionReporte.trim()}
                  style={{
                    padding: '8px 20px',
                    border: 'none',
                    borderRadius: '6px',
                    background: guardando || !nroActivoSel || !descripcionReporte.trim() ? '#94a3b8' : '#1a3c6e',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: guardando || !nroActivoSel || !descripcionReporte.trim() ? 'not-allowed' : 'pointer',
                  }}
                >
                  {guardando ? 'Guardando...' : 'Registrar Incidencia'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageLayout>
  );
}
