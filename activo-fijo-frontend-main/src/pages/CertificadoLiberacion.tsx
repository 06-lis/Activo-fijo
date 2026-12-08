import BuscadorInteligente, { coincideBusqueda } from '../components/ui/BuscadorInteligente';
import PageLayout from '../components/ui/PageLayout';
import PaginationBar from '../components/ui/PaginationBar';
import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useMutation, gql } from '@apollo/client';
import { VALIDAR_SOLVENCIA, TODOS_CERTIFICADOS, CERTIFICADO_POR_ID, GET_ASIGNACIONES_PAGINADAS } from '../graphql/queries';
import { GENERAR_CERTIFICADO_LIBERACION } from '../graphql/mutations';
import { showToast } from '../utils/toast';
import { UagrmCrest } from '../components/activos/FichaTecnicaModal';

const GET_DATOS_CERTIFICADO = gql`
  query GetDatosCertificado {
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

export default function CertificadoLiberacion() {
  const [searchTerm, setSearchTerm] = useState('');
  const [campoEmpleado, setCampoEmpleado] = useState('todos');
  const [empleadoSel, setEmpleadoSel] = useState<Empleado | null>(null);
  const [certificado, setCertificado] = useState<any>(null);
  const [certificadoSeleccionado, setCertificadoSeleccionado] = useState<any>(null);
  const [nroDevolucion, setNroDevolucion] = useState('');
  const [paginaCertificados, setPaginaCertificados] = useState(1);
  const ITEMS_CERTIFICADOS = 8;

  const { data: baseData, loading: loadingBase, refetch: refetchBase } = useQuery(GET_DATOS_CERTIFICADO, {
    fetchPolicy: 'cache-and-network',
  });

  const { data: asigData, loading: loadingAsig, refetch: refetchAsig } = useQuery(GET_ASIGNACIONES_PAGINADAS, {
    variables: { limit: 1000, offset: 0, estado: 'A' },
    fetchPolicy: 'network-only',
  });

  const { data: solvenciaData, refetch: refetchSolvencia } = useQuery(VALIDAR_SOLVENCIA, {
    variables: { idEmpleado: empleadoSel ? Number(empleadoSel.idEmpleado) : 0 },
    skip: !empleadoSel,
    fetchPolicy: 'network-only',
  });

  const { data: certsData, refetch: refetchCerts } = useQuery(TODOS_CERTIFICADOS, {
    fetchPolicy: 'cache-and-network',
  });

  const [generarCertificado, { loading: generandoCertificado }] = useMutation(GENERAR_CERTIFICADO_LIBERACION);

  const { data: certPorIdData } = useQuery(CERTIFICADO_POR_ID, {
    variables: { nroCertificado: certificadoSeleccionado ? certificadoSeleccionado.nroCertificado : 0 },
    skip: !certificadoSeleccionado,
    fetchPolicy: 'network-only',
  });

  const empleados: Empleado[] = baseData?.todosEmpleados || [];
  const responsables = baseData?.todosResponsables || [];
  const asignacionesActivas = asigData?.todasAsignacionesPaginadas?.results || [];
  const devoluciones = baseData?.todasDevoluciones || [];
  const certificados = certsData?.todasCertificados || [];
  const totalPaginasCerts = Math.max(1, Math.ceil(certificados.length / ITEMS_CERTIFICADOS));
  const paginaCertsSegura = Math.min(paginaCertificados, totalPaginasCerts);
  const certificadosPaginados = certificados.slice(
    (paginaCertsSegura - 1) * ITEMS_CERTIFICADOS,
    paginaCertsSegura * ITEMS_CERTIFICADOS
  );

  // Búsqueda predictiva de empleados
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

  // Activos asignados actualmente al empleado
  const activosDelEmpleado = useMemo(() => {
    if (!empleadoSel) return [];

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

  const solvencia = solvenciaData?.validarSolvencia || '';
  const tieneActivosPendientes = activosDelEmpleado.length > 0;
  const esSolvente = !tieneActivosPendientes && (solvencia === 'OK' || !solvencia.startsWith('PENDIENTE:'));

  const handleSelectEmpleado = (emp: Empleado) => {
    setEmpleadoSel(emp);
    setSearchTerm(`${emp.nombre} ${emp.apellido}`);
    setCertificado(null);
    setCertificadoSeleccionado(null);

    // Si ya existe un certificado emitido para este empleado en la lista de certificados, seleccionarlo opcionalmente
    const yaEmitido = certificados.find((c: any) => c.idEmpleado?.idEmpleado === emp.idEmpleado);
    if (yaEmitido) {
      setCertificadoSeleccionado(yaEmitido);
    }
  };

  const handleLimpiarEmpleado = () => {
    setEmpleadoSel(null);
    setSearchTerm('');
    setCertificado(null);
    setCertificadoSeleccionado(null);
  };

  const dateFmt = (v?: string | null) => {
    if (!v) return '-';
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v);
  };

  const dateInWords = (v?: string | null) => {
    const m = v && String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return 'la fecha de emisión registrada';
    const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    const month = new Intl.DateTimeFormat('es-BO', { month: 'long', timeZone: 'UTC' }).format(date);
    return `los ${Number(m[3])} días del mes de ${month} del año ${m[1]}`;
  };

  const handleGenerar = async () => {
    if (!empleadoSel) {
      alert('Seleccione un funcionario.');
      return;
    }
    if (!esSolvente) {
      alert(
        `No se puede emitir el Certificado de Liberación porque el funcionario aún tiene ${activosDelEmpleado.length} activo(s) asignado(s) bajo su custodia. Debe registrar la devolución de los bienes primero.`
      );
      return;
    }

    try {
      const res = await generarCertificado({
        variables: {
          idEmpleado: Number(empleadoSel.idEmpleado),
          nroDevolucion: nroDevolucion ? parseInt(nroDevolucion, 10) : null,
        },
      });
      const nuevo = res.data?.generarCertificadoLiberacion?.certificado;
      if (nuevo) {
        setCertificado(nuevo);
        setCertificadoSeleccionado(nuevo);
        showToast('Certificado de Liberación emitido correctamente.');
        await Promise.all([refetchCerts(), refetchSolvencia()]);
      }
    } catch (err: any) {
      alert('Error al generar el certificado: ' + err.message);
    }
  };

  const handleImprimir = () => {
    window.print();
  };

  const certActual = certPorIdData?.certificado || certificado || certificadoSeleccionado;

  return (
    <PageLayout
      title="Certificado de Liberación de Responsabilidad"
      subtitle="Solvencia patrimonial y liberación de custodia — UAGRM"
      actions={[
        {
          label: 'Imprimir Certificado',
          icon: '🖨',
          variant: 'primary',
          onClick: handleImprimir,
          show: !!certActual,
        },
      ]}
    >
      {/* Paso 1: Búsqueda de Funcionario */}
      <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1.25rem', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <h3 style={{ fontSize: '0.85rem', color: '#1a3c6e', textTransform: 'uppercase', letterSpacing: '.4px', margin: '0 0 0.75rem 0', fontWeight: 700 }}>
          1. Buscar Funcionario
        </h3>
        <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 10px 0' }}>
          Busque por nombre, apellido o carnet de identidad (C.I.) para verificar sus activos y solvencia.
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

          {/* Menú flotante de resultados */}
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

        {/* Tarjeta de estado de solvencia del funcionario */}
        {empleadoSel && (
          <div
            style={{
              marginTop: '1rem',
              padding: '1rem',
              background: esSolvente ? '#f0fdf4' : '#fffbeb',
              border: `1px solid ${esSolvente ? '#bbf7d0' : '#fef08a'}`,
              borderRadius: '6px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a' }}>
                {empleadoSel.nombre} {empleadoSel.apellido}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '3px' }}>
                C.I.: <strong>{empleadoSel.numeroDocumento || 'No registrado'}</strong> | Cargo:{' '}
                <strong>{empleadoSel.cargo || 'Funcionario'}</strong>
              </div>
            </div>
            <div>
              <span
                style={{
                  display: 'inline-block',
                  padding: '5px 14px',
                  borderRadius: '20px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  background: esSolvente ? '#dcfce7' : '#fee2e2',
                  color: esSolvente ? '#15803d' : '#b91c1c',
                  border: `1px solid ${esSolvente ? '#86efac' : '#fca5a5'}`,
                }}
              >
                {esSolvente ? 'Solvente (Habilitado para Certificado)' : `No Solvente (${activosDelEmpleado.length} activo/s pendiente/s)`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Paso 2: Listado de Activos del Funcionario */}
      {empleadoSel && (
        <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1.25rem', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <h3 style={{ fontSize: '0.85rem', color: '#1a3c6e', textTransform: 'uppercase', letterSpacing: '.4px', margin: '0 0 0.75rem 0', fontWeight: 700 }}>
            2. Activos Registrados Bajo Custodia
          </h3>

          {loadingAsig ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>Cargando inventario del funcionario...</div>
          ) : activosDelEmpleado.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', background: '#f0fdf4', borderRadius: '6px', border: '1px solid #bbf7d0', color: '#166534', fontSize: '0.85rem' }}>
              <strong>El funcionario no registra activos pendientes bajo su responsabilidad (0 ítems).</strong>
              <div style={{ marginTop: '4px', fontSize: '0.8rem', color: '#15803d' }}>
                Cumple a cabalidad las normas patrimoniales y está formalmente habilitado para la emisión de su Certificado de Liberación de Responsabilidad.
              </div>
            </div>
          ) : (
            <>
              <div style={{ marginBottom: '10px', padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#991b1b', fontSize: '0.82rem' }}>
                <strong>Atención:</strong> El funcionario mantiene actualmente en su custodia los siguientes <strong>{activosDelEmpleado.length}</strong> activo(s).
                Para emitir el certificado de solvencia debe acudir al módulo de <strong>Devoluciones</strong> y registrar la entrega formal de cada bien.
              </div>

              <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #cbd5e1', textAlign: 'left', color: '#475569' }}>
                      <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Código Activo</th>
                      <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Descripción</th>
                      <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>N° Asignación</th>
                      <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Fecha Asig.</th>
                      <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', textAlign: 'right' }}>Valor (Bs.)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activosDelEmpleado.map(item => (
                      <tr key={item.nroActivo} style={{ borderBottom: '1px solid #e2e8f0' }}>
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
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Paso 3: Emisión de Certificado (si es solvente) */}
      {empleadoSel && esSolvente && (
        <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1.25rem', marginBottom: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <h3 style={{ fontSize: '0.85rem', color: '#1a3c6e', textTransform: 'uppercase', letterSpacing: '.4px', margin: '0 0 1rem 0', fontWeight: 700 }}>
            3. Emisión de Certificado de Liberación
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '4px', textTransform: 'uppercase' }}>
                Nro. Devolución de Respaldo (opcional)
              </label>
              <select
                value={nroDevolucion}
                onChange={e => setNroDevolucion(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.85rem', background: '#f8fafc' }}
              >
                <option value="">-- Sin asignación directa de devolución --</option>
                {devoluciones.map((dev: any) => (
                  <option key={dev.nroDevolucion} value={dev.nroDevolucion}>
                    DEV-{dev.nroDevolucion} — {dev.nroActivo?.codActivo} ({dev.fechaDevolucion})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <button
                onClick={handleGenerar}
                disabled={generandoCertificado}
                style={{
                  padding: '10px 24px',
                  border: 'none',
                  borderRadius: '6px',
                  background: '#1a3c6e',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: generandoCertificado ? 'wait' : 'pointer',
                }}
              >
                {generandoCertificado ? 'Generando certificado...' : 'Generar Certificado Oficial'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Paso 4: Vista previa en pantalla del Certificado Generado */}
      {certActual && (
        <div style={{ background: 'var(--bg-white)', border: '2px solid #1a3c6e', borderRadius: '8px', padding: '1.5rem', marginBottom: '1.5rem', boxShadow: '0 4px 12px rgba(13,35,71,0.08)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #0d2347', paddingBottom: '10px', marginBottom: '1rem', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0d2347' }}>
                CERTIFICADO DE LIBERACIÓN DE RESPONSABILIDAD N° {certActual.nroCertificado}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Universidad Autónoma Gabriel René Moreno · Dirección Administrativa Financiera
              </div>
            </div>
            <button
              onClick={handleImprimir}
              style={{
                padding: '8px 16px',
                background: '#1a3c6e',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              Imprimir Certificado (PDF)
            </button>
          </div>

          <div style={{ fontSize: '0.88rem', lineHeight: '1.6', color: '#1e293b' }}>
            <p style={{ margin: '0 0 10px 0' }}>
              Por la presente se certifica que el servidor público universitario:
            </p>
            <div style={{ background: '#f8fafc', padding: '12px 16px', borderRadius: '6px', borderLeft: '4px solid #1a3c6e', marginBottom: '14px' }}>
              <div><strong>Nombre:</strong> {certActual.idEmpleado?.nombre} {certActual.idEmpleado?.apellido}</div>
              <div><strong>Cédula de Identidad:</strong> {certActual.idEmpleado?.numeroDocumento || 'No registrada'}</div>
              <div><strong>Cargo / Función:</strong> {certActual.idEmpleado?.cargo || 'Funcionario'}</div>
              <div><strong>Fecha de Emisión:</strong> {dateFmt(certActual.fechaEmision)}</div>
            </div>
            <p style={{ margin: '0 0 10px 0' }}>
              <strong>No registra bienes muebles ni activos fijos pendientes bajo su custodia o responsabilidad</strong> a la fecha de emisión del presente documento, habiéndose verificado el registro patrimonial en el sistema institucional.
            </p>
            <p style={{ margin: '0', color: '#64748b', fontSize: '0.8rem' }}>
              El presente documento se expide a solicitud de la parte interesada para los fines administrativos y legales que correspondan.
            </p>
          </div>
        </div>
      )}

      {/* Certificado para Impresión HTML formal (renderizado en document.body vía Portal para window.print) */}
      {certActual && typeof document !== 'undefined' && createPortal(
        <div className="cert-print-root">
          <div className="cert-sheet">
            <header className="cert-header">
              <div className="cert-head-left">
                <UagrmCrest />
                <div>
                  <div className="cert-uni">UNIVERSIDAD AUTÓNOMA GABRIEL RENÉ MORENO</div>
                  <div className="cert-dir">Dirección Administrativa Financiera (DAF)</div>
                  <div className="cert-depto">Departamento de Activo Fijo y Control Patrimonial</div>
                </div>
              </div>
              <div className="cert-head-right">
                <div className="cert-nro">CERTIFICADO N° {String(certActual.nroCertificado).padStart(4, '0')}</div>
                <div className="cert-fecha-head">Fecha de emisión: {dateFmt(certActual.fechaEmision)}</div>
              </div>
            </header>

            <div className="cert-title-box">
              <div className="cert-title-main">CERTIFICADO DE LIBERACIÓN DE RESPONSABILIDAD</div>
              <div className="cert-title-sub">CONSTANCIA DE SOLVENCIA PATRIMONIAL — ACTIVOS FIJOS</div>
            </div>

            <div className="cert-body">
              <p className="cert-par">
                La Jefatura del Departamento de Activo Fijo dependiente de la Dirección Administrativa Financiera de la <strong>Universidad Autónoma Gabriel René Moreno (U.A.G.R.M.)</strong>, en uso de sus atribuciones y previa revisión de los registros del Sistema de Control de Activos Fijos,
              </p>

              <div className="cert-certifica-word">CERTIFICA:</div>

              <p className="cert-par">
                Que el(la) servidor(a) público(a) universitario(a) cuyos datos se detallan a continuación:
              </p>

              <table className="cert-data-table">
                <tbody>
                  <tr>
                    <td className="cert-td-label">NOMBRE Y APELLIDOS:</td>
                    <td className="cert-td-val">{certActual.idEmpleado?.nombre} {certActual.idEmpleado?.apellido}</td>
                  </tr>
                  <tr>
                    <td className="cert-td-label">CÉDULA DE IDENTIDAD:</td>
                    <td className="cert-td-val">{certActual.idEmpleado?.numeroDocumento || 'No registrado'}</td>
                  </tr>
                  <tr>
                    <td className="cert-td-label">CARGO / FUNCIÓN:</td>
                    <td className="cert-td-val">{certActual.idEmpleado?.cargo || 'Funcionario Universitario'}</td>
                  </tr>
                  <tr>
                    <td className="cert-td-label">ESTADO PATRIMONIAL:</td>
                    <td className="cert-td-val cert-td-ok">SOLVENTE — SIN ACTIVOS FIJOS PENDIENTES A SU CARGO (0 ÍTEMS)</td>
                  </tr>
                </tbody>
              </table>

              <p className="cert-par">
                <strong>NO REGISTRA BIENES MUEBLES, EQUIPOS NI ACTIVOS FIJOS PENDIENTES DE DEVOLUCIÓN BAJO SU CUSTODIA O RESPONSABILIDAD</strong> a la fecha de emisión del presente certificado, habiendo cumplido satisfactoriamente con la entrega y verificación física de los bienes que le fueron asignados para el desempeño de sus funciones{certActual.nroDevolucion?.nroDevolucion ? ` (Acta de Devolución N° DEV-${certActual.nroDevolucion.nroDevolucion})` : ''}.
              </p>

              <p className="cert-par">
                En consecuencia, queda formalmente liberado(a) de cargos patrimoniales ante esta unidad administrativa. Es cuanto se certifica en honor a la verdad, para fines de trámites administrativos, desvinculación, conclusión de funciones o gestiones ante la Dirección de Recursos Humanos y la Dirección Administrativa Financiera.
              </p>

              <p className="cert-place-date">
                Santa Cruz de la Sierra, {dateInWords(certActual.fechaEmision)}.
              </p>
            </div>

            <div className="cert-firmas">
              <div className="cert-firma">
                <div className="cert-line" />
                <div className="cert-nombre">Jefe del Departamento de Activo Fijo</div>
                <div className="cert-cargo">Dirección Administrativa Financiera — U.A.G.R.M.</div>
                <div className="cert-sello-hint">(Firma y Sello)</div>
              </div>
              <div className="cert-firma">
                <div className="cert-line" />
                <div className="cert-nombre">Encargado de Control Patrimonial / Almacén</div>
                <div className="cert-cargo">Verificación y Recepción de Bienes — U.A.G.R.M.</div>
                <div className="cert-sello-hint">(Firma y Sello)</div>
              </div>
              <div className="cert-firma">
                <div className="cert-line" />
                <div className="cert-nombre">{certActual.idEmpleado?.nombre} {certActual.idEmpleado?.apellido}</div>
                <div className="cert-cargo">C.I. {certActual.idEmpleado?.numeroDocumento || '—'} · Interesado(a)</div>
                <div className="cert-sello-hint">(Firma de Conformidad)</div>
              </div>
            </div>

            <div className="cert-footer">
              <span>Sistema de Administración de Bienes y Activos Fijos — U.A.G.R.M.</span>
              <span>Certificado Oficial N° {String(certActual.nroCertificado).padStart(4, '0')} · Emitido el {dateFmt(certActual.fechaEmision)}</span>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Historial de Certificados Emitidos */}
      <div style={{ background: 'var(--bg-white)', border: '1px solid var(--border)', borderRadius: '8px', padding: '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <h3 style={{ fontSize: '0.85rem', color: '#1a3c6e', textTransform: 'uppercase', letterSpacing: '.4px', margin: '0 0 0.75rem 0', fontWeight: 700 }}>
          Historial de Certificados Emitidos
        </h3>

        {loadingBase ? (
          <div style={{ padding: '1rem', textAlign: 'center', color: '#64748b' }}>Cargando certificados...</div>
        ) : certificados.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.82rem' }}>
            No hay certificados de liberación emitidos aún.
          </div>
        ) : (
          <>
          <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #cbd5e1', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>N° Cert.</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Funcionario</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>C.I.</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Cargo</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Fecha Emisión</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase' }}>Estado</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700, fontSize: '0.72rem', textTransform: 'uppercase', textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {certificadosPaginados.map((c: any) => (
                  <tr
                    key={c.nroCertificado}
                    style={{ borderBottom: '1px solid #e2e8f0', cursor: 'pointer' }}
                    onClick={() => setCertificadoSeleccionado(c)}
                  >
                    <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontWeight: 700, color: '#1a3c6e' }}>
                      CERT-{c.nroCertificado}
                    </td>
                    <td style={{ padding: '8px 12px', fontWeight: 600, color: '#1e293b' }}>
                      {c.idEmpleado?.nombre} {c.idEmpleado?.apellido}
                    </td>
                    <td style={{ padding: '8px 12px', color: '#475569' }}>
                      {c.idEmpleado?.numeroDocumento || '-'}
                    </td>
                    <td style={{ padding: '8px 12px', color: '#475569' }}>
                      {c.idEmpleado?.cargo || 'Funcionario'}
                    </td>
                    <td style={{ padding: '8px 12px', color: '#64748b' }}>
                      {dateFmt(c.fechaEmision)}
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: c.estado === 'E' ? '#dbeafe' : c.estado === 'V' ? '#d1fae5' : '#fee2e2',
                          color: c.estado === 'E' ? '#1e40af' : c.estado === 'V' ? '#15803d' : '#991b1b',
                        }}
                      >
                        {c.estado === 'E' ? 'Emitido' : c.estado === 'V' ? 'Vigente' : 'Anulado'}
                      </span>
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          setCertificadoSeleccionado(c);
                        }}
                        style={{
                          padding: '4px 10px',
                          border: '1px solid #cbd5e1',
                          borderRadius: '4px',
                          background: '#ffffff',
                          color: '#1a3c6e',
                          fontWeight: 600,
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                        }}
                      >
                        Ver / Imprimir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            paginaActual={paginaCertsSegura}
            totalPaginas={totalPaginasCerts}
            totalRegistros={certificados.length}
            mostrando={certificadosPaginados.length}
            etiqueta="certificados"
            onPageChange={setPaginaCertificados}
          />
          </>
        )}
      </div>

      <style>{`
        @page { size: A4 portrait; margin: 0; }
        .cert-print-root { display: none; }
        .cert-sheet {
          width: 210mm;
          min-height: 296mm;
          box-sizing: border-box;
          padding: 18mm 20mm 16mm 20mm;
          background: #ffffff;
          color: #111827;
          font-family: Arial, Helvetica, sans-serif;
          font-size: 10.5pt;
          line-height: 1.55;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .cert-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 14px;
          border-bottom: 3px solid #0d2347;
          padding-bottom: 10px;
          margin-bottom: 18px;
        }
        .cert-head-left { display: flex; align-items: center; gap: 12px; }
        .cert-head-left .cert-uni { font-weight: 800; font-size: 13pt; color: #0d2347; letter-spacing: .3px; text-transform: uppercase; }
        .cert-head-left .cert-dir { font-weight: 700; font-size: 9.5pt; color: #1e3a8a; text-transform: uppercase; margin-top: 2px; }
        .cert-head-left .cert-depto { font-weight: 700; font-size: 8.8pt; color: #334155; margin-top: 1px; }
        .cert-head-right { text-align: right; }
        .cert-nro {
          font-family: 'Courier New', monospace;
          font-weight: 800;
          font-size: 11pt;
          color: #0d2347;
          background: #f1f5f9;
          border: 1.5px solid #0d2347;
          padding: 5px 10px;
          border-radius: 4px;
          white-space: nowrap;
        }
        .cert-fecha-head { font-size: 8pt; color: #475569; margin-top: 4px; font-weight: 600; }

        .cert-title-box {
          text-align: center;
          background: #0d2347;
          color: #ffffff;
          padding: 10px 14px;
          border-radius: 4px;
          margin-bottom: 20px;
        }
        .cert-title-main { font-size: 13pt; font-weight: 800; letter-spacing: .6px; text-transform: uppercase; }
        .cert-title-sub { font-size: 8.5pt; color: #dbeafe; letter-spacing: .5px; margin-top: 2px; font-weight: 600; }

        .cert-body { flex: 1; text-align: justify; }
        .cert-par { margin: 0 0 14px 0; text-align: justify; color: #1e293b; }
        .cert-certifica-word {
          text-align: center;
          font-size: 12pt;
          font-weight: 800;
          color: #0d2347;
          letter-spacing: 2px;
          margin: 14px 0;
        }
        .cert-data-table {
          width: 100%;
          border-collapse: collapse;
          margin: 14px 0 18px 0;
          border: 1px solid #cbd5e1;
        }
        .cert-data-table td {
          padding: 8px 12px;
          border: 1px solid #cbd5e1;
          font-size: 9.8pt;
        }
        .cert-td-label {
          width: 34%;
          background: #f1f5f9;
          font-weight: 700;
          color: #0d2347;
        }
        .cert-td-val {
          font-weight: 600;
          color: #0f172a;
        }
        .cert-td-ok {
          color: #15803d;
          font-weight: 800;
          background: #f0fdf4;
        }
        .cert-place-date {
          text-align: right;
          font-weight: 600;
          color: #0f172a;
          margin-top: 22px;
        }

        .cert-firmas {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 22px;
          margin-top: 40px;
          padding-top: 30px;
          page-break-inside: avoid;
        }
        .cert-firma { text-align: center; padding-top: 42px; }
        .cert-line { border-top: 1.5px solid #1e293b; margin: 0 6px 6px 6px; }
        .cert-nombre { font-weight: 800; font-size: 8.8pt; text-transform: uppercase; color: #0f172a; }
        .cert-cargo { font-size: 7.8pt; color: #475569; line-height: 1.3; margin-top: 2px; }
        .cert-sello-hint { font-size: 7.2pt; color: #64748b; font-style: italic; margin-top: 2px; }

        .cert-footer {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          border-top: 1.5px solid #cbd5e1;
          margin-top: 28px;
          padding-top: 6px;
          font-size: 7.5pt;
          color: #64748b;
          text-transform: uppercase;
          letter-spacing: .3px;
        }

        @media print {
          html, body { margin: 0 !important; padding: 0 !important; background: #ffffff !important; }
          body > *:not(.cert-print-root) { display: none !important; }
          .cert-print-root { display: block !important; }
          .cert-print-root .cert-sheet {
            width: 210mm !important;
            min-height: 296mm !important;
            margin: 0 !important;
            box-shadow: none !important;
          }
        }
      `}</style>
    </PageLayout>
  );
}
