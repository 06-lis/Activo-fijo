import PageLayout from '../components/ui/PageLayout';
import React, { useMemo, useState } from 'react';
import { useQuery, gql } from '@apollo/client';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import DashboardEjecutivo, { BarraPestanas } from '../components/DashboardEjecutivo';

type PeriodoFiltro = 'mes' | 'sem1' | 'sem2' | 'anio' | 'todo' | 'custom';

const PERIODO_LABELS: Record<PeriodoFiltro, string> = {
  mes: 'Este Mes',
  sem1: '1er Semestre',
  sem2: '2do Semestre',
  anio: 'Año Actual',
  todo: 'Histórico Total',
  custom: 'Personalizado',
};

function formatIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getRangoPeriodo(p: PeriodoFiltro): { desde: string; hasta: string } {
  const hoy = new Date();
  const y = hoy.getFullYear();
  if (p === 'mes') {
    const ini = new Date(y, hoy.getMonth(), 1);
    const fin = new Date(y, hoy.getMonth() + 1, 0);
    return { desde: formatIso(ini), hasta: formatIso(fin) };
  }
  if (p === 'sem1') return { desde: `${y}-01-01`, hasta: `${y}-06-30` };
  if (p === 'sem2') return { desde: `${y}-07-01`, hasta: `${y}-12-31` };
  if (p === 'anio') return { desde: `${y}-01-01`, hasta: `${y}-12-31` };
  return { desde: '', hasta: '' };
}

function estaEnRango(fechaStr: string | null | undefined, desde: string, hasta: string): boolean {
  if (!desde && !hasta) return true;
  if (!fechaStr) return false;
  const f = fechaStr.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  if (desde && f < desde) return false;
  if (hasta && f > hasta) return false;
  return true;
}

type ExcelValue = string | number | null | undefined;

const escapeXml = (value: string) => value
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

const crc32 = (bytes: Uint8Array) => {
  let crc = 0xffffffff;
  bytes.forEach(byte => {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  });
  return (crc ^ 0xffffffff) >>> 0;
};

const zipStore = (files: { name: string; content: string }[]) => {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;
  let centralSize = 0;

  files.forEach(file => {
    const name = encoder.encode(file.name);
    const content = encoder.encode(file.content);
    const checksum = crc32(content);

    const localHeader = new Uint8Array(30 + name.length);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, content.length, true);
    localView.setUint32(22, content.length, true);
    localView.setUint16(26, name.length, true);
    localHeader.set(name, 30);
    const localFile = new Uint8Array(localHeader.length + content.length);
    localFile.set(localHeader);
    localFile.set(content, localHeader.length);
    localParts.push(localFile);

    const centralHeader = new Uint8Array(46 + name.length);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, content.length, true);
    centralView.setUint32(24, content.length, true);
    centralView.setUint16(28, name.length, true);
    centralView.setUint32(42, localOffset, true);
    centralHeader.set(name, 46);
    centralParts.push(centralHeader);

    localOffset += localFile.length;
    centralSize += centralHeader.length;
  });

  const centralOffset = localOffset;
  const endRecord = new Uint8Array(22);
  const endView = new DataView(endRecord.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, centralOffset, true);

  const archive = new Uint8Array(localOffset + centralSize + endRecord.length);
  let offset = 0;
  [...localParts, ...centralParts, endRecord].forEach(part => {
    archive.set(part, offset);
    offset += part.length;
  });
  return archive;
};

const excelColumn = (zeroBasedIndex: number) => {
  let index = zeroBasedIndex + 1;
  let column = '';
  while (index > 0) {
    const remainder = (index - 1) % 26;
    column = String.fromCharCode(65 + remainder) + column;
    index = Math.floor((index - 1) / 26);
  }
  return column;
};

const createXlsx = (sheets: { name: string; rows: ExcelValue[][] }[]) => {
  const sheetFiles = sheets.map((sheet, sheetIndex) => {
    const rows = sheet.rows.map((row, rowIndex) => {
      const cells = row.map((value, columnIndex) => {
        const reference = `${excelColumn(columnIndex)}${rowIndex + 1}`;
        if (typeof value === 'number' && Number.isFinite(value)) {
          return `<c r="${reference}"><v>${value}</v></c>`;
        }
        return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(value ?? ''))}</t></is></c>`;
      }).join('');
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    }).join('');
    return {
      name: `xl/worksheets/sheet${sheetIndex + 1}.xml`,
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`,
    };
  });
  const worksheetOverrides = sheets.map((_, index) =>
    `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('');
  const relationships = sheets.map((_, index) =>
    `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
  ).join('');
  const workbookSheets = sheets.map((sheet, index) =>
    `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
  ).join('');
  const files = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${worksheetOverrides}</Types>`,
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${workbookSheets}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships}</Relationships>`,
    },
    ...sheetFiles,
  ];
  return zipStore(files);
};

const downloadExcelWorkbook = (sheets: { name: string; rows: ExcelValue[][] }[], filename: string) => {
  const blob = new Blob([createXlsx(sheets)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

const GET_DASHBOARD_DATA = gql`
  query GetDashboardData {
    todosActivos(soloActivos: false) {
      nroActivo
      codActivo
      descripcion
      monto
      fecAdqui
      aB
      estadoRegistro
    }
    todasAsignaciones {
      codAsig
      estado
      fechaAsig
    }
    todosIngresos {
      nroIngreso
      glosa
      estado
      fechaRecep
      gestion
    }
    todasTransferencias {
      codTransf
      estado
      fechaTransf
    }
    todasBajasDetalladas {
      nro
      valorFinal
      estado
      fechaBajaTe
      fechaBajaEf
    }
    todasIncidencias {
      nroIncidencia
      estado
      fechaReporte
    }
  }
`;

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('resumen');
  const [periodo, setPeriodo] = useState<PeriodoFiltro>('anio');
  const [fechaDesde, setFechaDesde] = useState<string>(() => getRangoPeriodo('anio').desde);
  const [fechaHasta, setFechaHasta] = useState<string>(() => getRangoPeriodo('anio').hasta);

  const seleccionarPeriodoRapido = (p: PeriodoFiltro) => {
    setPeriodo(p);
    const { desde, hasta } = getRangoPeriodo(p);
    setFechaDesde(desde);
    setFechaHasta(hasta);
  };

  const periodoLabel = useMemo(() => {
    if (periodo === 'todo' && !fechaDesde && !fechaHasta) return 'Histórico Total';
    if (periodo === 'custom') {
      if (fechaDesde && fechaHasta) return `${fechaDesde} al ${fechaHasta}`;
      if (fechaDesde) return `Desde ${fechaDesde}`;
      if (fechaHasta) return `Hasta ${fechaHasta}`;
      return 'Histórico Total';
    }
    return `${PERIODO_LABELS[periodo]} (${fechaDesde} al ${fechaHasta})`;
  }, [periodo, fechaDesde, fechaHasta]);

  const { data, loading, error } = useQuery(GET_DASHBOARD_DATA, {
    fetchPolicy: 'cache-and-network'
  });

  // Permissions check
  const puedeVerActivos = !!(user?.esAdmin || user?.permisos?.includes('ver_activos'));
  const puedeVerIngresos = !!(user?.esAdmin || user?.permisos?.includes('ver_ingresos'));
  const puedeVerAsignaciones = !!(user?.esAdmin || user?.permisos?.includes('ver_asignaciones'));
  const puedeVerBajas = !!(user?.esAdmin || user?.permisos?.includes('ver_bajas'));

  // Calculations (filtered by fechaDesde / fechaHasta)
  const statsActivos = useMemo(() => {
    if (!data?.todosActivos) return null;
    const list = data.todosActivos;
    const activos = list.filter((a: any) => a.aB !== 'B');
    const bajas = list.filter((a: any) => a.aB === 'B');
    const enPeriodo = activos.filter((a: any) => estaEnRango(a.fecAdqui, fechaDesde, fechaHasta));
    const totalValoration = activos.reduce((acc: number, curr: any) => acc + (parseFloat(curr.monto) || 0), 0);
    const valPeriodo = enPeriodo.reduce((acc: number, curr: any) => acc + (parseFloat(curr.monto) || 0), 0);
    return {
      total: list.length,
      activosCount: activos.length,
      bajasCount: bajas.length,
      valoracion: totalValoration,
      promedio: activos.length ? totalValoration / activos.length : 0,
      enPeriodoCount: enPeriodo.length,
      enPeriodoVal: valPeriodo,
    };
  }, [data, fechaDesde, fechaHasta]);

  const statsIngresos = useMemo(() => {
    if (!data?.todosIngresos) return null;
    const list = data.todosIngresos;
    const filtrados = list.filter((i: any) =>
      !fechaDesde && !fechaHasta
        ? true
        : i.fechaRecep
        ? estaEnRango(i.fechaRecep, fechaDesde, fechaHasta)
        : periodo === 'anio' && Number(i.gestion) === new Date().getFullYear()
    );
    const activos = filtrados.filter((i: any) => i.estado === 'A' || i.estado === '1');
    return {
      total: filtrados.length,
      totalHistorico: list.length,
      activosCount: activos.length,
      recientes: filtrados.slice(-4).reverse()
    };
  }, [data, fechaDesde, fechaHasta, periodo]);

  const statsAsignaciones = useMemo(() => {
    if (!data?.todasAsignaciones) return null;
    const list = data.todasAsignaciones;
    const activas = list.filter((a: any) => a.estado === 'A');
    const enPeriodo = list.filter((a: any) => estaEnRango(a.fechaAsig, fechaDesde, fechaHasta));
    return {
      total: list.length,
      activasCount: activas.length,
      enPeriodoCount: enPeriodo.length,
    };
  }, [data, fechaDesde, fechaHasta]);

  const statsTransferencias = useMemo(() => {
    const list = data?.todasTransferencias || [];
    const filtradas = list.filter((t: any) => estaEnRango(t.fechaTransf, fechaDesde, fechaHasta));
    const pendientes = list.filter((t: any) => t.estado === 'P').length;
    const completadas = filtradas.filter((t: any) => t.estado === 'C').length;
    return {
      totalPeriodo: filtradas.length,
      completadasPeriodo: completadas,
      pendientesTotal: pendientes,
    };
  }, [data, fechaDesde, fechaHasta]);

  const statsBajas = useMemo(() => {
    if (!data?.todasBajasDetalladas) return null;
    const list = data.todasBajasDetalladas;
    const filtradas = list.filter((b: any) => estaEnRango(b.fechaBajaEf || b.fechaBajaTe, fechaDesde, fechaHasta));
    const efectivas = filtradas.filter((b: any) => (b.estado || 'A') === 'A');
    const pendientesTotal = list.filter((b: any) => b.estado === 'P').length;
    const totalImpacto = efectivas.reduce((acc: number, curr: any) => acc + (parseFloat(curr.valorFinal) || 0), 0);
    return {
      total: efectivas.length,
      pendientesTotal,
      impacto: totalImpacto
    };
  }, [data, fechaDesde, fechaHasta]);

  const incidenciasPendientes = useMemo(() => {
    return (data?.todasIncidencias || []).filter((inc: any) => inc.estado === 'P').length;
  }, [data]);

  if (loading) return <div className="loading">Cargando panel de control...</div>;
  if (error) return <div className="error">Error: {error.message}</div>;

  const hasAnyReport = puedeVerActivos || puedeVerIngresos || puedeVerAsignaciones || puedeVerBajas;

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      {/* CSS overrides for print layout */}
      <style>{`
        @media print {
          body {
            background: white !important;
            color: black !important;
          }
          .page-card, .sidebar, .topbar, .no-print {
            display: none !important;
          }
          .print-container {
            display: block !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            background: white !important;
          }
        }
        .print-container {
          display: none;
        }
      `}</style>
      <PageLayout
        title="Panel de Control (Dashboard)"
        subtitle="Resumen ejecutivo y estadísticas clave del sistema"
        actions={[
          { label: 'Imprimir (PDF)', icon: '↓', variant: 'primary', onClick: handlePrint, show: hasAnyReport && tab === 'reportes' },
        ]}
      >
        {!hasAnyReport ? (
          <div className="dash-no-report">
            Bienvenido al sistema. Su usuario no posee permisos para visualizar reportes en el panel de control.
          </div>
        ) : (
          <div className="dashboard-grid">
            {/* HU-LEG-NEW-02: Dashboard Ejecutivo de Métricas Patrimoniales */}
            <BarraPestanas tab={tab} setTab={setTab} />
            {puedeVerActivos && tab !== 'reportes' && <DashboardEjecutivo vista={tab} />}

            {tab === 'reportes' && (<>
            {/* Selector Rápido de Período + Fechas Editables */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px 14px', marginBottom: '12px' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1a3c6e' }}>
                Corte de Gestión: <span style={{ color: '#0f766e' }}>{periodoLabel}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {(['mes', 'sem1', 'sem2', 'anio', 'todo'] as PeriodoFiltro[]).map(p => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => seleccionarPeriodoRapido(p)}
                    style={{
                      padding: '6px 11px',
                      borderRadius: '6px',
                      border: periodo === p ? '1px solid #1a3c6e' : '1px solid #cbd5e1',
                      background: periodo === p ? '#1a3c6e' : '#f8fafc',
                      color: periodo === p ? '#ffffff' : '#334155',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {PERIODO_LABELS[p]}
                  </button>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginLeft: '6px', fontSize: '0.76rem', color: '#475569' }}>
                  <span style={{ fontWeight: 700 }}>Desde:</span>
                  <input
                    type="date"
                    value={fechaDesde}
                    onChange={e => { setFechaDesde(e.target.value); setPeriodo('custom'); }}
                    style={{ padding: '4px 6px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.76rem' }}
                  />
                  <span style={{ fontWeight: 700 }}>Hasta:</span>
                  <input
                    type="date"
                    value={fechaHasta}
                    onChange={e => { setFechaHasta(e.target.value); setPeriodo('custom'); }}
                    style={{ padding: '4px 6px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.76rem' }}
                  />
                </div>
              </div>
            </div>

            {/* Semáforo de Pendientes / Alertas Operativas */}
            {(statsTransferencias.pendientesTotal > 0 || (statsBajas?.pendientesTotal || 0) > 0 || incidenciasPendientes > 0) && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', marginBottom: '12px' }}>
                <div
                  onClick={() => navigate('/transferencias')}
                  style={{ cursor: 'pointer', background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '8px', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#92400e', textTransform: 'uppercase' }}>Transferencias Pendientes</div>
                    <div style={{ fontSize: '0.75rem', color: '#b45309' }}>Clic para revisar y aprobar</div>
                  </div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#b45309' }}>{statsTransferencias.pendientesTotal}</div>
                </div>
                <div
                  onClick={() => navigate('/bajas')}
                  style={{ cursor: 'pointer', background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '8px', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#991b1b', textTransform: 'uppercase' }}>Bajas Pendientes</div>
                    <div style={{ fontSize: '0.75rem', color: '#b91c1c' }}>Esperando resolución</div>
                  </div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#b91c1c' }}>{statsBajas?.pendientesTotal || 0}</div>
                </div>
                <div
                  onClick={() => navigate('/gestionar-incidencias')}
                  style={{ cursor: 'pointer', background: '#eff6ff', border: '1px solid #93c5fd', borderRadius: '8px', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#1e40af', textTransform: 'uppercase' }}>Incidencias Pendientes</div>
                    <div style={{ fontSize: '0.75rem', color: '#1d4ed8' }}>Reportes sin atender</div>
                  </div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#1d4ed8' }}>{incidenciasPendientes}</div>
                </div>
              </div>
            )}

            {/* Fila de Tarjetas Resumen Principales */}
            <div className="dashboard-grid-4">
              {puedeVerActivos && statsActivos && (
                <div className="dash-stat-card activos">
                  <span className="dash-stat-card-title">
                    Activos Fijos Vigentes
                  </span>
                  <span className="dash-stat-card-value">
                    {statsActivos.activosCount}
                  </span>
                  <Link to="/activos" className="dash-stat-card-link">
                    Ver inventario →
                  </Link>
                </div>
              )}

              {puedeVerIngresos && statsIngresos && (
                <div className="dash-stat-card ingresos">
                  <span className="dash-stat-card-title">
                    Ingresos de Bienes
                  </span>
                  <span className="dash-stat-card-value">
                    {statsIngresos.total}
                  </span>
                  <Link to="/ingresos" className="dash-stat-card-link" style={{ color: '#006600' }}>
                    Ver ingresos →
                  </Link>
                </div>
              )}

              {puedeVerAsignaciones && statsAsignaciones && (
                <div className="dash-stat-card asignaciones">
                  <span className="dash-stat-card-title">
                    Asignaciones Activas
                  </span>
                  <span className="dash-stat-card-value">
                    {statsAsignaciones.activasCount}
                  </span>
                  <Link to="/asignaciones" className="dash-stat-card-link" style={{ color: '#6a1b9a' }}>
                    Ver asignaciones →
                  </Link>
                </div>
              )}

              {puedeVerBajas && statsBajas && (
                <div className="dash-stat-card bajas">
                  <span className="dash-stat-card-title">
                    Bajas de Activos
                  </span>
                  <span className="dash-stat-card-value">
                    {statsBajas.total}
                  </span>
                  <Link to="/bajas" className="dash-stat-card-link" style={{ color: '#cc0000' }}>
                    Ver bajas →
                  </Link>
                </div>
              )}
            </div>

            {/* Gráficos Estadísticos */}
            {puedeVerActivos && (
              <div className="dashboard-grid-2" style={{ marginTop: '12px' }}>
                {statsActivos && (
                  <div className="panel">
                    <div className="panel-header">Composición Física de Activos</div>
                    <div className="panel-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '180px', background: 'var(--bg-white)' }}>
                      <DonutChart
                        vigentes={statsActivos.activosCount}
                        bajas={statsActivos.bajasCount}
                        onSliceClick={(label) => {
                          if (label === 'Vigentes') navigate('/activos');
                          if (label === 'Bajas') navigate('/bajas');
                        }}
                      />
                    </div>
                  </div>
                )}
                {statsActivos && (
                  <div className="panel">
                    <div className="panel-header">Distribución Monetaria (Vigentes vs. Bajas)</div>
                    <div className="panel-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '180px', background: 'var(--bg-white)' }}>
                      <BarChart
                        valoracion={statsActivos.valoracion}
                        bajas={statsBajas?.impacto || 0}
                        onBarClick={(label) => {
                          if (label === 'Val. Vigente') navigate('/activos');
                          if (label === 'Imp. Bajas') navigate('/bajas');
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Reportes Detallados Agrupados */}
            <div className="dash-panel-group">

              {/* Resumen de Ingresos Recientes */}
              {puedeVerIngresos && statsIngresos && (
                <div className="panel">
                  <div className="panel-header">
                    <span>Resumen de Ingresos ({PERIODO_LABELS[periodo]})</span>
                  </div>
                  <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div className="dash-row-details">
                      <span>Ingresos registrados en el período:</span>
                      <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{statsIngresos.total}</span>
                    </div>
                    {statsActivos && (
                      <div className="dash-row-details">
                        <span>Activos incorporados en el período:</span>
                        <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{statsActivos.enPeriodoCount} uds.</span>
                      </div>
                    )}
                    <div>
                      <span className="dash-sub-panel-title" style={{ display: 'block', fontSize: '0.62rem', marginBottom: '6px' }}>Últimas Actas / Glosas de Ingreso</span>
                      <div className="dash-list-items">
                        {statsIngresos.recientes.length === 0 ? (
                          <div style={{ fontSize: '0.7rem', color: '#7a96b8', fontStyle: 'italic' }}>No hay ingresos en este período.</div>
                        ) : (
                          statsIngresos.recientes.map((i: any, idx: number) => (
                            <div key={`${i.nroIngreso}-${idx}`} className="dash-list-item">
                              <div style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', maxWidth: '75%' }}>
                                <strong style={{ fontFamily: 'monospace' }}>#{i.nroIngreso}</strong>
                                <span style={{ color: '#4a6490', marginLeft: '6px', fontStyle: 'italic' }}>{i.glosa || 'Sin glosa'}</span>
                              </div>
                              <span className="dash-badge-status" style={{
                                color: i.estado === 'A' || i.estado === '1' ? '#006600' : '#5a5a5a',
                                background: i.estado === 'A' || i.estado === '1' ? '#dcfce7' : '#f1f5f9',
                                border: i.estado === 'A' || i.estado === '1' ? '1px solid #bbf7d0' : '1px solid #e2e8f0',
                                padding: '1px 4px'
                              }}>
                                {i.estado === 'A' || i.estado === '1' ? 'Activo' : 'Cerrado'}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Resumen de Transferencias del Período */}
              <div className="panel">
                <div className="panel-header">Transferencias ({PERIODO_LABELS[periodo]})</div>
                <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div className="dash-stat-inner-grid">
                    <div className="dash-stat-inner-box">
                      <span className="dash-stat-inner-label">COMPLETADAS EN PERÍODO</span>
                      <span className="dash-stat-inner-val" style={{ color: '#15803d' }}>
                        {statsTransferencias.completadasPeriodo}
                      </span>
                    </div>
                    <div className="dash-stat-inner-box">
                      <span className="dash-stat-inner-label">PENDIENTES ACTUALES</span>
                      <span className="dash-stat-inner-val" style={{ color: '#b45309' }}>
                        {statsTransferencias.pendientesTotal}
                      </span>
                    </div>
                  </div>
                  <div className="dash-row-details">
                    <span>Total de transferencias registradas en el período:</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{statsTransferencias.totalPeriodo}</span>
                  </div>
                </div>
              </div>

              {/* Reporte de Bajas e Impacto Financiero */}
              {puedeVerBajas && statsBajas && (
                <div className="panel">
                  <div className="panel-header">Bajas de Activos Consolidadas ({PERIODO_LABELS[periodo]})</div>
                  <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div className="dash-stat-full-box">
                      <span className="dash-stat-inner-label">IMPACTO FINANCIERO DEL PERÍODO</span>
                      <span className="dash-stat-inner-val bajas" style={{ fontSize: '1.5rem' }}>
                        -{statsBajas.impacto.toFixed(2)} Bs.
                      </span>
                      <p style={{ color: '#4a6490', fontSize: '0.65rem', marginTop: '6px', lineHeight: '1.3' }}>
                        Valor de activos retirados por baja efectiva (D.S. 0181) en el período seleccionado.
                      </p>
                    </div>
                    <div className="dash-row-details">
                      <span>Bajas efectivas en el período:</span>
                      <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{statsBajas.total}</span>
                    </div>
                  </div>
                </div>
              )}

            </div>
            </>)}
          </div>
        )}
      </PageLayout>

      {/* HIDDEN PRINT COMPONENT */}
      <div className="print-container">
        <PrintableDashboard
          periodoLabel={periodoLabel}
          statsActivos={statsActivos}
          statsIngresos={statsIngresos}
          statsAsignaciones={statsAsignaciones}
          statsTransferencias={statsTransferencias}
          statsBajas={statsBajas}
          incidenciasPendientes={incidenciasPendientes}
          puedeVerActivos={puedeVerActivos}
          puedeVerIngresos={puedeVerIngresos}
          puedeVerAsignaciones={puedeVerAsignaciones}
          puedeVerBajas={puedeVerBajas}
        />
      </div>
    </>
  );
}

// ==================== VISUAL CHART COMPONENTS (SVG NATIVE) ====================
function DonutChart({ vigentes, bajas, onSliceClick }: { vigentes: number, bajas: number, onSliceClick?: (label: string) => void }) {
  const total = vigentes + bajas;
  if (total === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
        No hay datos suficientes para graficar.
      </div>
    );
  }

  const pctVigentes = (vigentes / total) * 100;
  const pctBajas = (bajas / total) * 100;

  const radius = 35;
  const strokeWidth = 12;
  const circumference = 2 * Math.PI * radius; // ~219.9
  
  const vigentesLength = (pctVigentes / 100) * circumference;
  const bajasLength = (pctBajas / 100) * circumference;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', justifyContent: 'center', flexWrap: 'wrap', width: '100%' }}>
      <style>{`
        .clickable-slice {
          transition: all 0.25s ease-in-out;
          transform-origin: center;
        }
        .clickable-slice:hover {
          stroke-width: 14.5px;
          filter: brightness(1.2);
        }
        .clickable-legend {
          transition: all 0.2s ease;
          padding: 3px 6px;
          border-radius: 4px;
        }
        .clickable-legend:hover {
          background-color: #f1f5f9;
        }
      `}</style>
      <div style={{ position: 'relative', width: '100px', height: '100px' }}>
        <svg width="100%" height="100%" viewBox="0 0 100 100" style={{ transform: 'rotate(-90deg)' }}>
          {/* Background circle */}
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="transparent"
            stroke="#f1f5f9"
            strokeWidth={strokeWidth}
          />
          {/* Vigentes slice (Blue) */}
          {vigentes > 0 && (
            <circle
              className="clickable-slice"
              cx="50"
              cy="50"
              r={radius}
              fill="transparent"
              stroke="var(--blue)"
              strokeWidth={strokeWidth}
              strokeDasharray={`${vigentesLength} ${circumference}`}
              strokeDashoffset="0"
              style={{ transition: 'stroke-dasharray 0.5s ease', cursor: 'pointer' }}
              onClick={() => onSliceClick?.('Vigentes')}
            />
          )}
          {/* Bajas slice (Red) */}
          {bajas > 0 && (
            <circle
              className="clickable-slice"
              cx="50"
              cy="50"
              r={radius}
              fill="transparent"
              stroke="#cc0000"
              strokeWidth={strokeWidth}
              strokeDasharray={`${bajasLength} ${circumference}`}
              strokeDashoffset={`-${vigentesLength}`}
              style={{ transition: 'stroke-dasharray 0.5s ease', cursor: 'pointer' }}
              onClick={() => onSliceClick?.('Bajas')}
            />
          )}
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
          <span style={{ fontSize: '0.55rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Total</span>
          <span style={{ fontSize: '1rem', fontWeight: 'bold', color: 'var(--navy)' }}>{total}</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.75rem', minWidth: '120px' }}>
        <div className="clickable-legend" style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }} onClick={() => onSliceClick?.('Vigentes')}>
          <div style={{ width: '10px', height: '10px', background: 'var(--blue)' }}></div>
          <span style={{ fontWeight: 'bold', color: 'var(--text-primary)' }}>Vigentes:</span>
          <span style={{ marginLeft: 'auto', fontFamily: 'monospace' }}>{vigentes} ({pctVigentes.toFixed(1)}%)</span>
        </div>
        <div className="clickable-legend" style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }} onClick={() => onSliceClick?.('Bajas')}>
          <div style={{ width: '10px', height: '10px', background: '#cc0000' }}></div>
          <span style={{ fontWeight: 'bold', color: 'var(--text-primary)' }}>Bajas:</span>
          <span style={{ marginLeft: 'auto', fontFamily: 'monospace' }}>{bajas} ({pctBajas.toFixed(1)}%)</span>
        </div>
      </div>
    </div>
  );
}

function BarChart({ valoracion, bajas, onBarClick }: { valoracion: number, bajas: number, onBarClick?: (label: string) => void }) {
  const values = [valoracion, bajas];
  const maxVal = Math.max(...values, 100);
  
  const formatBs = (v: number) => {
    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M Bs.`;
    if (v >= 1000) return `${(v / 1000).toFixed(0)}k Bs.`;
    return `${v.toFixed(0)} Bs.`;
  };

  const categories = [
    { label: 'Val. Vigente', val: valoracion, color: 'var(--blue)' },
    { label: 'Imp. Bajas', val: bajas, color: '#cc0000' }
  ];

  const svgWidth = 350;
  const svgHeight = 150;
  const chartHeight = 110; // Altura para las barras
  const paddingLeft = 55;
  const paddingRight = 10;
  const paddingTop = 15;

  const barWidth = 30;
  const gap = 30;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <style>{`
        .clickable-bar-group {
          transition: all 0.2s ease-in-out;
        }
        .clickable-bar-group:hover rect.val-rect {
          filter: brightness(1.25);
        }
        .clickable-bar-group:hover text {
          fill: #000000 !important;
          font-weight: 800 !important;
        }
      `}</style>
      <svg width="100%" height={svgHeight} viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ overflow: 'visible' }}>
        {/* Líneas de cuadrícula e indicador de eje Y */}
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
                fontSize="8px"
                fontWeight="bold"
                fill="var(--text-muted)"
              >
                {ratio === 0 ? '0' : formatBs(labelVal)}
              </text>
            </g>
          );
        })}

        {/* Barras verticales */}
        {categories.map((c, i) => {
          const barHeight = (c.val / maxVal) * chartHeight;
          const x = paddingLeft + gap + i * (barWidth + gap);
          const y = paddingTop + chartHeight - barHeight;

          return (
            <g key={i} className="clickable-bar-group" style={{ cursor: 'pointer' }} onClick={() => onBarClick?.(c.label)}>
              <rect
                className="val-rect"
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(barHeight, 2)} // Altura mínima de 2px para que se note
                fill={c.color}
                style={{ transition: 'all 0.5s ease' }}
              />
              {c.val > 0 && (
                <text
                  x={x + barWidth / 2}
                  y={y - 4}
                  textAnchor="middle"
                  fontSize="7.5px"
                  fontWeight="bold"
                  fill="var(--text-primary)"
                >
                  {c.val >= 1000000 ? `${(c.val / 1000000).toFixed(1)}M` : c.val >= 1000 ? `${(c.val / 1000).toFixed(0)}k` : c.val.toFixed(0)}
                </text>
              )}
              <text
                x={x + barWidth / 2}
                y={paddingTop + chartHeight + 12}
                textAnchor="middle"
                fontSize="8px"
                fontWeight="bold"
                fill="var(--text-label)"
              >
                {c.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ==================== PRINTABLE DASHBOARD SHEET ====================
function PrintableDashboard({
  periodoLabel,
  statsActivos,
  statsIngresos,
  statsAsignaciones,
  statsTransferencias,
  statsBajas,
  incidenciasPendientes,
  puedeVerActivos,
  puedeVerIngresos,
  puedeVerAsignaciones,
  puedeVerBajas
}: {
  periodoLabel: string;
  statsActivos: any;
  statsIngresos: any;
  statsAsignaciones: any;
  statsTransferencias: any;
  statsBajas: any;
  incidenciasPendientes: number;
  puedeVerActivos: boolean;
  puedeVerIngresos: boolean;
  puedeVerAsignaciones: boolean;
  puedeVerBajas: boolean;
}) {
  const formatBs = (v: number) => {
    return `Bs. ${v.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div style={{ background: 'white', padding: '30px', color: 'black', fontFamily: '"Arial", sans-serif', maxWidth: '800px', margin: '0 auto', fontSize: '11px', lineHeight: '1.4' }}>
      {/* Membrete e Institución */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2.5px solid #0f172a', paddingBottom: '10px', marginBottom: '20px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '13px', fontWeight: 'bold', letterSpacing: '0.5px' }}>UNIVERSIDAD AUTÓNOMA GABRIEL RENÉ MORENO</h1>
          <p style={{ margin: '3px 0 0 0', fontSize: '11px', color: '#475569' }}>Dirección Universitaria de Activos Fijos</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span style={{ display: 'inline-block', border: '2px solid #0f6fc5', padding: '4px 10px', fontSize: '11px', fontWeight: 'bold', color: '#0f6fc5' }}>
            CORTE EJECUTIVO DE GESTIÓN
          </span>
        </div>
      </div>

      <div style={{ marginBottom: '15px', fontSize: '10px', color: '#64748b' }}>
        <span><strong>Fecha de Emisión:</strong> {new Date().toLocaleString('es-BO')}</span>
        <span style={{ marginLeft: '20px' }}><strong>Período Evaluado:</strong> {periodoLabel}</span>
      </div>

      {/* 1. RESUMEN FÍSICO Y OPERATIVO */}
      <h2 style={{ background: '#f1f5f9', padding: '4px 8px', fontSize: '10.5px', fontWeight: 'bold', margin: '0 0 10px 0', textTransform: 'uppercase', borderLeft: '4px solid #0f6fc5' }}>
        1. Resumen Físico y Movimientos ({periodoLabel})
      </h2>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '25px', fontSize: '10px' }}>
        <thead>
          <tr style={{ borderBottom: '1.5px solid #0f172a', background: '#f8fafc' }}>
            <th style={{ padding: '6px', textAlign: 'left' }}>Módulo</th>
            <th style={{ padding: '6px', textAlign: 'left' }}>Métrica de Control</th>
            <th style={{ padding: '6px', textAlign: 'right' }}>Total</th>
            <th style={{ padding: '6px', textAlign: 'left' }}>Detalle/Estado</th>
          </tr>
        </thead>
        <tbody>
          {puedeVerActivos && statsActivos && (
            <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
              <td style={{ padding: '6px', fontWeight: 'bold' }}>Activos Fijos</td>
              <td style={{ padding: '6px' }}>Bienes de Uso Vigentes</td>
              <td style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{statsActivos.activosCount}</td>
              <td style={{ padding: '6px', color: '#475569' }}>{statsActivos.enPeriodoCount} incorporados en {periodoLabel.toLowerCase()}</td>
            </tr>
          )}
          {puedeVerIngresos && statsIngresos && (
            <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
              <td style={{ padding: '6px', fontWeight: 'bold' }}>Ingresos</td>
              <td style={{ padding: '6px' }}>Actas de Ingreso ({periodoLabel})</td>
              <td style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{statsIngresos.total}</td>
              <td style={{ padding: '6px', color: '#475569' }}>{statsIngresos.activosCount} en estado activo (Histórico: {statsIngresos.totalHistorico})</td>
            </tr>
          )}
          {puedeVerAsignaciones && statsAsignaciones && (
            <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
              <td style={{ padding: '6px', fontWeight: 'bold' }}>Asignaciones</td>
              <td style={{ padding: '6px' }}>Actas de Custodia Vigentes</td>
              <td style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{statsAsignaciones.activasCount}</td>
              <td style={{ padding: '6px', color: '#475569' }}>{statsAsignaciones.enPeriodoCount} emitidas en {periodoLabel.toLowerCase()}</td>
            </tr>
          )}
          <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
            <td style={{ padding: '6px', fontWeight: 'bold' }}>Transferencias</td>
            <td style={{ padding: '6px' }}>Movimientos entre Oficinas</td>
            <td style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{statsTransferencias.totalPeriodo}</td>
            <td style={{ padding: '6px', color: '#475569' }}>{statsTransferencias.completadasPeriodo} completadas · {statsTransferencias.pendientesTotal} pendientes actuales</td>
          </tr>
          {puedeVerBajas && statsBajas && (
            <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
              <td style={{ padding: '6px', fontWeight: 'bold' }}>Bajas</td>
              <td style={{ padding: '6px' }}>Bajas Efectivas ({periodoLabel})</td>
              <td style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{statsBajas.total}</td>
              <td style={{ padding: '6px', color: '#475569' }}>{statsBajas.pendientesTotal} solicitudes pendientes de resolución</td>
            </tr>
          )}
        </tbody>
      </table>

      {/* 2. VALORACIÓN Y PENDIENTES */}
      <h2 style={{ background: '#f1f5f9', padding: '4px 8px', fontSize: '10.5px', fontWeight: 'bold', margin: '20px 0 10px 0', textTransform: 'uppercase', borderLeft: '4px solid #0f6fc5' }}>
        2. Valoración Patrimonial y Control de Pendientes
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '25px', marginBottom: '25px' }}>
        <div>
          <h3 style={{ fontSize: '9.5px', fontWeight: 'bold', margin: '0 0 6px 0', color: '#475569' }}>Valoración de Activos</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
            <tbody>
              {puedeVerActivos && statsActivos && (
                <>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '5px 0', fontWeight: 'bold' }}>Valoración Total Vigente:</td>
                    <td style={{ padding: '5px 0', textAlign: 'right', fontWeight: 'bold' }}>{formatBs(statsActivos.valoracion)}</td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '5px 0', fontWeight: 'bold' }}>Valor Promedio por Bien:</td>
                    <td style={{ padding: '5px 0', textAlign: 'right' }}>{formatBs(statsActivos.promedio)}</td>
                  </tr>
                </>
              )}
              {puedeVerBajas && statsBajas && (
                <tr>
                  <td style={{ padding: '5px 0', fontWeight: 'bold', color: '#cc0000' }}>Impacto de Bajas ({periodoLabel}):</td>
                  <td style={{ padding: '5px 0', textAlign: 'right', fontWeight: 'bold', color: '#cc0000' }}>-{formatBs(statsBajas.impacto)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div>
          <h3 style={{ fontSize: '9.5px', fontWeight: 'bold', margin: '0 0 6px 0', color: '#475569' }}>Pendientes de Atención</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
            <tbody>
              <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                <td style={{ padding: '5px 0', fontWeight: 'bold' }}>Transferencias Pendientes:</td>
                <td style={{ padding: '5px 0', textAlign: 'right', fontWeight: 'bold' }}>{statsTransferencias.pendientesTotal}</td>
              </tr>
              <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                <td style={{ padding: '5px 0', fontWeight: 'bold' }}>Solicitudes de Baja Pendientes:</td>
                <td style={{ padding: '5px 0', textAlign: 'right', fontWeight: 'bold' }}>{statsBajas?.pendientesTotal || 0}</td>
              </tr>
              <tr>
                <td style={{ padding: '5px 0', fontWeight: 'bold' }}>Incidencias por Atender:</td>
                <td style={{ padding: '5px 0', textAlign: 'right', fontWeight: 'bold' }}>{incidenciasPendientes}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. GRÁFICOS IMPRESOS */}
      <h2 style={{ background: '#f1f5f9', padding: '4px 8px', fontSize: '10.5px', fontWeight: 'bold', margin: '20px 0 10px 0', textTransform: 'uppercase', borderLeft: '4px solid #0f6fc5' }}>
        3. Representación Gráfica del Inventario
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '20px', marginBottom: '40px', alignItems: 'center', justifyItems: 'center' }}>
        {puedeVerActivos && statsActivos && (
          <div style={{ width: '100%', textAlign: 'center', border: '1px solid #e2e8f0', padding: '15px', background: '#f8fafc' }}>
            <span style={{ fontSize: '8px', fontWeight: 'bold', display: 'block', marginBottom: '8px', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Composición Física de Activos</span>
            <DonutChart vigentes={statsActivos.activosCount} bajas={statsActivos.bajasCount} />
          </div>
        )}
        {puedeVerActivos && statsActivos && (
          <div style={{ width: '100%', textAlign: 'center', border: '1px solid #e2e8f0', padding: '15px', background: '#f8fafc' }}>
            <span style={{ fontSize: '8px', fontWeight: 'bold', display: 'block', marginBottom: '8px', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Distribución Monetaria (Bs.)</span>
            <BarChart
              valoracion={statsActivos.valoracion}
              bajas={statsBajas?.impacto || 0}
            />
          </div>
        )}
      </div>

      {/* Firmas Autorizadas */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '80px', marginTop: '70px', textAlign: 'center' }}>
        <div>
          <div style={{ borderTop: '1px solid #475569', width: '220px', margin: '0 auto 5px auto' }}></div>
          <p style={{ margin: 0, fontWeight: 'bold', fontSize: '9px' }}>JEFE DE CONTROL DE BIENES</p>
          <p style={{ margin: '2px 0 0 0', fontSize: '8px', color: '#64748b' }}>Dirección de Activos Fijos — UAGRM</p>
        </div>
        <div>
          <div style={{ borderTop: '1px solid #475569', width: '220px', margin: '0 auto 5px auto' }}></div>
          <p style={{ margin: 0, fontWeight: 'bold', fontSize: '9px' }}>DIRECTOR ADM. FINANCIERO</p>
          <p style={{ margin: '2px 0 0 0', fontSize: '8px', color: '#64748b' }}>Autoridad Universitaria — UAGRM</p>
        </div>
      </div>

      {/* Pie de Página */}
      <div style={{ borderTop: '1px solid #cbd5e1', marginTop: '50px', paddingTop: '5px', display: 'flex', justifyContent: 'space-between', fontSize: '8px', color: '#64748b' }}>
        <span>Sistema de Gestión de Activos Fijos UAGRM v2.0</span>
        <span>Fecha de Impresión: {new Date().toLocaleString('es-BO')}</span>
      </div>
    </div>
  );
}
