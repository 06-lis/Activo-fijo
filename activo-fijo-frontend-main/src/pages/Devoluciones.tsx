import BuscadorInteligente, { coincideBusqueda } from '../components/ui/BuscadorInteligente';
import PageLayout from '../components/ui/PageLayout';
import PaginationBar from '../components/ui/PaginationBar';
import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import { VALIDAR_SOLVENCIA, GET_ASIGNACIONES_PAGINADAS } from '../graphql/queries';
import { REGISTRAR_DEVOLUCION } from '../graphql/mutations';
import { showToast } from '../utils/toast';

const GET_DATOS_DEVOLUCION = gql`
  query GetDatosDevolucion {
    todosEmpleados {
      idEmpleado
      nombre
      apellido
      numeroDocumento
      cargo
    }
    todosResponsables {
      codResp
      codEmp {
        idEmpleado
      }
    }
    todasDevoluciones {
      nroDevolucion
      codAsig {
        codAsig
      }
      nroActivo {
        nroActivo
        codActivo
        descripcion
      }
      idEmpleadoRecibe {
        idEmpleado
        nombre
        apellido
      }
      fechaDevolucion
      observaciones
      estado
    }
  }
`;

interface Empleado {
  idEmpleado: number;
  nombre: string;
  apellido: string;
  numeroDocumento: string;
  cargo: string;
}

interface ActivoAsignado {
  nroActivo: number;
  codActivo: string;
  descripcion: string;
  monto: number;
  codAsig: number;
  fechaAsig: string;
}

export default function Devoluciones() {
  const [searchTerm, setSearchTerm] = useState('');
  const [campoEmpleado, setCampoEmpleado] = useState('todos');
  const [empleadoSel, setEmpleadoSel] = useState<Empleado | null>(null);
  const [activosSeleccionados, setActivosSeleccionados] = useState<Set<number>>(new Set());
  const [idEmpleadoRecibe, setIdEmpleadoRecibe] = useState<string>('');
  const [fechaDevolucion, setFechaDevolucion] = useState(new Date().toISOString().split('T')[0]);
  const [observaciones, setObservaciones] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [paginaHistorial, setPaginaHistorial] = useState(1);
  const ITEMS_HISTORIAL = 8;

  const { data: baseData, loading: loadingBase, refetch: refetchBase } = useQuery(GET_DATOS_DEVOLUCION, {
    fetchPolicy: 'cache-and-network',
  });

  const { data: asigData, loading: loadingAsig, refetch: refetchAsig } = useQuery(GET_ASIGNACIONES_PAGINADAS, {
    variables: { limit: 1000, offset: 0, estado: 'A' },
    fetchPolicy: 'network-only',
  });

  const { refetch: refetchSolvencia } = useQuery(VALIDAR_SOLVENCIA, {
    variables: { idEmpleado: empleadoSel ? Number(empleadoSel.idEmpleado) : 0 },
    skip: !empleadoSel,
    fetchPolicy: 'network-only',
  });

  const [registrarDevolucion] = useMutation(REGISTRAR_DEVOLUCION);

  const empleados: Empleado[] = baseData?.todosEmpleados || [];
  const responsables = baseData?.todosResponsables || [];
  const asignacionesActivas = asigData?.todasAsignacionesPaginadas?.results || [];
  const historialDevoluciones = baseData?.todasDevoluciones || [];
  const totalPaginasHistorial = Math.max(1, Math.ceil(historialDevoluciones.length / ITEMS_HISTORIAL));
  const paginaHistorialSegura = Math.min(paginaHistorial, totalPaginasHistorial);
  const historialPaginado = historialDevoluciones.slice(
    (paginaHistorialSegura - 1) * ITEMS_HISTORIAL,
    paginaHistorialSegura * ITEMS_HISTORIAL
  );

  // Filtrado predictivo de empleados
  const empleadosFiltrados = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return [];
    return empleados.filter(e => {
      const nombreCompleto = `${e.nombre} ${e.apellido}`.toLowerCase();
      const ci = (e.numeroDocumento || '').toLowerCase();
      const cargo = (e.cargo || '').toLowerCase();
      return coincideBusqueda({ nombre: nombreCompleto, ci, cargo }, campoEmpleado, term);
    }).slice(0, 8);
  }, [searchTerm, empleados, campoEmpleado]);

  // Activos asignados actualmente al empleado seleccionado
  const activosDelEmpleado = useMemo(() => {
    if (!empleadoSel) return [];

    // Encontrar todos los codResp asociados al empleado seleccionado
    const codResps = new Set(
      responsables
        .filter((r: any) => String(r.codEmp?.idEmpleado) === String(empleadoSel.idEmpleado))
        .map((r: any) => String(r.codResp))
    );

    const activosList: ActivoAsignado[] = [];
    const vistos = new Set<number>();

    for (const asig of asignacionesActivas) {
      const esDelEmpleado =
        (asig.empleadoResponsable && String(asig.empleadoResponsable.idEmpleado) === String(empleadoSel.idEmpleado)) ||
        (asig.codResp != null && codResps.has(String(asig.codResp)));

      if (esDelEmpleado && asig.inDetAsigSet) {
        for (const det of asig.inDetAsigSet) {
          const act = det.nroActivo;
          if (act && !vistos.has(act.nroActivo)) {
            vistos.add(act.nroActivo);
            activosList.push({
              nroActivo: act.nroActivo,
              codActivo: act.codActivo,
              descripcion: act.descripcion,
              monto: act.monto || 0,
              codAsig: asig.codAsig,
              fechaAsig: asig.fechaAsig,
            });
          }
        }
      }
    }

    return activosList;
  }, [empleadoSel, responsables, asignacionesActivas]);

  const handleSelectEmpleado = (emp: Empleado) => {
    setEmpleadoSel(emp);
    setSearchTerm(`${emp.nombre} ${emp.apellido}`);
    setActivosSeleccionados(new Set());
    if (!idEmpleadoRecibe && empleados.length > 0) {
      // Preseleccionar como receptor al primer empleado que no sea el mismo
      const otro = empleados.find(e => e.idEmpleado !== emp.idEmpleado) || empleados[0];
      setIdEmpleadoRecibe(String(otro.idEmpleado));
    }
  };

  const handleLimpiarEmpleado = () => {
    setEmpleadoSel(null);
    setSearchTerm('');
    setActivosSeleccionados(new Set());
  };

  const toggleActivo = (nroActivo: number) => {
    setActivosSeleccionados(prev => {
      const next = new Set(prev);
      if (next.has(nroActivo)) next.delete(nroActivo);
      else next.add(nroActivo);
      return next;
    });
  };

  const toggleTodos = () => {
    if (activosSeleccionados.size === activosDelEmpleado.length) {
      setActivosSeleccionados(new Set());
    } else {
      setActivosSeleccionados(new Set(activosDelEmpleado.map(a => a.nroActivo)));
    }
  };

  const handleRegistrar = async () => {
    if (!empleadoSel) {
      alert('Seleccione un funcionario.');
      return;
    }
    if (activosSeleccionados.size === 0) {
      alert('Seleccione al menos un activo para registrar su devolución.');
      return;
    }
    if (!idEmpleadoRecibe) {
      alert('Seleccione el funcionario de Activo Fijo que recibe los bienes.');
      return;
    }

    setGuardando(true);
    try {
      const activosARegistrar = activosDelEmpleado.filter(a => activosSeleccionados.has(a.nroActivo));

      for (const item of activosARegistrar) {
        await registrarDevolucion({
          variables: {
            codAsig: Number(item.codAsig),
            nroActivo: Number(item.nroActivo),
            idEmpleadoRecibe: Number(idEmpleadoRecibe),
            fechaDevolucion: fechaDevolucion || null,
            observaciones: observaciones || undefined,
          },
        });
      }

      showToast(`Devolución registrada correctamente (${activosARegistrar.length} activo/s devuelto/s).`);
      setActivosSeleccionados(new Set());
      setObservaciones('');
      await Promise.all([refetchBase(), refetchAsig(), refetchSolvencia()]);
    } catch (err: any) {
      alert('Error al registrar la devolución: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <PageLayout
      title="Devolución de Activos"
      subtitle="Recepción de bienes y descargo de responsabilidad"
      actions={[
      ]}
    >
      {/* Paso 1: Búsqueda predictiva de Funcionario */}
      <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1.25rem', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <h3 style={{ fontSize: '0.85rem', color: '#1a3c6e', textTransform: 'uppercase', letterSpacing: '.4px', margin: '0 0 0.75rem 0', fontWeight: 700 }}>
          1. Buscar Funcionario Responsable
        </h3>
        <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 10px 0' }}>
          Escriba el nombre, apellido o número de carnet (C.I.) del funcionario que devuelve los activos.
        </p>

        <div style={{ position: 'relative', maxWidth: '600px' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <BuscadorInteligente valor={searchTerm} onCambio={v => { setSearchTerm(v); }} placeholder="Buscar funcionario..." campo={campoEmpleado} criterios={[{ value: "todos", label: "Todos" }, { value: "nombre", label: "Nombre" }, { value: "ci", label: "C.I." }, { value: "cargo", label: "Cargo" }]} onCampo={v => { setCampoEmpleado(v); handleLimpiarEmpleado(); }} onLimpiar={handleLimpiarEmpleado} />
            {empleadoSel && (
              <button
                onClick={handleLimpiarEmpleado}
                style={{
                  padding: '9px 16px',
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  color: '#475569',
                  fontWeight: 600,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                Limpiar
              </button>
            )}
          </div>

          {/* Menú flotante de resultados predictivos */}
          {!empleadoSel && empleadosFiltrados.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                marginTop: '4px',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                boxShadow: '0 6px 16px rgba(0,0,0,0.12)',
                zIndex: 50,
                maxHeight: '260px',
                overflowY: 'auto',
              }}
            >
              {empleadosFiltrados.map(emp => (
                <div
                  key={emp.idEmpleado}
                  onClick={() => handleSelectEmpleado(emp)}
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid #f1f5f9',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.84rem',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#ffffff')}
                >
                  <div>
                    <span style={{ fontWeight: 700, color: '#1a3c6e' }}>
                      {emp.nombre} {emp.apellido}
                    </span>
                    <span style={{ color: '#64748b', marginLeft: '10px', fontSize: '0.78rem' }}>
                      C.I.: {emp.numeroDocumento || 'S/N'}
                    </span>
                  </div>
                  <span style={{ color: '#475569', fontSize: '0.76rem', background: '#e2e8f0', padding: '2px 8px', borderRadius: '4px' }}>
                    {emp.cargo || 'Funcionario'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tarjeta de funcionario seleccionado */}
        {empleadoSel && (
          <div
            style={{
              marginTop: '1rem',
              padding: '1rem',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '6px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#1a3c6e' }}>
                {empleadoSel.nombre} {empleadoSel.apellido}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '3px' }}>
                C.I.: <strong>{empleadoSel.numeroDocumento || 'No registrado'}</strong> | Cargo:{' '}
                <strong>{empleadoSel.cargo || 'Funcionario'}</strong>
              </div>
            </div>
            <div>
              <span
                style={{
                  display: 'inline-block',
                  padding: '4px 12px',
                  borderRadius: '20px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  background: activosDelEmpleado.length === 0 ? '#dcfce7' : '#fef3c7',
                  color: activosDelEmpleado.length === 0 ? '#15803d' : '#b45309',
                  border: `1px solid ${activosDelEmpleado.length === 0 ? '#86efac' : '#fde68a'}`,
                }}
              >
                {activosDelEmpleado.length === 0
                  ? 'Solvente (0 activos asignados)'
                  : `${activosDelEmpleado.length} activo(s) bajo su custodia`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Paso 2: Lista de Activos Asignados */}
      {empleadoSel && (
        <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1.25rem', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '8px' }}>
            <h3 style={{ fontSize: '0.85rem', color: '#1a3c6e', textTransform: 'uppercase', letterSpacing: '.4px', margin: 0, fontWeight: 700 }}>
              2. Seleccionar Activos a Devolver
            </h3>
            {activosDelEmpleado.length > 0 && (
              <button
                onClick={toggleTodos}
                style={{
                  padding: '5px 12px',
                  fontSize: '0.76rem',
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: '4px',
                  color: '#334155',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {activosSeleccionados.size === activosDelEmpleado.length ? 'Deseleccionar todos' : 'Seleccionar todos'}
              </button>
            )}
          </div>

          {loadingAsig ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>Cargando activos asignados...</div>
          ) : activosDelEmpleado.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', background: '#f8fafc', borderRadius: '6px', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '0.85rem' }}>
              El funcionario no registra activos asignados vigentes. Cumple las condiciones para solicitar el <strong>Certificado de Liberación</strong>.
            </div>
          ) : (
            <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #cbd5e1', textAlign: 'left', color: '#475569' }}>
                    <th style={{ padding: '8px 12px', width: '40px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={activosSeleccionados.size === activosDelEmpleado.length && activosDelEmpleado.length > 0}
                        onChange={toggleTodos}
                      />
                    </th>
                    <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Código Activo</th>
                    <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Descripción</th>
                    <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>N° Asignación</th>
                    <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Fecha Asig.</th>
                    <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', textAlign: 'right' }}>Valor (Bs.)</th>
                  </tr>
                </thead>
                <tbody>
                  {activosDelEmpleado.map(item => {
                    const seleccionado = activosSeleccionados.has(item.nroActivo);
                    return (
                      <tr
                        key={item.nroActivo}
                        onClick={() => toggleActivo(item.nroActivo)}
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          backgroundColor: seleccionado ? '#eff6ff' : '#ffffff',
                          cursor: 'pointer',
                        }}
                      >
                        <td style={{ padding: '8px 12px', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={seleccionado}
                            onChange={() => toggleActivo(item.nroActivo)}
                          />
                        </td>
                        <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontWeight: 700, color: '#1a3c6e' }}>
                          {item.codActivo}
                        </td>
                        <td style={{ padding: '8px 12px', color: '#1e293b' }}>
                          {item.descripcion}
                        </td>
                        <td style={{ padding: '8px 12px', color: '#64748b' }}>
                          ASIG-{item.codAsig}
                        </td>
                        <td style={{ padding: '8px 12px', color: '#64748b' }}>
                          {item.fechaAsig || '-'}
                        </td>
                        <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                          Bs. {Number(item.monto).toLocaleString('es-BO', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activosDelEmpleado.length > 0 && (
            <div style={{ marginTop: '10px', fontSize: '0.8rem', color: '#475569' }}>
              Seleccionados: <strong>{activosSeleccionados.size}</strong> de {activosDelEmpleado.length} activo(s).
            </div>
          )}
        </div>
      )}

      {/* Paso 3: Registrar Recepción */}
      {empleadoSel && activosDelEmpleado.length > 0 && (
        <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1.25rem', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <h3 style={{ fontSize: '0.85rem', color: '#1a3c6e', textTransform: 'uppercase', letterSpacing: '.4px', margin: '0 0 1rem 0', fontWeight: 700 }}>
            3. Datos de Recepción de Bienes
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                Funcionario que recibe los bienes *
              </label>
              <select
                value={idEmpleadoRecibe}
                onChange={e => setIdEmpleadoRecibe(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.85rem', background: '#f8fafc' }}
              >
                <option value="">-- Seleccionar receptor --</option>
                {empleados.map(emp => (
                  <option key={emp.idEmpleado} value={emp.idEmpleado}>
                    {emp.nombre} {emp.apellido} ({emp.cargo || 'Funcionario'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                Fecha de devolución *
              </label>
              <input
                type="date"
                value={fechaDevolucion}
                onChange={e => setFechaDevolucion(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.85rem', background: '#f8fafc' }}
              />
            </div>

            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                Observaciones / Estado físico de los bienes
              </label>
              <textarea
                value={observaciones}
                onChange={e => setObservaciones(e.target.value)}
                rows={2}
                placeholder="Detalle el estado general en el que se reciben los activos (ej. buen estado, completo con accesorios)..."
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.85rem', background: '#f8fafc' }}
              />
            </div>
          </div>

          <div style={{ marginTop: '1.25rem' }}>
            <button
              onClick={handleRegistrar}
              disabled={guardando || activosSeleccionados.size === 0 || !idEmpleadoRecibe}
              style={{
                padding: '10px 24px',
                border: 'none',
                borderRadius: '6px',
                background: guardando || activosSeleccionados.size === 0 || !idEmpleadoRecibe ? '#94a3b8' : '#1a3c6e',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.86rem',
                cursor: guardando || activosSeleccionados.size === 0 || !idEmpleadoRecibe ? 'not-allowed' : 'pointer',
              }}
            >
              {guardando ? 'Registrando devolución...' : `Registrar Devolución (${activosSeleccionados.size})`}
            </button>
          </div>
        </div>
      )}

      {/* Historial de Devoluciones */}
      <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <h3 style={{ fontSize: '0.85rem', color: '#1a3c6e', textTransform: 'uppercase', letterSpacing: '.4px', margin: '0 0 0.75rem 0', fontWeight: 700 }}>
          Historial de Devoluciones Registradas
        </h3>

        {loadingBase ? (
          <div style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Cargando registros...</div>
        ) : historialDevoluciones.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.82rem' }}>
            Aún no se han registrado devoluciones de activos en el sistema.
          </div>
        ) : (
          <>
          <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #cbd5e1', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>N° Dev.</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Activo</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Recibido Por</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Fecha</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Observaciones</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {historialPaginado.map((dev: any) => (
                  <tr key={dev.nroDevolucion} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontWeight: 700, color: '#1a3c6e' }}>
                      DEV-{dev.nroDevolucion}
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{dev.nroActivo?.codActivo}</span>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{dev.nroActivo?.descripcion}</div>
                    </td>
                    <td style={{ padding: '8px 12px', color: '#334155' }}>
                      {dev.idEmpleadoRecibe ? `${dev.idEmpleadoRecibe.nombre} ${dev.idEmpleadoRecibe.apellido}` : '-'}
                    </td>
                    <td style={{ padding: '8px 12px', color: '#64748b' }}>
                      {dev.fechaDevolucion || '-'}
                    </td>
                    <td style={{ padding: '8px 12px', color: '#475569', fontSize: '0.8rem' }}>
                      {dev.observaciones || 'Sin observaciones'}
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 700, background: '#dcfce7', color: '#15803d' }}>
                        Devuelto
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            paginaActual={paginaHistorialSegura}
            totalPaginas={totalPaginasHistorial}
            totalRegistros={historialDevoluciones.length}
            mostrando={historialPaginado.length}
            etiqueta="devoluciones"
            onPageChange={setPaginaHistorial}
          />
          </>
        )}
      </div>
    </PageLayout>
  );
}
