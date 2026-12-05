import PaginationBar from '../components/ui/PaginationBar';
import { createPortal } from 'react-dom';
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import PageLayout from '../components/ui/PageLayout';
import { useAuth } from '../context/AuthContext';
import { UagrmCrest, FICHA_CSS } from '../components/activos/FichaTecnicaModal';

const GET_INMUEBLES = gql`
  query GetInmuebles($search: String) {
    todosInmuebles(search: $search) {
      nroActivo {
        nroActivo
        codActivo
        descripcion
        monto
        fecAdqui
      }
      uv
      manzana
      lote
      codCatastral
      tipologiaConstructiva
      patologias
    }
  }
`;

const GET_ACTIVOS_SELECT = gql`
  query GetActivosParaInmuebles {todosActivos(soloActivos: true, tipoFicha: "INMUEBLE") {
      nroActivo
      codActivo
      descripcion
    }
  }
`;

const GUARDAR_INMUEBLE = gql`
  mutation GuardarInmueble(
    $nroActivo: Int!, $uv: String, $manzana: String, $lote: String,
    $codCatastral: String, $tipologiaConstructiva: String, $patologias: String
  ) {
    guardarInmueble(
      nroActivo: $nroActivo, uv: $uv, manzana: $manzana, lote: $lote,
      codCatastral: $codCatastral, tipologiaConstructiva: $tipologiaConstructiva,
      patologias: $patologias
    ) {
      inmueble {
        nroActivo { nroActivo }
        uv
      }
    }
  }
`;

const VACIO = {
  nroActivo: '', uv: '', manzana: '', lote: '',
  codCatastral: '', tipologiaConstructiva: '', patologias: '',
};

export default function Inmuebles() {
  const { user } = useAuth();
  const puedeEditar = user?.esAdmin || user?.permisos.includes('editar_activo');

  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const porPagina = 8;

  useEffect(() => { setPagina(1); }, [busqueda]);
  const [form, setForm] = useState<any>(null);
  const [editando, setEditando] = useState(false);
  const [filtroActivo, setFiltroActivo] = useState('');
  const [showActivoDropdown, setShowActivoDropdown] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [selectedInmueble, setSelectedInmueble] = useState<any>(null);
  const [printTarget, setPrintTarget] = useState<any>(null);

  const handlePrint = (i: any) => {
    setPrintTarget(i);
  };

  useEffect(() => {
    if (!printTarget) return;
    const finalizar = () => setPrintTarget(null);
    window.addEventListener('afterprint', finalizar);
    const timer = setTimeout(() => window.print(), 500);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', finalizar);
    };
  }, [printTarget]);

  const { data, loading, error, refetch } = useQuery(GET_INMUEBLES, {
    variables: { search: busqueda.trim() || null },
    fetchPolicy: 'network-only',
  });
  const { data: dataActivos, refetch: refetchActivos } = useQuery(GET_ACTIVOS_SELECT, {
    fetchPolicy: 'network-only',
  });
  const [guardarInmueble] = useMutation(GUARDAR_INMUEBLE);

  const inmuebles: any[] = useMemo(() => data?.todosInmuebles || [], [data]);

  const totalPaginas = Math.max(1, Math.ceil(inmuebles.length / porPagina));
  const paginaActual = Math.min(pagina, totalPaginas);
  const inmueblesPaginados = inmuebles.slice((paginaActual - 1) * porPagina, paginaActual * porPagina);

  const activosFiltrados = useMemo(() => {
    const texto = filtroActivo.trim().toLowerCase();
    const lista: any[] = dataActivos?.todosActivos || [];
    const registrados = new Set(inmuebles.map((i: any) => String(i.nroActivo?.nroActivo)));
    const disponibles = editando
      ? lista
      : lista.filter((a: any) => !registrados.has(String(a.nroActivo)));
    if (!texto) return disponibles;
    return disponibles.filter((a: any) =>
      `${a.codActivo} ${a.descripcion}`.toLowerCase().includes(texto)
    );
  }, [dataActivos, inmuebles, editando, filtroActivo]);

  const cambiar = (campo: string, valor: string) =>
    setForm((prev: any) => ({ ...prev, [campo]: valor }));

  const abrirNueva = () => {
    refetchActivos();
    setEditando(false);
    setFiltroActivo('');
    setShowActivoDropdown(false);
    setForm({ ...VACIO });
  };

  const abrirEditar = (i: any) => {
    setEditando(true);
    setFiltroActivo(`${i.nroActivo?.codActivo || ''} — ${i.nroActivo?.descripcion || ''}`);
    setShowActivoDropdown(false);
    setForm({
      nroActivo: String(i.nroActivo?.nroActivo ?? ''),
      uv: i.uv || '',
      manzana: i.manzana || '',
      lote: i.lote || '',
      codCatastral: i.codCatastral || '',
      tipologiaConstructiva: i.tipologiaConstructiva || '',
      patologias: i.patologias || '',
    });
  };

  const guardar = async () => {
    if (!form?.nroActivo) {
      alert('Selecciona el activo al que pertenece el inmueble.');
      return;
    }
    setGuardando(true);
    try {
      await guardarInmueble({
        variables: {
          nroActivo: Number(form.nroActivo),
          uv: form.uv || null,
          manzana: form.manzana || null,
          lote: form.lote || null,
          codCatastral: form.codCatastral || null,
          tipologiaConstructiva: form.tipologiaConstructiva || null,
          patologias: form.patologias || null,
        },
      });
      alert('Ficha de inmueble guardada correctamente');
      setForm(null);
      await Promise.all([refetch(), refetchActivos()]);
    } catch (err: any) {
      alert('Error al guardar: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  if (error) return <div className="error">Error: {error.message}</div>;

  return (
    <PageLayout title="Ficha de Inmuebles e Inspección Técnica (I.T.E.)">
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        padding: '12px',
        background: '#f8fafc'
      }}>
        <input
          type="text"
          className="search-input"
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar por código, descripción, UV, manzana, lote o código catastral..."
          style={{
           width: '600px',
maxWidth: '100%',
flex: '0 1 600px',
            height: '40px',
            padding: '0 12px',
            fontSize: '14px',
            border: '1px solid #94a9bf',
            borderRadius: '4px',
            boxSizing: 'border-box'
          }}
        />

        {puedeEditar && (
<button
  onClick={abrirNueva}
  style={{
    height: '40px',
    padding: '0 18px',
    background: '#1a3c6e',
    color: '#ffffff',
    border: '1px solid #1a3c6e',
    borderRadius: '4px',
    fontSize: '13px',
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    flexShrink: 0
  }}
>
  + Nueva ficha
</button>
        )}
      </div>
      <div className="table-container" style={{ overflowX: 'auto' }}>
        {loading && !data ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>Cargando fichas...</div>
        ) : inmuebles.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
            No hay fichas de inmuebles registradas.
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Descripción</th>
                <th>UV</th>
                <th>Manzana</th>
                <th>Lote</th>
                <th>Cód. Catastral</th>
                <th>Tipología</th>
                <th>Patologías</th>
                <th style={{ width: '160px', textAlign: 'center' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {inmueblesPaginados.map((i: any) => (
                <tr key={i.nroActivo?.nroActivo}>
                  <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--navy)' }}>{i.nroActivo?.codActivo}</td>
                  <td>{i.nroActivo?.descripcion}</td>
                  <td>{i.uv || '-'}</td>
                  <td>{i.manzana || '-'}</td>
                  <td>{i.lote || '-'}</td>
                  <td style={{ fontFamily: 'monospace' }}>{i.codCatastral || '-'}</td>
                  <td>{i.tipologiaConstructiva || '-'}</td>
                  <td style={{ maxWidth: '18rem' }}>{i.patologias || '-'}</td>
                  <td style={{ textAlign: 'center' }}>
                    <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '3px 6px', fontSize: '0.75rem' }}
                        onClick={() => setSelectedInmueble(i)}
                        title="Ver Ficha Técnica de Inmueble"
                      >
                        Ver
                      </button>
                      {puedeEditar && (
                        <button
                          className="btn btn-warning btn-sm"
                          style={{ padding: '3px 6px', fontSize: '0.75rem' }}
                          onClick={() => abrirEditar(i)}
                          title="Editar Ficha"
                        >
                          Editar
                        </button>
                      )}
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ padding: '3px 6px', fontSize: '0.75rem' }}
                        onClick={() => handlePrint(i)}
                        title="Imprimir Ficha"
                      >
                        Imp.
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <PaginationBar
        paginaActual={paginaActual}
        totalPaginas={totalPaginas}
        totalRegistros={inmuebles.length}
        mostrando={inmueblesPaginados.length}
        etiqueta="inmuebles"
        onPageChange={setPagina}
      />

      {/* MODAL FLOTANTE PARA CREAR / EDITAR FICHA DE INMUEBLE */}
      {form && (
        <div className="modal-overlay">
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-title">
              <span>{editando ? 'Editar Ficha de Inmueble' : 'Nueva Ficha de Inmueble'}</span>
              <button className="modal-close" onClick={() => setForm(null)} disabled={guardando}>✕</button>
            </div>

            <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
              <div className="section-bar" style={{ marginBottom: '0.75rem' }}>1. Activo Inmueble</div>
              <div className="form-group form-group-full">
                <label>Activo (Inmueble) *</label>
                {editando ? (
                  <input
                    type="text"
                    value={filtroActivo}
                    disabled
                  />
                ) : (
                  <div className="autocomplete-container">
                    <input
                      type="text"
                      value={filtroActivo}
                      onChange={e => {
                        setFiltroActivo(e.target.value);
                        cambiar('nroActivo', '');
                        setShowActivoDropdown(true);
                      }}
                      onFocus={() => setShowActivoDropdown(true)}
                      onBlur={() => setTimeout(() => setShowActivoDropdown(false), 200)}
                      placeholder="Buscar activo por código o descripción..."
                    />
                    {showActivoDropdown && (
                      <ul className="autocomplete-dropdown">
                        {activosFiltrados.slice(0, 30).map((a: any) => (
                          <li
                            key={a.nroActivo}
                            className="autocomplete-item"
                            onClick={() => {
                              cambiar('nroActivo', String(a.nroActivo));
                              setFiltroActivo(`${a.codActivo} — ${a.descripcion}`);
                              setShowActivoDropdown(false);
                            }}
                          >
                            <strong>{a.codActivo}</strong> — {a.descripcion}
                          </li>
                        ))}
                        {activosFiltrados.length === 0 && (
                          <li className="autocomplete-no-results">No se encontraron activos disponibles</li>
                        )}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="section-bar" style={{ margin: '1rem 0 0.75rem' }}>2. Datos Catastrales</div>
              <div className="form-grid">
                <div className="form-group">
                  <label>UV (Unidad Vecinal)</label>
                  <input type="text" value={form.uv || ''} onChange={e => cambiar('uv', e.target.value)} placeholder="Ej: 24" />
                </div>
                <div className="form-group">
                  <label>Manzana</label>
                  <input type="text" value={form.manzana || ''} onChange={e => cambiar('manzana', e.target.value)} placeholder="Ej: 08" />
                </div>
                <div className="form-group">
                  <label>Lote</label>
                  <input type="text" value={form.lote || ''} onChange={e => cambiar('lote', e.target.value)} placeholder="Ej: 02" />
                </div>
                <div className="form-group">
                  <label>Código Catastral</label>
                  <input type="text" value={form.codCatastral || ''} onChange={e => cambiar('codCatastral', e.target.value)} placeholder="Ej: 07-024-008-002" />
                </div>
              </div>

              <div className="section-bar" style={{ margin: '1rem 0 0.75rem' }}>3. Inspección Técnica (I.T.E.)</div>
              <div className="form-group form-group-full">
                <label>Tipología Constructiva</label>
                <input
                  type="text"
                  value={form.tipologiaConstructiva || ''}
                  onChange={e => cambiar('tipologiaConstructiva', e.target.value)}
                  placeholder="Ej: Estructura metálica reticulada, hormigón armado..."
                />
              </div>
              <div className="form-group form-group-full">
                <label>Patologías Detectadas (Inspección Técnica)</label>
                <textarea
                  value={form.patologias || ''}
                  onChange={e => cambiar('patologias', e.target.value)}
                  rows={4}
                  placeholder="Describa fisuras, filtraciones, oxidación u observaciones de la inspección..."
                />
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setForm(null)} disabled={guardando}>
                Cancelar
              </button>
              <button className="btn btn-primary" onClick={guardar} disabled={guardando}>
                {guardando ? 'Guardando...' : 'Guardar Ficha'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL VER FICHA TÉCNICA DE INMUEBLE */}
      {selectedInmueble && (
        <div className="modal-overlay">
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-title">
              <span>Ficha Técnica de Inmueble (I.T.E.)</span>
              <button className="modal-close" onClick={() => setSelectedInmueble(null)}>✕</button>
            </div>

            <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '1rem', overflowY: 'auto' }}>
                <PrintableInmuebleSheet inmueble={selectedInmueble} />
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn btn-primary" onClick={() => handlePrint(selectedInmueble)}>
                Imprimir Ficha
              </button>
              <button className="btn btn-secondary" onClick={() => setSelectedInmueble(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONTENEDOR OCULTO PARA IMPRESIÓN */}
      {printTarget && createPortal(
        <div id="inmueble-print-root" className="print-container"><style>{`#inmueble-print-root { display: none; } @media print { body:has(#inmueble-print-root) > *:not(#inmueble-print-root) { display: none !important; } html, body { background: white !important; height: auto !important; overflow: visible !important; } #inmueble-print-root { display: block !important; position: static !important; width: 100% !important; margin: 0 !important; padding: 0 !important; background: white !important; color: black !important; } #inmueble-print-root * { visibility: visible !important; } }`}</style>
          <PrintableInmuebleSheet inmueble={printTarget} />
        </div>,
        document.body
      )}
    </PageLayout>
  );
}

function PrintableInmuebleSheet({ inmueble }: { inmueble: any }) {
  const i = inmueble;
  return (
    <div className="ft-sheet" style={{ maxWidth: '790px', margin: '0 auto' }}>
      <style>{FICHA_CSS}</style>
      <header className="ft-header">
        <div className="ft-head-left">
          <UagrmCrest />
          <div>
            <div className="ft-uni">UNIVERSIDAD AUTÓNOMA GABRIEL RENÉ MORENO</div>
            <div className="ft-dir">Dirección Universitaria de Activos Fijos</div>
            <div className="ft-system">Sistema de Administración de Bienes y Activos Fijos · VSIAF 2.0</div>
            <div className="ft-loc">Santa Cruz de la Sierra — Bolivia</div>
          </div>
        </div>
        <div style={{ textAlign: 'right', border: '1px solid #cbd5e1', padding: '6px 12px', borderRadius: '4px', background: '#f8fafc' }}>
          <div style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Código Catastral</div>
          <div style={{ fontFamily: 'monospace', fontSize: '13px', fontWeight: 800, color: '#0f294a', letterSpacing: '0.4px' }}>
            {i.codCatastral || 'SIN CÓDIGO'}
          </div>
          <div style={{ fontFamily: 'monospace', fontSize: '10px', color: '#475569', marginTop: '2px' }}>
            {i.nroActivo?.codActivo || '-'}
          </div>
        </div>
      </header>

      <div className="ft-title-band">
        <span>FICHA TÉCNICA DE INMUEBLE E INSPECCIÓN (I.T.E.)</span>
        <span>BIEN INMUEBLE · N° REG. {i.nroActivo?.nroActivo || '-'}</span>
      </div>

      <section className="ft-section">
        <div className="ft-section-title">
          <span>1. Datos de Identificación del Activo</span>
        </div>
        <table className="ft-table">
          <colgroup>
            <col style={{ width: '20%' }} />
            <col style={{ width: '30%' }} />
            <col style={{ width: '20%' }} />
            <col style={{ width: '30%' }} />
          </colgroup>
          <tbody>
            <tr>
              <td className="ft-label">Código de Activo</td>
              <td className="ft-mono">{i.nroActivo?.codActivo || '-'}</td>
              <td className="ft-label">N° de Registro</td>
              <td>{i.nroActivo?.nroActivo || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Descripción</td>
              <td colSpan={3}>{i.nroActivo?.descripcion || 'Sin descripción'}</td>
            </tr>
            <tr>
              <td className="ft-label">Valor de Adquisición</td>
              <td>
                {i.nroActivo?.monto ? `Bs. ${parseFloat(i.nroActivo.monto).toLocaleString('es-BO', { minimumFractionDigits: 2 })}` : 'S/M'}
              </td>
              <td className="ft-label">Fecha de Adquisición</td>
              <td>{i.nroActivo?.fecAdqui || '-'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="ft-section">
        <div className="ft-section-title">
          <span>2. Datos Catastrales y Ubicación Urbana</span>
        </div>
        <table className="ft-table">
          <colgroup>
            <col style={{ width: '20%' }} />
            <col style={{ width: '30%' }} />
            <col style={{ width: '20%' }} />
            <col style={{ width: '30%' }} />
          </colgroup>
          <tbody>
            <tr>
              <td className="ft-label">UV (Unidad Vecinal)</td>
              <td>{i.uv || '-'}</td>
              <td className="ft-label">Manzana</td>
              <td>{i.manzana || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Lote</td>
              <td>{i.lote || '-'}</td>
              <td className="ft-label">Código Catastral</td>
              <td className="ft-mono">{i.codCatastral || '-'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="ft-section">
        <div className="ft-section-title">
          <span>3. Inspección Técnica de Edificaciones (I.T.E.)</span>
        </div>
        <table className="ft-table">
          <colgroup>
            <col style={{ width: '24%' }} />
            <col style={{ width: '76%' }} />
          </colgroup>
          <tbody>
            <tr>
              <td className="ft-label">Tipología Constructiva</td>
              <td>{i.tipologiaConstructiva || 'No registrada'}</td>
            </tr>
            <tr>
              <td className="ft-label">Patologías Detectadas</td>
              <td style={{ whiteSpace: 'pre-wrap' }}>{i.patologias || 'Sin patologías registradas'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <div className="ft-sign-place">
        Santa Cruz de la Sierra, ____ de ____________________ de ________
      </div>
      <section className="ft-signatures">
        <div className="ft-signature">
          <div className="ft-sign-line" />
          <div className="ft-sign-name">Inspector Técnico (I.T.E.)</div>
          <div className="ft-sign-role">Infraestructura / Activos Fijos</div>
          <div className="ft-sign-role">UAGRM</div>
        </div>
        <div className="ft-signature">
          <div className="ft-sign-line" />
          <div className="ft-sign-name">Encargado de Activos Fijos</div>
          <div className="ft-sign-role">Dirección Universitaria de Activos Fijos</div>
          <div className="ft-sign-role">Universidad Autónoma Gabriel René Moreno</div>
        </div>
      </section>

      <footer className="ft-footer">
        <span>Documento generado por el Sistema de Activos Fijos — UAGRM</span>
        <span>Impreso: {new Date().toLocaleString('es-BO')}</span>
        <span>VSIAF 2.0</span>
      </footer>
    </div>
  );
}
