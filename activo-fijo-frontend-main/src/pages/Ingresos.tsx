import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import PageLayout from '../components/ui/PageLayout';
import { useAuth } from '../context/AuthContext';
import { filtrarResponsablesPorSede } from '../utils/sedeFiltro';


// Helper functions to get office codes
function getOfficeFullCode(ofic: any): string {
  if (!ofic) return '';
  return String(ofic.codDpto || '').trim();
}

function getOfficeUnifiedCode(ofic: any): string {
  return getOfficeFullCode(ofic);
}

const GET_INGRESOS = gql`
  query IngresosPaginados(
    $limit: Int!, $offset: Int!, $search: String, $anio: Int,
    $mes: Int, $fecha: Date, $tipoIngreso: Int, $estado: String
  ) {
    todosIngresosPaginados(
      limit: $limit, offset: $offset, search: $search, anio: $anio,
      mes: $mes, fecha: $fecha, tipoIngreso: $tipoIngreso, estado: $estado
    ) {
      totalCount
      results {
      nroIngreso
      gestion
      tipoIngreso
      actaRecep
      glosa
      estado
      tieneBajas
      fechaRecep
      nroFactura
      fechaFactura
      nroEgreso
      codEmpRecep
      codEmpDest
      voBoNombre
      voBoCargo
      voBoFecha
      codProv { codProv nombre }
      codOficDest {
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
      }
    }
  }
`;

const GET_CATALOGOS = gql`
  query {
    todasGestiones { codGest gestIni }
    todosProvedores { codProv nombre }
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
        cargo
        codOfic {
          codOfic
          codDpto
          desDpto
        }
      }
    }
    todosEmpleados {
      idEmpleado
      nombre
      apellido
      cargo
      codOfic { codOfic }
    }
  }
`;

const CREAR_INGRESO = gql`
  mutation CrearIngreso(
    $gestion: Int, $tipoIngreso: Int, $actaRecep: String,
    $fechaRecep: Date, $codProv: Int, $codOficDest: Int,
    $codEmpRecep: Int, $tipoEmpRecep: Int,
    $codEmpDest: Int, $tipoEmpDest: Int,
    $glosa: String, $nroFactura: Int, $fechaFactura: Date,
    $nroEgreso: Int, $fechaEgreso: Date, $estado: String,
    $fotoBien: String, $fotoPlaca: String,
    $voBoNombre: String, $voBoCargo: String, $voBoFecha: Date, $voBoAprobadoPor: Int
  ) {
    crearIngreso(
      gestion: $gestion, tipoIngreso: $tipoIngreso, actaRecep: $actaRecep,
      fechaRecep: $fechaRecep, codProv: $codProv, codOficDest: $codOficDest,
      codEmpRecep: $codEmpRecep, tipoEmpRecep: $tipoEmpRecep,
      codEmpDest: $codEmpDest, tipoEmpDest: $tipoEmpDest,
      glosa: $glosa, nroFactura: $nroFactura, fechaFactura: $fechaFactura,
      nroEgreso: $nroEgreso, fechaEgreso: $fechaEgreso, estado: $estado,
      fotoBien: $fotoBien, fotoPlaca: $fotoPlaca,
      voBoNombre: $voBoNombre, voBoCargo: $voBoCargo,
      voBoFecha: $voBoFecha, voBoAprobadoPor: $voBoAprobadoPor
    ) {
      ingreso {
        nroIngreso gestion tipoIngreso actaRecep glosa estado
        fechaRecep nroFactura fechaFactura nroEgreso
        codEmpRecep codEmpDest
        fotoBien fotoPlaca voBoNombre voBoCargo voBoFecha voBoAprobadoPor
        codProv { codProv nombre }
        codOficDest {
          codOfic codDpto desDpto nivel
          codPadre {
            codOfic codDpto desDpto nivel
            codPadre {
              codOfic codDpto desDpto nivel
            }
          }
        }
      }
    }
  }
`;

const estadoLabel: Record<string, string> = { 'E': 'Elaborado', 'A': 'Aprobado', 'C': 'Cerrado' };
const estadoClass: Record<string, string> = { 'E': 'badge-warning', 'A': 'badge-success', 'C': 'badge-info' };

const TIPOS_INGRESO = [
  { value: '1', label: 'Compra' },
  { value: '2', label: 'Donación' },
  { value: '3', label: 'Reposición' },
  { value: '4', label: 'Regularización' },
];

const tipoIngresoLabel: Record<number, string> = {
  1: 'Compra',
  2: 'Donación',
  3: 'Reposición',
  4: 'Regularización',
};

const FORM_VACIO = {
  tipoIngreso: '1',
  gestion: '', actaRecep: '', glosa: '', codProv: '', codOficDest: '',
  codEmpRecep: '', codEmpDest: '', nroFactura: '', fechaFactura: '',
  fechaRecep: '', nroEgreso: '', estado: 'A',
  fotoBien: '', fotoPlaca: '',
  voBoNombre: '', voBoCargo: '', voBoFecha: '', voBoAprobadoPor: ''
};

export default function Ingresos() {
  const { user } = useAuth();
  const puedeCrear = user?.esAdmin || user?.permisos.includes('crear_ingreso');

  const [showModal, setShowModal] = useState(false);
  const [ingresoVista, setIngresoVista] = useState<any>(null);
  const [form, setForm] = useState<any>(FORM_VACIO);
  const [paginaActual, setPaginaActual] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [filtroFecha, setFiltroFecha] = useState('');
  const ingresosPorPagina = 15;

  const [oficinaSearch, setOficinaSearch] = useState('');
  const [showOficinasDropdown, setShowOficinasDropdown] = useState(false);

  const [recepSearch, setRecepSearch] = useState('');
  const [showRecepDropdown, setShowRecepDropdown] = useState(false);

  const [destSearch, setDestSearch] = useState('');
  const [showDestDropdown, setShowDestDropdown] = useState(false);

  const { data, loading, error, refetch } = useQuery(GET_INGRESOS, {
    variables: {
      limit: ingresosPorPagina,
      offset: (paginaActual - 1) * ingresosPorPagina,
      search: busqueda.trim() || null,
      anio: null,
      mes: null,
      fecha: filtroFecha || null,
      tipoIngreso: null,
      estado: null,
    },
  });
  const { data: cats, refetch: refetchCats } = useQuery(GET_CATALOGOS);
  const [crearIngreso] = useMutation(CREAR_INGRESO);

  const abrirNuevo = () => {
    setForm(FORM_VACIO);
    setOficinaSearch('');
    setRecepSearch('');
    setDestSearch('');

    setShowModal(true);
  };

  const handleSubmit = async () => {
    const tipoSel = parseInt(form.tipoIngreso || '1', 10);
    const esCompra = tipoSel === 1;
    const esRegularizacion = tipoSel === 4;

    if (esCompra && !form.codProv) {
      alert('Para un ingreso por Compra debes seleccionar un Proveedor.');
      return;
    }
    if (!form.codOficDest || !form.codEmpRecep || !form.codEmpDest) {
      alert('Por favor selecciona Oficina Destino y ambos Responsables.');
      return;
    }
    const oficSel = cats?.todasOficinas?.find((o: any) => String(o.codOfic) === String(form.codOficDest));
    if (!oficSel || Number(oficSel.nivel) !== 3) {
      alert('La Oficina Destino debe ser obligatoriamente de Nivel 3.');
      return;
    }

    try {
      const res = await crearIngreso({ variables: {
          tipoIngreso: tipoSel,
          gestion: form.gestion ? parseInt(form.gestion) : null,
          actaRecep: form.actaRecep || null,
          codProv: !esRegularizacion && form.codProv ? parseInt(form.codProv) : null,
          codOficDest: form.codOficDest ? parseInt(form.codOficDest) : null,
          codEmpRecep: form.codEmpRecep ? parseInt(form.codEmpRecep) : null,
          tipoEmpRecep: form.codEmpRecep ? 2 : null, // 2 = Responsable
          codEmpDest: form.codEmpDest ? parseInt(form.codEmpDest) : null,
          tipoEmpDest: form.codEmpDest ? 2 : null, // 2 = Responsable
          glosa: form.glosa || null,
          nroFactura: esCompra && form.nroFactura ? parseInt(form.nroFactura) : null,
          fechaFactura: esCompra && form.fechaFactura ? form.fechaFactura : null,
          fechaRecep: form.fechaRecep || null,
          nroEgreso: esCompra && form.nroEgreso ? parseInt(form.nroEgreso) : null,
          estado: form.estado,
          fotoBien: form.fotoBien || null,
          fotoPlaca: form.fotoPlaca || null,
          voBoNombre: form.voBoNombre || null,
          voBoCargo: form.voBoCargo || null,
          voBoFecha: form.voBoFecha || null,
          voBoAprobadoPor: form.voBoAprobadoPor ? parseInt(form.voBoAprobadoPor) : null,
      }});
      setShowModal(false);
      setBusqueda('');
      setFiltroFecha('');
      setPaginaActual(1);
      await Promise.all([refetch(), refetchCats()]);
      if (res.data?.crearIngreso?.ingreso) {
        setIngresoVista(res.data.crearIngreso.ingreso);
      }
    } catch (e: any) { alert('Error: ' + e.message); }
  };

  // Autocomplete selecting handlers
  const handleSelectOficina = (o: any) => {
    const unified = getOfficeUnifiedCode(o);
    setForm({ ...form, codOficDest: o.codOfic });
    setOficinaSearch(`${unified}${o.desDpto ? ` ${o.desDpto}` : ''}`);
    setShowOficinasDropdown(false);
  };

  const handleSelectRecep = (r: any) => {
    setForm({ ...form, codEmpRecep: r.codResp });
    setRecepSearch(r.codEstprog);
    setShowRecepDropdown(false);
  };

  const handleSelectDest = (r: any) => {
    setForm({ ...form, codEmpDest: r.codResp });
    setDestSearch(r.codEstprog);
    setShowDestDropdown(false);
  };



  // Autocomplete filtering helpers (solo oficinas de nivel 3 cuando se escribe algo)
  const filteredOficinas = useMemo(() => {
    const query = oficinaSearch.trim().toLowerCase();
    if (!query) return [];
    const queryNoHyphen = query.replace(/-/g, '');

    const all = cats?.todasOficinas?.filter((o: any) => Number(o.nivel) === 3) || [];

    const matches = all.filter((o: any) => {
      const fullCode = getOfficeFullCode(o).toLowerCase();
      const unifiedCode = fullCode.replace(/-/g, '');
      const nombre = (o.desDpto || '').toLowerCase();
      return (
        fullCode.includes(query) ||
        unifiedCode.includes(queryNoHyphen) ||
        nombre.includes(query)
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

  const filteredResponsiblesRecep = (cats?.todosResponsables || []).filter((r: any) => {
    // Solo personal de Sede General / Activo Fijo central (sin oficina de facultad asignada)
    if (r.codEmp?.codOfic) return false;
    const q = recepSearch.trim().toLowerCase();
    if (!q) return true;
    const code = String(r.codEstprog || '').toLowerCase();
    const name = `${r.codEmp?.nombre || ''} ${r.codEmp?.apellido || ''}`.toLowerCase();
    return code.includes(q) || name.includes(q);
  });

  const oficinaDestObj = cats?.todasOficinas?.find(
    (o: any) => String(o.codOfic) === String(form.codOficDest)
  );
  const { lista: respDestPorSede } = filtrarResponsablesPorSede(
    cats?.todosResponsables || [],
    oficinaDestObj,
    false
  );

  const filteredResponsiblesDest = respDestPorSede.filter((r: any) => {
    const code = String(r.codEstprog || '').toLowerCase();
    const name = `${r.codEmp?.nombre || ''} ${r.codEmp?.apellido || ''}`.toLowerCase();
    const query = destSearch.trim().toLowerCase();
    return code.includes(query) || name.includes(query);
  });

  const ingresos = data?.todosIngresosPaginados?.results || [];
  const totalIngresos = data?.todosIngresosPaginados?.totalCount || 0;
  const totalPaginas = Math.ceil(totalIngresos / ingresosPorPagina);
  const paginaSegura = Math.min(paginaActual, totalPaginas || 1);
  const actualizarFiltro = (actualizar: () => void) => {
    actualizar();
    setPaginaActual(1);
  };

  if (error) return <div className="error">Error: {error.message}</div>;

  const hayFiltrosActivos = Boolean(busqueda.trim() || filtroFecha);

  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltroFecha('');
    setPaginaActual(1);
  };

  return (
    <PageLayout
      title="Ingresos de Bienes"
      toolbar={
        <div style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          width: '100%',
          padding: '6px 4px',
        }}>
          <input
            autoComplete="off"
            type="text"
            className="search-input"
            value={busqueda}
            onChange={e => actualizarFiltro(() => setBusqueda(e.target.value))}
            placeholder="Buscar por código, Nro., acta, glosa, proveedor u oficina..."
            style={{
              width: '450px',
              maxWidth: '100%',
              flex: '0 1 450px',
              height: '40px',
              padding: '0 12px',
              fontSize: '14px',
              border: '1px solid #94a9bf',
              borderRadius: '4px',
              boxSizing: 'border-box',
            }}
          />
          <input
            type="date"
            value={filtroFecha}
            onChange={e => actualizarFiltro(() => setFiltroFecha(e.target.value))}
            aria-label="Fecha"
            title="Filtrar por fecha"
            style={{
              height: '40px',
              padding: '0 12px',
              fontSize: '14px',
              border: '1px solid #94a9bf',
              borderRadius: '4px',
              background: '#ffffff',
              boxSizing: 'border-box',
            }}
          />
          {hayFiltrosActivos && (
            <button
              type="button"
              onClick={limpiarFiltros}
              style={{
                height: '40px',
                padding: '0 12px',
                fontSize: '13px',
                fontWeight: 600,
                border: '1px solid #cbd5e1',
                borderRadius: '4px',
                background: '#ffffff',
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              × Limpiar
            </button>
          )}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
            {puedeCrear && (
              <button
                type="button"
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
                  cursor: 'pointer',
                }}
              >
                + Nuevo
              </button>
            )}
            <button
              type="button"
              onClick={() => refetch()}
              style={{
                height: '40px',
                padding: '0 14px',
                background: '#ffffff',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: '4px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              ↺ Actualizar
            </button>
          </div>
        </div>
      }
    >

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Nro.</th>
              <th>Gestión</th>
              <th>Tipo</th>
              <th>Acta Recep.</th>
              <th>Glosa</th>
              <th>Proveedor</th>
              <th>Oficina Destino</th>
              <th>Fecha Recep.</th>
              <th>Nro. Factura</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse border-b border-slate-700/30">
                  <td><div className="h-4 bg-slate-700 rounded w-8"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-12"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-8"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-16"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-36"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-28"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-32"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-20"></div></td>
                  <td><div className="h-4 bg-slate-700 rounded w-16"></div></td>
                  <td><div className="h-5 bg-slate-700 rounded-full w-16"></div></td>
                  <td><div className="h-5 bg-slate-700 rounded w-16"></div></td>
                </tr>
              ))
            ) : (
              <>
                {ingresos.length === 0 && (
                  <tr><td colSpan={11} className="empty">No hay ingresos registrados</td></tr>
                )}
                {ingresos.map((i: any) => (

                  <tr key={i.nroIngreso} className="border-b border-slate-700 hover:bg-slate-700/30 transition">
                    <td><strong>#{i.nroIngreso}</strong></td>
                    <td>{i.gestion || '-'}</td>
                    <td>{i.tipoIngreso ? (tipoIngresoLabel[i.tipoIngreso] || i.tipoIngreso) : '-'}</td>
                    <td>{i.actaRecep || '-'}</td>
                    <td className="max-w-[200px] truncate" title={i.glosa}>{i.glosa || '-'}</td>
                   <td>{i.codProv?.codProv ?? '-'}</td>

                
<td>
  {i.codOficDest
    ? `${getOfficeUnifiedCode(i.codOficDest)}${i.codOficDest.desDpto ? ` ${i.codOficDest.desDpto}` : ''}`
    : '-'}
</td>

                <td>{i.fechaRecep || '-'}</td>
                <td>{i.nroFactura || '-'}</td>
                <td>
                  <span className={`badge ${estadoClass[i.estado] || 'badge-secondary'}`}>
                    {estadoLabel[i.estado] || i.estado || '-'}
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    onClick={() => setIngresoVista(i)}
                    style={{
                      backgroundColor: '#1a3c6e',
                      color: '#ffffff',
                      border: '1px solid #1a3c6e',
                      borderRadius: '4px',
                      padding: '5px 12px',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Ver / Imprimir
                  </button>
                </td>
              </tr>
            ))}
              </>
            )}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <span>Página {paginaSegura} de {totalPaginas || 1} — {totalIngresos} registros</span>
        <div className="pagination-controls">
          <button className="pagination-btn" onClick={() => setPaginaActual(p => Math.max(1, p - 1))} disabled={paginaSegura === 1}>
            &laquo; Anterior
          </button>
          <button className="pagination-btn" onClick={() => setPaginaActual(p => Math.min(totalPaginas || 1, p + 1))} disabled={paginaSegura >= (totalPaginas || 1)}>
            Siguiente &raquo;
          </button>
        </div>
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal" style={{ width: '820px', maxWidth: '95vw' }} onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">Registrar Nuevo Ingreso</h2>

            <div className="form-grid">
              <>
                <div className="form-group">
                  <label>Tipo de Ingreso *</label>
                  <select
                    value={form.tipoIngreso}
                    onChange={e => {
                      const val = e.target.value;
                      setForm({
                        ...form,
                        tipoIngreso: val,
                        ...(val !== '1' ? { nroFactura: '', fechaFactura: '', nroEgreso: '' } : {}),
                        ...(val === '4' ? { codProv: '' } : {}),
                      });
                    }}
                  >
                    {TIPOS_INGRESO.map(t => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Gestión (año)</label>
                  <select
                    value={form.gestion}
                    onChange={e => setForm({...form, gestion: e.target.value})}
                  >
                    <option value="">Seleccionar gestión...</option>
                    {cats?.todasGestiones?.map((g: any) => (
                      <option key={g.codGest} value={g.gestIni}>
                        {g.gestIni}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Acta de Recepción</label>
                  <input autoComplete="off" value={form.actaRecep} onChange={e => setForm({...form, actaRecep: e.target.value})} placeholder="Nro. acta" />
                </div>
              </>

              <div className="form-group form-group-full">
                <label>Glosa / Descripción</label>
                <input autoComplete="off" value={form.glosa} onChange={e => setForm({...form, glosa: e.target.value})} placeholder="Descripción del ingreso" />
              </div>

              <>
                <div className="section-label">
                  {form.tipoIngreso === '4' ? 'Destino' : form.tipoIngreso === '1' ? 'Proveedor y Destino' : 'Donante / Proveedor y Destino'}
                </div>
                {form.tipoIngreso !== '4' && (
                  <div className="form-group">
                    <label>{form.tipoIngreso === '1' ? 'Proveedor *' : 'Donante / Proveedor (opcional)'}</label>
                    <select value={form.codProv} onChange={e => setForm({...form, codProv: e.target.value})}>
                      <option value="">Seleccionar...</option>
                      {cats?.todosProvedores?.map((p: any) => (
                        <option key={p.codProv} value={p.codProv}>[{p.codProv}] {p.nombre}</option>
                      ))}
                    </select>
                  </div>
                )}
                
                <div className="form-group">
                  <label>Oficina Destino (Nivel 3) *</label>
                  <div className="autocomplete-container">
                    <input autoComplete="off"
                      type="text"
                      value={oficinaSearch}
                      onChange={e => {
                        setOficinaSearch(e.target.value);
                        setForm({ ...form, codOficDest: '' });
                        setShowOficinasDropdown(true);
                      }}
                      onFocus={() => {
                        if (oficinaSearch.trim().length > 0) {
                          setShowOficinasDropdown(true);
                        }
                      }}
                      onBlur={() => setTimeout(() => setShowOficinasDropdown(false), 200)}
                      placeholder="Buscar por código (1-01-04) o nombre..."
                    />
                    {showOficinasDropdown && oficinaSearch.trim().length > 0 && (
                      <ul className="autocomplete-dropdown">
                        {filteredOficinas.slice(0, 30).map((o: any) => {
                          const unified = getOfficeUnifiedCode(o);
                          return (
                            <li
                              key={o.codOfic}
                              className="autocomplete-item"
                              onMouseDown={() => handleSelectOficina(o)}
                            >
                              {unified}{o.desDpto ? ` ${o.desDpto}` : ''}
                            </li>
                          );
                        })}
                        {filteredOficinas.length === 0 && (
                          <li className="autocomplete-no-results">No se encontraron oficinas</li>
                        )}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="section-label">Responsables</div>
                <div className="form-group">
                  <label>Responsable que Recepciona *</label>
                  <div className="autocomplete-container">
                    <input autoComplete="off"
                      type="text"
                      value={recepSearch}
                      onChange={e => {
                        setRecepSearch(e.target.value);
                        setForm({ ...form, codEmpRecep: '' });
                        setShowRecepDropdown(true);
                      }}
                      onFocus={() => setShowRecepDropdown(true)}
                      onBlur={() => setTimeout(() => setShowRecepDropdown(false), 200)}
                      placeholder="Buscar por código (ej. 1221)..."
                    />
                    {showRecepDropdown && (
                      <ul className="autocomplete-dropdown">
                        {filteredResponsiblesRecep.map((r: any) => (
                          <li
                            key={r.codResp}
                            style={{ padding: '0.5rem', cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }}
                            onMouseDown={() => handleSelectRecep(r)}
                          >
                            {r.codEstprog} — {r.codEmp.nombre} {r.codEmp.apellido}{r.codEmp?.cargo ? ` (${r.codEmp.cargo})` : ''}
                          </li>
                        ))}
                        {filteredResponsiblesRecep.length === 0 && (
                          <li className="autocomplete-no-results">No se encontraron responsables</li>
                        )}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="form-group">
                  <label>Responsable Destino *</label>
                  <div className="autocomplete-container">
                    <input autoComplete="off"
                      type="text"
                      value={destSearch}
                      onChange={e => {
                        setDestSearch(e.target.value);
                        setForm({ ...form, codEmpDest: '' });
                        setShowDestDropdown(true);
                      }}
                      onFocus={() => setShowDestDropdown(true)}
                      onBlur={() => setTimeout(() => setShowDestDropdown(false), 200)}
                      placeholder="Buscar por código o nombre..."
                    />
                    {showDestDropdown && (
                      <ul className="autocomplete-dropdown">
                        {filteredResponsiblesDest.map((r: any) => (
                          <li
                            key={r.codResp}
                            style={{ padding: '0.5rem', cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }}
                            onMouseDown={() => handleSelectDest(r)}
                          >
                            {r.codEstprog} — {r.codEmp.nombre} {r.codEmp.apellido}{r.codEmp?.cargo ? ` (${r.codEmp.cargo})` : ''}
                          </li>
                        ))}
                        {filteredResponsiblesDest.length === 0 && (
                          <li className="autocomplete-no-results">No se encontraron responsables</li>
                        )}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="section-label">Documentos</div>
                <div className="form-group">
                  <label>Fecha Recepción</label>
                  <input autoComplete="off" type="date" value={form.fechaRecep} onChange={e => setForm({...form, fechaRecep: e.target.value})} />
                </div>
                {form.tipoIngreso === '1' && (
                  <>
                    <div className="form-group">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <label className="mb-0">Nro. Factura</label>
                        <span 
                          className="cursor-help text-blue-400 hover:text-blue-300 font-bold font-mono text-[10px] select-none bg-blue-500/10 border border-blue-500/20 w-4 h-4 rounded-full flex items-center justify-center transition-all"
                          title="Opcional. Número de la factura comercial asociada a la adquisición."
                        >
                          ?
                        </span>
                      </div>
                      <input autoComplete="off" type="number" value={form.nroFactura} onChange={e => setForm({...form, nroFactura: e.target.value})} />
                    </div>
                    <div className="form-group">
                      <label>Fecha Factura</label>
                      <input autoComplete="off" type="date" value={form.fechaFactura} onChange={e => setForm({...form, fechaFactura: e.target.value})} />
                    </div>
                    <div className="form-group">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <label className="mb-0">Nro. Egreso</label>
                        <span 
                          className="cursor-help text-blue-400 hover:text-blue-300 font-bold font-mono text-[10px] select-none bg-blue-500/10 border border-blue-500/20 w-4 h-4 rounded-full flex items-center justify-center transition-all"
                          title="Opcional. Número de comprobante de egreso de caja/banco si aplica."
                        >
                          ?
                        </span>
                      </div>
                      <input autoComplete="off" type="number" value={form.nroEgreso} onChange={e => setForm({...form, nroEgreso: e.target.value})} />
                    </div>
                  </>
                )}
              </>

              <div className="section-label">Visto Bueno / Autorización</div>
              <div className="form-group">
                <label>Autoridad que autoriza (código)</label>
                <select
                  value={form.voBoAprobadoPor}
                  onChange={e => {
                    const autoridad = cats?.todosEmpleados?.find((empleado: any) => String(empleado.idEmpleado) === e.target.value);
                    setForm({
                      ...form,
                      voBoAprobadoPor: e.target.value,
                      voBoNombre: autoridad ? `${autoridad.nombre} ${autoridad.apellido}` : '',
                      voBoCargo: autoridad?.cargo || '',
                    });
                  }}
                >
                  <option value="">Seleccionar código...</option>
                  {cats?.todosEmpleados
                    ?.filter((empleado: any) => !empleado.codOfic)
                    .map((empleado: any) => (
                    <option key={empleado.idEmpleado} value={empleado.idEmpleado}>
                      {empleado.idEmpleado} — {empleado.nombre} {empleado.apellido}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Cargo</label>
                <input value={form.voBoCargo} readOnly placeholder="Se completa según el código seleccionado" />
              </div>
              <div className="form-group">
                <label>Fecha de visto bueno</label>
                <input autoComplete="off" type="date" value={form.voBoFecha} onChange={e => setForm({...form, voBoFecha: e.target.value})} />
              </div>
              <div className="form-group">
                <label>Nombre de la autoridad</label>
                <input value={form.voBoNombre} readOnly placeholder="Se completa según el código seleccionado" />
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleSubmit} >
                Registrar Ingreso
              </button>
            </div>
          </div>
        </div>
      )}

      {ingresoVista && (() => {
        const respRecepObj = cats?.todosResponsables?.find(
          (r: any) => String(r.codResp) === String(ingresoVista.codEmpRecep)
        );
        const respDestObj = cats?.todosResponsables?.find(
          (r: any) => String(r.codResp) === String(ingresoVista.codEmpDest)
        );
        const getRespNombre = (r: any, fallbackId: any) => {
          if (!r) return fallbackId ? `Responsable #${fallbackId}` : 'No asignado';
          return `${r.codEmp?.nombre || ''} ${r.codEmp?.apellido || ''}`.trim() || 'No asignado';
        };
        const getRespCargo = (r: any) => (r?.codEmp?.cargo ? String(r.codEmp.cargo).trim() : '');
        const formatRespTabla = (r: any, fallbackId: any) => {
          const nombre = getRespNombre(r, fallbackId);
          const cargo = getRespCargo(r);
          return cargo ? `${nombre} (${cargo})` : nombre;
        };
        const formatDateES = (value?: string | null) => {
          if (!value) return '-';
          const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (!match) return String(value);
          return `${match[3]}/${match[2]}/${match[1]}`;
        };

        const oficDest = ingresoVista.codOficDest;
        const oficFullFromCats = oficDest?.codOfic
          ? cats?.todasOficinas?.find((o: any) => String(o.codOfic) === String(oficDest.codOfic))
          : null;
        const oficRef = oficFullFromCats || oficDest;
        const jerarquiaPartes = [
          oficRef?.codPadre?.codPadre?.desDpto,
          oficRef?.codPadre?.desDpto,
          oficRef?.desDpto,
        ]
          .filter(Boolean)
          .map((s: any) => String(s).trim());
        const oficRuta = jerarquiaPartes.length > 0 ? jerarquiaPartes.join(' / ') : '-';

        const tipoTexto = ingresoVista.tipoIngreso
          ? (tipoIngresoLabel[ingresoVista.tipoIngreso] || String(ingresoVista.tipoIngreso))
          : '-';

        return (
          <div
            className="modal-overlay"
            style={{ zIndex: 9999, alignItems: 'flex-start', overflowY: 'auto', padding: '20px 12px', background: 'rgba(15, 23, 42, 0.72)' }}
            onClick={() => setIngresoVista(null)}
          >
            <style>{`
              @page { size: A4 portrait; margin: 0; }
              .ing-sheet {
                width: 100%;
                max-width: 820px;
                background: #ffffff;
                color: #111827;
                font-family: Arial, Helvetica, sans-serif;
                font-size: 11px;
                line-height: 1.35;
                padding: 28px 34px;
                box-sizing: border-box;
                box-shadow: 0 10px 25px rgba(15, 23, 42, 0.25);
                border-radius: 0 0 8px 8px;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
              }
              .ing-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 12px;
                padding-bottom: 10px;
                border-bottom: 2.5px solid #0d2347;
              }
              .ing-uni {
                font-family: 'Times New Roman', Georgia, serif;
                font-size: 17px;
                font-weight: 700;
                color: #0d2347;
                letter-spacing: 0.3px;
              }
              .ing-dir {
                font-size: 11px;
                font-weight: 700;
                color: #1e3a8a;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                margin-top: 2px;
              }
              .ing-sub { font-size: 10px; color: #64748b; margin-top: 1px; }
              .ing-nro-box {
                border: 1px solid #94a3b8;
                border-radius: 4px;
                padding: 6px 14px;
                text-align: center;
                background: #f8fafc;
                min-width: 110px;
              }
              .ing-title-band {
                display: flex;
                justify-content: space-between;
                align-items: center;
                background: #0d2347;
                color: #ffffff;
                padding: 6px 10px;
                margin: 12px 0 10px;
                font-size: 11.5px;
                font-weight: 700;
                text-transform: uppercase;
                letter-spacing: 0.45px;
              }
              .ing-sec-title {
                background: #e8eef7;
                border-left: 3.5px solid #0d2347;
                color: #0d2347;
                padding: 4px 8px;
                margin: 12px 0 6px;
                font-size: 10.5px;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: 0.4px;
              }
              .ing-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
              .ing-table td {
                border: 1px solid #cbd5e1;
                padding: 6px 8px;
                font-size: 11px;
                vertical-align: top;
                word-wrap: break-word;
              }
              .ing-lbl {
                background: #f8fafc;
                color: #334155;
                font-weight: 700;
                width: 22%;
              }
              .ing-signatures {
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                gap: 28px;
                margin-top: 48px;
                padding-top: 12px;
              }
              .ing-sign { text-align: center; padding-top: 28px; }
              .ing-sign-line { border-top: 1px solid #334155; margin: 0 6px 4px; }
              .ing-sign-name { font-size: 10.5px; font-weight: 700; text-transform: uppercase; color: #0f172a; }
              .ing-sign-role { font-size: 9.5px; color: #475569; margin-top: 2px; }
              .ing-footer {
                display: flex;
                justify-content: space-between;
                border-top: 1px solid #cbd5e1;
                margin-top: 24px;
                padding-top: 6px;
                font-size: 9px;
                color: #64748b;
                text-transform: uppercase;
              }
              @media print {
                body * { visibility: hidden !important; }
                #hoja-carta-ingreso, #hoja-carta-ingreso * { visibility: visible !important; }
                #hoja-carta-ingreso {
                  position: fixed !important;
                  left: 0 !important;
                  top: 0 !important;
                  width: 100% !important;
                  max-width: none !important;
                  margin: 0 !important;
                  padding: 18px 26px !important;
                  box-shadow: none !important;
                  border-radius: 0 !important;
                }
              }
            `}</style>
            <div style={{ width: '100%', maxWidth: '820px', margin: '0 auto' }} onClick={e => e.stopPropagation()}>
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  padding: '10px 18px',
                  borderRadius: '8px 8px 0 0',
                  borderBottom: '1px solid #cbd5e1',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, color: '#0d2347', fontSize: '14px' }}>
                    COMPROBANTE DE INGRESO N° {ingresoVista.nroIngreso}
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                    Vista previa institucional • U.A.G.R.M.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    style={{
                      backgroundColor: '#0d2347',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '5px',
                      padding: '7px 14px',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    Imprimir / Guardar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setIngresoVista(null)}
                    style={{
                      backgroundColor: '#e2e8f0',
                      color: '#334155',
                      border: 'none',
                      borderRadius: '5px',
                      padding: '7px 14px',
                      fontWeight: 600,
                      fontSize: '12.5px',
                      cursor: 'pointer',
                    }}
                  >
                    Cerrar
                  </button>
                </div>
              </div>

              <div id="hoja-carta-ingreso" className="ing-sheet">
                <div className="ing-header">
                  <div>
                    <div className="ing-uni">UNIVERSIDAD AUTÓNOMA "GABRIEL RENÉ MORENO"</div>
                    <div className="ing-dir">DIRECCIÓN ADMINISTRATIVA FINANCIERA • DEPARTAMENTO DE ACTIVO FIJO</div>
                    <div className="ing-sub">Sistema Integrado de Activo Fijo • Santa Cruz de la Sierra - Bolivia</div>
                  </div>
                  <div className="ing-nro-box">
                    <div style={{ fontSize: '9px', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Comprobante</div>
                    <div style={{ fontSize: '18px', fontWeight: 900, color: '#0d2347' }}>N° {ingresoVista.nroIngreso}</div>
                    <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#334155' }}>Gestión {ingresoVista.gestion || '-'}</div>
                  </div>
                </div>

                <div className="ing-title-band">
                  <span>ACTA DE RECEPCIÓN E INGRESO DE BIENES</span>
                  <span>MODALIDAD: {tipoTexto}</span>
                </div>

                <div className="ing-sec-title">1. DATOS GENERALES DEL INGRESO</div>
                <table className="ing-table">
                  <tbody>
                    <tr>
                      <td className="ing-lbl">Tipo de Ingreso</td>
                      <td style={{ width: '28%', fontWeight: 700 }}>{tipoTexto}</td>
                      <td className="ing-lbl">Estado</td>
                      <td style={{ width: '28%', fontWeight: 700 }}>{estadoLabel[ingresoVista.estado] || ingresoVista.estado || '-'}</td>
                    </tr>
                    <tr>
                      <td className="ing-lbl">Acta de Recepción</td>
                      <td>{ingresoVista.actaRecep || '-'}</td>
                      <td className="ing-lbl">Fecha de Recepción</td>
                      <td>{formatDateES(ingresoVista.fechaRecep)}</td>
                    </tr>
                    <tr>
                      <td className="ing-lbl">Glosa / Descripción</td>
                      <td colSpan={3}>{ingresoVista.glosa || '-'}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="ing-sec-title">2. DESTINO Y PROCEDENCIA</div>
                <table className="ing-table">
                  <tbody>
                    <tr>
                      <td className="ing-lbl">Unidad / Oficina Destino</td>
                      <td colSpan={3} style={{ fontWeight: 700 }}>{oficRuta}</td>
                    </tr>
                    {ingresoVista.codProv && (
                      <tr>
                        <td className="ing-lbl">{ingresoVista.tipoIngreso === 1 ? 'Proveedor' : 'Donante / Proveedor'}</td>
                        <td colSpan={3}>{ingresoVista.codProv.nombre || '-'}</td>
                      </tr>
                    )}
                    {ingresoVista.tipoIngreso === 1 && (
                      <tr>
                        <td className="ing-lbl">Nro. de Factura</td>
                        <td>{ingresoVista.nroFactura || '-'}</td>
                        <td className="ing-lbl">Fecha Factura / Egreso</td>
                        <td>
                          {formatDateES(ingresoVista.fechaFactura)}
                          {ingresoVista.nroEgreso ? ` (Egreso N° ${ingresoVista.nroEgreso})` : ''}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="ing-sec-title">3. RESPONSABLES Y AUTORIZACIÓN</div>
                <table className="ing-table">
                  <tbody>
                    <tr>
                      <td className="ing-lbl">Recepcionado por</td>
                      <td colSpan={3}>{formatRespTabla(respRecepObj, ingresoVista.codEmpRecep)}</td>
                    </tr>
                    <tr>
                      <td className="ing-lbl">Responsable Destino</td>
                      <td colSpan={3}>{formatRespTabla(respDestObj, ingresoVista.codEmpDest)}</td>
                    </tr>
                    <tr>
                      <td className="ing-lbl">Visto Bueno / Autoriza</td>
                      <td>
                        {ingresoVista.voBoNombre
                          ? `${ingresoVista.voBoNombre}${ingresoVista.voBoCargo ? ` (${ingresoVista.voBoCargo})` : ''}`
                          : 'Por asignar'}
                      </td>
                      <td className="ing-lbl">Fecha Autorización</td>
                      <td>{formatDateES(ingresoVista.voBoFecha)}</td>
                    </tr>
                  </tbody>
                </table>

                <div className="ing-signatures">
                  <div className="ing-sign">
                    <div className="ing-sign-line"></div>
                    <div className="ing-sign-name">{getRespNombre(respRecepObj, ingresoVista.codEmpRecep)}</div>
                    <div className="ing-sign-role">Recepcionado por{getRespCargo(respRecepObj) ? ` • ${getRespCargo(respRecepObj)}` : ''}</div>
                  </div>
                  <div className="ing-sign">
                    <div className="ing-sign-line"></div>
                    <div className="ing-sign-name">{getRespNombre(respDestObj, ingresoVista.codEmpDest)}</div>
                    <div className="ing-sign-role">Responsable Destino{getRespCargo(respDestObj) ? ` • ${getRespCargo(respDestObj)}` : ''}</div>
                  </div>
                  <div className="ing-sign">
                    <div className="ing-sign-line"></div>
                    <div className="ing-sign-name">{ingresoVista.voBoNombre || 'AUTORIDAD COMPETENTE'}</div>
                    <div className="ing-sign-role">V°B° Autorización{ingresoVista.voBoCargo ? ` • ${ingresoVista.voBoCargo}` : ''}</div>
                  </div>
                </div>

                <div className="ing-footer">
                  <span>U.A.G.R.M. • Departamento de Activo Fijo</span>
                  <span>Comprobante Oficial de Ingreso</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </PageLayout>
  );
}