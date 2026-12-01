import { createPortal } from 'react-dom';
import PageLayout from '../components/ui/PageLayout';
import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, gql } from '@apollo/client';
import { useAuth } from '../context/AuthContext';
import { UagrmCrest, FICHA_CSS } from '../components/activos/FichaTecnicaModal';


// ==================== QUERIES & MUTATIONS ====================
const GET_VEHICULOS_AND_ACTIVOS = gql`
  query GetVehiculosAndActivos($limit: Int, $offset: Int, $search: String) {
    todosVehiculosPaginados(limit: $limit, offset: $offset, search: $search) {
      totalCount
      results {
        nroActivo {
          nroActivo
          codActivo
          descripcion
          monto
          fecAdqui
          nroSerie
        }
        tipo
        marca
        modelo
        anio
        color
        placa
        motor
        chasis
        cilindrada
        industria
        ruat
        carnetProp
        poliza
        factura
        resMin
        resAdm
        infTec
        leyEstado
        ds
        docTransf
        docCompVen
        minuta
        actaCoVe
        imagen
        fechaVencimientoSoat
        fotoConductor
        choferAsignado {
          idEmpleado
          nombre
          apellido
          numeroDocumento
          cargo
        }
        nombreChofer
        licenciaConducir
        telefonoChofer
        kilometrajeActual
        itvGestion
        itvEstado
        itvCertificado
        soatNro
        soatAseguradora
        codigoSipap
        estadoMecanico
      }
    }
    todosEmpleados {
      idEmpleado
      nombre
      apellido
      numeroDocumento
      cargo
    }
    todosActivos(soloActivos: true, tipoFicha: "VEHICULO") {
      nroActivo
      codActivo
      descripcion
      nroSerie
      fecAdqui
      vehiculo {
        placa
      }
      codGrupo {
        codGrupo
        desGrupo
      }
      codMarca {
        codMarca
        desMarca
      }
      codModelo {
        codModelo
        desModelo
      }
    }
  }
`;

const GUARDAR_VEHICULO = gql`
  mutation GuardarVehiculo(
    $nroActivo: Int!, $tipo: String, $marca: String, $modelo: String,
    $anio: Int, $color: String, $placa: String, $motor: String, $chasis: String,
    $cilindrada: Int, $industria: String, $ruat: String, $carnetProp: String,
    $poliza: String, $factura: Int, $resMin: String, $resAdm: String,
    $infTec: String, $leyEstado: String, $ds: String, $docTransf: String,
    $docCompVen: String, $minuta: String, $actaCoVe: String, $imagen: String,
    $fechaVencimientoSoat: Date, $fotoConductor: String,
    $choferAsignadoId: Int, $nombreChofer: String, $licenciaConducir: String,
    $telefonoChofer: String, $kilometrajeActual: Int, $itvGestion: Int,
    $itvEstado: String, $itvCertificado: String, $soatNro: String,
    $soatAseguradora: String, $codigoSipap: String, $estadoMecanico: String
  ) {
    guardarVehiculo(
      nroActivo: $nroActivo, tipo: $tipo, marca: $marca, modelo: $modelo,
      anio: $anio, color: $color, placa: $placa, motor: $motor, chasis: $chasis,
      cilindrada: $cilindrada, industria: $industria, ruat: $ruat, carnetProp: $carnetProp,
      poliza: $poliza, factura: $factura, resMin: $resMin, resAdm: $resAdm,
      infTec: $infTec, leyEstado: $leyEstado, ds: $ds, docTransf: $docTransf,
      docCompVen: $docCompVen, minuta: $minuta, actaCoVe: $actaCoVe, imagen: $imagen,
      fechaVencimientoSoat: $fechaVencimientoSoat, fotoConductor: $fotoConductor,
      choferAsignadoId: $choferAsignadoId, nombreChofer: $nombreChofer,
      licenciaConducir: $licenciaConducir, telefonoChofer: $telefonoChofer,
      kilometrajeActual: $kilometrajeActual,
      itvGestion: $itvGestion, itvEstado: $itvEstado, itvCertificado: $itvCertificado,
      soatNro: $soatNro, soatAseguradora: $soatAseguradora, codigoSipap: $codigoSipap,
      estadoMecanico: $estadoMecanico
    ) {
      vehiculo {
        nroActivo {
          nroActivo
        }
        placa
      }
    }
  }
`;

const getMediaUrl = (path?: string) => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `http://localhost:8000${clean}`;
};

export default function Vehiculos() {
  const { user } = useAuth();
  const puedeCrear = user?.esAdmin || user?.permisos.includes('crear_vehiculo');
  const puedeEditar = user?.esAdmin || user?.permisos.includes('editar_vehiculo');

  const [busqueda, setBusqueda] = useState('');
  const [paginaActual, setPaginaActual] = useState(1);
  const ITEMS_POR_PAGINA = 15;

  const getSoatBadge = (soatDateStr: string) => {
    if (!soatDateStr) return <span style={{ padding: '3px 6px', borderRadius: '12px', background: '#e2e8f0', color: '#475569', fontSize: '0.7rem', fontWeight: 'bold' }}>S/D</span>;

    const soatYear = parseInt(soatDateStr.substring(0, 4));
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth(); // 0-11

    if (soatYear < currentYear) {
      return <span style={{ padding: '3px 6px', borderRadius: '12px', background: '#fee2e2', color: '#b91c1c', fontSize: '0.7rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{width:'6px',height:'6px',borderRadius:'50%',background:'#ef4444'}}></span>VENCIDO</span>;
    } else if (soatYear === currentYear) {
      // Si estamos en Noviembre (10) o Diciembre (11) del año que vence
      if (currentMonth >= 10) {
        return <span style={{ padding: '3px 6px', borderRadius: '12px', background: '#fef3c7', color: '#b45309', fontSize: '0.7rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{width:'6px',height:'6px',borderRadius:'50%',background:'#f59e0b'}}></span>PRÓX. A VENCER</span>;
      }
      return <span style={{ padding: '3px 6px', borderRadius: '12px', background: '#dcfce7', color: '#15803d', fontSize: '0.7rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{width:'6px',height:'6px',borderRadius:'50%',background:'#22c55e'}}></span>ACTIVO</span>;
    } else {
      return <span style={{ padding: '3px 6px', borderRadius: '12px', background: '#dcfce7', color: '#15803d', fontSize: '0.7rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px' }}><span style={{width:'6px',height:'6px',borderRadius:'50%',background:'#22c55e'}}></span>ACTIVO</span>;
    }
  };

  const { data, loading, error, refetch } = useQuery(GET_VEHICULOS_AND_ACTIVOS, {
    variables: {
      limit: ITEMS_POR_PAGINA,
      offset: (paginaActual - 1) * ITEMS_POR_PAGINA,
      search: busqueda.trim() || ""
    },
    fetchPolicy: 'network-only'
  });
  const [guardarVehiculo] = useMutation(GUARDAR_VEHICULO);

  const [tipoFiltro, setTipoFiltro] = useState('');
  const [marcaFiltro, setMarcaFiltro] = useState('');

  // Selection states
  const [selectedVehiculo, setSelectedVehiculo] = useState<any>(null);
  const [editingVehiculo, setEditingVehiculo] = useState<any>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [printTarget, setPrintTarget] = useState<any>(null);
  const [showTutorial, setShowTutorial] = useState(false);

  // Form state for editing/creating
  const [form, setForm] = useState<any>({
    nroActivo: '',
    tipo: '',
    marca: '',
    modelo: '',
    anio: '',
    color: '',
    placa: '',
    motor: '',
    chasis: '',
    cilindrada: '',
    industria: '',
    ruat: '',
    carnetProp: '',
    poliza: '',
    factura: '',
    resMin: '',
    resAdm: '',
    infTec: '',
    leyEstado: '',
    ds: '',
    docTransf: '',
    docCompVen: '',
    minuta: '',
    actaCoVe: '',
    imagen: '',
    fechaVencimientoSoat: '',
    fotoConductor: '',
    choferAsignadoId: '',
    nombreChofer: '',
    licenciaConducir: '',
    telefonoChofer: '',
    kilometrajeActual: '',
    itvGestion: new Date().getFullYear().toString(),
    itvEstado: 'VIGENTE',
    itvCertificado: '',
    soatNro: '',
    soatAseguradora: '',
    codigoSipap: '',
    estadoMecanico: 'OPERATIVO'
  });

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Extract unique types and brands for filter dropdowns
  const uniqueTypes = useMemo<string[]>(() => {
    const list = data?.todosVehiculosPaginados?.results?.map((v: any) => v.tipo).filter(Boolean) || [];
    return Array.from(new Set(list)) as string[];
  }, [data]);

  const uniqueBrands = useMemo<string[]>(() => {
    const list = data?.todosVehiculosPaginados?.results?.map((v: any) => v.marca).filter(Boolean) || [];
    return Array.from(new Set(list)) as string[];
  }, [data]);

  // Filter vehicles
  const filteredVehiculos = useMemo(() => {
    let list = data?.todosVehiculosPaginados?.results || [];
    if (tipoFiltro) {
      list = list.filter((v: any) => v.tipo === tipoFiltro);
    }
    if (marcaFiltro) {
      list = list.filter((v: any) => v.marca === marcaFiltro);
    }
    return list;
  }, [data, tipoFiltro, marcaFiltro]);


  const totalCount = data?.todosVehiculosPaginados?.totalCount || 0;
  const totalPaginas = Math.ceil(totalCount / ITEMS_POR_PAGINA);
  const paginaActualSegura = Math.min(paginaActual, totalPaginas || 1);

  // Get assets that do not have a vehicle file yet
  const availableAssets = useMemo(() => {
    const all = data?.todosActivos || [];
    return all.filter((a: any) => !a.vehiculo);
  }, [data]);


  // Auto-fill values from the selected asset
  useEffect(() => {
    if (isCreating && form.nroActivo) {
      const allActivos = data?.todosActivos || [];
      const asset = allActivos.find((a: any) => String(a.nroActivo) === String(form.nroActivo));
      if (asset) {
        setForm((prev: any) => ({
          ...prev,
          marca: asset.codMarca?.desMarca || prev.marca || '',
          modelo: asset.codModelo?.desModelo || prev.modelo || '',
          chasis: asset.nroSerie || prev.chasis || '',
          anio: (asset.fecAdqui ? new Date(asset.fecAdqui).getFullYear().toString() : '') || prev.anio || ''
        }));
      }
    }
  }, [form.nroActivo, isCreating, data]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://localhost:8000/upload_image/', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Error al subir la imagen');
      }

      const result = await response.json();
      setForm((prev: any) => ({ ...prev, imagen: result.filePath }));
      alert('Imagen subida correctamente');
    } catch (err: any) {
      alert('Error al subir la imagen: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!form.nroActivo) {
      alert('Por favor, asocie un Activo Fijo.');
      return;
    }
    setSaving(true);
    try {
      await guardarVehiculo({
        variables: {
          nroActivo: parseInt(form.nroActivo),
          tipo: form.tipo,
          marca: form.marca,
          modelo: form.modelo,
          anio: form.anio ? parseInt(form.anio) : null,
          color: form.color,
          placa: form.placa,
          motor: form.motor,
          chasis: form.chasis,
          cilindrada: form.cilindrada ? parseInt(form.cilindrada) : null,
          industria: form.industria,
          ruat: form.ruat,
          carnetProp: form.carnetProp,
          poliza: form.poliza,
          factura: form.factura ? parseInt(form.factura) : null,
          resMin: form.resMin,
          resAdm: form.resAdm,
          infTec: form.infTec,
          leyEstado: form.leyEstado,
          ds: form.ds,
          docTransf: form.docTransf,
          docCompVen: form.docCompVen,
          minuta: form.minuta,
          actaCoVe: form.actaCoVe,
          imagen: form.imagen,
          fechaVencimientoSoat: form.fechaVencimientoSoat ? `${form.fechaVencimientoSoat}-12-31` : null,
          fotoConductor: form.fotoConductor,
          choferAsignadoId: form.choferAsignadoId ? parseInt(form.choferAsignadoId) : null,
          nombreChofer: form.nombreChofer || null,
          licenciaConducir: form.licenciaConducir || null,
          telefonoChofer: form.telefonoChofer || null,
          kilometrajeActual: form.kilometrajeActual ? parseInt(form.kilometrajeActual) : null,
          itvGestion: form.itvGestion ? parseInt(form.itvGestion) : null,
          itvEstado: form.itvEstado || 'VIGENTE',
          itvCertificado: form.itvCertificado || null,
          soatNro: form.soatNro || null,
          soatAseguradora: form.soatAseguradora || null,
          codigoSipap: form.codigoSipap || null,
          estadoMecanico: form.estadoMecanico || 'OPERATIVO'
        }
      });
      alert('Ficha de vehículo guardada correctamente');
      setIsCreating(false);
      setEditingVehiculo(null);
      refetch();
    } catch (err: any) {
      alert('Error al guardar: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (v: any) => {
    setForm({
      nroActivo: v.nroActivo?.nroActivo,
      tipo: v.tipo || '',
      marca: v.marca || '',
      modelo: v.modelo || '',
      anio: v.anio ? String(v.anio) : '',
      color: v.color || '',
      placa: v.placa || '',
      motor: v.motor || '',
      chasis: v.chasis || '',
      cilindrada: v.cilindrada ? String(v.cilindrada) : '',
      industria: v.industria || '',
      ruat: v.ruat || '',
      carnetProp: v.carnetProp || '',
      poliza: v.poliza || '',
      factura: v.factura ? String(v.factura) : '',
      resMin: v.resMin || '',
      resAdm: v.resAdm || '',
      infTec: v.infTec || '',
      leyEstado: v.leyEstado || '',
      ds: v.ds || '',
      docTransf: v.docTransf || '',
      docCompVen: v.docCompVen || '',
      minuta: v.minuta || '',
      actaCoVe: v.actaCoVe || '',
      imagen: v.imagen || '',
      fechaVencimientoSoat: v.fechaVencimientoSoat ? v.fechaVencimientoSoat.substring(0, 4) : '',
      fotoConductor: v.fotoConductor || '',
      choferAsignadoId: v.choferAsignado?.idEmpleado ? String(v.choferAsignado.idEmpleado) : '',
      nombreChofer: v.nombreChofer || '',
      licenciaConducir: v.licenciaConducir || '',
      telefonoChofer: v.telefonoChofer || '',
      kilometrajeActual: v.kilometrajeActual ? String(v.kilometrajeActual) : '',
      itvGestion: v.itvGestion ? String(v.itvGestion) : '',
      itvEstado: v.itvEstado || 'VIGENTE',
      itvCertificado: v.itvCertificado || '',
      soatNro: v.soatNro || '',
      soatAseguradora: v.soatAseguradora || '',
      codigoSipap: v.codigoSipap || '',
      estadoMecanico: v.estadoMecanico || 'OPERATIVO'
    });
    setEditingVehiculo(v);
  };

  const handleCreateClick = () => {
    setForm({
      nroActivo: '',
      tipo: '',
      marca: '',
      modelo: '',
      anio: '',
      color: '',
      placa: '',
      motor: '',
      chasis: '',
      cilindrada: '',
      industria: '',
      ruat: '',
      carnetProp: '',
      poliza: '',
      factura: '',
      resMin: '',
      resAdm: '',
      infTec: '',
      leyEstado: '',
      ds: '',
      docTransf: '',
      docCompVen: '',
      minuta: '',
      actaCoVe: '',
      imagen: '',
      fechaVencimientoSoat: '',
      fotoConductor: '',
      choferAsignadoId: '',
      nombreChofer: '',
      licenciaConducir: '',
      telefonoChofer: '',
      kilometrajeActual: '',
      itvGestion: new Date().getFullYear().toString(),
      itvEstado: 'VIGENTE',
      itvCertificado: '',
      soatNro: '',
      soatAseguradora: '',
      codigoSipap: '',
      estadoMecanico: 'OPERATIVO'
    });
    setIsCreating(true);
  };

  const handleExportCSV = () => {
    const headers = [
      'Código Activo', 'Descripción', 'Placa', 'Tipo', 'Marca', 'Modelo',
      'Año', 'Color', 'Motor', 'Chasis', 'Cilindrada', 'Industria', 'RUAT',
      'Factura', 'Póliza', 'Nro Serie'
    ];

    const rows = filteredVehiculos.map((v: any) => [
      v.nroActivo?.codActivo || '',
      v.nroActivo?.descripcion || '',
      v.placa || '',
      v.tipo || '',
      v.marca || '',
      v.modelo || '',
      v.anio || '',
      v.color || '',
      v.motor || '',
      v.chasis || '',
      v.cilindrada || '',
      v.industria || '',
      v.ruat || '',
      v.factura || '',
      v.poliza || '',
      v.nroActivo?.nroSerie || ''
    ]);

    const csvContent = "\uFEFF" // UTF-8 BOM
      + [headers.join(';'), ...rows.map((r: any) => r.map((val: any) => `"${String(val).replace(/"/g, '""')}"`).join(';'))].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `flota_vehiculos_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = (v: any) => {
    setPrintTarget(v);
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

  if (error) return <div className="error">Error: {error.message}</div>;

  const vehiculosList = filteredVehiculos;

  return (
     <PageLayout title="Flota de Vehículos">
      <div style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '12px',
        padding: '12px',
        background: '#f8fafc'
      }}>
        <input
          type="text"
          placeholder="Buscar por placa, marca, modelo..."
          value={busqueda}
          onChange={e => {
            setBusqueda(e.target.value);
            setPaginaActual(1);
          }}
          style={{
            width: '350px',
            maxWidth: '100%',
            height: '40px',
            padding: '0 12px',
            fontSize: '14px',
            border: '1px solid #94a9bf',
            borderRadius: '4px',
            boxSizing: 'border-box'
          }}
        />

        <div style={{display:'flex',alignItems:'center',gap:'8px'}}>
          <strong>TIPO:</strong>
          <select
            value={tipoFiltro}
            onChange={e => {
              setTipoFiltro(e.target.value);
              setPaginaActual(1);
            }}
            style={{
              height:'40px',
              padding:'0 10px',
              border:'1px solid #94a9bf',
              borderRadius:'4px',
              background:'#ffffff'
            }}
          >
            <option value="">Todos</option>
            {uniqueTypes.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div style={{display:'flex',alignItems:'center',gap:'8px'}}>
          <strong>MARCA:</strong>
          <select
            value={marcaFiltro}
            onChange={e => {
              setMarcaFiltro(e.target.value);
              setPaginaActual(1);
            }}
            style={{
              height:'40px',
              padding:'0 10px',
              border:'1px solid #94a9bf',
              borderRadius:'4px',
              background:'#ffffff'
            }}
          >
            <option value="">Todas</option>
            {uniqueBrands.map(b => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>

        <div style={{
          marginLeft:'auto',
          display:'flex',
          alignItems:'center',
          flexWrap:'wrap',
          gap:'10px'
        }}>
          {puedeCrear && (
            <button
              onClick={handleCreateClick}
              style={{
                height:'40px',
                padding:'0 18px',
                background:'#1a3c6e',
                color:'#ffffff',
                border:'1px solid #1a3c6e',
                borderRadius:'4px',
                fontSize:'13px',
                fontWeight:700,
                cursor:'pointer',
                whiteSpace:'nowrap'
              }}
            >
              + Registrar ficha
            </button>
          )}

          <button
            onClick={handleExportCSV}
            style={{
              height:'40px',
              padding:'0 18px',
              background:'#ffffff',
              color:'#1a3c6e',
              border:'1px solid #94a9bf',
              borderRadius:'4px',
              fontSize:'13px',
              fontWeight:700,
              cursor:'pointer',
              whiteSpace:'nowrap'
            }}
          >
            ↓ Exportar CSV
          </button>
        </div>
      </div>
      {/* CSS overrides for print layout */}
      <style>{`
        #vehiculo-print-root { display: none; }
        @media print {
          body:has(#vehiculo-print-root) > *:not(#vehiculo-print-root) { display: none !important; }
          html, body { background: white !important; height: auto !important; overflow: visible !important; }
          #vehiculo-print-root { display: block !important; position: static !important; width: 100% !important; margin: 0 !important; padding: 0 !important; background: white !important; color: black !important; }
          #vehiculo-print-root * { visibility: visible !important; }
        }
      `}</style>

      {/* RENDER NORMAL VIEW */}
      <div className="no-print">
        {(!loading && vehiculosList.length === 0) ? (
          <div className="table-empty" style={{ border: '1px solid var(--border)', background: 'var(--bg-white)', padding: '2rem', textAlign: 'center' }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 'bold', color: 'var(--navy)', marginBottom: '0.25rem' }}>No se encontraron vehículos</h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Intente cambiar los filtros o registre un nuevo vehículo.</p>
          </div>
        ) : (
          <div className="table-container" style={{ overflowX: 'auto', border: '1px solid var(--border-dark)' }}>
            <table>
              <thead>
                <tr>
                  <th style={{ width: '60px' }}>Imagen</th>
                  <th style={{ width: '120px' }}>Código Activo</th>
                  <th>Descripción del Activo</th>
                  <th style={{ width: '95px' }}>Placa</th>
                  <th style={{ width: '95px' }}>Tipo</th>
                  <th style={{ width: '120px' }}>Marca / Modelo</th>
                  <th style={{ width: '110px' }}>Año / Color</th>
                  <th style={{ width: '100px' }}>RUAT</th>
                  <th style={{ width: '130px' }}>Chofer Asignado</th>
                  <th style={{ width: '115px' }}>Estado SOAT</th>
                  <th style={{ width: '150px', textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse border-b border-slate-700/30">
                      <td><div className="h-8 bg-slate-700 rounded w-10 mx-auto"></div></td>
                      <td><div className="h-4 bg-slate-700 rounded w-20"></div></td>
                      <td><div className="h-4 bg-slate-700 rounded w-44"></div></td>
                      <td><div className="h-4 bg-slate-700 rounded w-16"></div></td>
                      <td><div className="h-4 bg-slate-700 rounded w-16"></div></td>
                      <td><div className="h-4 bg-slate-700 rounded w-24"></div></td>
                      <td><div className="h-4 bg-slate-700 rounded w-20"></div></td>
                      <td><div className="h-4 bg-slate-700 rounded w-16"></div></td>
                      <td><div className="h-4 bg-slate-700 rounded w-24"></div></td>
                      <td><div className="h-4 bg-slate-700 rounded w-20"></div></td>
                      <td><div className="h-6 bg-slate-700 rounded w-28 mx-auto"></div></td>
                    </tr>
                  ))
                ) : (
                  vehiculosList.map((v: any) => (
                  <tr key={v.nroActivo?.nroActivo}>
                    <td style={{ textAlign: 'center', padding: '4px' }}>
                      {v.imagen ? (
                        <img
                          src={getMediaUrl(v.imagen)}
                          alt="Vehículo"
                          style={{ width: '40px', height: '30px', objectFit: 'cover', border: '1px solid var(--border-light)' }}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      ) : (
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', border: '1px dashed var(--border-light)', padding: '4px 2px', textTransform: 'uppercase', fontWeight: 'bold', width: '40px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
                          S/F
                        </div>
                      )}
                    </td>
                    <td style={{ fontFamily: 'monospace', fontWeight: 'bold', color: 'var(--navy)' }}>
                      {v.nroActivo?.codActivo}
                    </td>
                    <td className="max-w-[200px] truncate" title={v.nroActivo?.descripcion}>{v.nroActivo?.descripcion}</td>
                    <td style={{ fontFamily: 'monospace', fontWeight: 'bold', textTransform: 'uppercase' }}>
                      {v.placa ? v.placa.toUpperCase() : 'SIN PLACA'}
                    </td>
                    <td style={{ textTransform: 'uppercase', fontSize: '0.75rem' }}>{v.tipo || '-'}</td>
                    <td>{v.marca || '-'} / {v.modelo || '-'}</td>
                    <td>{v.anio || '-'} / {v.color || '-'}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>{v.ruat || '-'}</td>
                    <td style={{ fontSize: '0.8rem' }}>
                      {v.nombreChofer ? (
                        <div>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>
                            {v.nombreChofer}
                          </div>
                          {v.licenciaConducir && (
                            <div style={{ fontSize: '0.7rem', color: '#1a3c6e', fontFamily: 'monospace' }}>
                              Lic: {v.licenciaConducir}
                            </div>
                          )}
                          {v.choferAsignado && (
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                              Resp: {v.choferAsignado.nombre} {v.choferAsignado.apellido}
                            </div>
                          )}
                        </div>
                      ) : v.choferAsignado ? (
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--navy)' }}>
                            {v.choferAsignado.nombre} {v.choferAsignado.apellido}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            {v.choferAsignado.cargo || 'Responsable'}
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.75rem' }}>Sin chofer</span>
                      )}
                    </td>
                    <td>{getSoatBadge(v.fechaVencimientoSoat)}</td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '3px 6px', fontSize: '0.75rem' }}
                          onClick={() => setSelectedVehiculo(v)}
                          title="Ver Ficha Técnica"
                        >
                          Ver
                        </button>
                        {puedeEditar && (
                          <button
                            className="btn btn-warning btn-sm"
                            style={{ padding: '3px 6px', fontSize: '0.75rem' }}
                            onClick={() => handleEditClick(v)}
                            title="Editar Ficha"
                          >
                            Editar
                          </button>
                        )}
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ padding: '3px 6px', fontSize: '0.75rem' }}
                          onClick={() => handlePrint(v)}
                          title="Imprimir Ficha"
                        >
                          Imp.
                        </button>
                      </div>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        )}
        {totalPaginas > 1 && (
          <div className="pagination" style={{ marginTop: '1rem' }}>
            <span>Página {paginaActualSegura} de {totalPaginas} — {totalCount} registros</span>
            <div className="pagination-controls">
              <button
                className="pagination-btn"
                onClick={() => setPaginaActual(p => Math.max(1, p - 1))}
                disabled={paginaActualSegura === 1}
              >Anterior</button>
              <button
                className="pagination-btn"
                onClick={() => setPaginaActual(p => Math.min(totalPaginas, p + 1))}
                disabled={paginaActualSegura === totalPaginas}
              >Siguiente</button>
            </div>
          </div>
        )}
      </div>

      {/* DETAIL MODAL (FICHA TÉCNICA VIEW) */}
      {selectedVehiculo && (
        <div className="modal-overlay">
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-title">
              <span>Ficha Técnica Vehicular</span>
              <button
                onClick={() => setSelectedVehiculo(null)}
                className="modal-close"
              >
                ✕
              </button>
            </div>

            <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '1rem', overflowY: 'auto' }}>
                <PrintableSheet vehicle={selectedVehiculo} />
              </div>
            </div>

            <div className="modal-actions">
              <button className="btn btn-primary" onClick={() => handlePrint(selectedVehiculo)}>
                Imprimir Ficha
              </button>
              <button className="btn btn-secondary" onClick={() => setSelectedVehiculo(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT / CREATE MODAL */}
      {(editingVehiculo || isCreating) && (
        <div className="modal-overlay">
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-title">
              <span>{isCreating ? 'Registrar Ficha Técnica de Vehículo' : 'Editar Ficha Técnica de Vehículo'}</span>
              <button className="modal-close" onClick={() => { setEditingVehiculo(null); setIsCreating(false); }}>✕</button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', maxHeight: '70vh', overflowY: 'auto' }}>

              {/* Interactive Help Assistant Banner */}
              <div style={{
                background: 'var(--blue-pale)',
                borderLeft: '4px solid var(--blue)',
                padding: '10px 12px',
                fontSize: '0.75rem',
                lineHeight: '1.4',
                marginBottom: '4px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: 'var(--navy)', display: 'flex', alignItems: 'center', gap: '4px' }}>Asistente de Llenado Rápido</strong>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '2px 6px', fontSize: '0.65rem' }}
                    onClick={() => setShowTutorial(!showTutorial)}
                  >
                    {showTutorial ? 'Ocultar Guía' : 'Ver Guía / Ayuda'}
                  </button>
                </div>
                {showTutorial && (
                  <div style={{ marginTop: '8px', color: 'var(--text-secondary)' }}>
                    <p style={{ marginBottom: '6px' }}>Siga estos sencillos pasos para registrar la ficha de vehículo rápidamente:</p>
                    <ol style={{ paddingLeft: '16px', margin: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <li>
                        <strong>Auto-completado Inteligente:</strong> Al seleccionar un activo, el sistema <span style={{ color: '#006600', fontWeight: 'bold' }}>rellenará automáticamente</span> la marca, modelo, chasis (según número de serie del activo) y año de adquisición si el activo tiene dichos datos.
                      </li>
                      <li>
                        <strong>Solo 1 campo obligatorio:</strong> Únicamente es necesario relacionar el Activo Fijo. Se recomienda ingresar la Placa para facilitar las búsquedas.
                      </li>
                      <li>
                        <strong>Evite campos innecesarios:</strong> Todos los demás campos de especificaciones y documentación legal están marcados con <span style={{ color: 'var(--text-muted)', fontWeight: 'bold' }}>(Opcional)</span>. Si no los tiene a mano, puede dejarlos en blanco y guardarlo. Podrá editarlos en cualquier momento.
                      </li>
                    </ol>
                  </div>
                )}
              </div>

              {/* Asset Selector (Only on Creation) */}
              <div className="form-group">
                <label>Activo Fijo Relacionado *</label>
                {isCreating ? (
                  <select
                    name="nroActivo"
                    value={form.nroActivo}
                    onChange={e => {
                      const val = e.target.value;
                      const asset = data?.todosActivos?.find((a: any) => String(a.nroActivo) === String(val));
                      setForm((prev: any) => ({
                        ...prev,
                        nroActivo: val,
                        marca: asset?.codMarca?.desMarca || '',
                        modelo: asset?.codModelo?.desModelo || '',
                        chasis: asset?.nroSerie || '',
                        anio: asset?.fecAdqui ? new Date(asset.fecAdqui).getFullYear().toString() : ''
                      }));
                    }}
                    style={{ width: '100%' }}
                  >
                    <option value="">Seleccione el Activo Fijo...</option>
                    {availableAssets.map((a: any) => (
                      <option key={a.nroActivo} value={String(a.nroActivo)}>
                        [{a.codActivo}] {a.descripcion}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div style={{ background: 'var(--blue-pale)', padding: '6px 10px', border: '1px solid var(--border-light)', fontSize: '0.85rem', fontWeight: 600, color: 'var(--navy)' }}>
                    [{editingVehiculo?.nroActivo?.codActivo}] {editingVehiculo?.nroActivo?.descripcion}
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 2fr', gap: '1rem' }}>
                {/* Image and Upload */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'center', background: 'var(--bg-panel)', padding: '8px', border: '1px solid var(--border-light)' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-label)', fontWeight: 700, textTransform: 'uppercase' }}>Fotografía <span style={{ color: 'var(--text-muted)', fontWeight: 'normal' }}>(Opcional)</span></span>
                  <div style={{ width: '100%', height: '120px', background: 'var(--bg-white)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px dashed var(--border)', position: 'relative' }}>
                    {form.imagen ? (
                      <img
                        src={getMediaUrl(form.imagen)}
                        alt="Vehículo"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 'bold' }}>SIN FOTO</span>
                    )}
                    {uploading && (
                      <div style={{ position: 'absolute', inset: 0, background: 'rgba(255, 255, 255, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', color: 'var(--navy)', fontWeight: 'bold' }}>
                        Subiendo...
                      </div>
                    )}
                  </div>
                  <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', textAlign: 'center', width: '100%', display: 'block', padding: '4px' }}>
                    {form.imagen ? 'Cambiar Foto' : 'Subir Vehículo'}
                    <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
                  </label>
                </div>

                {/* Foto Encargado */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'center', background: 'var(--bg-panel)', padding: '8px', border: '1px solid var(--border-light)' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-label)', fontWeight: 700, textTransform: 'uppercase' }}>Foto Encargado</span>
                  <div style={{ width: '100%', height: '120px', background: 'var(--bg-white)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px dashed var(--border)', position: 'relative' }}>
                    {form.fotoConductor ? (
                      <img
                        src={getMediaUrl(form.fotoConductor)}
                        alt="Conductor"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 'bold' }}>SIN FOTO</span>
                    )}
                    {uploading && (
                      <div style={{ position: 'absolute', inset: 0, background: 'rgba(255, 255, 255, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', color: 'var(--navy)', fontWeight: 'bold' }}>
                        Subiendo...
                      </div>
                    )}
                  </div>
                  <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', textAlign: 'center', width: '100%', display: 'block', padding: '4px' }}>
                    {form.fotoConductor ? 'Cambiar Foto' : 'Subir Encargado'}
                    <input type="file" accept="image/*" onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const formData = new FormData();
                      formData.append('file', file);
                      try {
                        const res = await fetch('http://localhost:8000/upload_image/', { method: 'POST', body: formData });
                        if (!res.ok) throw new Error('Error al subir');
                        const r = await res.json();
                        setForm((prev: any) => ({ ...prev, fotoConductor: r.filePath }));
                        alert('📸 Foto del conductor subida correctamente');
                      } catch (err: any) { alert('⚠️ Error: ' + err.message); }
                    }} style={{ display: 'none' }} />
                  </label>
                </div>

                {/* Grid of Main Fields */}
                <div className="form-grid">
                  <div className="form-group">
                    <label>Tipo de Vehículo <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                    <input type="text" name="tipo" value={form.tipo} onChange={handleChange} placeholder="Ej: Camioneta, Sedan" />
                  </div>
                  <div className="form-group">
                    <label>Placa <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                    <input type="text" name="placa" value={form.placa} onChange={handleChange} placeholder="Ej: 1234ABC" />
                  </div>
                  <div className="form-group">
                    <label>Marca <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                    <input
                      type="text"
                      name="marca"
                      value={form.marca}
                      onChange={handleChange}
                      placeholder="Ej: Toyota"
                      readOnly={isCreating && !!form.nroActivo && !!form.marca}
                      style={isCreating && form.nroActivo && form.marca ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed' } : undefined}
                    />
                  </div>
                  <div className="form-group">
                    <label>Modelo <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                    <input
                      type="text"
                      name="modelo"
                      value={form.modelo}
                      onChange={handleChange}
                      placeholder="Ej: Hilux"
                      readOnly={isCreating && !!form.nroActivo && !!form.modelo}
                      style={isCreating && form.nroActivo && form.modelo ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed' } : undefined}
                    />
                  </div>
                  <div className="form-group">
                    <label>Año <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                    <input
                      type="number"
                      name="anio"
                      value={form.anio}
                      onChange={handleChange}
                      placeholder="Ej: 2020"
                      readOnly={isCreating && !!form.nroActivo && !!form.anio}
                      style={isCreating && form.nroActivo && form.anio ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed' } : undefined}
                    />
                  </div>
                  <div className="form-group">
                    <label>Color <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                    <input type="text" name="color" value={form.color} onChange={handleChange} placeholder="Ej: Blanco" />
                  </div>
                  <div className="form-group">
                    <label>Gestión SOAT (Año)</label>
                    <input type="number" name="fechaVencimientoSoat" value={form.fechaVencimientoSoat} onChange={handleChange} placeholder="Ej: 2026" style={{ borderColor: 'var(--primary)', borderWidth: '2px' }} />
                  </div>
                </div>
              </div>

              <div className="section-bar" style={{ margin: '4px 0 2px 0' }}>Identificación y Mecánica</div>
              <div className="form-grid form-grid-3">
                <div className="form-group">
                  <label>Motor <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="motor" value={form.motor} onChange={handleChange} placeholder="Nro de Motor" />
                </div>
                <div className="form-group">
                  <label>Chasis <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input
                    type="text"
                    name="chasis"
                    value={form.chasis}
                    onChange={handleChange}
                    placeholder="Nro de Chasis"
                    readOnly={isCreating && !!form.nroActivo && !!form.chasis}
                    style={isCreating && form.nroActivo && form.chasis ? { backgroundColor: '#f1f5f9', cursor: 'not-allowed' } : undefined}
                  />
                </div>
                <div className="form-group">
                  <label>Cilindrada (cc) <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="number" name="cilindrada" value={form.cilindrada} onChange={handleChange} placeholder="Ej: 2400" />
                </div>
                <div className="form-group">
                  <label>Industria <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="industria" value={form.industria} onChange={handleChange} placeholder="Ej: Japón" />
                </div>
                <div className="form-group">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <label className="mb-0">RUAT <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                    <span
                      className="cursor-help text-blue-400 hover:text-blue-300 font-bold font-mono text-[10px] select-none bg-blue-500/10 border border-blue-500/20 w-4 h-4 rounded-full flex items-center justify-center transition-all"
                      title="Registro Único para la Administración Tributaria Municipal del vehículo."
                    >
                      ?
                    </span>
                  </div>
                  <input type="text" name="ruat" value={form.ruat} onChange={handleChange} placeholder="Nro RUAT" />
                </div>
                <div className="form-group">
                  <label>Carnet Propietario <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="carnetProp" value={form.carnetProp} onChange={handleChange} placeholder="Nro CRP" />
                </div>
              </div>

              {/* SECCIÓN UAGRM: CONTROL VEHICULAR (RR 150/2005, ITV Y SIPAP) */}
              <div className="section-bar" style={{ margin: '4px 0 2px 0', backgroundColor: '#1a3c6e', color: '#ffffff', padding: '4px 8px', fontWeight: 700, fontSize: '0.75rem' }}>
                Control Institucional UAGRM (Chofer, Custodio, ITV, SOAT y SIPAP)
              </div>
              <div className="form-grid form-grid-3">
                <div className="form-group">
                  <label>Nombre del Chofer Oficial</label>
                  <input
                    type="text"
                    name="nombreChofer"
                    value={form.nombreChofer}
                    onChange={handleChange}
                    placeholder="Ej: Juan Carlos Méndez Vargas"
                  />
                </div>

                <div className="form-group">
                  <label>Licencia de Conducir / Categoría</label>
                  <input
                    type="text"
                    name="licenciaConducir"
                    value={form.licenciaConducir}
                    onChange={handleChange}
                    placeholder="Ej: 5849302 SC - Categoría C"
                  />
                </div>

                <div className="form-group">
                  <label>Teléfono Chofer</label>
                  <input
                    type="text"
                    name="telefonoChofer"
                    value={form.telefonoChofer}
                    onChange={handleChange}
                    placeholder="Ej: 71023456"
                  />
                </div>

                <div className="form-group">
                  <label>Autoridad / Custodio Asignado (Unidad)</label>
                  <select name="choferAsignadoId" value={form.choferAsignadoId} onChange={handleChange}>
                    <option value="">Seleccione autoridad o custodio...</option>
                    {data?.todosEmpleados?.map((emp: any) => (
                      <option key={emp.idEmpleado} value={emp.idEmpleado}>
                        {emp.nombre} {emp.apellido} {emp.cargo ? `(${emp.cargo})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Kilometraje Actual (Km)</label>
                  <input type="number" name="kilometrajeActual" value={form.kilometrajeActual} onChange={handleChange} placeholder="Ej: 85400" />
                </div>

                <div className="form-group">
                  <label>Código Registro SIPAP</label>
                  <input type="text" name="codigoSipap" value={form.codigoSipap} onChange={handleChange} placeholder="Ej: SIPAP-UAGRM-042" />
                </div>

                <div className="form-group">
                  <label>Gestión Inspección Técnica (ITV)</label>
                  <input type="number" name="itvGestion" value={form.itvGestion} onChange={handleChange} placeholder="Ej: 2026" />
                </div>

                <div className="form-group">
                  <label>Estado ITV</label>
                  <select name="itvEstado" value={form.itvEstado} onChange={handleChange}>
                    <option value="VIGENTE">Vigente (Aprobado)</option>
                    <option value="PENDIENTE">Pendiente de Inspección</option>
                    <option value="OBSERVADO">Observado / En Taller</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>N° Certificado ITV</label>
                  <input type="text" name="itvCertificado" value={form.itvCertificado} onChange={handleChange} placeholder="N° Certificado Rosal / Tránsito" />
                </div>

                <div className="form-group">
                  <label>N° Póliza SOAT</label>
                  <input type="text" name="soatNro" value={form.soatNro} onChange={handleChange} placeholder="N° de Roseta / Póliza SOAT" />
                </div>

                <div className="form-group">
                  <label>Aseguradora SOAT</label>
                  <input type="text" name="soatAseguradora" value={form.soatAseguradora} onChange={handleChange} placeholder="Ej: UNIVIDA S.A." />
                </div>

                <div className="form-group">
                  <label>Estado Mecánico Actual</label>
                  <select name="estadoMecanico" value={form.estadoMecanico} onChange={handleChange}>
                    <option value="OPERATIVO">Operativo / En Servicio</option>
                    <option value="MANTENIMIENTO">En Mantenimiento Preventivo</option>
                    <option value="TALLER">En Taller Central (Reparación)</option>
                    <option value="PARADO">Parado / Inoperativo</option>
                  </select>
                </div>
              </div>

              <div className="section-bar" style={{ margin: '4px 0 2px 0' }}>Documentación y Resoluciones</div>
              <div className="form-grid form-grid-3">
                <div className="form-group">
                  <label>Póliza <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="poliza" value={form.poliza} onChange={handleChange} placeholder="Nro de Póliza" />
                </div>
                <div className="form-group">
                  <label>Factura <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="number" name="factura" value={form.factura} onChange={handleChange} placeholder="Nro de Factura" />
                </div>
                <div className="form-group">
                  <label>Res. Ministerial <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="resMin" value={form.resMin} onChange={handleChange} placeholder="Resolución Min." />
                </div>
                <div className="form-group">
                  <label>Res. Administrativa <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="resAdm" value={form.resAdm} onChange={handleChange} placeholder="Resolución Adm." />
                </div>
                <div className="form-group">
                  <label>Informe Técnico <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="infTec" value={form.infTec} onChange={handleChange} placeholder="Informe Técnico" />
                </div>
                <div className="form-group">
                  <label>Ley del Estado <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="leyEstado" value={form.leyEstado} onChange={handleChange} placeholder="Ley del Estado" />
                </div>
                <div className="form-group">
                  <label>D.S. (Decreto Supremo) <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="ds" value={form.ds} onChange={handleChange} placeholder="Decreto Supremo" />
                </div>
                <div className="form-group">
                  <label>Doc. Transferencia <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="docTransf" value={form.docTransf} onChange={handleChange} placeholder="Doc. Transferencia" />
                </div>
                <div className="form-group">
                  <label>Minuta <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="minuta" value={form.minuta} onChange={handleChange} placeholder="Minuta de Compra/Venta" />
                </div>
                <div className="form-group">
                  <label>Doc. Compra Venta <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="docCompVen" value={form.docCompVen} onChange={handleChange} placeholder="Doc. Compra/Venta" />
                </div>
                <div className="form-group" style={{ gridColumn: 'span 2' }}>
                  <label>Acta Compra Venta <span style={{ color: 'var(--text-muted)', fontWeight: 'normal', fontSize: '0.7rem' }}>(Opcional)</span></label>
                  <input type="text" name="actaCoVe" value={form.actaCoVe} onChange={handleChange} placeholder="Acta de Compra/Venta" />
                </div>
              </div>

            </div>

            <div className="modal-actions">
              <button className="btn btn-primary" onClick={handleSave} disabled={saving || uploading}>
                {saving ? 'Guardando...' : 'Guardar Ficha'}
              </button>
              <button className="btn btn-secondary" onClick={() => { setEditingVehiculo(null); setIsCreating(false); }} disabled={saving}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HIDDEN PRINT COMPONENT */}
      {printTarget && createPortal(
        <div id="vehiculo-print-root" className="print-container">
          <PrintableSheet vehicle={printTarget} />
        </div>,
        document.body
      )}
    </PageLayout>
  );
}

// ==================== PRINTABLE SHEET COMPONENT ====================
function PrintableSheet({ vehicle }: { vehicle: any }) {
  const v = vehicle;
  const soatVigente = v.fechaVencimientoSoat && new Date(v.fechaVencimientoSoat) >= new Date();
  return (
    <div className="ft-sheet" style={{ maxWidth: '790px', margin: '0 auto' }}>
      <style>{FICHA_CSS}</style>
      {/* Membrete institucional */}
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
          <div style={{ fontSize: '9px', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Placa de Control</div>
          <div style={{ fontFamily: 'monospace', fontSize: '15px', fontWeight: 800, color: '#0f294a', letterSpacing: '0.5px' }}>
            {v.placa ? v.placa.toUpperCase() : 'SIN PLACA'}
          </div>
          <div style={{ fontFamily: 'monospace', fontSize: '10px', color: '#475569', marginTop: '2px' }}>
            {v.nroActivo?.codActivo || '-'}
          </div>
        </div>
      </header>

      <div className="ft-title-band">
        <span>FICHA TÉCNICA VEHICULAR</span>
        <span>REGISTRO DE FLOTA · {v.tipo ? String(v.tipo).toUpperCase() : 'VEHÍCULO'}</span>
      </div>

      {/* 1. Identificación y Registro Fotográfico */}
      <section className="ft-section">
        <div className="ft-section-title">
          <span>1. Identificación del Activo y Registro Fotográfico</span>
          <span className="ft-muted" style={{ fontWeight: 600, textTransform: 'none', letterSpacing: 0 }}>
            {v.estadoMecanico || 'OPERATIVO'}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 245px', gap: '12px', alignItems: 'start' }}>
          <table className="ft-table" style={{ marginBottom: 0 }}>
            <colgroup>
              <col style={{ width: '32%' }} />
              <col style={{ width: '68%' }} />
            </colgroup>
            <tbody>
              <tr>
                <td className="ft-label">Código Activo</td>
                <td className="ft-mono">{v.nroActivo?.codActivo || '-'}</td>
              </tr>
              <tr>
                <td className="ft-label">Descripción</td>
                <td>{v.nroActivo?.descripcion || 'Sin descripción'}</td>
              </tr>
              <tr>
                <td className="ft-label">Nro. Serie Activo</td>
                <td className="ft-mono">{v.nroActivo?.nroSerie || 'S/N'}</td>
              </tr>
              <tr>
                <td className="ft-label">Monto Adq. / Fecha</td>
                <td>
                  {v.nroActivo?.monto ? `Bs. ${parseFloat(v.nroActivo.monto).toLocaleString('es-BO', { minimumFractionDigits: 2 })}` : 'S/M'}
                  {v.nroActivo?.fecAdqui ? ` — ${v.nroActivo.fecAdqui}` : ''}
                </td>
              </tr>
              <tr>
                <td className="ft-label">Placa de Control</td>
                <td className="ft-mono" style={{ fontWeight: 800, color: '#0f294a' }}>
                  {v.placa ? v.placa.toUpperCase() : 'SIN PLACA'}
                </td>
              </tr>
              <tr>
                <td className="ft-label">Tipo de Vehículo</td>
                <td>{v.tipo || 'No especificado'}</td>
              </tr>
              <tr>
                <td className="ft-label">Marca / Modelo</td>
                <td>{v.marca || 'S/M'} / {v.modelo || 'S/Mod'}</td>
              </tr>
              <tr>
                <td className="ft-label">Año / Color</td>
                <td>{v.anio || 'S/A'} / {v.color || 'S/C'}</td>
              </tr>
              <tr>
                <td className="ft-label">Gestión SOAT</td>
                <td>{v.fechaVencimientoSoat ? v.fechaVencimientoSoat.substring(0, 4) : 'S/D'}</td>
              </tr>
            </tbody>
          </table>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ border: '1px solid #cbd5e1', borderRadius: '4px', overflow: 'hidden', background: '#f8fafc' }}>
              <div style={{ width: '100%', height: '145px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: '#f1f5f9' }}>
                {v.imagen ? (
                  <img
                    src={getMediaUrl(v.imagen)}
                    alt="Vehículo"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <span style={{ color: '#94a3b8', fontSize: '10px', fontWeight: 700 }}>SIN FOTOGRAFÍA</span>
                )}
              </div>
              <div style={{ padding: '4px 6px', fontSize: '9px', fontWeight: 700, color: '#475569', textAlign: 'center', borderTop: '1px solid #e2e8f0', textTransform: 'uppercase' }}>
                Fotografía del Vehículo
              </div>
            </div>

            <div style={{ border: '1px solid #cbd5e1', borderRadius: '4px', overflow: 'hidden', background: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px', padding: '6px' }}>
              <div style={{ width: '64px', height: '74px', flexShrink: 0, border: '1px solid #cbd5e1', borderRadius: '3px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f1f5f9' }}>
                {v.fotoConductor ? (
                  <img
                    src={getMediaUrl(v.fotoConductor)}
                    alt="Conductor"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <span style={{ color: '#94a3b8', fontSize: '8px', fontWeight: 700, textAlign: 'center' }}>SIN<br />FOTO</span>
                )}
              </div>
              <div style={{ fontSize: '9.5px', lineHeight: 1.3 }}>
                <div style={{ fontWeight: 700, color: '#475569', textTransform: 'uppercase', fontSize: '8.5px' }}>Conductor Encargado</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                  {v.nombreChofer || (v.choferAsignado ? `${v.choferAsignado.nombre} ${v.choferAsignado.apellido}` : 'Sin asignar')}
                </div>
                {v.licenciaConducir && (
                  <div style={{ color: '#475569', fontFamily: 'monospace', fontSize: '9px', marginTop: '2px' }}>
                    Lic: {v.licenciaConducir}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Datos Mecánicos e Identificadores */}
      <section className="ft-section">
        <div className="ft-section-title">
          <span>2. Datos Mecánicos e Identificadores</span>
        </div>
        <table className="ft-table">
          <colgroup>
            <col style={{ width: '18%' }} />
            <col style={{ width: '32%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '32%' }} />
          </colgroup>
          <tbody>
            <tr>
              <td className="ft-label">Número de Motor</td>
              <td className="ft-mono">{v.motor || '-'}</td>
              <td className="ft-label">Nro. RUAT</td>
              <td className="ft-mono">{v.ruat || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Número de Chasis</td>
              <td className="ft-mono">{v.chasis || '-'}</td>
              <td className="ft-label">C. Propietario (CRP)</td>
              <td className="ft-mono">{v.carnetProp || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Cilindrada (cc)</td>
              <td>{v.cilindrada ? `${v.cilindrada} cc` : '-'}</td>
              <td className="ft-label">Nro. Póliza Import.</td>
              <td>{v.poliza || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">País Industria</td>
              <td>{v.industria || '-'}</td>
              <td className="ft-label">Nro. Factura Compra</td>
              <td>{v.factura || '-'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* 3. Respaldos Legales */}
      <section className="ft-section">
        <div className="ft-section-title">
          <span>3. Respaldos Legales y Resoluciones Administrativas</span>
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
              <td className="ft-label">Resolución Ministerial</td>
              <td>{v.resMin || '-'}</td>
              <td className="ft-label">Doc. Transferencia</td>
              <td>{v.docTransf || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Resolución Admin.</td>
              <td>{v.resAdm || '-'}</td>
              <td className="ft-label">Minuta Compra Venta</td>
              <td>{v.minuta || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Informe Técnico</td>
              <td>{v.infTec || '-'}</td>
              <td className="ft-label">Doc. Compra Venta</td>
              <td>{v.docCompVen || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Ley del Estado</td>
              <td>{v.leyEstado || '-'}</td>
              <td className="ft-label">Acta Compra Venta</td>
              <td>{v.actaCoVe || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Decreto Supremo (D.S.)</td>
              <td colSpan={3}>{v.ds || '-'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* 4. Control Operativo UAGRM */}
      <section className="ft-section">
        <div className="ft-section-title">
          <span>4. Control Operativo UAGRM y Conductor Asignado (RR 150/2005 y Circular 010/2025)</span>
        </div>
        <table className="ft-table">
          <colgroup>
            <col style={{ width: '18%' }} />
            <col style={{ width: '32%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '32%' }} />
          </colgroup>
          <tbody>
            <tr>
              <td className="ft-label">Conductor Oficial</td>
              <td style={{ fontWeight: 700, color: '#0f294a' }}>
                {v.nombreChofer || (v.choferAsignado ? `${v.choferAsignado.nombre} ${v.choferAsignado.apellido}` : 'Sin conductor asignado')}
              </td>
              <td className="ft-label">Código SIPAP</td>
              <td className="ft-mono">{v.codigoSipap || '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Licencia de Conducir</td>
              <td className="ft-mono">{v.licenciaConducir || '-'}</td>
              <td className="ft-label">Seguro SOAT N°</td>
              <td>{v.soatNro ? `${v.soatNro} (${v.soatAseguradora || 'Aseguradora'})` : '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Teléfono Conductor</td>
              <td>{v.telefonoChofer || '-'}</td>
              <td className="ft-label">Vigencia SOAT</td>
              <td style={{ fontWeight: 700, color: soatVigente ? '#166534' : '#991b1b' }}>
                {v.fechaVencimientoSoat ? `${v.fechaVencimientoSoat} (${soatVigente ? 'VIGENTE' : 'VENCIDO'})` : '-'}
              </td>
            </tr>
            <tr>
              <td className="ft-label">Kilometraje Actual</td>
              <td style={{ fontWeight: 700 }}>
                {v.kilometrajeActual != null ? `${Number(v.kilometrajeActual).toLocaleString('es-BO')} km` : '-'}
              </td>
              <td className="ft-label">ITV (Policía)</td>
              <td>{v.itvGestion ? `Gestión ${v.itvGestion} - ${v.itvEstado || 'VIGENTE'}` : '-'}</td>
            </tr>
            <tr>
              <td className="ft-label">Estado Mecánico</td>
              <td style={{ fontWeight: 700, color: v.estadoMecanico === 'OPERATIVO' ? '#166534' : '#991b1b' }}>
                {v.estadoMecanico || 'OPERATIVO'}
              </td>
              <td className="ft-label">Certificado ITV</td>
              <td className="ft-mono">{v.itvCertificado || '-'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* Firmas */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '24px', marginTop: '36px', textAlign: 'center' }}>
        <div>
          <div style={{ borderTop: '1px solid #475569', width: '170px', margin: '0 auto 5px auto' }}></div>
          <p style={{ margin: 0, fontWeight: 700, fontSize: '9px' }}>CONDUCTOR / CHOFER</p>
          <p style={{ margin: '2px 0 0 0', fontSize: '8px', color: '#475569', fontWeight: 600 }}>
            {v.nombreChofer || (v.choferAsignado ? `${v.choferAsignado.nombre} ${v.choferAsignado.apellido}` : 'Custodio Operativo')}
          </p>
          <p style={{ margin: '1px 0 0 0', fontSize: '7.5px', color: '#64748b' }}>
            {v.licenciaConducir ? `Lic: ${v.licenciaConducir}` : 'Receptor del Vehículo'}
          </p>
        </div>
        <div>
          <div style={{ borderTop: '1px solid #475569', width: '170px', margin: '0 auto 5px auto' }}></div>
          <p style={{ margin: 0, fontWeight: 700, fontSize: '9px' }}>JEFE DE TRANSPORTES Y TALLERES</p>
          <p style={{ margin: '2px 0 0 0', fontSize: '8px', color: '#64748b' }}>Dpto. de Transporte UAGRM</p>
        </div>
        <div>
          <div style={{ borderTop: '1px solid #475569', width: '170px', margin: '0 auto 5px auto' }}></div>
          <p style={{ margin: 0, fontWeight: 700, fontSize: '9px' }}>DIRECTOR ADM. FINANCIERO</p>
          <p style={{ margin: '2px 0 0 0', fontSize: '8px', color: '#64748b' }}>Autoridad Universitaria UAGRM</p>
        </div>
      </div>

      {/* Pie de página */}
      <div style={{ borderTop: '1px solid #e2e8f0', marginTop: '28px', paddingTop: '6px', display: 'flex', justifyContent: 'space-between', fontSize: '8px', color: '#64748b' }}>
        <span>Fecha de Impresión: {new Date().toLocaleString('es-BO')}</span>
        <span>Sistema de Administración de Bienes y Activos Fijos · VSIAF 2.0 — UAGRM</span>
      </div>
    </div>
  );
}
