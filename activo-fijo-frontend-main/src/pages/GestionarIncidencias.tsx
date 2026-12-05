import PageLayout from '../components/ui/PageLayout';
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import { useAuth } from '../context/AuthContext';
import { TODAS_INCIDENCIAS } from '../graphql/queries';
import { ATENDER_INCIDENCIA, REPORTAR_INCIDENCIA } from '../graphql/mutations';
import { showToast } from '../utils/toast';

const GET_DATOS_MODAL_INCIDENCIA = gql`
  query GetDatosModalIncidencia {
    todosActivos(soloActivos: true) {
      nroActivo
      codActivo
      descripcion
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

  // Modal de atención de incidencia
  const [atenderInc, setAtenderInc] = useState<any>(null);
  const [editEstado, setEditEstado] = useState('A');
  const [editObs, setEditObs] = useState('');

  // Modal para reportar nueva incidencia
  const [modalAbierto, setModalAbierto] = useState(false);
  const [nroActivoSel, setNroActivoSel] = useState<number | ''>('');
  const [searchActivoTerm, setSearchActivoTerm] = useState('');
  const [showActivoDropdown, setShowActivoDropdown] = useState(false);
  const [idEmpleadoSel, setIdEmpleadoSel] = useState<number | ''>('');
  const [descripcionReporte, setDescripcionReporte] = useState('');
  const [evidenciaNota, setEvidenciaNota] = useState('');
  const [guardando, setGuardando] = useState(false);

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

      return matchEstado && (cod.includes(term) || desc.includes(term) || actDesc.includes(term) || emp.includes(term));
    });
  }, [incidencias, filtroEstado, filtroBusqueda]);

  // Filtrado predictivo de activos para el modal
  const activosFiltradosModal = useMemo(() => {
    const term = searchActivoTerm.trim().toLowerCase();
    if (!term) return activos.slice(0, 15);
    return activos
      .filter(a => a.codActivo.toLowerCase().includes(term) || a.descripcion.toLowerCase().includes(term))
      .slice(0, 15);
  }, [activos, searchActivoTerm]);

  const handleAtender = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!atenderInc || !editEstado) {
      alert('Seleccione un estado de atención.');
      return;
    }
    try {
      await atenderIncidencia({
        variables: {
          nroIncidencia: atenderInc.nroIncidencia,
          estado: editEstado,
          observacionAtencion: editObs || null,
        },
      });
      showToast('Incidencia actualizada correctamente.');
      setAtenderInc(null);
      setEditEstado('A');
      setEditObs('');
      refetch();
    } catch (err: any) {
      alert('Error al actualizar incidencia: ' + err.message);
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
      await reportarIncidenciaMutation({
        variables: {
          nroActivo: Number(nroActivoSel),
          descripcion: descripcionReporte.trim(),
          evidenciaFoto: evidenciaNota.trim() || undefined,
          idEmpleado: idEmpleadoSel ? Number(idEmpleadoSel) : undefined,
        },
      });

      showToast('Incidencia reportada correctamente.');
      setModalAbierto(false);
      setNroActivoSel('');
      setSearchActivoTerm('');
      setIdEmpleadoSel('');
      setDescripcionReporte('');
      setEvidenciaNota('');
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
          <input
            type="text"
            value={filtroBusqueda}
            onChange={e => setFiltroBusqueda(e.target.value)}
            placeholder="Buscar por activo, funcionario o descripción..."
            style={{
              width: '100%',
              padding: '7px 12px',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              fontSize: '0.82rem',
              outline: 'none',
            }}
          />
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
            {incidenciasFiltradas.map((inc: any) => (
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
                        setAtenderInc(inc);
                        setEditEstado('A');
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

      {/* Modal Centrado para Atender Incidencia */}
      {atenderInc && (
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
              maxWidth: '500px',
              width: '100%',
              boxShadow: '0 10px 25px rgba(0,0,0,0.18)',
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
                Atender Incidencia INC-{atenderInc.nroIncidencia}
              </h3>
              <button
                onClick={() => setAtenderInc(null)}
                style={{ background: 'transparent', border: 'none', color: '#ffffff', fontSize: '1.2rem', cursor: 'pointer', lineHeight: 1 }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAtender} style={{ padding: '1.25rem' }}>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '10px 12px', marginBottom: '1rem', fontSize: '0.82rem' }}>
                <div><strong>Activo:</strong> {atenderInc.nroActivo?.codActivo} — {atenderInc.nroActivo?.descripcion}</div>
                <div style={{ marginTop: '4px' }}><strong>Reporta:</strong> {atenderInc.idEmpleado?.nombre} {atenderInc.idEmpleado?.apellido}</div>
                <div style={{ marginTop: '4px', color: '#475569' }}><strong>Problema:</strong> {atenderInc.descripcion}</div>
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Resolución / Estado *
                </label>
                <select
                  value={editEstado}
                  onChange={e => setEditEstado(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.84rem', background: '#f8fafc' }}
                >
                  <option value="A">Atendida</option>
                  <option value="C">Cerrada</option>
                </select>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Observación Técnica / Detalle de Atención
                </label>
                <textarea
                  value={editObs}
                  onChange={e => setEditObs(e.target.value)}
                  rows={3}
                  placeholder="Describa la reparación, revisión o solución realizada..."
                  style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.84rem', background: '#f8fafc' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setAtenderInc(null)}
                  style={{ padding: '8px 16px', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#ffffff', color: '#475569', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{ padding: '8px 20px', border: 'none', borderRadius: '6px', background: '#1a3c6e', color: '#ffffff', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Guardar Atención
                </button>
              </div>
            </form>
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
                      {activosFiltradosModal.map(a => (
                        <li
                          key={a.nroActivo}
                          className="autocomplete-item"
                          onClick={() => {
                            setNroActivoSel(Number(a.nroActivo));
                            setSearchActivoTerm(`${a.codActivo} — ${a.descripcion}`);
                            setShowActivoDropdown(false);
                          }}
                        >
                          <strong>{a.codActivo}</strong> — {a.descripcion}
                        </li>
                      ))}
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

              {/* Evidencia o Nota */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Evidencia / Ubicación / Referencia adicional
                </label>
                <input
                  type="text"
                  value={evidenciaNota}
                  onChange={e => setEvidenciaNota(e.target.value)}
                  placeholder="Ej: Laboratorio 3, CPU no enciende tras corte eléctrico"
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
