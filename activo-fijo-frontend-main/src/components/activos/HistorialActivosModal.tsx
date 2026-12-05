
import React, { useState } from 'react';
import { gql, useQuery } from '@apollo/client';
import Pagination from '../ui/Pagination';

const GET_HISTORIAL_ACTIVOS = gql`
  query HistorialActivos(
    $limit: Int
    $offset: Int
    $search: String
    $estado: String
    $periodo: String
    $fecha: Date
  ) {
    historialActivosPaginados(
      limit: $limit
      offset: $offset
      search: $search
      estado: $estado
      periodo: $periodo
      fecha: $fecha
    ) {
      totalCount
      results {
        nroActivo
        codActivo
        descripcion
        fechaRegistro
        aB
      }
    }
  }
`;

const formatoFecha = (fecha: string | null) => {
  if (!fecha) return 'Sin fecha de registro';

  return new Date(fecha).toLocaleDateString('es-BO', {
    timeZone: 'America/La_Paz',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
};

const campo: React.CSSProperties = {
  height: '38px',
  padding: '0 10px',
  border: '1px solid #cbd5e1',
  borderRadius: '4px',
  background: '#fff',
  color: '#334155'
};

export default function HistorialActivosModal({
  onClose
}: {
  onClose: () => void;
}) {
  const [pagina, setPagina] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('todos');
  const [periodo, setPeriodo] = useState('todos');
  const [fecha, setFecha] = useState('');

  const porPagina = 20;

  const requiereFecha = ['dia', 'mes', 'anio'].includes(periodo);

  const fechaConsulta =
    periodo === 'mes' && fecha
      ? `${fecha}-01`
      : periodo === 'anio' && fecha
        ? `${fecha}-01-01`
        : fecha || null;

  const fechaValida = periodo === 'anio'
    ? /^\d{4}$/.test(fecha) && Number(fecha) >= 1900
    : Boolean(fecha);

  const esperandoFecha = requiereFecha && !fechaValida;

  const { data, previousData, loading, error } = useQuery(
    GET_HISTORIAL_ACTIVOS,
    {
      variables: {
        limit: porPagina,
        offset: (pagina - 1) * porPagina,
        search: busqueda.trim() || null,
        estado,
        periodo,
        fecha: requiereFecha ? fechaConsulta : null
      },
      skip: esperandoFecha,
      fetchPolicy: 'network-only'
    }
  );

  const resultados = (data || previousData)?.historialActivosPaginados;
  const activos = resultados?.results || [];
  const total = resultados?.totalCount || 0;

  const limpiar = () => {
    setBusqueda('');
    setEstado('todos');
    setPeriodo('todos');
    setFecha('');
    setPagina(1);
  };

  return (
    <div className="modal-overlay">
      <div
        className="modal modal-lg"
        role="dialog"
        aria-modal="true"
        aria-label="Historial general de activos"
        style={{
          width: '95%',
          maxWidth: '1450px',
          height: '92vh',
          maxHeight: '92vh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        <div className="modal-title">
          <span>HISTORIAL GENERAL DE ACTIVOS FIJOS</span>
          <button
            className="modal-close"
            onClick={onClose}
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
          <div style={{
            color: '#64748b',
            fontSize: '13px',
            marginBottom: '10px'
          }}>
            Consulta de activos registrados, vigentes
            y dados de baja.
          </div>

          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: '12px',
            padding: '14px',
            background: '#f1f5f9',
            border: '1px solid #dbe3ed',
            borderRadius: '5px',
            marginBottom: '10px'
          }}>
            <label style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '5px'
            }}>
              Período
              <select
                style={campo}
                value={periodo}
                onChange={e => {
                  setPeriodo(e.target.value);
                  setFecha('');
                  setPagina(1);
                }}
              >
                <option value="todos">Todos</option>
                <option value="dia">Por día</option>
                <option value="mes">Por mes</option>
                <option value="anio">Por año</option>
                <option value="sin_fecha">Sin fecha</option>
              </select>
            </label>

            {requiereFecha && (
              <label style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '5px'
              }}>
                {periodo === 'anio' ? 'Año' : 'Fecha'}
                <input
                  style={campo}
                  type={
                    periodo === 'dia'
                      ? 'date'
                      : periodo === 'mes'
                        ? 'month'
                        : 'number'
                  }
                  min={periodo === 'anio' ? 1900 : undefined}
                  max={periodo === 'anio' ? 9999 : undefined}
                  placeholder="2026"
                  value={fecha}
                  onChange={e => {
                    setFecha(e.target.value);
                    setPagina(1);
                  }}
                />
              </label>
            )}

            <label style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '5px'
            }}>
              Estado
              <select
                style={campo}
                value={estado}
                onChange={e => {
                  setEstado(e.target.value);
                  setPagina(1);
                }}
              >
                <option value="todos">Todos</option>
                <option value="vigentes">Vigentes</option>
                <option value="bajas">Dados de baja</option>
              </select>
            </label>

            <label style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '5px',
              flex: '1 1 230px'
            }}>
              Buscar activo
              <input
                style={campo}
                placeholder="Código o descripción..."
                value={busqueda}
                onChange={e => {
                  setBusqueda(e.target.value);
                  setPagina(1);
                }}
              />
            </label>

            <button
              className="btn btn-secondary"
              onClick={limpiar}
              style={{ height: '38px' }}
            >
              Limpiar filtros
            </button>
          </div>

          {esperandoFecha ? (
            <p>Seleccione una fecha para consultar.</p>
          ) : loading && !resultados ? (
            <p>Cargando historial...</p>
          ) : error ? (
            <div className="error">
              No se pudo cargar el historial: {error.message}
            </div>
          ) : (
            <>
              <div style={{
                overflow: 'auto',
                flex: '1 1 auto',
                minHeight: 0,
                maxHeight: 'none',
                opacity: loading ? 0.65 : 1,
                transition: 'opacity 150ms ease',
                border: '1px solid #cbd5e1'
              }}>
                <table style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '13px'
                }}>
                  <thead style={{
                    background: '#1a3c6e',
                    color: '#fff',
                    position: 'sticky',
                    top: 0
                  }}>
                    <tr>
                      {[
                        'Nro.',
                        'Código del activo',
                        'Descripción',
                        'Fecha de registro',
                        'Estado'
                      ].map(titulo => (
                        <th
                          key={titulo}
                          style={{
                            padding: '9px 12px',
                            textAlign: 'left'
                          }}
                        >
                          {titulo}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {activos.map((a: any, i: number) => (
                      <tr
                        key={a.nroActivo}
                        style={{
                          background: i % 2 === 0
                            ? '#fff'
                            : '#f8fafc',
                          borderBottom: '1px solid #e2e8f0'
                        }}
                      >
                        <td style={{ padding: '6px 10px' }}>
                          {a.nroActivo}
                        </td>

                        <td style={{
                          padding: '6px 10px',
                          fontWeight: 700,
                          color: '#1a3c6e',
                          whiteSpace: 'nowrap'
                        }}>
                          {a.codActivo}
                        </td>

                        <td style={{ padding: '6px 10px' }}>
                          {a.descripcion}
                        </td>

                        <td style={{
                          padding: '6px 10px',
                          color: a.fechaRegistro
                            ? '#334155'
                            : '#94a3b8'
                        }}>
                          {formatoFecha(a.fechaRegistro)}
                        </td>

                        <td style={{ padding: '6px 10px' }}>
                          <span style={{
                            display: 'inline-block',
                            padding: '4px 9px',
                            borderRadius: '4px',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            background: a.aB === 'B'
                              ? '#fee2e2'
                              : '#dcfce7',
                            color: a.aB === 'B'
                              ? '#991b1b'
                              : '#166534'
                          }}>
                            {a.aB === 'B'
                              ? 'Dado de baja'
                              : 'Vigente'}
                          </span>
                        </td>
                      </tr>
                    ))}

                    {activos.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          style={{
                            padding: '25px',
                            textAlign: 'center',
                            color: '#64748b'
                          }}
                        >
                          No se encontraron activos.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <Pagination
                pagina={pagina}
                totalRegistros={total}
                porPagina={porPagina}
                onPaginaChange={n => { if (!loading) setPagina(n); }}
              />
            </>
          )}

          <div style={{
            marginTop: '12px',
            color: '#64748b',
            fontSize: '12px'
          }}>
            Las fechas corresponden al registro original
            del activo. Los bienes sin auditoría de creación
            se muestran sin fecha de registro.
          </div>

          <div style={{
            display: 'flex',
            justifyContent: 'flex-end',
            marginTop: '16px'
          }}>
            <button
              className="btn btn-secondary"
              onClick={onClose}
            >
              CERRAR
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
