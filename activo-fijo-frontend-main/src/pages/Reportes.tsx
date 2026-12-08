import React, { useState, useMemo } from 'react';
import { useQuery, gql } from '@apollo/client';
import PageLayout from '../components/ui/PageLayout';
import { useAuth } from '../context/AuthContext';
import { agruparActivosPorRango } from '../utils/agruparActivos';
import { ensureCsrfCookie } from '../utils/csrf';

// ==================== QUERY DE REPORTES GLOBALES ====================
const GET_REPORTES_DATA = gql`
  query GetReportesData {
    todosActivos(soloActivos: false) {
      nroActivo
      codActivo
      descripcion
      monto
      fecAdqui
      nroSerie
      aB
      codEstado { desEstado }
      codGrupo { codGrupo desGrupo }
      codMarca { desMarca }
      codModelo { desModelo }
      codCond { desCond }
      codProve { nombre }
    }
    ultimasDepreciaciones {
      nroSerie
      nroActivo {
        nroActivo
        codActivo
        descripcion
        monto
        codGrupo { desGrupo }
      }
      depresiacion
      acumulada
      valorActual
      valorRevaluo
    }
    todasAsignaciones(estado: "A") {
      codAsig
      fechaAsig
      fechaFin
      estado
      tipoResp
      codResp
      empleadoResponsable {
        nombre
        apellido
      }
      tipoAsig { tipoAsig des }
      codOfic {
        codOfic
        codDpto
        desDpto
        nivel
      }
      inDetAsigSet {
        cantidad
        nroActivo {
          nroActivo
          codActivo
          descripcion
          monto
        }
      }
    }
    todasTransferencias {
      codTransf
      fechaTransf
      estado
      codAsigOr
      codAsigDe
      codOfiRem { codDpto desDpto }
      codOfiDest { codDpto desDpto }
      inDetTranfSet {
        cantidad
        nroActivo {
          codActivo
          descripcion
        }
      }
    }
    todasAsignacionesHistorial: todasAsignaciones {
      codAsig
      codResp
    }
    todasBajasDetalladas {
      nro
      documento
      fechaBajaTe
      fechaBajaEf
      motivo
      observacion
      valorFinal
      unidadTecnica
      nroInforme
      fechaInforme
      destinoFinal
      estado
      tipoReposicion
      nroActivo {
        nroActivo
        codActivo
        descripcion
        monto
        codGrupo { desGrupo }
      }
    }
    todosMotivos {
      motivo
      descripcion
    }
    todasSolicitudes(soloActivas: false) {
      nroSol
      gestion
      codEstprog
      glosa
      fecha
      aB
      empSol {
        codResp
        codEmp {
          nombre
          apellido
        }
      }
      empResp {
        codResp
        codEmp {
          nombre
          apellido
        }
      }
    }
    todosGrupos(soloActivos: false) {
      codGrupo
      desGrupo
      codPadre {
        codGrupo
      }
    }
    todosEstados {
      codEstado
      desEstado
    }
    todasCondiciones {
      codCond
      desCond
    }
    todasOficinas(soloActivas: false) {
      codOfic
      codDpto
      desDpto
    }
    todosResponsables {
      codResp
      codEstprog
      codEmp {
        idEmpleado
        nombre
        apellido
        cargo
      }
    }
  }
`;

// Helper: Formato de moneda local (Bolivianos)
const formatBs = (value: number) => {
  return new Intl.NumberFormat('es-BO', {
    style: 'currency',
    currency: 'BOB',
    minimumFractionDigits: 2,
  }).format(value);
};

export default function Reportes() {
  const { user } = useAuth();
  const puedeVer = user?.esAdmin || user?.permisos.includes('ver_reportes');
  const puedeExportar = user?.esAdmin || user?.permisos.includes('exportar_reportes');

  const [selectedReport, setSelectedReport] = useState<'inventario' | 'depreciacion' | 'asignacion' | 'transferencia' | 'solicitud' | 'bajas'>('inventario');
  const [maximizedChart, setMaximizedChart] = useState<string | null>(null);
  const [exportandoXlsx, setExportandoXlsx] = useState(false);

  // Estados de Filtros
  // Reporte 1: Inventario General
  const [filterInvBusqueda, setFilterInvBusqueda] = useState('');
  const [filterInvGrupo, setFilterInvGrupo] = useState('');
  const [showInvGrupoDropdown, setShowInvGrupoDropdown] = useState(false);
  const [filterInvEstado, setFilterInvEstado] = useState('');
  const [filterInvCondicion, setFilterInvCondicion] = useState('');
  const [filterInvFechaDesde, setFilterInvFechaDesde] = useState('');
  const [filterInvFechaHasta, setFilterInvFechaHasta] = useState('');

  // Reporte 2: Depreciación
  const [filterDepGrupo, setFilterDepGrupo] = useState('');
  const [filterDepBusqueda, setFilterDepBusqueda] = useState('');

  // Reporte 3: Asignaciones
  const [filterAsigOficina, setFilterAsigOficina] = useState('');
  const [filterAsigOficinaSearch, setFilterAsigOficinaSearch] = useState('');
  const [showAsigOficinaDropdown, setShowAsigOficinaDropdown] = useState(false);
  const [filterAsigResponsable, setFilterAsigResponsable] = useState('');

  // Reporte 4: Transferencias
  const [filterTransfBusqueda, setFilterTransfBusqueda] = useState('');
  const [filterTransfEstado, setFilterTransfEstado] = useState('');
  const [filterTransfFechaDesde, setFilterTransfFechaDesde] = useState('');
  const [filterTransfFechaHasta, setFilterTransfFechaHasta] = useState('');

  // Reporte 5: Solicitudes
  const [filterSolGestion, setFilterSolGestion] = useState('');
  const [filterSolEstado, setFilterSolEstado] = useState('');

  // Reporte 6: Bajas
  const [filterBajaBusqueda, setFilterBajaBusqueda] = useState('');
  const [filterBajaEstado, setFilterBajaEstado] = useState('');
  const [filterBajaMotivo, setFilterBajaMotivo] = useState('');
  const [filterBajaFechaDesde, setFilterBajaFechaDesde] = useState('');
  const [filterBajaFechaHasta, setFilterBajaFechaHasta] = useState('');

  // Carga de datos
  const { data, loading, error } = useQuery(GET_REPORTES_DATA);

  // Mapeos rápidos de catálogos
  const grupos = data?.todosGrupos || [];
  const estados = data?.todosEstados || [];
  const condiciones = data?.todasCondiciones || [];
  const oficinas = data?.todasOficinas || [];

  // ==================== LÓGICA DE FILTRADO Y PROCESAMIENTO ====================

  // 1. Inventario General (Excluye bajas aB === 'B')
  const inventarioFiltrado = useMemo(() => {
    let list = data?.todosActivos || [];
    list = list.filter((a: any) => a.aB !== 'B');

    if (filterInvBusqueda.trim()) {
      const q = filterInvBusqueda.trim().toLowerCase();
      list = list.filter((a: any) =>
        (a.codActivo || '').toLowerCase().includes(q) ||
        (a.descripcion || '').toLowerCase().includes(q) ||
        (a.codGrupo?.desGrupo || '').toLowerCase().includes(q) ||
        (a.nroSerie || '').toLowerCase().includes(q) ||
        (a.codMarca?.desMarca || '').toLowerCase().includes(q)
      );
    }
    if (filterInvGrupo) {
      list = list.filter((a: any) => a.codGrupo?.codGrupo === parseInt(filterInvGrupo));
    }
    if (filterInvEstado) {
      list = list.filter((a: any) => a.codEstado?.desEstado === filterInvEstado);
    }
    if (filterInvCondicion) {
      list = list.filter((a: any) => a.codCond?.desCond === filterInvCondicion);
    }
    if (filterInvFechaDesde) {
      list = list.filter((a: any) => a.fecAdqui >= filterInvFechaDesde);
    }
    if (filterInvFechaHasta) {
      list = list.filter((a: any) => a.fecAdqui <= filterInvFechaHasta);
    }
    return list;
  }, [data, filterInvBusqueda, filterInvGrupo, filterInvEstado, filterInvCondicion, filterInvFechaDesde, filterInvFechaHasta]);

  // 2. Estado de Depreciación y Libros
  const depreciacionFiltrada = useMemo(() => {
    let list = data?.ultimasDepreciaciones || [];

    if (filterDepGrupo) {
      list = list.filter((d: any) => d.nroActivo?.codGrupo?.desGrupo === filterDepGrupo);
    }
    if (filterDepBusqueda) {
      const q = filterDepBusqueda.toLowerCase();
      list = list.filter((d: any) => 
        d.nroActivo?.descripcion?.toLowerCase().includes(q) || 
        d.nroActivo?.codActivo?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [data, filterDepGrupo, filterDepBusqueda]);

  // 3. Asignación por Oficina
  const asignacionFiltrada = useMemo(() => {
    let list = data?.todasAsignaciones || [];

    if (filterAsigOficina.trim()) {
      const q = filterAsigOficina.trim().toLowerCase();
      list = list.filter((a: any) =>
        (a.codOfic?.desDpto || '').toLowerCase().includes(q) ||
        (a.codOfic?.codDpto || '').toLowerCase().includes(q) ||
        String(a.codOfic?.codOfic || '') === q
      );
    }
    if (filterAsigResponsable.trim()) {
      const q = filterAsigResponsable.trim().toLowerCase();
      list = list.filter((a: any) => {
        const nom = `${a.empleadoResponsable?.nombre || ''} ${a.empleadoResponsable?.apellido || ''}`.toLowerCase();
        return nom.includes(q) || String(a.codResp).includes(q);
      });
    }
    return list;
  }, [data, filterAsigOficina, filterAsigResponsable]);

  const getResponsableInfo = (codResp: any) => {
    const r = (data?.todosResponsables || []).find((x: any) => String(x.codResp) === String(codResp));
    if (!r) {
      return { codigo: '', nombre: `Resp #${codResp || '-'}`, cargo: '', label: `Resp #${codResp || '-'}` };
    }
    const nombre = `${r.codEmp?.nombre || ''} ${r.codEmp?.apellido || ''}`.trim() || `Resp #${codResp}`;
    const codigo = r.codEstprog ? String(r.codEstprog) : '';
    const label = codigo ? `[${codigo}] ${nombre}` : nombre;
    return { codigo, nombre, cargo: r.codEmp?.cargo || '', label };
  };

  const getResponsablePorAsig = (codAsig: any) => {
    if (!codAsig) return null;
    const asig = (data?.todasAsignacionesHistorial || data?.todasAsignaciones || []).find(
      (a: any) => String(a.codAsig) === String(codAsig)
    );
    if (!asig?.codResp) return null;
    return getResponsableInfo(asig.codResp);
  };

  // 4. Historial de Transferencias
  const transferenciaFiltrada = useMemo(() => {
    let list = data?.todasTransferencias || [];

    if (filterTransfEstado) {
      list = list.filter((t: any) => t.estado === filterTransfEstado);
    }
    if (filterTransfFechaDesde) {
      list = list.filter((t: any) => t.fechaTransf >= filterTransfFechaDesde);
    }
    if (filterTransfFechaHasta) {
      list = list.filter((t: any) => t.fechaTransf <= filterTransfFechaHasta);
    }
    if (filterTransfBusqueda.trim()) {
      const q = filterTransfBusqueda.trim().toLowerCase();
      list = list.filter((t: any) => {
        const respOr = getResponsablePorAsig(t.codAsigOr);
        const respDe = getResponsablePorAsig(t.codAsigDe);
        const campos = [
          `#${t.codTransf}`,
          t.codOfiRem?.codDpto,
          t.codOfiRem?.desDpto,
          t.codOfiDest?.codDpto,
          t.codOfiDest?.desDpto,
          respOr?.nombre,
          respOr?.codigo,
          respDe?.nombre,
          respDe?.codigo,
          ...(t.inDetTranfSet || []).flatMap((d: any) => [d.nroActivo?.codActivo, d.nroActivo?.descripcion])
        ];
        return campos.some(c => String(c || '').toLowerCase().includes(q));
      });
    }
    return list;
  }, [data, filterTransfEstado, filterTransfFechaDesde, filterTransfFechaHasta, filterTransfBusqueda]);

  // 5. Control de Solicitudes de Compra
  const solicitudFiltrada = useMemo(() => {
    let list = data?.todasSolicitudes || [];

    if (filterSolGestion) {
      list = list.filter((s: any) => s.gestion === parseInt(filterSolGestion));
    }
    if (filterSolEstado) {
      list = list.filter((s: any) => s.aB === filterSolEstado);
    }
    return list;
  }, [data, filterSolGestion, filterSolEstado]);

  const getMotivoBajaDesc = (motivoCod: any) => {
    const m = (data?.todosMotivos || []).find((x: any) => String(x.motivo) === String(motivoCod));
    return m ? m.descripcion : `Motivo #${motivoCod || '-'}`;
  };

  // 6. Bajas de Activos (Retiros)
  const bajasFiltradas = useMemo(() => {
    let list = data?.todasBajasDetalladas || [];

    if (filterBajaEstado) {
      list = list.filter((b: any) => (b.estado || 'A') === filterBajaEstado);
    }
    if (filterBajaMotivo) {
      list = list.filter((b: any) => String(b.motivo) === String(filterBajaMotivo));
    }
    if (filterBajaBusqueda.trim()) {
      const q = filterBajaBusqueda.trim().toLowerCase();
      list = list.filter((b: any) => {
        const campos = [
          `#${b.nro}`,
          b.nroActivo?.codActivo,
          b.nroActivo?.descripcion,
          b.unidadTecnica,
          b.nroInforme,
          b.documento,
          getMotivoBajaDesc(b.motivo)
        ];
        return campos.some(c => String(c || '').toLowerCase().includes(q));
      });
    }
    if (filterBajaFechaDesde) {
      list = list.filter((b: any) => (b.fechaBajaEf || b.fechaBajaTe || '') >= filterBajaFechaDesde);
    }
    if (filterBajaFechaHasta) {
      list = list.filter((b: any) => (b.fechaBajaEf || b.fechaBajaTe || '') <= filterBajaFechaHasta);
    }
    return list;
  }, [data, filterBajaBusqueda, filterBajaEstado, filterBajaMotivo, filterBajaFechaDesde, filterBajaFechaHasta]);

  // ==================== AGREGACIÓN DE DATOS PARA GRÁFICOS ====================
  // 1. Inventario por Grupo Contable (Valoración y Cantidad)
  const inventarioChartData = useMemo(() => {
    const map: Record<string, { label: string; valor: number; cantidad: number }> = {};
    inventarioFiltrado.forEach((a: any) => {
      const gName = a.codGrupo?.desGrupo || 'Sin Grupo';
      if (!map[gName]) {
        map[gName] = { label: gName, valor: 0, cantidad: 0 };
      }
      map[gName].valor += parseFloat(a.monto) || 0;
      map[gName].cantidad += 1;
    });
    return Object.values(map).sort((x, y) => y.valor - x.valor);
  }, [inventarioFiltrado]);

  // 2. Depreciación: Costo vs Depreciación por Grupo
  const depreciacionChartData = useMemo(() => {
    const map: Record<string, { label: string; costo: number; depreciacion: number; actual: number }> = {};
    depreciacionFiltrada.forEach((d: any) => {
      const gName = d.nroActivo?.codGrupo?.desGrupo || 'Sin Grupo';
      if (!map[gName]) {
        map[gName] = { label: gName, costo: 0, depreciacion: 0, actual: 0 };
      }
      map[gName].costo += parseFloat(d.nroActivo?.monto) || 0;
      map[gName].depreciacion += parseFloat(d.acumulada) || 0;
      map[gName].actual += parseFloat(d.valorActual) || 0;
    });
    return Object.values(map).sort((x, y) => y.costo - x.costo);
  }, [depreciacionFiltrada]);

  // 3. Asignación: Top 5 Oficinas por Valor en Custodia
  const asignacionChartData = useMemo(() => {
    const map: Record<string, { label: string; valor: number; cantidad: number }> = {};
    asignacionFiltrada.forEach((as: any) => {
      const ofName = as.codOfic?.desDpto || `Ofic. #${as.codOfic?.codOfic || as.codAsig}`;
      const subVal = as.inDetAsigSet?.reduce((acc: number, curr: any) => acc + ((parseFloat(curr.nroActivo?.monto) || 0) * (curr.cantidad || 1)), 0) || 0;
      const subQty = as.inDetAsigSet?.reduce((acc: number, curr: any) => acc + (curr.cantidad || 1), 0) || 0;
      
      if (!map[ofName]) {
        map[ofName] = { label: ofName, valor: 0, cantidad: 0 };
      }
      map[ofName].valor += subVal;
      map[ofName].cantidad += subQty;
    });
    return Object.values(map)
      .sort((x, y) => y.valor - x.valor)
      .slice(0, 5); // Top 5
  }, [asignacionFiltrada]);

  // 4. Transferencias por Estado
  const transferenciaChartData = useMemo(() => {
    let P = 0, C = 0, R = 0;
    transferenciaFiltrada.forEach((t: any) => {
      if (t.estado === 'P') P++;
      else if (t.estado === 'C') C++;
      else if (t.estado === 'R') R++;
    });
    return [
      { label: 'Pendiente', count: P, color: '#f0a500' },
      { label: 'Completada', count: C, color: '#1a3c6e' },
      { label: 'Rechazada', count: R, color: '#dc3545' }
    ].filter(x => x.count > 0);
  }, [transferenciaFiltrada]);

  // 5. Solicitudes por Estado
  const solicitudChartData = useMemo(() => {
    let A = 0, P = 0, R = 0, B = 0;
    solicitudFiltrada.forEach((s: any) => {
      if (s.aB === 'A') A++;
      else if (s.aB === 'P') P++;
      else if (s.aB === 'R') R++;
      else if (s.aB === 'B') B++;
    });
    return [
      { label: 'Pendiente', count: A, color: '#f0a500' },
      { label: 'Aprobada', count: P, color: '#2d6a4f' },
      { label: 'Rechazada', count: R, color: '#dc3545' },
      { label: 'Anulada', count: B, color: '#6c757d' }
    ].filter(x => x.count > 0);
  }, [solicitudFiltrada]);

  // 6. Bajas por Grupo Contable
  const bajasChartData = useMemo(() => {
    const map: Record<string, { label: string; valor: number; cantidad: number }> = {};
    bajasFiltradas.forEach((b: any) => {
      const gName = b.nroActivo?.codGrupo?.desGrupo || 'Sin Grupo';
      if (!map[gName]) {
        map[gName] = { label: gName, valor: 0, cantidad: 0 };
      }
      map[gName].valor += parseFloat(b.valorFinal ?? b.nroActivo?.monto) || 0;
      map[gName].cantidad += 1;
    });
    return Object.values(map).sort((x, y) => y.valor - x.valor);
  }, [bajasFiltradas]);

  // ==================== OPERACIONES DE EXPORTACIÓN (.XLSX CON GRÁFICOS) ====================
  const exportarExcel = async (tipo: string) => {
    let headers: string[] = [];
    let rows: any[][] = [];
    let titulo = getReportTitle();
    let kpis: { label: string; value: string }[] = [];
    let resumenes: any[] = [];

    if (tipo === 'inventario') {
      headers = ['Código de Activo', 'Descripción', 'Grupo Contable', 'Marca', 'Modelo', 'Estado Físico', 'Condición', 'Fecha Adquisición', 'Valor Original (Bs)'];
      rows = inventarioFiltrado.map((a: any) => [
        a.codActivo || '-',
        a.descripcion || '',
        a.codGrupo?.desGrupo || '-',
        a.codMarca?.desMarca || '-',
        a.codModelo?.desModelo || '-',
        a.codEstado?.desEstado || '-',
        a.codCond?.desCond || '-',
        a.fecAdqui || '-',
        Number(a.monto || 0)
      ]);
      const totalAmt = inventarioFiltrado.reduce((acc: number, curr: any) => acc + (parseFloat(curr.monto) || 0), 0);
      kpis = [
        { label: 'Total Activos', value: `${inventarioFiltrado.length} uds.` },
        { label: 'Valor Inventario', value: `Bs ${totalAmt.toLocaleString('es-BO', { minimumFractionDigits: 2 })}` },
        { label: 'Grupos Activos', value: `${inventarioChartData.length}` },
      ];
      resumenes = [
        {
          titulo: 'Valoración por Grupo Contable',
          tipoGrafico: 'barh',
          colCategoria: 'Grupo Contable',
          colValor: 'Valor (Bs)',
          esMoneda: true,
          datos: inventarioChartData.slice(0, 10),
        }
      ];
    } else if (tipo === 'asignacion') {
      headers = ['Código Asignación', 'Fecha Registro', 'Responsable', 'Tipo de Asignación', 'Oficina / Unidad', 'Nivel Oficina', 'Total Activos', 'Valor Total Custodiado (Bs)'];
      rows = asignacionFiltrada.map((as: any) => {
        const qty = as.inDetAsigSet?.reduce((acc: number, curr: any) => acc + (curr.cantidad || 1), 0) || 0;
        const val = as.inDetAsigSet?.reduce((acc: number, curr: any) => acc + ((curr.nroActivo?.monto || 0) * (curr.cantidad || 1)), 0) || 0;
        const respName = as.empleadoResponsable
          ? `${as.empleadoResponsable.nombre} ${as.empleadoResponsable.apellido}`.trim()
          : `Resp #${as.codResp}`;
        return [
          `ASIG-${as.codAsig}`,
          as.fechaAsig || '-',
          respName,
          as.tipoAsig?.des || '-',
          as.codOfic?.desDpto || '-',
          Number(as.codOfic?.nivel || 0),
          Number(qty),
          Number(val)
        ];
      });
      const officesCount = new Set(asignacionFiltrada.map((a: any) => a.codOfic?.codOfic)).size;
      const totalCust = asignacionFiltrada.reduce((acc: number, curr: any) => {
        const sub = curr.inDetAsigSet?.reduce((a2: number, d: any) => a2 + ((parseFloat(d.nroActivo?.monto) || 0) * (d.cantidad || 1)), 0) || 0;
        return acc + sub;
      }, 0);
      kpis = [
        { label: 'Asignaciones Vigentes', value: `${asignacionFiltrada.length}` },
        { label: 'Oficinas con Custodia', value: `${officesCount}` },
        { label: 'Valor Custodiado', value: `Bs ${totalCust.toLocaleString('es-BO', { minimumFractionDigits: 2 })}` },
      ];
      resumenes = [
        {
          titulo: 'Top Oficinas por Valor en Custodia',
          tipoGrafico: 'barh',
          colCategoria: 'Oficina',
          colValor: 'Valor (Bs)',
          esMoneda: true,
          datos: asignacionChartData,
        }
      ];
    } else if (tipo === 'transferencia') {
      headers = ['Nro Transferencia', 'Fecha Movimiento', 'Estado', 'Oficina Remitente', 'Oficina Destinataria', 'Activos Transferidos'];
      rows = transferenciaFiltrada.map((t: any) => {
        const agrupados = agruparActivosPorRango(
          (t.inDetTranfSet || []).map((d: any) => ({
            codActivo: d.nroActivo?.codActivo || '',
            descripcion: d.nroActivo?.descripcion || 'Sin descripción',
            cantidad: d.cantidad || 1,
          }))
        );
        const porDesc = new Map<string, { descripcion: string; total: number; codigos: string[] }>();
        agrupados.forEach(g => {
          const k = g.descripcion.trim().toLowerCase();
          const codePart = g.cantidad > 1 && g.codInicio !== g.codFin
            ? `${g.codInicio} al ${g.codFin}`
            : g.codigoLabel;
          const prev = porDesc.get(k);
          if (prev) {
            prev.total += g.cantidad;
            prev.codigos.push(codePart);
          } else {
            porDesc.set(k, { descripcion: g.descripcion, total: g.cantidad, codigos: [codePart] });
          }
        });
        const assetsText = porDesc.size > 0
          ? Array.from(porDesc.values())
              .map(item => `${item.descripcion}${item.total > 1 ? ` (${item.total} unid.)` : ''}: ${item.codigos.join(', ')}`)
              .join('\n')
          : '-';
        const labels: Record<string, string> = { 'P': 'Pendiente', 'A': 'Aprobada', 'C': 'Completada', 'R': 'Rechazada', 'B': 'Anulada' };
        return [
          `TR-${t.codTransf}`,
          t.fechaTransf || '-',
          labels[t.estado] || t.estado,
          t.codOfiRem?.desDpto || '-',
          t.codOfiDest?.desDpto || '-',
          assetsText
        ];
      });
      const completed = transferenciaFiltrada.filter((t: any) => t.estado === 'C').length;
      kpis = [
        { label: 'Total Transferencias', value: `${transferenciaFiltrada.length}` },
        { label: 'Completadas', value: `${completed}` },
        { label: 'Pendientes / Aprobadas', value: `${transferenciaFiltrada.length - completed}` },
      ];
      resumenes = [
        {
          titulo: 'Transferencias por Estado',
          tipoGrafico: 'doughnut',
          colCategoria: 'Estado',
          colValor: 'Cantidad',
          esMoneda: false,
          datos: transferenciaChartData.map(x => ({ label: x.label, valor: x.count, cantidad: x.count })),
        }
      ];
    } else if (tipo === 'bajas') {
      titulo = 'Bajas de Activos y Exclusiones (D.S. 0181)';
      const efectivas = bajasFiltradas.filter((b: any) => (b.estado || 'A') === 'A');
      const pendientes = bajasFiltradas.filter((b: any) => b.estado === 'P').length;
      const rechazadas = bajasFiltradas.filter((b: any) => b.estado === 'R').length;
      const totalVal = efectivas.reduce((acc: number, curr: any) => acc + (parseFloat(curr.valorFinal ?? curr.nroActivo?.monto) || 0), 0);

      const byCausal: Record<string, { label: string; valor: number }> = {};
      const byUnidad: Record<string, { label: string; cantidad: number; valor: number }> = {};
      bajasFiltradas.forEach((b: any) => {
        const causal = getMotivoBajaDesc(b.motivo);
        if (!byCausal[causal]) byCausal[causal] = { label: causal, valor: 0 };
        byCausal[causal].valor += 1;

        const uni = b.unidadTecnica || 'Sin Unidad';
        if (!byUnidad[uni]) byUnidad[uni] = { label: uni, cantidad: 0, valor: 0 };
        byUnidad[uni].cantidad += 1;
        byUnidad[uni].valor += parseFloat(b.valorFinal ?? b.nroActivo?.monto) || 0;
      });

      kpis = [
        { label: 'Bajas Efectivas', value: `${efectivas.length} uds.` },
        { label: 'Solicitudes Pendientes', value: `${pendientes} uds.` },
        { label: 'Rechazadas', value: `${rechazadas} uds.` },
        { label: 'Valor Neto Retirado', value: formatBs(totalVal) }
      ];
      resumenes = [
        {
          titulo: 'Bajas por Causal (D.S. 0181 Art. 235)',
          tipoGrafico: 'doughnut',
          colCategoria: 'Causal',
          colValor: 'Cantidad',
          esMoneda: false,
          datos: Object.values(byCausal).sort((a, b) => b.valor - a.valor)
        },
        {
          titulo: 'Valor Retirado por Unidad Técnica (Bs.)',
          tipoGrafico: 'barh',
          colCategoria: 'Unidad Técnica',
          colValor: 'Valor (Bs.)',
          esMoneda: true,
          datos: Object.values(byUnidad).sort((a, b) => b.valor - a.valor).slice(0, 8)
        }
      ];

      headers = ['Nro Baja', 'Código de Activo', 'Descripción', 'Causal (D.S. 0181)', 'Unidad Técnica', 'Nro Informe', 'Resolución', 'Destino Final', 'Estado', 'Fecha Baja', 'Valor Final (Bs.)'];
      rows = bajasFiltradas.map((b: any) => {
        const est = (b.estado || 'A') === 'P' ? 'Pendiente' : (b.estado || 'A') === 'R' ? 'Rechazada' : 'Baja Efectiva';
        return [
          `#${b.nro}`,
          b.nroActivo?.codActivo || '-',
          b.nroActivo?.descripcion || '-',
          getMotivoBajaDesc(b.motivo),
          b.unidadTecnica || '-',
          b.nroInforme || '-',
          b.documento || '-',
          b.destinoFinal || '-',
          est,
          b.fechaBajaEf || b.fechaBajaTe || '-',
          parseFloat(b.valorFinal ?? b.nroActivo?.monto ?? 0) || 0
        ];
      });
    }

    setExportandoXlsx(true);
    try {
      const csrfToken = await ensureCsrfCookie();
      const resp = await fetch('/export_reporte_xlsx/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken ? { 'X-CSRFToken': csrfToken } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({ tipo, titulo, kpis, resumenes, headers, rows }),
      });
      if (!resp.ok) throw new Error('No se pudo generar el archivo XLSX');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Reporte_${tipo}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert('Error al exportar Excel: ' + err.message);
    } finally {
      setExportandoXlsx(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // ==================== RENDERS DE COMPONENTES DE FILTROS ====================
  const renderFiltros = () => {
    switch (selectedReport) {
      case 'inventario':
        return (
          <div className="report-filters-grid">
            <div className="filter-item">
              <label>Buscar Activo / Código</label>
              <input
                type="text"
                placeholder="Escribir código, descripción, serie..."
                value={filterInvBusqueda}
                onChange={e => setFilterInvBusqueda(e.target.value)}
              />
            </div>
            <div className="filter-item">
              <label>Grupo Contable</label>
              <select value={filterInvGrupo} onChange={e => setFilterInvGrupo(e.target.value)}>
                <option value="">Todos los grupos...</option>
                {grupos.map((g: any) => (
                  <option key={g.codGrupo} value={g.codGrupo}>{g.desGrupo}</option>
                ))}
              </select>
            </div>
            <div className="filter-item">
              <label>Estado Físico</label>
              <select value={filterInvEstado} onChange={e => setFilterInvEstado(e.target.value)}>
                <option value="">Todos los estados...</option>
                {estados
                  .filter((es: any) => !/baja/i.test(String(es.desEstado || '')))
                  .map((es: any) => (
                    <option key={es.codEstado} value={es.desEstado}>{es.desEstado}</option>
                  ))}
              </select>
            </div>
            <div className="filter-item">
              <label>Condición de Adq.</label>
              <select value={filterInvCondicion} onChange={e => setFilterInvCondicion(e.target.value)}>
                <option value="">Todas las condiciones...</option>
                {condiciones.map((c: any) => (
                  <option key={c.codCond} value={c.desCond}>{c.desCond}</option>
                ))}
              </select>
            </div>
            <div className="filter-item">
              <label>Adquisición Desde</label>
              <input type="date" value={filterInvFechaDesde} onChange={e => setFilterInvFechaDesde(e.target.value)} />
            </div>
            <div className="filter-item">
              <label>Adquisición Hasta</label>
              <input type="date" value={filterInvFechaHasta} onChange={e => setFilterInvFechaHasta(e.target.value)} />
            </div>
          </div>
        );

      case 'depreciacion':
        return (
          <div className="report-filters-grid">
            <div className="filter-item">
              <label>Grupo Contable</label>
              <select value={filterDepGrupo} onChange={e => setFilterDepGrupo(e.target.value)}>
                <option value="">Todos los grupos...</option>
                {grupos.map((g: any) => (
                  <option key={g.codGrupo} value={g.desGrupo}>{g.desGrupo}</option>
                ))}
              </select>
            </div>
            <div className="filter-item">
              <label>Búsqueda Activo</label>
              <input 
                type="text" 
                placeholder="Buscar por descripción o código..." 
                value={filterDepBusqueda} 
                onChange={e => setFilterDepBusqueda(e.target.value)} 
              />
            </div>
          </div>
        );

      case 'asignacion':
        return (
          <div className="report-filters-grid">
            <div className="filter-item">
              <label>Oficina / Unidad</label>
              <input
                type="text"
                list="reporte-oficinas-list"
                placeholder="Escribir nombre o código de oficina..."
                value={filterAsigOficina}
                onChange={e => setFilterAsigOficina(e.target.value)}
              />
              <datalist id="reporte-oficinas-list">
                {oficinas.map((o: any) => (
                  <option key={o.codOfic} value={o.desDpto}>{o.codDpto}</option>
                ))}
              </datalist>
            </div>
            <div className="filter-item">
              <label>Responsable</label>
              <input 
                type="text" 
                placeholder="Escribir nombre o ID de responsable..." 
                value={filterAsigResponsable} 
                onChange={e => setFilterAsigResponsable(e.target.value)} 
              />
            </div>
          </div>
        );

      case 'transferencia':
        return (
          <div className="report-filters-grid">
            <div className="filter-item">
              <label>Buscar (Oficina, Responsable o Activo)</label>
              <input
                type="text"
                placeholder="Ej: Sala de Docentes, Víctor, U10105..."
                value={filterTransfBusqueda}
                onChange={e => setFilterTransfBusqueda(e.target.value)}
              />
            </div>
            <div className="filter-item">
              <label>Estado Transferencia</label>
              <select value={filterTransfEstado} onChange={e => setFilterTransfEstado(e.target.value)}>
                <option value="">Todos los estados...</option>
                <option value="P">Pendiente</option>
                <option value="C">Completado</option>
                <option value="R">Rechazado</option>
              </select>
            </div>
            <div className="filter-item">
              <label>Fecha Desde</label>
              <input type="date" value={filterTransfFechaDesde} onChange={e => setFilterTransfFechaDesde(e.target.value)} />
            </div>
            <div className="filter-item">
              <label>Fecha Hasta</label>
              <input type="date" value={filterTransfFechaHasta} onChange={e => setFilterTransfFechaHasta(e.target.value)} />
            </div>
            {(filterTransfBusqueda || filterTransfEstado || filterTransfFechaDesde || filterTransfFechaHasta) && (
              <div className="filter-item" style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilterTransfBusqueda('');
                    setFilterTransfEstado('');
                    setFilterTransfFechaDesde('');
                    setFilterTransfFechaHasta('');
                  }}
                >
                  Limpiar Filtros
                </button>
              </div>
            )}
          </div>
        );

      case 'solicitud':
        return (
          <div className="report-filters-grid">
            <div className="filter-item">
              <label>Gestión Fiscal</label>
              <input 
                type="number" 
                placeholder="Ej. 2026" 
                value={filterSolGestion} 
                onChange={e => setFilterSolGestion(e.target.value)} 
              />
            </div>
            <div className="filter-item">
              <label>Estado de Solicitud</label>
              <select value={filterSolEstado} onChange={e => setFilterSolEstado(e.target.value)}>
                <option value="">Todos los estados...</option>
                <option value="A">Pendiente (A)</option>
                <option value="P">Aprobada (P)</option>
                <option value="R">Rechazada (R)</option>
                <option value="B">Anulada (B)</option>
              </select>
            </div>
          </div>
        );

      case 'bajas':
        return (
          <div className="report-filters-grid">
            <div className="filter-item">
              <label>Buscar (Activo, Informe o Resolución)</label>
              <input
                type="text"
                placeholder="Código, descripción, informe o resolución..."
                value={filterBajaBusqueda}
                onChange={e => setFilterBajaBusqueda(e.target.value)}
              />
            </div>
            <div className="filter-item">
              <label>Causal (D.S. 0181)</label>
              <select value={filterBajaMotivo} onChange={e => setFilterBajaMotivo(e.target.value)}>
                <option value="">Todas las causales...</option>
                {(data?.todosMotivos || []).map((m: any) => (
                  <option key={m.motivo} value={String(m.motivo)}>
                    {m.descripcion}
                  </option>
                ))}
              </select>
            </div>
            <div className="filter-item">
              <label>Estado Trámite</label>
              <select value={filterBajaEstado} onChange={e => setFilterBajaEstado(e.target.value)}>
                <option value="">Todos los estados...</option>
                <option value="P">Pendiente</option>
                <option value="A">Baja Efectiva</option>
                <option value="R">Rechazada</option>
              </select>
            </div>
            <div className="filter-item">
              <label>Fecha Desde</label>
              <input type="date" value={filterBajaFechaDesde} onChange={e => setFilterBajaFechaDesde(e.target.value)} />
            </div>
            <div className="filter-item">
              <label>Fecha Hasta</label>
              <input type="date" value={filterBajaFechaHasta} onChange={e => setFilterBajaFechaHasta(e.target.value)} />
            </div>
            {(filterBajaBusqueda || filterBajaMotivo || filterBajaEstado || filterBajaFechaDesde || filterBajaFechaHasta) && (
              <div className="filter-item" style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFilterBajaBusqueda('');
                    setFilterBajaMotivo('');
                    setFilterBajaEstado('');
                    setFilterBajaFechaDesde('');
                    setFilterBajaFechaHasta('');
                  }}
                >
                  Limpiar Filtros
                </button>
              </div>
            )}
          </div>
        );
      default:
        return null;
    }
  };

  // ==================== RENDERS DE COMPONENTES KPI ====================
  const renderKPIs = () => {
    if (selectedReport === 'inventario') {
      const totalCount = inventarioFiltrado.length;
      const totalAmount = inventarioFiltrado.reduce((acc: number, curr: any) => acc + (parseFloat(curr.monto) || 0), 0);
      const regularOMaloCount = inventarioFiltrado.filter((a: any) =>
        /regular|malo|da[nñ]ad|inserv/i.test(String(a.codEstado?.desEstado || ''))
      ).length;
      return (
        <div className="kpi-grid">
          <div className="kpi-card blue">
            <div className="kpi-label">Total Activos Registrados</div>
            <div className="kpi-value">{totalCount} uds.</div>
          </div>
          <div className="kpi-card green">
            <div className="kpi-label">Valor Total Inventario</div>
            <div className="kpi-value">{formatBs(totalAmount)}</div>
          </div>
          <div className="kpi-card amber">
            <div className="kpi-label">En Estado Regular / Malo</div>
            <div className="kpi-value">{regularOMaloCount} uds.</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'depreciacion') {
      const totalCount = depreciacionFiltrada.length;
      const originalCost = depreciacionFiltrada.reduce((acc: number, curr: any) => acc + (parseFloat(curr.nroActivo?.monto) || 0), 0);
      const accumulatedDep = depreciacionFiltrada.reduce((acc: number, curr: any) => acc + (parseFloat(curr.acumulada) || 0), 0);
      const bookValue = depreciacionFiltrada.reduce((acc: number, curr: any) => acc + (parseFloat(curr.valorActual) || 0), 0);
      return (
        <div className="kpi-grid">
          <div className="kpi-card blue">
            <div className="kpi-label">Activos Depreciados</div>
            <div className="kpi-value">{totalCount} uds.</div>
          </div>
          <div className="kpi-card orange">
            <div className="kpi-label">Costo de Adquisición</div>
            <div className="kpi-value">{formatBs(originalCost)}</div>
          </div>
          <div className="kpi-card red">
            <div className="kpi-label">Depreciación Acumulada</div>
            <div className="kpi-value">{formatBs(accumulatedDep)}</div>
          </div>
          <div className="kpi-card green">
            <div className="kpi-label">Valor Neto Residual (Libros)</div>
            <div className="kpi-value">{formatBs(bookValue)}</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'asignacion') {
      const officesCount = new Set(asignacionFiltrada.map((a: any) => a.codOfic?.codOfic)).size;
      const totalCustodiado = asignacionFiltrada.reduce((acc: number, curr: any) => {
        const sub = curr.inDetAsigSet?.reduce((subAcc: number, c: any) => subAcc + (c.cantidad || 1), 0) || 0;
        return acc + sub;
      }, 0);
      const totalValorCustodiado = asignacionFiltrada.reduce((acc: number, curr: any) => {
        const subVal = curr.inDetAsigSet?.reduce((subAcc: number, c: any) => subAcc + ((parseFloat(c.nroActivo?.monto) || 0) * (c.cantidad || 1)), 0) || 0;
        return acc + subVal;
      }, 0);
      return (
        <div className="kpi-grid">
          <div className="kpi-card blue">
            <div className="kpi-label">Oficinas / Unidades</div>
            <div className="kpi-value">{officesCount} u.</div>
          </div>
          <div className="kpi-card orange">
            <div className="kpi-label">Total Activos Asignados</div>
            <div className="kpi-value">{totalCustodiado} uds.</div>
          </div>
          <div className="kpi-card green">
            <div className="kpi-label">Valor en Custodia Directa</div>
            <div className="kpi-value">{formatBs(totalValorCustodiado)}</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'transferencia') {
      const total = transferenciaFiltrada.length;
      const completed = transferenciaFiltrada.filter((t: any) => t.estado === 'C').length;
      const pending = transferenciaFiltrada.filter((t: any) => t.estado === 'P').length;
      return (
        <div className="kpi-grid">
          <div className="kpi-card blue">
            <div className="kpi-label">Transferencias Totales</div>
            <div className="kpi-value">{total} transacciones</div>
          </div>
          <div className="kpi-card green">
            <div className="kpi-label">Completadas e Integradas</div>
            <div className="kpi-value">{completed} uds.</div>
          </div>
          <div className="kpi-card orange">
            <div className="kpi-label">Pendientes de Firma</div>
            <div className="kpi-value">{pending} uds.</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'solicitud') {
      const total = solicitudFiltrada.length;
      const aprobadas = solicitudFiltrada.filter((s: any) => s.aB === 'P').length;
      const pendientes = solicitudFiltrada.filter((s: any) => s.aB === 'A').length;
      const rechazadaAnulada = solicitudFiltrada.filter((s: any) => s.aB === 'R' || s.aB === 'B').length;
      return (
        <div className="kpi-grid">
          <div className="kpi-card blue">
            <div className="kpi-label">Solicitudes Totales</div>
            <div className="kpi-value">{total} req.</div>
          </div>
          <div className="kpi-card green">
            <div className="kpi-label">Aprobadas / Procesando</div>
            <div className="kpi-value">{aprobadas} req.</div>
          </div>
          <div className="kpi-card orange">
            <div className="kpi-label">Pendientes de Aprobación</div>
            <div className="kpi-value">{pendientes} req.</div>
          </div>
          <div className="kpi-card red">
            <div className="kpi-label">Rechazadas o Anuladas</div>
            <div className="kpi-value">{rechazadaAnulada} req.</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'bajas') {
      const total = bajasFiltradas.length;
      const efectivas = bajasFiltradas.filter((b: any) => (b.estado || 'A') === 'A');
      const pendientes = bajasFiltradas.filter((b: any) => b.estado === 'P').length;
      const totalAmount = efectivas.reduce((acc: number, curr: any) => acc + (parseFloat(curr.valorFinal ?? curr.nroActivo?.monto) || 0), 0);
      return (
        <div className="kpi-grid">
          <div className="kpi-card red">
            <div className="kpi-label">Bajas Efectivas</div>
            <div className="kpi-value">{efectivas.length} uds.</div>
          </div>
          <div className="kpi-card orange">
            <div className="kpi-label">Solicitudes Pendientes</div>
            <div className="kpi-value">{pendientes} uds.</div>
          </div>
          <div className="kpi-card dark-gray">
            <div className="kpi-label">Valor Neto Dado de Baja (Total: {total})</div>
            <div className="kpi-value">{formatBs(totalAmount)}</div>
          </div>
        </div>
      );
    }
  };

  // ==================== RENDERS DE COMPONENTES DE TABLA ====================
  const renderTabla = () => {
    if (selectedReport === 'inventario') {
      return (
        <table>
          <thead>
            <tr>
              <th>Código</th>
              <th>Descripción</th>
              <th>Grupo Contable</th>
              <th>Marca / Modelo</th>
              <th>Nro. Serie</th>
              <th>Estado Físico</th>
              <th>Condición</th>
              <th>Fec. Adq.</th>
              <th style={{ textAlign: 'right' }}>Valor Original</th>
            </tr>
          </thead>
          <tbody>
            {inventarioFiltrado.length === 0 ? (
              <tr><td colSpan={9} className="empty">No se encontraron activos para los filtros seleccionados</td></tr>
            ) : (
              inventarioFiltrado.map((a: any) => (
                <tr key={a.nroActivo}>
                  <td><strong>{a.codActivo || '-'}</strong></td>
                  <td>{a.descripcion || '-'}</td>
                  <td>{a.codGrupo?.desGrupo || '-'}</td>
                  <td>{a.codMarca?.desMarca || '-'} / {a.codModelo?.desModelo || '-'}</td>
                  <td style={{ fontFamily: 'monospace' }}>{a.nroSerie || '-'}</td>
                  <td>
                    <span className="badge badge-info">{a.codEstado?.desEstado || 'Sin estado'}</span>
                  </td>
                  <td>{a.codCond?.desCond || '-'}</td>
                  <td>{a.fecAdqui || '-'}</td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatBs(a.monto || 0)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    if (selectedReport === 'depreciacion') {
      return (
        <table>
          <thead>
            <tr>
              <th>Código</th>
              <th>Descripción</th>
              <th>Grupo Contable</th>
              <th style={{ textAlign: 'right' }}>Costo Original</th>
              <th style={{ textAlign: 'right' }}>Dep. Período</th>
              <th style={{ textAlign: 'right' }}>Dep. Acumulada</th>
              <th style={{ textAlign: 'right' }}>Valor Libros</th>
              <th style={{ width: '120px' }}>% Depreciado</th>
            </tr>
          </thead>
          <tbody>
            {depreciacionFiltrada.length === 0 ? (
              <tr><td colSpan={8} className="empty">No se encontraron registros de depreciación</td></tr>
            ) : (
              depreciacionFiltrada.map((d: any) => {
                const costo = d.nroActivo?.monto || 0;
                const pct = costo > 0 ? Math.min(100, Math.round((d.acumulada / costo) * 100)) : 0;
                return (
                  <tr key={d.nroActivo?.nroActivo}>
                    <td><strong>{d.nroActivo?.codActivo || '-'}</strong></td>
                    <td>{d.nroActivo?.descripcion || '-'}</td>
                    <td>{d.nroActivo?.codGrupo?.desGrupo || '-'}</td>
                    <td style={{ textAlign: 'right' }}>{formatBs(costo)}</td>
                    <td style={{ textAlign: 'right', color: '#dc3545' }}>-{formatBs(d.depresiacion || 0)}</td>
                    <td style={{ textAlign: 'right', color: '#dc3545', fontWeight: 500 }}>-{formatBs(d.acumulada || 0)}</td>
                    <td style={{ textAlign: 'right', color: '#2d6a4f', fontWeight: 600 }}>{formatBs(d.valorActual || 0)}</td>
                    <td>
                      <div className="dep-progress-container" title={`${pct}% depreciado`}>
                        <div className="dep-progress-bar" style={{ width: `${pct}%`, backgroundColor: pct > 80 ? '#dc3545' : pct > 50 ? '#f0a500' : '#2d6a4f' }} />
                        <span className="dep-progress-text">{pct}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      );
    }

    if (selectedReport === 'asignacion') {
      return (
        <div className="accordion-print-container">
          {asignacionFiltrada.length === 0 ? (
            <div className="empty" style={{ padding: '2rem', background: 'white', borderRadius: '10px' }}>
              No se encontraron asignaciones de activos activas
            </div>
          ) : (
            asignacionFiltrada.map((as: any) => {
              const subVal = as.inDetAsigSet?.reduce((acc: number, curr: any) => acc + ((curr.nroActivo?.monto || 0) * (curr.cantidad || 1)), 0) || 0;
              const subQty = as.inDetAsigSet?.reduce((acc: number, curr: any) => acc + (curr.cantidad || 1), 0) || 0;
              const respInfo = getResponsableInfo(as.codResp);
              return (
                <div className="office-card" key={as.codAsig}>
                  <div className="office-card-header">
                    <div>
                      <h3>Oficina: {as.codOfic?.codDpto ? `[${as.codOfic.codDpto}] ` : ''}{as.codOfic?.desDpto || 'Sin Oficina'}</h3>
                      <p>
                        <span>Asignación: <strong>#{as.codAsig}</strong></span>
                        <span style={{ marginLeft: '1.5rem' }}>Responsable: <strong>{respInfo.label}</strong></span>
                        <span style={{ marginLeft: '1.5rem' }}>Fecha: <strong>{as.fechaAsig}</strong></span>
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="office-stats">
                        <span>{subQty} activos custodio</span> | <strong style={{ color: '#2d6a4f' }}>{formatBs(subVal)}</strong>
                      </div>
                    </div>
                  </div>
                  <div className="office-card-body">
                    <table>
                      <thead>
                        <tr>
                          <th>Cod Activo</th>
                          <th>Descripción del Activo</th>
                          <th style={{ textAlign: 'right' }}>Valor Original</th>
                        </tr>
                      </thead>
                      <tbody>
                        {as.inDetAsigSet?.length === 0 ? (
                          <tr><td colSpan={3} className="empty">No hay activos detallados en esta asignación</td></tr>
                        ) : (
                          as.inDetAsigSet.map((det: any) => (
                            <tr key={det.nroActivo?.nroActivo}>
                              <td><strong>{det.nroActivo?.codActivo}</strong></td>
                              <td>{det.nroActivo?.descripcion}</td>
                              <td style={{ textAlign: 'right' }}>{formatBs(det.nroActivo?.monto || 0)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )}
        </div>
      );
    }

    if (selectedReport === 'transferencia') {
      const labels: Record<string, string> = { 'P': 'Pendiente', 'C': 'Completada', 'R': 'Rechazada' };
      const classes: Record<string, string> = { 'P': 'badge-warning', 'C': 'badge-info', 'R': 'badge-danger' };
      return (
        <table>
          <thead>
            <tr>
              <th>Nro.</th>
              <th>Fecha</th>
              <th>Origen / Responsable</th>
              <th>Destino / Receptor</th>
              <th>Activos Transferidos</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {transferenciaFiltrada.length === 0 ? (
              <tr><td colSpan={6} className="empty">No se encontraron transferencias</td></tr>
            ) : (
              transferenciaFiltrada.map((t: any) => {
                const respOr = getResponsablePorAsig(t.codAsigOr);
                const respDe = getResponsablePorAsig(t.codAsigDe);
                const porDesc = new Map<string, { descripcion: string; total: number; codigos: string[] }>();
                (t.inDetTranfSet || []).forEach((det: any) => {
                  const desc = det.nroActivo?.descripcion || '-';
                  const key = desc.trim().toLowerCase();
                  const cod = det.nroActivo?.codActivo || '';
                  const qty = det.cantidad || 1;
                  const existing = porDesc.get(key);
                  if (existing) {
                    existing.total += qty;
                    if (cod) existing.codigos.push(cod);
                  } else {
                    porDesc.set(key, { descripcion: desc, total: qty, codigos: cod ? [cod] : [] });
                  }
                });
                return (
                <tr key={t.codTransf}>
                  <td><strong>#{t.codTransf}</strong></td>
                  <td>{t.fechaTransf || '-'}</td>
                  <td>
                    <div>{t.codOfiRem?.codDpto ? `[${t.codOfiRem.codDpto}] ` : ''}{t.codOfiRem?.desDpto || '-'}</div>
                    {respOr && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>A cargo: {respOr.nombre}</div>}
                  </td>
                  <td>
                    <div>{t.codOfiDest?.codDpto ? `[${t.codOfiDest.codDpto}] ` : ''}{t.codOfiDest?.desDpto || '-'}</div>
                    {respDe && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Receptor: {respDe.nombre}</div>}
                  </td>
                  <td>
                    {porDesc.size > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.8rem' }}>
                        {Array.from(porDesc.entries()).map(([k, item]) => (
                          <div key={k}>
                            <strong>{item.descripcion}</strong>
                            {item.total > 1 && <span style={{ marginLeft: '6px', color: '#0f766e', fontWeight: 700 }}>({item.total} unid.)</span>}
                            <div style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: '#2563eb' }}>
                              {item.codigos.join(', ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : '-'}
                  </td>
                  <td>
                    <span className={`badge ${classes[t.estado] || 'badge-secondary'}`}>
                      {labels[t.estado] || t.estado}
                    </span>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      );
    }

    if (selectedReport === 'solicitud') {
      const labels: Record<string, string> = { 'A': 'Pendiente', 'P': 'Aprobada', 'R': 'Rechazada', 'B': 'Anulada' };
      const classes: Record<string, string> = { 'A': 'badge-warning', 'P': 'badge-success', 'R': 'badge-danger', 'B': 'badge-secondary' };
      return (
        <table>
          <thead>
            <tr>
              <th>Nro.</th>
              <th>Gestión</th>
              <th>Fecha</th>
              <th>Concepto / Glosa</th>
              <th>Empleado Solicitante</th>
              <th>Autorizador Responsable</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {solicitudFiltrada.length === 0 ? (
              <tr><td colSpan={7} className="empty">No se encontraron solicitudes de compra</td></tr>
            ) : (
              solicitudFiltrada.map((s: any) => (
                <tr key={s.nroSol}>
                  <td><strong>#{s.nroSol}</strong></td>
                  <td>{s.gestion}</td>
                  <td>{s.fecha || '-'}</td>
                  <td>{s.glosa || '-'}</td>
                  <td>{s.empSol ? `${s.empSol.codEmp?.nombre || ''} ${s.empSol.codEmp?.apellido || ''}`.trim() : '-'}</td>
                  <td>{s.empResp ? `${s.empResp.codEmp?.nombre || ''} ${s.empResp.codEmp?.apellido || ''}`.trim() : '-'}</td>
                  <td>
                    <span className={`badge ${classes[s.aB] || 'badge-secondary'}`}>
                      {labels[s.aB] || s.aB}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      );
    }

    if (selectedReport === 'bajas') {
      return (
        <table>
          <thead>
            <tr>
              <th>Nro.</th>
              <th>Activo</th>
              <th>Causal (D.S. 0181)</th>
              <th>Dictamen Técnico / Informe</th>
              <th>Resolución / Destino</th>
              <th>Estado</th>
              <th>Fecha Baja</th>
              <th style={{ textAlign: 'right' }}>Valor Final</th>
            </tr>
          </thead>
          <tbody>
            {bajasFiltradas.length === 0 ? (
              <tr><td colSpan={8} className="empty">No se encontraron registros de bajas</td></tr>
            ) : (
              bajasFiltradas.map((b: any) => {
                const estVal = b.estado || 'A';
                const estTexto = estVal === 'P' ? 'Pendiente' : estVal === 'R' ? 'Rechazada' : 'Baja Efectiva';
                const estClass = estVal === 'P' ? 'badge-warning' : estVal === 'R' ? 'badge-danger' : 'badge-success';
                return (
                  <tr key={b.nro}>
                    <td><strong>#{b.nro}</strong></td>
                    <td>
                      <strong style={{ color: '#2563eb' }}>{b.nroActivo?.codActivo || '-'}</strong>
                      <div style={{ fontSize: '0.78rem', color: '#475569' }}>{b.nroActivo?.descripcion || '-'}</div>
                    </td>
                    <td>{getMotivoBajaDesc(b.motivo)}</td>
                    <td>
                      <div><strong>{b.unidadTecnica || '-'}</strong></div>
                      {b.nroInforme && <div style={{ fontSize: '0.75rem', fontFamily: 'monospace', color: '#475569' }}>Inf: {b.nroInforme}</div>}
                    </td>
                    <td>
                      <div>{b.documento || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Sin resolución</span>}</div>
                      {b.destinoFinal && <div style={{ fontSize: '0.74rem', color: '#64748b' }}>Destino: {b.destinoFinal}</div>}
                    </td>
                    <td><span className={`badge ${estClass}`}>{estTexto}</span></td>
                    <td>{b.fechaBajaEf || b.fechaBajaTe || '-'}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600, color: '#dc3545' }}>
                      {formatBs(parseFloat(b.valorFinal ?? b.nroActivo?.monto) || 0)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      );
    }
  };

  const renderGrafico = () => {
    switch (selectedReport) {
      case 'inventario':
        return null;
      case 'depreciacion':
        return depreciacionChartData.length > 0 ? (
          <div className="report-chart-card">
            <div className="report-chart-header">
              <span className="report-chart-title">Costo de Adquisición vs. Depreciación Acumulada</span>
              <button className="chart-btn-maximize no-print" onClick={() => setMaximizedChart('depreciacion')}>
                Maximizar
              </button>
            </div>
            <DepreciacionGrupoChart
              data={depreciacionChartData}
              onBarClick={(label) => {
                const matchedGrp = grupos.find((g: any) => g.desGrupo === label);
                if (matchedGrp) {
                  setFilterDepGrupo(matchedGrp.codGrupo.toString());
                }
              }}
            />
          </div>
        ) : null;
      case 'asignacion':
        return asignacionChartData.length > 0 ? (
          <div className="report-chart-card">
            <div className="report-chart-header">
              <span className="report-chart-title">Top 5 Oficinas con Mayor Custodia (Bs.)</span>
              <button className="chart-btn-maximize no-print" onClick={() => setMaximizedChart('asignacion')}>
                Maximizar
              </button>
            </div>
            <AsignacionOficinaChart
              data={asignacionChartData}
              onBarClick={(label) => {
                const matchedOfi = oficinas.find((o: any) => o.desDpto === label);
                if (matchedOfi) {
                  setFilterAsigOficina(matchedOfi.codOfic.toString());
                }
              }}
            />
          </div>
        ) : null;
      case 'transferencia':
        return transferenciaChartData.length > 0 ? (
          <div className="report-chart-card">
            <div className="report-chart-header">
              <span className="report-chart-title">Transferencias por Estado</span>
              <button className="chart-btn-maximize no-print" onClick={() => setMaximizedChart('transferencia')}>
                Maximizar
              </button>
            </div>
            <EstadoReporteChart
              data={transferenciaChartData}
              onSliceClick={(label) => {
                const map: Record<string, string> = { 'Pendiente': 'P', 'Aprobada': 'A', 'Completada': 'C', 'Rechazada': 'R' };
                if (map[label]) {
                  setFilterTransfEstado(map[label]);
                }
              }}
            />
          </div>
        ) : null;
      case 'solicitud':
        return solicitudChartData.length > 0 ? (
          <div className="report-chart-card">
            <div className="report-chart-header">
              <span className="report-chart-title">Solicitudes por Estado</span>
              <button className="chart-btn-maximize no-print" onClick={() => setMaximizedChart('solicitud')}>
                Maximizar
              </button>
            </div>
            <EstadoReporteChart
              data={solicitudChartData}
              onSliceClick={(label) => {
                const map: Record<string, string> = { 'Pendiente': 'A', 'Aprobada': 'P', 'Rechazada': 'R', 'Anulada': 'B' };
                if (map[label]) {
                  setFilterSolEstado(map[label]);
                }
              }}
            />
          </div>
        ) : null;
      case 'bajas':
        return bajasChartData.length > 0 ? (
          <div className="report-chart-card">
            <div className="report-chart-header">
              <span className="report-chart-title">Costo Retirado por Grupo (Bs.)</span>
              <button className="chart-btn-maximize no-print" onClick={() => setMaximizedChart('bajas')}>
                Maximizar
              </button>
            </div>
            <BajaGrupoChart
              data={bajasChartData}
              onBarClick={(label) => {
                setFilterBajaBusqueda(label);
              }}
            />
          </div>
        ) : null;
      default:
        return null;
    }
  };

  const getReportTitle = () => {
    switch (selectedReport) {
      case 'inventario': return 'Inventario General de Activos';
      case 'depreciacion': return 'Estado de Depreciaciones y Libros';
      case 'asignacion': return 'Asignaciones de Activos por Oficina';
      case 'transferencia': return 'Historial de Transferencias Realizadas';
      case 'solicitud': return 'Control de Solicitudes de Compra';
      case 'bajas': return 'Bajas y Retiros de Activos';
    }
  };

  const getChartTitle = (type: string) => {
    switch (type) {
      case 'inventario': return 'Valoración de Bienes por Grupo Contable (Bs.)';
      case 'depreciacion': return 'Costo de Adquisición vs. Depreciación Acumulada';
      case 'asignacion': return 'Top 5 Oficinas con Mayor Custodia (Bs.)';
      case 'transferencia': return 'Distribución de Transferencias por Estado';
      case 'solicitud': return 'Distribución de Solicitudes por Estado';
      case 'bajas': return 'Costo Retirado por Grupo (Bs.)';
      default: return 'Análisis Visual Especializado';
    }
  };

  const renderMaximizedChart = (type: string) => {
    switch (type) {
      case 'inventario':
        return (
          <InventarioGrupoChart
            data={inventarioChartData}
            onBarClick={(label) => {
              const matchedGrp = grupos.find((g: any) => g.desGrupo === label);
              if (matchedGrp) {
                setFilterInvGrupo(matchedGrp.codGrupo.toString());
                setMaximizedChart(null);
              }
            }}
          />
        );
      case 'depreciacion':
        return (
          <DepreciacionGrupoChart
            data={depreciacionChartData}
            onBarClick={(label) => {
              const matchedGrp = grupos.find((g: any) => g.desGrupo === label);
              if (matchedGrp) {
                setFilterDepGrupo(matchedGrp.codGrupo.toString());
                setMaximizedChart(null);
              }
            }}
          />
        );
      case 'asignacion':
        return (
          <AsignacionOficinaChart
            data={asignacionChartData}
            onBarClick={(label) => {
              const matchedOfi = oficinas.find((o: any) => o.desDpto === label);
              if (matchedOfi) {
                setFilterAsigOficina(matchedOfi.codOfic.toString());
                setMaximizedChart(null);
              }
            }}
          />
        );
      case 'transferencia':
        return (
          <EstadoReporteChart
            data={transferenciaChartData}
            onSliceClick={(label) => {
              const map: Record<string, string> = { 'Pendiente': 'P', 'Aprobada': 'A', 'Completada': 'C', 'Rechazada': 'R' };
              if (map[label]) {
                setFilterTransfEstado(map[label]);
                setMaximizedChart(null);
              }
            }}
          />
        );
      case 'solicitud':
        return (
          <EstadoReporteChart
            data={solicitudChartData}
            onSliceClick={(label) => {
              const map: Record<string, string> = { 'Pendiente': 'A', 'Aprobada': 'P', 'Rechazada': 'R', 'Anulada': 'B' };
              if (map[label]) {
                setFilterSolEstado(map[label]);
                setMaximizedChart(null);
              }
            }}
          />
        );
      case 'bajas':
        return (
          <BajaGrupoChart
            data={bajasChartData}
            onBarClick={(label) => {
              setFilterBajaBusqueda(label);
              setMaximizedChart(null);
            }}
          />
        );
      default:
        return null;
    }
  };

  if (loading) return <div className="loading">Consultando registros y estructurando reportes...</div>;
  if (error) return <div className="error">Error de conexión con el servidor: {error.message}</div>;

  if (!puedeVer) {
    return (
      <div className="error-container" style={{ padding: '2rem', background: 'white', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.06)', textAlign: 'center', margin: '2rem auto', maxWidth: '600px' }}>
        <h2 style={{ color: '#dc3545', marginBottom: '1rem' }}>Acceso Restringido</h2>
        <p style={{ color: '#666' }}>No tiene los permisos necesarios para ver el módulo de Reportes.</p>
      </div>
    );
  }

  return (
    <PageLayout
      title="Reportes y Consultas"
      subtitle="Generación, consulta y exportación de inventarios y reportes oficiales del sistema"
    >
    <div className="reportes-page-wrapper">
      {/* Estilos CSS Inline dinámicos e inyecciones para impresión */}
      <style dangerouslySetInnerHTML={{ __html: `
        .reportes-page-wrapper {
          display: block;
          width: 100%;
        }

        .reportes-main {
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .report-content-card {
          background: transparent;
          border-radius: 0;
          box-shadow: none;
          padding: 0.25rem 0;
        }

        .report-header-panel {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 1rem;
          margin-bottom: 1.25rem;
          padding-bottom: 1rem;
          border-bottom: 1.5px solid #f0f2f5;
        }

        .report-tabs-bar {
          display: flex;
          gap: 6px;
          border-bottom: 2px solid #e2e8f0;
          margin-bottom: 1.25rem;
          overflow-x: auto;
        }

        .report-tab-btn {
          padding: 0.7rem 1.35rem;
          border: none;
          border-bottom: 3px solid transparent;
          border-radius: 8px 8px 0 0;
          background: transparent;
          font-size: 0.93rem;
          font-weight: 600;
          color: #64748b;
          cursor: pointer;
          transition: all 0.15s ease;
          white-space: nowrap;
        }

        .report-tab-btn:hover {
          color: #1a3c6e;
          background: #f8fafc;
        }

        .report-tab-btn.active {
          color: #1a3c6e;
          font-weight: 700;
          background: #eff6ff;
          border-bottom: 3px solid #1a3c6e;
        }

        .report-header-title h1 {
          font-size: 1.5rem;
          color: #1a3c6e;
          font-weight: 700;
          margin: 0;
        }

        .report-header-title p {
          font-size: 0.9rem;
          color: #555;
          margin-top: 0.2rem;
        }

        .reportes-main table {
          table-layout: auto !important;
        }

        .reportes-main table th {
          font-size: 0.84rem !important;
          padding: 0.7rem 0.85rem !important;
          white-space: nowrap !important;
          word-break: normal !important;
          overflow-wrap: normal !important;
        }

        .reportes-main table td {
          font-size: 0.88rem !important;
          padding: 0.65rem 0.85rem !important;
          line-height: 1.4 !important;
        }

        .reportes-main table td:last-child,
        .reportes-main table td:nth-last-child(2) {
          white-space: nowrap !important;
        }

        .report-actions {
          display: flex;
          gap: 0.5rem;
        }

        .report-filters-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
          gap: 1rem;
          background: #f8f9fa;
          padding: 1.25rem;
          border-radius: 8px;
          border: 1px solid #e9ecef;
          margin-bottom: 1.5rem;
        }

        .report-summary-layout {
          display: grid;
          grid-template-columns: 1.2fr 0.8fr;
          gap: 1.5rem;
          margin-bottom: 1.5rem;
          align-items: stretch;
        }

        .report-summary-kpis-container {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .report-summary-chart-container {
          min-width: 0;
        }

        @media (max-width: 1024px) {
          .report-summary-layout {
            grid-template-columns: 1fr;
          }
        }

        .report-chart-card {
          background: #f8f9fa;
          border: 1px solid #e9ecef;
          border-radius: 8px;
          padding: 1.25rem;
          height: 100%;
          display: flex;
          flex-direction: column;
          gap: 1rem;
          box-sizing: border-box;
        }

        .report-chart-title {
          font-size: 0.85rem;
          font-weight: 700;
          color: #1a3c6e;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .report-chart-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid #e9ecef;
          padding-bottom: 0.5rem;
          margin-bottom: 0.5rem;
        }

        .chart-btn-maximize {
          background: white;
          border: 1.5px solid #1a3c6e;
          color: #1a3c6e;
          font-size: 0.72rem;
          font-weight: 600;
          padding: 0.2rem 0.5rem;
          border-radius: 4px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .chart-btn-maximize:hover {
          background: #1a3c6e;
          color: white;
        }

        .chart-modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.65);
          backdrop-filter: blur(4px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1200;
          padding: 1.5rem;
          animation: chartFadeIn 0.2s ease-out;
        }

        .chart-modal-content {
          background: white;
          border-radius: 12px;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
          width: 100%;
          max-width: 800px;
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
          padding: 1.5rem;
          animation: chartSlideUp 0.25s ease-out;
        }

        .chart-modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1.5px solid #f0f2f5;
          padding-bottom: 0.75rem;
        }

        .chart-modal-header h3 {
          margin: 0;
          font-size: 1rem;
          color: #1a3c6e;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .chart-modal-close {
          background: #f1f5f9;
          border: none;
          color: #475569;
          font-size: 0.82rem;
          font-weight: 600;
          padding: 0.35rem 0.7rem;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .chart-modal-close:hover {
          background: #e2e8f0;
          color: #0f172a;
        }

        .chart-modal-body {
          display: flex;
          justify-content: center;
          align-items: center;
          width: 100%;
          padding: 1rem 0;
          background: #f8f9fa;
          border-radius: 8px;
          border: 1px dashed #e2e8f0;
        }

        @keyframes chartFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes chartSlideUp {
          from { transform: translateY(15px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }

        .filter-item {
          display: flex;
          flex-direction: column;
          gap: 0.3rem;
        }

        .filter-item label {
          font-size: 0.86rem;
          font-weight: 600;
          color: #475569;
        }

        .filter-item select, .filter-item input {
          padding: 0.5rem 0.75rem;
          min-height: 38px;
          font-size: 0.92rem;
          border: 1.5px solid #cbd5e1;
          border-radius: 6px;
          background: white;
        }

        .filter-item select:focus, .filter-item input:focus {
          outline: none;
          border-color: #1a3c6e;
        }

        /* KPIs */
        .kpi-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 1rem;
          margin-bottom: 1.5rem;
        }

        .kpi-card {
          padding: 1.25rem;
          border-radius: 10px;
          background: #fff;
          border-left: 5px solid #6c757d;
          box-shadow: 0 2px 8px rgba(0,0,0,0.04);
          display: flex;
          flex-direction: column;
          gap: 0.4rem;
        }

        .kpi-card.blue { border-left-color: #1a3c6e; background: #f0f4f8; }
        .kpi-card.green { border-left-color: #2d6a4f; background: #eef7f2; }
        .kpi-card.purple { border-left-color: #6f42c1; background: #f6f0fa; }
        .kpi-card.orange { border-left-color: #f0a500; background: #fefcf3; }
        .kpi-card.red { border-left-color: #dc3545; background: #fdf5f6; }
        .kpi-card.dark-gray { border-left-color: #343a40; background: #f1f2f4; }

        .kpi-label {
          font-size: 0.85rem;
          font-weight: 700;
          color: #475569;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .kpi-value {
          font-size: 1.55rem;
          font-weight: 700;
          color: #1e293b;
        }

        /* Progress bars contables */
        .dep-progress-container {
          background-color: #e9ecef;
          border-radius: 10px;
          height: 16px;
          position: relative;
          overflow: hidden;
          display: flex;
          align-items: center;
        }

        .dep-progress-bar {
          height: 100%;
          border-radius: 10px;
          transition: width 0.4s ease;
        }

        .dep-progress-text {
          position: absolute;
          width: 100%;
          text-align: center;
          font-size: 0.72rem;
          font-weight: 700;
          color: #333;
        }

        /* Acordeón de Oficinas impreso / listado */
        .accordion-print-container {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .office-card {
          border: 1px solid #e9ecef;
          border-radius: 10px;
          overflow: hidden;
          background: white;
          box-shadow: 0 2px 8px rgba(0,0,0,0.03);
        }

        .office-card-header {
          background: #f8f9fa;
          padding: 1rem 1.25rem;
          border-bottom: 1px solid #e9ecef;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .office-card-header h3 {
          font-size: 1.05rem;
          color: #1a3c6e;
          font-weight: 700;
          margin-bottom: 0.2rem;
        }

        .office-card-header p {
          font-size: 0.85rem;
          color: #555;
          margin: 0;
        }

        .office-stats {
          font-size: 0.9rem;
          color: #444;
        }

        .office-card-body {
          padding: 0.75rem 1rem;
        }

        .office-card-body table {
          box-shadow: none;
          border: none;
        }

        .office-card-body table tr {
          border-bottom: 1px solid #f2f2f2;
        }

        .office-card-body th {
          background: #1a3c6e;
          padding: 0.65rem 0.85rem;
          font-size: 0.84rem;
        }

        .office-card-body td {
          padding: 0.65rem 0.85rem;
          font-size: 0.88rem;
        }

        .mini-assets-list {
          padding-left: 1rem;
          margin: 0;
          font-size: 0.8rem;
          color: #555;
        }

        .mini-assets-list code {
          background: #f1f3f5;
          padding: 2px 4px;
          border-radius: 4px;
          font-weight: 600;
          font-family: monospace;
          color: #dc3545;
        }

        /* Membrete e informes de impresión */
        .print-only {
          display: none;
        }

        @media print {
          /* Reset general */
          body {
            background-color: white !important;
            color: black !important;
            font-size: 10px !important;
          }

          .report-summary-layout {
            display: block !important;
            margin-bottom: 1rem !important;
          }

          .report-summary-kpis-container, .report-summary-chart-container {
            width: 100% !important;
            display: block !important;
          }

          .report-summary-chart-container {
            margin-top: 10px !important;
          }

          .report-chart-card {
            border: 1px solid #ccc !important;
            background: #fff !important;
            padding: 10px !important;
            margin-bottom: 0 !important;
            box-shadow: none !important;
          }

          .navbar, .page-header, .tabs, .reportes-sidebar, .report-filters-grid, .report-actions, .no-print {
            display: none !important;
          }

          .main-content {
            padding: 0 !important;
            margin: 0 !important;
            max-width: 100% !important;
            width: 100% !important;
          }

          .reportes-page-wrapper {
            display: block !important;
            width: 100% !important;
          }

          .report-content-card {
            box-shadow: none !important;
            padding: 0 !important;
            border: none !important;
          }

          /* Mostrar cabecera formal */
          .print-only {
            display: block !important;
          }

          .print-header {
            text-align: center;
            border-bottom: 2px double #000;
            padding-bottom: 0.75rem;
            margin-bottom: 1.5rem;
          }

          .print-header h1 {
            font-size: 1.4rem;
            font-weight: 700;
            margin: 0.5rem 0 0.2rem;
            color: black;
          }

          .print-header h2 {
            font-size: 1.1rem;
            font-weight: 600;
            margin: 0;
            color: black;
          }

          .print-header h3 {
            font-size: 0.9rem;
            font-weight: 500;
            margin: 0;
            color: #444;
          }

          .print-header p {
            font-size: 0.75rem;
            margin: 0.3rem 0 0;
            color: #666;
          }

          /* KPIs en print */
          .kpi-grid {
            grid-template-columns: repeat(4, 1fr) !important;
            gap: 5px !important;
            margin-bottom: 1rem !important;
          }

          .kpi-card {
            border: 1px solid #ccc !important;
            border-left: 4px solid #666 !important;
            padding: 8px !important;
            background: #f9f9f9 !important;
            box-shadow: none !important;
          }

          .kpi-value {
            font-size: 1rem !important;
          }

          /* Tablas */
          table {
            width: 100% !important;
            border-collapse: collapse !important;
          }

          th {
            background: #eee !important;
            color: black !important;
            border: 1px solid #bbb !important;
            font-size: 0.75rem !important;
            padding: 5px !important;
          }

          td {
            border: 1px solid #ddd !important;
            font-size: 0.72rem !important;
            padding: 4px !important;
          }

          tr {
            page-break-inside: avoid !important;
          }

          /* Firmas */
          .print-signatures {
            display: flex !important;
            justify-content: space-around !important;
            margin-top: 3rem !important;
            page-break-inside: avoid !important;
          }

          .signature-box {
            text-align: center !important;
            width: 200px !important;
          }

          .signature-line {
            border-top: 1px solid #000 !important;
            margin-bottom: 0.5rem !important;
            width: 100% !important;
          }

          .signature-box p {
            margin: 0 !important;
            font-size: 0.75rem !important;
          }

          /* Ajuste oficina acordeón para print */
          .office-card {
            border: 1px solid #bbb !important;
            margin-bottom: 1rem !important;
            page-break-inside: avoid !important;
          }

          .office-card-header {
            background: #eee !important;
            border-bottom: 1px solid #bbb !important;
            padding: 6px 10px !important;
          }
        }
      ` }} />

      {/* PESTAÑAS ESTILO OTROS CATÁLOGOS (NO SE IMPRIMEN) */}
      <div className="tabs no-print" style={{ marginBottom: '16px', flexWrap: 'wrap' }}>
        {[
          { id: 'inventario', label: 'Inventario General' },
          { id: 'asignacion', label: 'Asignación por Oficina' },
          { id: 'transferencia', label: 'Historial Transferencias' },
          { id: 'bajas', label: 'Bajas de Activos' },
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            style={{ flex: 1, textAlign: 'center' }}
            onClick={() => setSelectedReport(tab.id as any)}
            className={`tab-btn ${selectedReport === tab.id ? 'active' : ''}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* CONTENIDO PRINCIPAL A PANTALLA COMPLETA */}
      <div className="reportes-main">
        {/* CABECERA FORMAL PARA LA IMPRESIÓN */}
        <div className="print-only">
          <div className="print-header">
            <h2>UNIVERSIDAD AUTÓNOMA GABRIEL RENÉ MORENO</h2>
            <h3>DIRECCIÓN DE ACTIVOS FIJOS Y CONTROL PATRIMONIAL</h3>
            <h1>REPORTE: {getReportTitle().toUpperCase()}</h1>
            <p>
              Generado el: {new Date().toLocaleDateString('es-BO')} a las {new Date().toLocaleTimeString('es-BO')} | Registros Oficiales UAGRM
            </p>
          </div>
        </div>

        <div className="report-content-card">
          {/* PANEL DE TITULO E IMPRESIÓN / EXPORTACIÓN */}
          <div className="report-header-panel">
            <div className="report-header-title">
              <h1>{getReportTitle()}</h1>
              <p className="no-print">Consulte y filtre la información en tiempo real para generar reportes oficiales.</p>
            </div>
            {puedeExportar && (
              <div className="report-actions no-print">
                <button className="btn btn-primary" onClick={handlePrint}>
                  Imprimir Reporte
                </button>
                <button className="btn btn-success" onClick={() => exportarExcel(selectedReport)} disabled={exportandoXlsx}>
                  {exportandoXlsx ? 'Generando Excel...' : 'Exportar Excel (.xlsx)'}
                </button>
              </div>
            )}
          </div>

          {/* FILTROS (NO SE IMPRIMEN) */}
          <div className="no-print">
            {renderFiltros()}
          </div>

          {/* RESUMEN EJECUTIVO (KPIs Y GRÁFICOS JUNTOS) */}
          <div className="report-summary-layout">
            <div className="report-summary-kpis-container">
              {renderKPIs()}
            </div>
            {renderGrafico() && (
              <div className="report-summary-chart-container">
                {renderGrafico()}
              </div>
            )}
          </div>

          {/* TABLA DE CONTENIDO (SE IMPRIME ADAPTADA) */}
          <div className="table-container" style={{ boxShadow: 'none', borderRadius: 0 }}>
            {renderTabla()}
          </div>

          {/* FIRMAS DE RESPONSABILIDAD AL FINAL PARA IMPRESIÓN */}
          <div className="print-only">
            <div className="print-signatures">
              <div className="signature-box">
                <div className="signature-line"></div>
                <p><strong>Elaborado Por:</strong></p>
                <p>Encargado de Inventarios UAGRM</p>
              </div>
              <div className="signature-box">
                <div className="signature-line"></div>
                <p><strong>Autorizado Por:</strong></p>
                <p>Jefe Depto. Activos Fijos UAGRM</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL PARA VER EL GRÁFICO AMPLIADO */}
      {maximizedChart && (
        <div className="chart-modal-overlay">
          <div className="chart-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="chart-modal-header">
              <h3>{getChartTitle(maximizedChart)}</h3>
              <button className="chart-modal-close" onClick={() => setMaximizedChart(null)}>
                Cerrar ×
              </button>
            </div>
            <div className="chart-modal-body">
              {renderMaximizedChart(maximizedChart)}
            </div>
          </div>
        </div>
      )}
    </div>
    </PageLayout>
  );
}

// ==================== COMPONENTES GRÁFICOS ESPECIALIZADOS SVG NATIVOS ====================
function InventarioGrupoChart({ data, onBarClick }: { data: any[]; onBarClick?: (label: string) => void }) {
  const maxVal = Math.max(...data.map(d => d.valor), 100);
  
  const formatBs = (v: number) => {
    return `${v.toLocaleString('es-BO', { maximumFractionDigits: 0 })} Bs.`;
  };

  const svgWidth = 550;
  const rowHeight = 35;
  const svgHeight = data.length * rowHeight + 20;
  const labelWidth = 150;
  const barMaxWidth = 290;
  const valueOffset = 10;

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <style>{`
        .clickable-svg-bar {
          transition: all 0.2s ease-in-out;
        }
        .clickable-svg-bar:hover rect.val-rect {
          fill-opacity: 0.85;
          filter: brightness(1.25);
        }
        .clickable-svg-bar:hover text.lbl-text {
          fill: #000000 !important;
          font-weight: 800 !important;
        }
      `}</style>
      <svg width="100%" height={svgHeight} viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ overflow: 'visible' }}>
        {data.map((d, i) => {
          const barWidth = (d.valor / maxVal) * barMaxWidth;
          const y = i * rowHeight + 10;
          return (
            <g key={i} className="clickable-svg-bar" style={{ cursor: 'pointer' }} onClick={() => onBarClick?.(d.label)}>
              <text
                className="lbl-text"
                x={labelWidth - 10}
                y={y + 14}
                textAnchor="end"
                fontSize="10.5px"
                fontWeight="bold"
                fill="#4a5568"
              >
                {d.label.length > 20 ? `${d.label.slice(0, 18)}...` : d.label}
              </text>
              <rect
                x={labelWidth}
                y={y + 4}
                width={barMaxWidth}
                height={12}
                fill="#e2e8f0"
                rx="2"
              />
              <rect
                className="val-rect"
                x={labelWidth}
                y={y + 4}
                width={Math.max(barWidth, 2)}
                height={12}
                fill="#1a3c6e"
                rx="2"
                style={{ transition: 'width 0.5s ease' }}
              />
              <text
                x={labelWidth + Math.max(barWidth, 2) + valueOffset}
                y={y + 14}
                fontSize="10.5px"
                fontWeight="bold"
                fill="#2d3748"
              >
                {formatBs(d.valor)} ({d.cantidad} ud.)
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DepreciacionGrupoChart({ data, onBarClick }: { data: any[]; onBarClick?: (label: string) => void }) {
  const chartData = data.slice(0, 5); // top 5
  const maxVal = Math.max(...chartData.map(d => Math.max(d.costo, d.depreciacion)), 100);

  const formatBs = (v: number) => {
    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M Bs.`;
    if (v >= 1000) return `${(v / 1000).toFixed(0)}k Bs.`;
    return `${v.toFixed(0)} Bs.`;
  };

  const svgWidth = 500;
  const svgHeight = 160;
  const chartHeight = 110;
  const paddingLeft = 60;
  const paddingRight = 15;
  const paddingTop = 20;
  
  const groupWidth = 65;
  const gap = 18;
  const barWidth = 20;

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <style>{`
        .clickable-svg-bar-dep {
          transition: all 0.2s ease-in-out;
        }
        .clickable-svg-bar-dep:hover rect {
          filter: brightness(1.25);
        }
        .clickable-svg-bar-dep:hover text.lbl-text {
          fill: #000000 !important;
          font-weight: 800 !important;
        }
      `}</style>
      <svg width="100%" height={svgHeight} viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ overflow: 'visible' }}>
        {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
          const y = paddingTop + chartHeight - ratio * chartHeight;
          const labelVal = ratio * maxVal;
          return (
            <g key={index}>
              <line
                x1={paddingLeft}
                y1={y}
                x2={svgWidth - paddingRight}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
                strokeDasharray="3,3"
              />
              <text
                x={paddingLeft - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="9.5px"
                fontWeight="bold"
                fill="#718096"
              >
                {ratio === 0 ? '0' : formatBs(labelVal)}
              </text>
            </g>
          );
        })}

        <g transform={`translate(${svgWidth - 200}, 2)`} fontSize="9.5px" fontWeight="bold">
          <rect width="8" height="8" fill="#1a3c6e" />
          <text x="12" y="7">Costo Adq.</text>
          <rect x="80" width="8" height="8" fill="#ea580c" />
          <text x="92" y="7">Dep. Acum.</text>
        </g>

        {chartData.map((c, i) => {
          const x = paddingLeft + gap + i * (groupWidth + gap);
          const costoHeight = (c.costo / maxVal) * chartHeight;
          const depHeight = (c.depreciacion / maxVal) * chartHeight;
          const costoY = paddingTop + chartHeight - costoHeight;
          const depY = paddingTop + chartHeight - depHeight;

          return (
            <g key={i} className="clickable-svg-bar-dep" style={{ cursor: 'pointer' }} onClick={() => onBarClick?.(c.label)}>
              <rect
                x={x}
                y={costoY}
                width={barWidth}
                height={Math.max(costoHeight, 2)}
                fill="#1a3c6e"
                rx="1"
              />
              <rect
                x={x + barWidth + 2}
                y={depY}
                width={barWidth}
                height={Math.max(depHeight, 2)}
                fill="#ea580c"
                rx="1"
              />
              <text
                className="lbl-text"
                x={x + barWidth}
                y={paddingTop + chartHeight + 12}
                textAnchor="middle"
                fontSize="9.5px"
                fontWeight="bold"
                fill="#4a5568"
              >
                {c.label.length > 12 ? `${c.label.slice(0, 10)}...` : c.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function AsignacionOficinaChart({ data, onBarClick }: { data: any[]; onBarClick?: (label: string) => void }) {
  const maxVal = Math.max(...data.map(d => d.valor), 100);
  
  const formatBs = (v: number) => {
    return `${v.toLocaleString('es-BO', { maximumFractionDigits: 0 })} Bs.`;
  };

  const svgWidth = 550;
  const rowHeight = 35;
  const svgHeight = data.length * rowHeight + 20;
  const labelWidth = 150;
  const barMaxWidth = 290;
  const valueOffset = 10;

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <style>{`
        .clickable-svg-bar-asig {
          transition: all 0.2s ease-in-out;
        }
        .clickable-svg-bar-asig:hover rect.val-rect {
          fill-opacity: 0.85;
          filter: brightness(1.25);
        }
        .clickable-svg-bar-asig:hover text.lbl-text {
          fill: #000000 !important;
          font-weight: 800 !important;
        }
      `}</style>
      <svg width="100%" height={svgHeight} viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ overflow: 'visible' }}>
        {data.map((d, i) => {
          const barWidth = (d.valor / maxVal) * barMaxWidth;
          const y = i * rowHeight + 10;
          return (
            <g key={i} className="clickable-svg-bar-asig" style={{ cursor: 'pointer' }} onClick={() => onBarClick?.(d.label)}>
              <text
                className="lbl-text"
                x={labelWidth - 10}
                y={y + 14}
                textAnchor="end"
                fontSize="10.5px"
                fontWeight="bold"
                fill="#4a5568"
              >
                {d.label.length > 20 ? `${d.label.slice(0, 18)}...` : d.label}
              </text>
              <rect
                x={labelWidth}
                y={y + 4}
                width={barMaxWidth}
                height={12}
                fill="#e2e8f0"
                rx="2"
              />
              <rect
                className="val-rect"
                x={labelWidth}
                y={y + 4}
                width={Math.max(barWidth, 2)}
                height={12}
                fill="#6a1b9a"
                rx="2"
                style={{ transition: 'width 0.5s ease' }}
              />
              <text
                x={labelWidth + Math.max(barWidth, 2) + valueOffset}
                y={y + 14}
                fontSize="10.5px"
                fontWeight="bold"
                fill="#2d3748"
              >
                {formatBs(d.valor)} ({d.cantidad} ud.)
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function EstadoReporteChart({ data, onSliceClick }: { data: any[]; onSliceClick?: (label: string) => void }) {
  const total = data.reduce((acc, curr) => acc + curr.count, 0);
  if (total === 0) return null;

  const radius = 42;
  const strokeWidth = 12;
  const circumference = 2 * Math.PI * radius;
  let accumulatedPercent = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '2rem', justifyContent: 'center', flexWrap: 'wrap', width: '100%' }}>
      <style>{`
        .clickable-svg-slice {
          transition: all 0.25s ease-in-out;
          transform-origin: center;
        }
        .clickable-svg-slice:hover {
          stroke-width: 14.5px;
          filter: brightness(1.2);
        }
        .clickable-legend-row {
          transition: all 0.2s ease;
          padding: 3px 8px;
          border-radius: 4px;
        }
        .clickable-legend-row:hover {
          background-color: #f1f5f9;
        }
      `}</style>
      <div style={{ position: 'relative', width: '130px', height: '130px' }}>
        <svg width="100%" height="100%" viewBox="0 0 100 100" style={{ transform: 'rotate(-90deg)' }}>
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="transparent"
            stroke="#f1f5f9"
            strokeWidth={strokeWidth}
          />
          {data.map((d, i) => {
            const pct = (d.count / total) * 100;
            const length = (pct / 100) * circumference;
            const offset = -accumulatedPercent * circumference;
            accumulatedPercent += pct / 100;
            
            return (
              <circle
                key={i}
                className="clickable-svg-slice"
                cx="50"
                cy="50"
                r={radius}
                fill="transparent"
                stroke={d.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${length} ${circumference}`}
                strokeDashoffset={offset}
                style={{ transition: 'stroke-dasharray 0.5s ease', cursor: 'pointer' }}
                onClick={() => onSliceClick?.(d.label)}
              />
            );
          })}
        </svg>
        <div style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none'
        }}>
          <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#718096', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Total</span>
          <span style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#1a3c6e' }}>{total}</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.85rem', minWidth: '150px' }}>
        {data.map((d, i) => {
          const pct = ((d.count / total) * 100).toFixed(1);
          return (
            <div key={i} className="clickable-legend-row" style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }} onClick={() => onSliceClick?.(d.label)}>
              <div style={{ width: '12px', height: '12px', background: d.color }}></div>
              <span style={{ fontWeight: 'bold', color: '#2d3748' }}>{d.label}:</span>
              <span style={{ marginLeft: 'auto', fontFamily: 'monospace' }}>{d.count} ({pct}%)</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BajaGrupoChart({ data, onBarClick }: { data: any[]; onBarClick?: (label: string) => void }) {
  const chartData = data.slice(0, 5); // top 5
  const maxVal = Math.max(...chartData.map(d => d.valor), 100);

  const formatBs = (v: number) => {
    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M Bs.`;
    if (v >= 1000) return `${(v / 1000).toFixed(0)}k Bs.`;
    return `${v.toFixed(0)} Bs.`;
  };

  const svgWidth = 500;
  const svgHeight = 160;
  const chartHeight = 110;
  const paddingLeft = 60;
  const paddingRight = 15;
  const paddingTop = 20;
  
  const barWidth = 30;
  const gap = 45;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', overflowX: 'auto' }}>
      <style>{`
        .clickable-svg-bar-baja {
          transition: all 0.2s ease-in-out;
        }
        .clickable-svg-bar-baja:hover rect {
          filter: brightness(1.25);
        }
        .clickable-svg-bar-baja:hover text.lbl-text {
          fill: #000000 !important;
          font-weight: 800 !important;
        }
      `}</style>
      <svg width="100%" height={svgHeight} viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ overflow: 'visible' }}>
        {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
          const y = paddingTop + chartHeight - ratio * chartHeight;
          const labelVal = ratio * maxVal;
          return (
            <g key={index}>
              <line
                x1={paddingLeft}
                y1={y}
                x2={svgWidth - paddingRight}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
                strokeDasharray="3,3"
              />
              <text
                x={paddingLeft - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="9.5px"
                fontWeight="bold"
                fill="#718096"
              >
                {ratio === 0 ? '0' : formatBs(labelVal)}
              </text>
            </g>
          );
        })}

        {chartData.map((c, i) => {
          const barHeight = (c.valor / maxVal) * chartHeight;
          const x = paddingLeft + gap + i * (barWidth + gap);
          const y = paddingTop + chartHeight - barHeight;

          return (
            <g key={i} className="clickable-svg-bar-baja" style={{ cursor: 'pointer' }} onClick={() => onBarClick?.(c.label)}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(barHeight, 2)}
                fill="#cc0000"
                rx="1"
              />
              <text
                x={x + barWidth / 2}
                y={y - 4}
                textAnchor="middle"
                fontSize="9px"
                fontWeight="bold"
                fill="#2d3748"
              >
                {c.valor >= 1000 ? `${(c.valor / 1000).toFixed(0)}k` : c.valor.toFixed(0)}
              </text>
              <text
                className="lbl-text"
                x={x + barWidth / 2}
                y={paddingTop + chartHeight + 12}
                textAnchor="middle"
                fontSize="9.5px"
                fontWeight="bold"
                fill="#4a5568"
              >
                {c.label.length > 12 ? `${c.label.slice(0, 10)}...` : c.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
