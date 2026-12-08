import BuscadorInteligente, { coincideBusqueda } from '../components/ui/BuscadorInteligente';
import PaginationBar from '../components/ui/PaginationBar';
import PageLayout from '../components/ui/PageLayout';
import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation } from '@apollo/client';
import { GET_OFICINAS } from '../graphql/queries';
import { CREAR_OFIC, EDITAR_OFIC } from '../graphql/mutations';
import { useAuth } from '../context/AuthContext';
import MapPicker from '../components/ui/MapPicker';

// Componente para búsqueda con autocompletado
const SearchableSelect = ({ options, value, onChange, placeholder }: any) => {
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const prevValueRef = React.useRef(value);

  useEffect(() => {
    if (value) {
      const selected = options.find((o: any) => String(o.value) === String(value));
      if (selected) setSearch(`[${selected.code}] ${selected.label}`);
    } else if (prevValueRef.current) {
      setSearch('');
    }
    prevValueRef.current = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const filtered = options.filter((o: any) => 
    o.label.toLowerCase().includes(search.toLowerCase()) || 
    o.code?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <input 
        type="text" 
        value={search} 
        placeholder={placeholder}
        onChange={e => {
          setSearch(e.target.value);
          setIsOpen(true);
          onChange(''); // Limpiar valor seleccionado al escribir
        }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setTimeout(() => setIsOpen(false), 200)}
        style={{ width: '100%', padding: '0.5rem', border: '1px solid #ccc', borderRadius: '4px' }}
      />
      {isOpen && (
        <ul style={{ position: 'absolute', top: '100%', left: 0, right: 0, maxHeight: 200, overflowY: 'auto', background: 'white', border: '1px solid #ccc', zIndex: 100, listStyle: 'none', padding: 0, margin: 0, borderRadius: '4px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
          {filtered.map((o: any) => (
            <li 
              key={o.value} 
              style={{ padding: '10px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
              onMouseDown={() => {
                onChange(o.value);
                setSearch(`[${o.code}] ${o.label}`);
                setIsOpen(false);
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f0f4ff')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'white')}
            >
              <strong>[{o.code}]</strong> {o.label}
            </li>
          ))}
          {filtered.length === 0 && <li style={{ padding: '10px', color: '#999' }}>No se encontraron coincidencias</li>}
        </ul>
      )}
    </div>
  );
};

const flattenTree = (oficinas: any[]): any[] => {
  const map: Record<number, any> = {};
  const roots: any[] = [];
  oficinas.forEach(o => { map[o.codOfic] = { ...o, children: [] }; });
  oficinas.forEach(o => {
    if (o.codPadre && map[o.codPadre.codOfic]) {
      map[o.codPadre.codOfic].children.push(map[o.codOfic]);
    } else {
      roots.push(map[o.codOfic]);
    }
  });
  const cmp = (a: any, b: any) =>
    String(a.codDpto || '').localeCompare(String(b.codDpto || ''), undefined, { numeric: true, sensitivity: 'base' });
  const result: any[] = [];
  const walk = (nodes: any[]) => {
    nodes.sort(cmp);
    nodes.forEach(n => {
      result.push(n);
      if (n.children.length > 0) walk(n.children);
    });
  };
  walk(roots);
  return result;
};

const nivelNombre: Record<number, string> = {
  1: 'Campus / Institución',
  2: 'Edificio / Facultad',
  3: 'Unidad / Departamento',
};



export default function Oficinas() {
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [pasteCoords, setPasteCoords] = useState('');
  const [codigoError, setCodigoError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [campoOficina, setCampoOficina] = useState('todos');
  const [paginaActual, setPaginaActual] = useState(1);
  const ITEMS_POR_PAGINA = 15;
  const [focusCodigo, setFocusCodigo] = useState<string | null>(null);
  const [form, setForm] = useState({ codDpto: '', desDpto: '', codPadre: '', nivel: '1', aB: 'A', latitud: '', longitud: '' });

  const { data, loading, error, refetch } = useQuery(GET_OFICINAS);
  const [crearOfic] = useMutation(CREAR_OFIC);
  const [editarOfic] = useMutation(EDITAR_OFIC);

  const parsearCoordenadas = (texto: string) => {
    setPasteCoords(texto);
    if (!texto.trim()) {
      setForm(prev => ({ ...prev, latitud: '', longitud: '' }));
      return;
    }
    // 1. Priorizar pin exacto en URL de Google Maps (!3dLAT!4dLNG)
    const pinMatch = texto.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i);
    if (pinMatch) {
      setForm(prev => ({ ...prev, latitud: pinMatch[1], longitud: pinMatch[2] }));
      return;
    }
    // 2. Pin en URL de OpenStreetMap (mlat=...&mlon=...)
    const mlatMatch = texto.match(/mlat=(-?\d+(?:\.\d+)?)/i);
    const mlonMatch = texto.match(/mlon=(-?\d+(?:\.\d+)?)/i);
    if (mlatMatch && mlonMatch) {
      setForm(prev => ({ ...prev, latitud: mlatMatch[1], longitud: mlonMatch[1] }));
      return;
    }
    // 3. Par directo "-17.775234, -63.195812"
    const pairMatch = texto.match(/(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/);
    if (pairMatch) {
      setForm(prev => ({ ...prev, latitud: pairMatch[1], longitud: pairMatch[2] }));
    }
  };

  const abrirNuevo = () => {
    setEditId(null);
    setPasteCoords('');
    setCodigoError('');
    setForm({ codDpto: '', desDpto: '', codPadre: '', nivel: '1', aB: 'A', latitud: '', longitud: '' });
    setShowModal(true);
  };

  const abrirEditar = (o: any) => {
    setEditId(Number(o.codOfic));
    setCodigoError('');
    setPasteCoords(o.latitud != null && o.longitud != null ? `${o.latitud}, ${o.longitud}` : '');
    setForm({
      codDpto: o.codDpto || '',
      desDpto: o.desDpto || '',
      codPadre: o.codPadre?.codOfic ? String(o.codPadre.codOfic) : '',
      nivel: String(o.nivel || 1),
      aB: o.aB || 'A',
      latitud: o.latitud != null ? String(o.latitud) : '',
      longitud: o.longitud != null ? String(o.longitud) : '',
    });
    setShowModal(true);
  };

  const codigoLimpio = form.codDpto.trim().toLowerCase();
  const codigoDuplicado = Boolean(
    codigoLimpio &&
    data?.todasOficinas?.some(
      (o: any) =>
        String(o.codDpto || '').trim().toLowerCase() === codigoLimpio &&
        (editId === null || Number(o.codOfic) !== editId)
    )
  );

  const handleSubmit = async () => {
    setCodigoError('');
    if (!form.codDpto.trim()) {
      setCodigoError('El código es obligatorio.');
      return;
    }
    if (codigoDuplicado) {
      setCodigoError(`El código '${form.codDpto.trim()}' ya existe, ingrese otro código distinto.`);
      return;
    }
    const esNivel3 = parseInt(form.nivel) === 3;
    const latNum = esNivel3 && form.latitud.trim() !== '' ? parseFloat(form.latitud) : null;
    const lngNum = esNivel3 && form.longitud.trim() !== '' ? parseFloat(form.longitud) : null;
    if ((latNum !== null && isNaN(latNum)) || (lngNum !== null && isNaN(lngNum))) {
      alert('Las coordenadas de latitud/longitud no son válidas.');
      return;
    }
    try {
      if (editId !== null) {
        await editarOfic({ variables: {
          codOfic: editId,
          codDpto: form.codDpto.trim(),
          desDpto: form.desDpto,
          codPadre: form.codPadre ? parseInt(form.codPadre) : null,
          latitud: latNum,
          longitud: lngNum,
          aB: form.aB,
        }});
      } else {
        await crearOfic({ variables: {
          codDpto: form.codDpto.trim(), desDpto: form.desDpto, codGest: 1,
          codPadre: form.codPadre ? parseInt(form.codPadre) : null,
          latitud: latNum,
          longitud: lngNum,
        }});
      }
      const codigoGuardado = form.codDpto.trim();
      setShowModal(false);
      setEditId(null);
      setPasteCoords('');
      setCodigoError('');
      setBusqueda('');
      setFocusCodigo(codigoGuardado);
      setForm({ codDpto: '', desDpto: '', codPadre: '', nivel: '1', aB: 'A', latitud: '', longitud: '' });
      await refetch();
    } catch (e: any) {
      const msg = e?.message || 'Error al guardar';
      if (msg.toLowerCase().includes('código') || msg.toLowerCase().includes('jerarquía') || msg.toLowerCase().includes('formato')) {
        setCodigoError(msg);
      } else {
        alert('Error: ' + msg);
      }
    }
  };

  const { user } = useAuth();
  const puedeCrear = user?.esAdmin || user?.permisos.includes('crear_ubicacion');
  const puedeEditar = user?.esAdmin || user?.permisos.includes('editar_ubicacion') || user?.permisos.includes('crear_ubicacion');

  const oficinasOrdenadas = useMemo(() => {
    if (!data?.todasOficinas) return [];
    return flattenTree(data.todasOficinas);
  }, [data?.todasOficinas]);

  const oficinasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return oficinasOrdenadas;
    return oficinasOrdenadas.filter((o: any) =>
      coincideBusqueda({ codigo: o.codDpto, nombre: o.desDpto }, campoOficina, q)
    );
  }, [oficinasOrdenadas, busqueda, campoOficina]);

  useEffect(() => {
    if (!focusCodigo || oficinasFiltradas.length === 0) return;
    const idx = oficinasFiltradas.findIndex(
      (o: any) => String(o.codDpto || '').trim().toLowerCase() === focusCodigo.toLowerCase()
    );
    if (idx !== -1) {
      setPaginaActual(Math.floor(idx / ITEMS_POR_PAGINA) + 1);
      setFocusCodigo(null);
    }
  }, [focusCodigo, oficinasFiltradas, ITEMS_POR_PAGINA]);

  const totalRegistros = oficinasFiltradas.length;
  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / ITEMS_POR_PAGINA));
  const paginaSegura = Math.min(paginaActual, totalPaginas);
  const oficinasPaginadas = useMemo(() => {
    const inicio = (paginaSegura - 1) * ITEMS_POR_PAGINA;
    return oficinasFiltradas.slice(inicio, inicio + ITEMS_POR_PAGINA);
  }, [oficinasFiltradas, paginaSegura, ITEMS_POR_PAGINA]);

  if (loading) return <div className="loading">Cargando oficinas...</div>;
  if (error) return <div className="error">Error: {error.message}</div>;

  const getParentOptions = () => {
    if (!data?.todasOficinas) return [];
    return data.todasOficinas
      .filter((o: any) => o.nivel === parseInt(form.nivel) - 1)
      .map((o: any) => ({ value: o.codOfic, label: o.desDpto, code: o.codDpto }));
  };

  return (
    <PageLayout
      title="Oficinas / Unidades"
      toolbar={
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', width: '100%' }}>
          <BuscadorInteligente valor={busqueda} onCambio={v => { setBusqueda(v); setPaginaActual(1); }} placeholder="Buscar oficina..." campo={campoOficina} criterios={[{ value: "todos", label: "Todos" }, { value: "codigo", label: "Código" }, { value: "nombre", label: "Nombre" }]} onCampo={v => { setCampoOficina(v); setBusqueda(''); setPaginaActual(1); }} />
          {puedeCrear && (
            <button type="button" className="action-btn action-btn-primary catalog-new-btn" onClick={abrirNuevo} style={{ height: '40px', flexShrink: 0, marginLeft: 'auto' }}>Nuevo</button>
          )}
        </div>
      }
      footer={
        <PaginationBar
          paginaActual={paginaSegura}
          totalPaginas={totalPaginas}
          totalRegistros={totalRegistros}
          mostrando={oficinasPaginadas.length}
          etiqueta="oficinas"
          onPageChange={setPaginaActual}
        />
      }
    >
      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Descripción</th>
              <th>Código</th>
              <th>Nivel</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {oficinasPaginadas.length === 0 && <tr><td colSpan={5} className="empty">No hay oficinas registradas</td></tr>}
            {oficinasPaginadas.map((o: any) => {
              const sangria = ((o.nivel || 1) - 1) * 28;
              const prefijos = ['', '├─ ', '└── '];
              const prefijo = prefijos[Math.min((o.nivel || 1) - 1, 2)];
              return (
              <tr key={o.codOfic} style={{ backgroundColor: o.nivel === 1 ? '#f0f4ff' : o.nivel === 2 ? '#f8fff8' : 'white' }}>
                <td>
                  <div style={{ paddingLeft: sangria, fontWeight: o.nivel === 1 ? 700 : 400, color: o.nivel === 1 ? '#1a3c6e' : o.nivel === 2 ? '#2d6a4f' : '#333' }}>
                    <span style={{ color: '#bbb', marginRight: 4 }}>{prefijo}</span>
                    {o.desDpto}
                    {o.latitud != null && o.longitud != null && (
                      <span
                        title={`Ubicación exacta: ${o.latitud}, ${o.longitud}`}
                        style={{
                          marginLeft: '8px',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: '#e0f2fe',
                          color: '#0369a1',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          border: '1px solid #bae6fd'
                        }}
                      >
                        GPS
                      </span>
                    )}
                  </div>
                </td>
                <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{o.codDpto}</td>
                <td>
                  <span className={`badge ${o.nivel === 1 ? 'badge-info' : o.nivel === 2 ? 'badge-success' : 'badge-secondary'}`}>
                    {nivelNombre[o.nivel] || `Nivel ${o.nivel}`}
                  </span>
                </td>
                <td><span className={`badge ${o.aB === 'A' ? 'badge-success' : 'badge-danger'}`}>{o.aB === 'A' ? 'Activo' : 'Baja'}</span></td>
                <td>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {puedeEditar && <button className="btn btn-warning btn-sm" onClick={() => abrirEditar(o)}>Editar</button>}
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">{editId !== null ? 'Editar Oficina / Unidad' : 'Nueva Oficina / Unidad'}</h2>
            <div className="form-grid">
              <div className="form-group">
                <label>Nivel *</label>
                <select value={form.nivel} onChange={e => setForm({...form, nivel: e.target.value, codPadre: ''})} disabled={editId !== null}>
                  <option value="1">Nivel 1 — Campus / Institución</option>
                  <option value="2">Nivel 2 — Edificio / Facultad</option>
                  <option value="3">Nivel 3 — Unidad / Departamento</option>
                </select>
              </div>
              <div className="form-group">
                <label>Código *</label>
                <input
                  value={form.codDpto}
                  onChange={e => {
                    setCodigoError('');
                    setForm({...form, codDpto: e.target.value});
                  }}
                  style={(codigoDuplicado || codigoError) ? { borderColor: '#dc2626', borderWidth: '1.5px' } : undefined}
                  placeholder={
                    form.nivel === '1'
                      ? 'Ej: 1'
                      : form.codPadre
                        ? `Ej: ${data?.todasOficinas?.find((o: any) => String(o.codOfic) === String(form.codPadre))?.codDpto || '1'}-01`
                        : (form.nivel === '2' ? 'Ej: 1-01' : 'Ej: 1-01-01')
                  }
                />
                {(codigoDuplicado || codigoError) && (
                  <span style={{ display: 'block', marginTop: '4px', fontSize: '0.75rem', fontWeight: 700, color: '#dc2626' }}>
                    {codigoDuplicado
                      ? `El código '${form.codDpto.trim()}' ya existe, ingrese otro código distinto.`
                      : codigoError}
                  </span>
                )}
              </div>
              <div className="form-group form-group-full">
                <label>Descripción *</label>
                <input value={form.desDpto} onChange={e => setForm({...form, desDpto: e.target.value})} placeholder="Nombre de la oficina" />
              </div>
              {parseInt(form.nivel) > 1 && (
                <div className="form-group form-group-full">
                  <label>Oficina Padre *</label>
                  <SearchableSelect 
                    options={getParentOptions()}
                    value={form.codPadre}
                    onChange={(val: string) => setForm({...form, codPadre: val})}
                    placeholder="Buscar por código o nombre..."
                  />
                </div>
              )}
              <div className="form-group">
                <label>Estado</label>
                <select value={form.aB} onChange={e => setForm({...form, aB: e.target.value})}>
                  <option value="A">Activo</option>
                  <option value="B">Baja</option>
                </select>
              </div>
              {parseInt(form.nivel) === 3 && (
                <>
                  <div className="form-group form-group-full">
                    <label>Ubicación GPS / Coordenadas (Opcional)</label>
                    <input
                      value={pasteCoords}
                      onChange={e => parsearCoordenadas(e.target.value)}
                      placeholder="Ej: -17.775234, -63.195812 (o haz clic en el mapa)"
                    />
                  </div>
                  <div className="form-group form-group-full">
                    <MapPicker
                      lat={parseFloat(form.latitud) || -17.7760}
                      lng={parseFloat(form.longitud) || -63.1955}
                      interactive={true}
                      height={220}
                      onSelect={(newLat, newLng) => {
                        setForm(prev => ({
                          ...prev,
                          latitud: String(newLat),
                          longitud: String(newLng),
                        }));
                        setPasteCoords(`${newLat}, ${newLng}`);
                      }}
                    />
                  </div>
                </>
              )}
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleSubmit}>Guardar</button>
            </div>
          </div>
        </div>
      )}
    </PageLayout>
  );
}