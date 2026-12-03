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
      codProv { codProv nombre }
      codOficDest {
        codOfic
        codDpto
        desDpto
        nivel
        codPadre {
          codOfic
          codDpto
          nivel
          codPadre {
            codOfic
            codDpto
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
        nivel
        codPadre {
          codOfic
          codDpto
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
      ingreso { nroIngreso glosa estado fotoBien fotoPlaca voBoNombre voBoCargo voBoFecha voBoAprobadoPor }
    }
  }
`;

const estadoLabel: Record<string, string> = { 'E': 'Elaborado', 'A': 'Aprobado', 'C': 'Cerrado' };
const estadoClass: Record<string, string> = { 'E': 'badge-warning', 'A': 'badge-success', 'C': 'badge-info' };

const FORM_VACIO = {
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
  const [form, setForm] = useState<any>(FORM_VACIO);
  const [paginaActual, setPaginaActual] = useState(1);
  const [busqueda, setBusqueda] = useState('');
  const [filtroGestion, setFiltroGestion] = useState('');
  const [filtroMes, setFiltroMes] = useState('');
  const [filtroFecha, setFiltroFecha] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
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
      anio: filtroGestion ? parseInt(filtroGestion, 10) : null,
      mes: filtroMes ? parseInt(filtroMes, 10) : null,
      fecha: filtroFecha || null,
      tipoIngreso: filtroTipo ? parseInt(filtroTipo, 10) : null,
      estado: filtroEstado || null,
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
    if (!form.codProv || !form.codOficDest || !form.codEmpRecep || !form.codEmpDest) {
      alert('Por favor selecciona un Proveedor, Oficina Destino y ambos Responsables.');
      return;
    }
    const oficSel = cats?.todasOficinas?.find((o: any) => String(o.codOfic) === String(form.codOficDest));
    if (!oficSel || Number(oficSel.nivel) !== 3) {
      alert('La Oficina Destino debe ser obligatoriamente de Nivel 3.');
      return;
    }

    try {
      await crearIngreso({ variables: {
          gestion: form.gestion ? parseInt(form.gestion) : null,
          actaRecep: form.actaRecep || null,
          codProv: form.codProv ? parseInt(form.codProv) : null,
          codOficDest: form.codOficDest ? parseInt(form.codOficDest) : null,
          codEmpRecep: form.codEmpRecep ? parseInt(form.codEmpRecep) : null,
          tipoEmpRecep: form.codEmpRecep ? 2 : null, // 2 = Responsable
          codEmpDest: form.codEmpDest ? parseInt(form.codEmpDest) : null,
          tipoEmpDest: form.codEmpDest ? 2 : null, // 2 = Responsable
          glosa: form.glosa || null,
          nroFactura: form.nroFactura ? parseInt(form.nroFactura) : null,
          fechaFactura: form.fechaFactura || null,
          fechaRecep: form.fechaRecep || null,
          nroEgreso: form.nroEgreso ? parseInt(form.nroEgreso) : null,
          estado: form.estado,
          fotoBien: form.fotoBien || null,
          fotoPlaca: form.fotoPlaca || null,
          voBoNombre: form.voBoNombre || null,
          voBoCargo: form.voBoCargo || null,
          voBoFecha: form.voBoFecha || null,
          voBoAprobadoPor: form.voBoAprobadoPor ? parseInt(form.voBoAprobadoPor) : null,
      }});
      setShowModal(false);
      refetch();
    } catch (e: any) { alert('Error: ' + e.message); }
  };

  // Autocomplete selecting handlers
  const handleSelectOficina = (o: any) => {
    const unified = getOfficeUnifiedCode(o);
    setForm({ ...form, codOficDest: o.codOfic });
    setOficinaSearch(unified);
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
      return (
        fullCode.includes(query) ||
        unifiedCode.includes(queryNoHyphen)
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

  const filteredResponsiblesRecep = cats?.todosResponsables?.filter((r: any) => {
    return String(r.codEstprog || '').toLowerCase().includes(recepSearch.trim().toLowerCase());
  }) || [];

  const [mostrarTodosRespDest, setMostrarTodosRespDest] = useState(false);

  const oficinaDestObj = cats?.todasOficinas?.find(
    (o: any) => String(o.codOfic) === String(form.codOficDest)
  );
  const {
    lista: respDestPorSede,
    filtradoPorSede: destFiltradoPorSede,
    sedeNombre: sedeDestNombre,
  } = filtrarResponsablesPorSede(cats?.todosResponsables || [], oficinaDestObj, mostrarTodosRespDest);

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

  return (
    <PageLayout
      title="Ingresos de Bienes"
      actions={[
        ...(puedeCrear ? [{ label: 'Nuevo', icon: '+', variant: 'primary' as const, onClick: abrirNuevo }] : []),
        { label: 'Actualizar', icon: '\u21BA', onClick: () => refetch() },
      ]}
    >

      <div className="flex flex-wrap gap-3 mb-4 items-end">
        <div className="form-group">
          <label>Buscar por código, Nro., acta, proveedor u oficina</label>
          <input value={busqueda} onChange={e => actualizarFiltro(() => setBusqueda(e.target.value))} placeholder="Código o texto..." />
        </div>
        <div className="form-group">
          <label>Año</label>
          <input type="number" value={filtroGestion} onChange={e => actualizarFiltro(() => setFiltroGestion(e.target.value))} placeholder="Gestión" />
        </div>
        <div className="form-group">
          <label>Mes</label>
          <select value={filtroMes} onChange={e => actualizarFiltro(() => setFiltroMes(e.target.value))}>
            <option value="">Todos</option>
            {Array.from({ length: 12 }, (_, index) => (
              <option key={index + 1} value={index + 1}>{index + 1}</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label>Fecha (recepción, factura o egreso)</label>
          <input type="date" value={filtroFecha} onChange={e => actualizarFiltro(() => setFiltroFecha(e.target.value))} />
        </div>
        <div className="form-group">
          <label>Tipo de ingreso (código)</label>
          <input type="number" value={filtroTipo} onChange={e => actualizarFiltro(() => setFiltroTipo(e.target.value))} placeholder="Tipo" />
        </div>
        <div className="form-group">
          <label>Estado</label>
          <select value={filtroEstado} onChange={e => actualizarFiltro(() => setFiltroEstado(e.target.value))}>
            <option value="">Todos</option>
            <option value="E">Elaborado</option>
            <option value="A">Aprobado</option>
            <option value="C">Cerrado</option>
            <option value="B">Anulado</option>
          </select>
        </div>
      </div>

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
                </tr>
              ))
            ) : (
              <>
                {ingresos.length === 0 && (
                  <tr><td colSpan={10} className="empty">No hay ingresos registrados</td></tr>
                )}
                {ingresos.map((i: any) => (

                  <tr key={i.nroIngreso} className="border-b border-slate-700 hover:bg-slate-700/30 transition">
                    <td><strong>#{i.nroIngreso}</strong></td>
                    <td>{i.gestion || '-'}</td>
                    <td>{i.tipoIngreso ?? '-'}</td>
                    <td>{i.actaRecep || '-'}</td>
                    <td className="max-w-[200px] truncate" title={i.glosa}>{i.glosa || '-'}</td>
                   <td>{i.codProv?.codProv ?? '-'}</td>

                
<td>
  {i.codOficDest
    ? getOfficeUnifiedCode(i.codOficDest)
    : '-'}
</td>

                <td>{i.fechaRecep || '-'}</td>
                <td>{i.nroFactura || '-'}</td>
                <td>
                  <span className={`badge ${estadoClass[i.estado] || 'badge-secondary'}`}>
                    {estadoLabel[i.estado] || i.estado || '-'}
                  </span>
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
                    <label>Gestión (año)</label>
                    <input 
                      list="gestiones-lista" 
                      type="text" 
                      inputMode="numeric"
                      value={form.gestion} 
                      onChange={e => setForm({...form, gestion: e.target.value.replace(/[^0-9]/g, '')})} 
                      placeholder="Ej. 2026" 
                    />
                    <datalist id="gestiones-lista">
                      {cats?.todasGestiones?.map((g: any) => (
                        <option key={g.codGest} value={g.gestIni} />
                      ))}
                    </datalist>
                  </div>
                <div className="form-group">
                  <label>Acta de Recepción</label>
                  <input value={form.actaRecep} onChange={e => setForm({...form, actaRecep: e.target.value})} placeholder="Nro. acta" />
                </div>
              </>

              <div className="form-group form-group-full">
                <label>Glosa / Descripción</label>
                <input value={form.glosa} onChange={e => setForm({...form, glosa: e.target.value})} placeholder="Descripción del ingreso" />
              </div>

              <>
                <div className="section-label">Proveedor y Destino</div>
                <div className="form-group">
                  <label>Proveedor</label>
                  <select value={form.codProv} onChange={e => setForm({...form, codProv: e.target.value})}>
                    <option value="">Seleccionar...</option>
                    {cats?.todosProvedores?.map((p: any) => (
                      <option key={p.codProv} value={p.codProv}>[{p.codProv}] {p.nombre}</option>
                    ))}
                  </select>
                </div>
                
                <div className="form-group">
                  <label>Oficina Destino (Nivel 3) *</label>
                  <div className="autocomplete-container">
                    <input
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
                      placeholder="Buscar por código (1-01-01)..."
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
                              {unified}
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
                  <label>Unidad/Administración que Recepciona (código) *</label>
                  <div className="autocomplete-container">
                    <input
                      type="text"
                      value={recepSearch}
                      onChange={e => {
                        setRecepSearch(e.target.value);
                        setForm({ ...form, codEmpRecep: '' });
                        setShowRecepDropdown(true);
                      }}
                      onFocus={() => setShowRecepDropdown(true)}
                      onBlur={() => setTimeout(() => setShowRecepDropdown(false), 200)}
                      placeholder="Código de unidad (ej. 1221)"
                    />
                    {showRecepDropdown && (
                      <ul className="autocomplete-dropdown">
                        {filteredResponsiblesRecep.map((r: any) => (
                          <li
                            key={r.codResp}
                            style={{ padding: '0.5rem', cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }}
                            onMouseDown={() => handleSelectRecep(r)}
                          >
                            {r.codEstprog} — {r.codEmp.nombre} {r.codEmp.apellido}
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label style={{ margin: 0 }}>Unidad/Administración de Destino (código) *</label>
                    {(destFiltradoPorSede || mostrarTodosRespDest) && oficinaDestObj && (
                      <button
                        type="button"
                        onClick={() => setMostrarTodosRespDest(v => !v)}
                        style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', padding: 0, textDecoration: 'underline' }}
                      >
                        {mostrarTodosRespDest ? 'Filtrar por sede' : `${sedeDestNombre} · Ver todos`}
                      </button>
                    )}
                  </div>
                  <div className="autocomplete-container">
                    <input
                      type="text"
                      value={destSearch}
                      onChange={e => {
                        setDestSearch(e.target.value);
                        setForm({ ...form, codEmpDest: '' });
                        setShowDestDropdown(true);
                      }}
                      onFocus={() => setShowDestDropdown(true)}
                      onBlur={() => setTimeout(() => setShowDestDropdown(false), 200)}
                      placeholder="Código de unidad (ej. 1221)"
                    />
                    {showDestDropdown && (
                      <ul className="autocomplete-dropdown">
                        {filteredResponsiblesDest.map((r: any) => (
                          <li
                            key={r.codResp}
                            style={{ padding: '0.5rem', cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }}
                            onMouseDown={() => handleSelectDest(r)}
                          >
                            {r.codEstprog} — {r.codEmp.nombre} {r.codEmp.apellido}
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
                  <input type="date" value={form.fechaRecep} onChange={e => setForm({...form, fechaRecep: e.target.value})} />
                </div>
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
                  <input type="number" value={form.nroFactura} onChange={e => setForm({...form, nroFactura: e.target.value})} />
                </div>
                <div className="form-group">
                  <label>Fecha Factura</label>
                  <input type="date" value={form.fechaFactura} onChange={e => setForm({...form, fechaFactura: e.target.value})} />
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
                  <input type="number" value={form.nroEgreso} onChange={e => setForm({...form, nroEgreso: e.target.value})} />
                </div>
              </>

              <div className="section-label">Visto Bueno de Autoridad Facultativa</div>
              <div className="form-group">
                <label>Autoridad facultativa (seleccionar por código)</label>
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
                  {cats?.todosEmpleados?.map((empleado: any) => (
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
                <input type="date" value={form.voBoFecha} onChange={e => setForm({...form, voBoFecha: e.target.value})} />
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
    </PageLayout>
  );
}