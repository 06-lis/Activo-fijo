import React from 'react';
import { createPortal } from 'react-dom';

interface Props {
  transferencia: any;
  asignaciones: any[];
  responsables: any[];
  onClose: () => void;
}

export default function ReporteTransferencia({
  transferencia,
  asignaciones,
  responsables,
  onClose
}: Props) {

  const t = transferencia;
  const activos = t.inDetTranfSet || [];

  const oficina = (o: any) =>
    o ? `[${o.codDpto}] ${o.desDpto}` : 'No registrada';

  const responsable = (codigo: any) => {
    const asig = asignaciones.find(
      a => String(a.codAsig) === String(codigo)
    );

    if (!asig) return 'No registrado';

    const resp = responsables.find(
      r => String(r.codResp) === String(asig.codResp)
    );

    return resp
      ? `${resp.codResp} - ${resp.codEmp?.nombre || ''} ${resp.codEmp?.apellido || ''}`
      : `Código: ${asig.codResp}`;
  };

  return createPortal(
    <div id="reporte-transferencia-modal">

      <style>{`
        #reporte-transferencia-modal {
          position: fixed;
          inset: 0;
          z-index: 99999;
          background: rgba(15,23,42,0.75);
          overflow-y: auto;
          padding: 20px;
        }

        #reporte-transferencia-hoja {
          background: white;
          color: black;
          max-width: 820px;
          min-height: 950px;
          margin: auto;
          padding: 40px;
          box-sizing: border-box;
          font-family: Arial, sans-serif;
          font-size: 12px;
        }

        #reporte-transferencia-hoja table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 20px;
        }

        #reporte-transferencia-hoja th,
        #reporte-transferencia-hoja td {
          border: 1px solid black;
          padding: 8px;
          color: black;
          background: white;
        }

        #reporte-transferencia-hoja tr {
          break-inside: avoid;
        }

        .transferencia-acciones {
          max-width: 820px;
          margin: auto;
          padding: 12px;
          background: white;
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          box-sizing: border-box;
        }

        .transferencia-firmas {
          display: flex;
          gap: 25px;
          margin-top: 90px;
          text-align: center;
          break-inside: avoid;
        }

        .transferencia-firmas > div {
          flex: 1;
          border-top: 1px solid black;
          padding-top: 8px;
        }

        @media print {
          @page {
            size: letter portrait;
            margin: 12mm;
          }

          body > *:not(#reporte-transferencia-modal) {
            display: none !important;
          }

          html, body {
            overflow: visible !important;
            height: auto !important;
            background: white !important;
          }

          #reporte-transferencia-modal {
            position: static !important;
            padding: 0 !important;
            overflow: visible !important;
            background: white !important;
          }

          #reporte-transferencia-hoja {
            width: 100% !important;
            max-width: none !important;
            min-height: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
          }

          .transferencia-acciones {
            display: none !important;
          }

          thead {
            display: table-header-group;
          }
        }
      `}</style>

      <div className="transferencia-acciones">
        <button
          className="btn btn-primary"
          onClick={() => window.print()}
        >
          Imprimir / Guardar PDF
        </button>

        <button
          className="btn"
          onClick={onClose}
        >
          Cerrar
        </button>
      </div>

      <div id="reporte-transferencia-hoja">

        <header style={{
          borderBottom: '2px solid black',
          paddingBottom: '12px'
        }}>
          <h2 style={{ fontSize: '17px', color: 'black' }}>
            UNIVERSIDAD AUTÓNOMA GABRIEL RENÉ MORENO
          </h2>

          <strong>
            DIRECCIÓN ADMINISTRATIVA FINANCIERA
          </strong>

          <p>DEPARTAMENTO DE ACTIVO FIJO</p>
          <p>Santa Cruz de la Sierra - Bolivia</p>
        </header>

        <h2 style={{
          textAlign: 'center',
          fontSize: '16px',
          margin: '25px 0',
          color: 'black'
        }}>
          ACTA DE TRANSFERENCIA DE ACTIVOS FIJOS
        </h2>

        <div style={{
          border: '1px solid black',
          padding: '15px',
          lineHeight: 1.8
        }}>
          <div>
            <strong>Número de transferencia: </strong>
            {t.codTransf}
          </div>

          <div>
            <strong>Fecha de traslado: </strong>
            {t.fechaTransf}
          </div>

          <div>
            <strong>Estado: </strong>
            {t.estado === 'C' ? 'Completado' : t.estado}
          </div>

          <div>
            <strong>Oficina de origen: </strong>
            {oficina(t.codOfiRem)}
          </div>

          <div>
            <strong>Responsable anterior: </strong>
            {responsable(t.codAsigOr)}
          </div>

          <div>
            <strong>Oficina de destino: </strong>
            {oficina(t.codOfiDest)}
          </div>

          <div>
            <strong>Nuevo responsable: </strong>
            {responsable(t.codAsigDe)}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>N.º</th>
              <th>Código del activo</th>
              <th>Descripción</th>
              <th>Cantidad</th>
            </tr>
          </thead>

          <tbody>
            {activos.map((d: any, i: number) => (
              <tr key={d.id || i}>
                <td>{i + 1}</td>
                <td>{d.nroActivo?.codActivo}</td>
                <td>{d.nroActivo?.descripcion}</td>
                <td>{d.cantidad}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p style={{ textAlign: 'right', marginTop: '15px' }}>
          <strong>
            Total de unidades: {
              activos.reduce(
                (total: number, d: any) =>
                  total + Number(d.cantidad || 0), 0
              )
            }
          </strong>
        </p>

        <div className="transferencia-firmas">
          <div>
            <strong>ENTREGUÉ CONFORME</strong>
            <p>Responsable saliente</p>
            <p>Firma y aclaración</p>
          </div>

          <div>
            <strong>RECIBÍ CONFORME</strong>
            <p>Nuevo responsable</p>
            <p>Firma y aclaración</p>
          </div>

          <div>
            <strong>VISTO BUENO</strong>
            <p>Departamento de Activo Fijo</p>
            <p>Firma y sello</p>
          </div>
        </div>

        <footer style={{
          borderTop: '1px solid black',
          marginTop: '40px',
          paddingTop: '10px',
          fontSize: '10px'
        }}>
          Sistema Integrado de Gestión de Activos Fijos - UAGRM
        </footer>

      </div>
    </div>,
    document.body
  );
}