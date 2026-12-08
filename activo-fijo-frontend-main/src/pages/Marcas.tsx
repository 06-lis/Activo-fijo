import PaginationBar from '../components/ui/PaginationBar';
import BuscadorInteligente, { coincideBusqueda } from '../components/ui/BuscadorInteligente';
import PageLayout from '../components/ui/PageLayout';
import React, { useState } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import { useAuth } from '../context/AuthContext';

const GET_MARCAS = gql`query { todasMarcas { codMarca desMarca } }`;
const GET_MODELOS = gql`query { todosModelos { codModelo desModelo codMarca { codMarca desMarca } } }`;
const CREAR_MARCA = gql`mutation CrearMarca($desMarca: String!) { crearMarca(desMarca: $desMarca) { marca { codMarca desMarca } } }`;
const EDITAR_MARCA = gql`mutation EditarMarca($codMarca: Int!, $desMarca: String!) { editarMarca(codMarca: $codMarca, desMarca: $desMarca) { marca { codMarca desMarca } } }`;
const ELIMINAR_MARCA = gql`mutation($codMarca: Int!) { eliminarMarca(codMarca: $codMarca) { ok } }`;
const CREAR_MODELO = gql`mutation CrearModelo($codMarca: Int!, $desModelo: String!) { crearModelo(codMarca: $codMarca, desModelo: $desModelo) { modelo { codModelo desModelo } } }`;

export default function Marcas({ embedded }: { embedded?: boolean } = {}) {
  const { user } = useAuth();
  const puedeCrearMarca = user?.esAdmin || user?.permisos.includes('crear_marca');
  const puedeEditarMarca = user?.esAdmin || user?.permisos.includes('editar_marca');
  const puedeEliminarMarca = user?.esAdmin || user?.permisos.includes('eliminar_marca');
  const puedeCrearModelo = user?.esAdmin || user?.permisos.includes('crear_modelo');


  const [pestana, setPestana] = useState<'marcas' | 'modelos'>('marcas');
  const [paginaMarca, setPaginaMarca] = useState(1);
  const [paginaModelo, setPaginaModelo] = useState(1);
  const ITEMS_POR_PAGINA = 20;
  const MODELOS_POR_PAGINA = 15;
  const [busquedaMarca, setBusquedaMarca] = useState('');
  const [campoMarca, setCampoMarca] = useState('todos');
  const [busquedaModelo, setBusquedaModelo] = useState('');
  const [campoModelo, setCampoModelo] = useState('todos');
  const [showMarcaModal, setShowMarcaModal] = useState(false);
  const [showModeloModal, setShowModeloModal] = useState(false);
  const [editandoMarca, setEditandoMarca] = useState<any>(null);
  const [formMarca, setFormMarca] = useState({ desMarca: '' });
  const [formModelo, setFormModelo] = useState({ codMarca: '', desModelo: '' });

  const { data: marcasData, loading, error, refetch: refetchMarcas } = useQuery(GET_MARCAS);
  const { data: modelosData, refetch: refetchModelos } = useQuery(GET_MODELOS);
  const [crearMarca] = useMutation(CREAR_MARCA);
  const [editarMarca] = useMutation(EDITAR_MARCA);
  const [eliminarMarca] = useMutation(ELIMINAR_MARCA);
  const [crearModelo] = useMutation(CREAR_MODELO);

  const handleMarca = async () => {
    try {
      if (editandoMarca) {
        await editarMarca({ variables: { codMarca: editandoMarca.codMarca, desMarca: formMarca.desMarca } });
      } else {
        await crearMarca({ variables: { desMarca: formMarca.desMarca } });
      }
      setShowMarcaModal(false); setEditandoMarca(null); setFormMarca({ desMarca: '' }); await Promise.all([refetchMarcas(), refetchModelos()]);
    } catch (e: any) { alert('Error: ' + e.message); }
  };

  const handleModelo = async () => {
    try {
      await crearModelo({ variables: { codMarca: parseInt(formModelo.codMarca), desModelo: formModelo.desModelo } });
      setShowModeloModal(false); setFormModelo({ codMarca: '', desModelo: '' }); await Promise.all([refetchMarcas(), refetchModelos()]);
    } catch (e: any) { alert('Error: ' + e.message); }
  };

  const marcasFiltradas = (marcasData?.todasMarcas || []).filter((m: any) => coincideBusqueda({ codigo: m.codMarca, nombre: m.desMarca }, campoMarca, busquedaMarca));
  const modelosFiltrados = (modelosData?.todosModelos || []).filter((m: any) => coincideBusqueda({ codigo: m.codModelo, nombre: m.desModelo, marca: m.codMarca?.desMarca }, campoModelo, busquedaModelo));

  const totalPaginasMarca = Math.max(1, Math.ceil(marcasFiltradas.length / ITEMS_POR_PAGINA));
  const totalPaginasModelo = Math.max(1, Math.ceil(modelosFiltrados.length / MODELOS_POR_PAGINA));
  const paginaMarcaSegura = Math.min(paginaMarca, totalPaginasMarca);
  const paginaModeloSegura = Math.min(paginaModelo, totalPaginasModelo);
  const marcasPaginadas = marcasFiltradas.slice((paginaMarcaSegura - 1) * ITEMS_POR_PAGINA, paginaMarcaSegura * ITEMS_POR_PAGINA);
  const modelosPaginados = modelosFiltrados.slice((paginaModeloSegura - 1) * MODELOS_POR_PAGINA, paginaModeloSegura * MODELOS_POR_PAGINA);

  if (loading) return <div className="loading">Cargando...</div>;
  if (error) return <div className="error">Error: {error.message}</div>;

  return (
    <PageLayout embedded={embedded} title="Marcas y Modelos">

      <div className="tabs" style={{ marginBottom: '16px' }}>
        <button
          onClick={() => setPestana('marcas')}
          className={`tab-btn ${pestana === 'marcas' ? 'active' : ''}`}
        >
          Marcas
        </button>

        <button
          onClick={() => setPestana('modelos')}
          className={`tab-btn ${pestana === 'modelos' ? 'active' : ''}`}
        >
          Modelos
        </button>
      </div>

      {pestana === 'marcas' && (
        <PageLayout
          embedded={true}
          title=""
          toolbar={
            <div style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
              <BuscadorInteligente valor={busquedaMarca} onCambio={v => { setBusquedaMarca(v); setPaginaMarca(1); }} placeholder="Buscar..." campo={campoMarca} criterios={[{ value: "todos", label: "Todos" }, { value: "codigo", label: "Código" }, { value: "nombre", label: "Nombre" }]} onCampo={v => { setCampoMarca(v); setPaginaMarca(1); setBusquedaMarca(''); }} />
              
              <span>{marcasFiltradas.length} de {marcasData?.todasMarcas?.length || 0} registros</span>
            </div>
          }
          actions={puedeCrearMarca ? [{
            label: 'Nueva Marca',
            variant: 'primary' as const,
            onClick: () => {
              setEditandoMarca(null);
              setFormMarca({ desMarca: '' });
              setShowMarcaModal(true);
            }
          }] : []}
        >
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Nro.</th>
                  <th>Marca</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {marcasFiltradas.length === 0 && (
                  <tr>
                    <td colSpan={3} className="empty">
                      No hay marcas
                    </td>
                  </tr>
                )}

                {marcasPaginadas.map((m: any) => (
                  <tr key={m.codMarca}>
                    <td><strong>#{m.codMarca}</strong></td>
                    <td>{m.desMarca}</td>
                    <td>
                      <div className="btn-group">
                        {puedeEditarMarca && (
                          <button
                            className="btn btn-warning btn-sm"
                            onClick={() => {
                              setEditandoMarca(m);
                              setFormMarca({ desMarca: m.desMarca });
                              setShowMarcaModal(true);
                            }}
                          >
                            Editar
                          </button>
                        )}

                        {puedeEliminarMarca && (
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              if (window.confirm('¿Eliminar?')) {
                                try {
                                  await eliminarMarca({
                                    variables: {
                                      codMarca: Number(m.codMarca)
                                    }
                                  });
                                  await Promise.all([
                                    refetchMarcas(),
                                    refetchModelos()
                                  ]);
                                } catch (e: any) {
                                  alert(e.message);
                                }
                              }
                            }}
                          >
                            Eliminar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar paginaActual={paginaMarcaSegura} totalPaginas={totalPaginasMarca} totalRegistros={marcasFiltradas.length} mostrando={marcasPaginadas.length} etiqueta="marcas" onPageChange={setPaginaMarca} siempreVisible />
        </PageLayout>
      )}

      {pestana === 'modelos' && (
        <PageLayout
          embedded={true}
          title=""
          toolbar={
            <div style={{display:'flex',alignItems:'center',gap:'10px',flexWrap:'wrap'}}>
              <BuscadorInteligente valor={busquedaModelo} onCambio={v => { setBusquedaModelo(v); setPaginaModelo(1); }} placeholder="Buscar..." campo={campoModelo} criterios={[{ value: "todos", label: "Todos" }, { value: "codigo", label: "Código" }, { value: "nombre", label: "Modelo" }, { value: "marca", label: "Marca" }]} onCampo={v => { setCampoModelo(v); setPaginaModelo(1); setBusquedaModelo(''); }} />
              
              <span>{modelosFiltrados.length} de {modelosData?.todosModelos?.length || 0} registros</span>
            </div>
          }
          actions={puedeCrearModelo ? [{
            label: 'Nuevo Modelo',
            variant: 'primary' as const,
            onClick: () => setShowModeloModal(true)
          }] : []}
        >
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Nro.</th>
                  <th>Modelo</th>
                  <th>Marca</th>
                </tr>
              </thead>
              <tbody>
                {modelosFiltrados.length === 0 && (
                  <tr>
                    <td colSpan={3} className="empty">
                      No hay modelos
                    </td>
                  </tr>
                )}

                {modelosPaginados.map((m: any) => (
                  <tr key={m.codModelo}>
                    <td><strong>#{m.codModelo}</strong></td>
                    <td>{m.desModelo}</td>
                    <td>{m.codMarca?.desMarca}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar paginaActual={paginaModeloSegura} totalPaginas={totalPaginasModelo} totalRegistros={modelosFiltrados.length} mostrando={modelosPaginados.length} etiqueta="modelos" onPageChange={setPaginaModelo} siempreVisible />
        </PageLayout>
      )}
      {showMarcaModal && (
        <div className="modal-overlay">
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">{editandoMarca ? 'Editar Marca' : 'Nueva Marca'}</h2>
            <div className="form-group"><label>Nombre *</label><input value={formMarca.desMarca} onChange={e => setFormMarca({ desMarca: e.target.value })} /></div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowMarcaModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleMarca}>Guardar</button>
            </div>
          </div>
        </div>
      )}

      {showModeloModal && (
        <div className="modal-overlay">
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">Nuevo Modelo</h2>
            <div className="form-group">
              <label>Marca *</label>
              <select value={formModelo.codMarca} onChange={e => setFormModelo({...formModelo, codMarca: e.target.value})}>
                <option value="">Seleccionar...</option>
                {marcasData?.todasMarcas?.map((m: any) => <option key={m.codMarca} value={m.codMarca}>{m.desMarca}</option>)}
              </select>
            </div>
            <div className="form-group"><label>Nombre del modelo *</label><input value={formModelo.desModelo} onChange={e => setFormModelo({...formModelo, desModelo: e.target.value})} /></div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowModeloModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleModelo}>Guardar</button>
            </div>
          </div>
        </div>
      )}
    </PageLayout>
  );
}