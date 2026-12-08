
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

  const fecha = (valor: string) => {
    if (!valor) return '-';
    const partes = valor.slice(0, 10).split('-');
    return partes.length === 3
      ? `${partes[2]}/${partes[1]}/${partes[0]}`
      : valor;
  };

  const custodio = (codigo: any) => {
    const asig = asignaciones.find(
      a => String(a.codAsig) === String(codigo)
    );

    const resp = asig && responsables.find(
      r => String(r.codResp) === String(asig.codResp)
    );

    return {
      codigo: asig?.codResp ?? '-',
      nombre: [
        resp?.codEmp?.nombre,
        resp?.codEmp?.apellido
      ].filter(Boolean).join(' ') || 'No registrado',
      cargo: resp?.codEmp?.cargo || '-'
    };
  };

  const origen = custodio(t.codAsigOr);
  const destino = custodio(t.codAsigDe);

  const total = activos.reduce(
    (suma: number, d: any) =>
      suma + Number(d.cantidad || 0), 0
  );

  const numero = String(t.codTransf).padStart(4, '0');

  const bloque = (
    titulo: string,
    ofi: any,
    asignacion: any,
    persona: any
  ) => (
    <section className="rt-bloque">
      <h3>{titulo}</h3>
      <div className="rt-datos">
        <div>
          <b>Ubicación:</b> {oficina(ofi?.codPadre?.codPadre)}
        </div>
        <div>
          <b>Unidad:</b> {oficina(ofi?.codPadre)}
        </div>
        <div>
          <b>Oficina:</b> {oficina(ofi)}
        </div>
        <div>
          <b>N.º de asignación:</b> {asignacion ?? '-'}
        </div>
        <div>
          <b>Código del custodio:</b> {persona.codigo}
        </div>
        <div>
          <b>Funcionario:</b> {persona.nombre}
        </div>
        <div>
          <b>Cargo:</b> {persona.cargo}
        </div>
      </div>
    </section>
  );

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
          max-width: 816px;
          min-height: 1056px;
          margin: auto;
          padding: 38px;
          box-sizing: border-box;
          font-family: Arial, sans-serif;
          font-size: 11px;
          line-height: 1.45;
        }

        #reporte-transferencia-hoja * {
          box-sizing: border-box;
        }

        #reporte-transferencia-hoja p {
          margin: 4px 0;
          color: black;
        }

        .transferencia-acciones {
          max-width: 816px;
          margin: auto;
          padding: 12px;
          background: white;
          display: flex;
          justify-content: flex-end;
          gap: 10px;
        }

        .rt-encabezado {
          display: grid;
          grid-template-columns: 105px 1fr 95px;
          align-items: start;
          gap: 10px;
          border-bottom: 2px solid black;
          padding-bottom: 14px;
        }

        .rt-institucion {
          font-size: 10px;
          line-height: 1.5;
        }

        .rt-titulo {
          text-align: center;
        }

        .rt-titulo h2 {
          font-size: 14px;
          margin: 7px 0;
          color: black;
          line-height: 1.35;
        }

        .rt-titulo strong {
          font-size: 11px;
        }

        .rt-meta {
          text-align: right;
          font-size: 10px;
        }

        .rt-resumen {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 0;
        }

        .rt-origen-destino {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
          break-inside: avoid;
        }

        .rt-bloque {
          border: 1px solid #555;
          min-width: 0;
        }

        .rt-bloque h3 {
          background: #eeeeee;
          border-bottom: 1px solid #555;
          font-size: 11px;
          padding: 7px 10px;
          margin: 0;
          color: black;
        }

        .rt-datos {
          padding: 10px;
          line-height: 1.65;
          overflow-wrap: anywhere;
        }

        .rt-subtitulo {
          font-size: 11px;
          font-weight: bold;
          margin: 22px 0 8px;
        }

        #reporte-transferencia-hoja table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          font-size: 10px;
        }

        #reporte-transferencia-hoja th,
        #reporte-transferencia-hoja td {
          border: 1px solid #555;
          padding: 7px 5px;
          color: black;
          vertical-align: top;
          overflow-wrap: anywhere;
        }

        #reporte-transferencia-hoja th {
          background: #eeeeee;
          font-weight: bold;
          text-align: center;
        }

        #reporte-transferencia-hoja tr {
          break-inside: avoid;
          page-break-inside: avoid;
        }

        .rt-centro {
          text-align: center;
        }

        .rt-total {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 0;
          font-weight: bold;
        }

        .rt-observaciones {
          margin-top: 15px;
          break-inside: avoid;
        }

        .rt-linea {
          height: 22px;
          border-bottom: 1px solid #999;
        }

        .rt-cierre {
          margin-top: 24px;
          break-inside: avoid;
          page-break-inside: avoid;
        }

        .rt-conformidad {
          border-top: 1px solid #555;
          padding-top: 12px;
          text-align: justify;
        }

        .transferencia-firmas {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 18px;
          margin-top: 75px;
          text-align: center;
        }

        .transferencia-firmas > div {
          border-top: 1px solid black;
          padding-top: 7px;
          font-size: 10px;
          overflow-wrap: anywhere;
        }

        .rt-pie {
          border-top: 1px solid #555;
          margin-top: 28px;
          padding-top: 8px;
          font-size: 9px;
          text-align: center;
        }

        @media print {
          @page {
            size: letter portrait;
            margin: 0;
          }

          body > *:not(#reporte-transferencia-modal) {
            display: none !important;
          }

          html, body {
            overflow: visible !important;
            height: auto !important;
            margin: 0 !important;
            background: white !important;
          }

          #reporte-transferencia-modal {
            position: static !important;
            padding: 12mm !important;
            box-sizing: border-box !important;
            overflow: visible !important;
            background: white !important;
          }

          #reporte-transferencia-hoja {
            width: 100% !important;
            max-width: none !important;
            min-height: 0 !important;
            padding: 12mm !important;
            box-sizing: border-box !important;
            margin: 0 !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          .transferencia-acciones {
            display: none !important;
          }

          #reporte-transferencia-hoja thead {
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

        <button className="btn" onClick={onClose}>
          Cerrar
        </button>
      </div>

      <div id="reporte-transferencia-hoja">

        <header className="rt-encabezado">

          <div className="rt-institucion">
            <b>U.A.G.R.M.</b><br />
            ACTIVO FIJO<br />
            SANTA CRUZ
          </div>

          <div className="rt-titulo">
            <strong>
              UNIVERSIDAD AUTÓNOMA GABRIEL RENÉ MORENO
            </strong>

            <p>DIRECCIÓN ADMINISTRATIVA FINANCIERA</p>
            <p>DEPARTAMENTO DE ACTIVO FIJO</p>

            <h2>
              ACTA DE TRANSFERENCIA DE ACTIVOS FIJOS
            </h2>

            <b>N.º DE TRANSFERENCIA: {numero}</b>
          </div>

          <div className="rt-meta">
            Fecha de emisión:<br />
            {new Date().toLocaleDateString('es-BO')}
          </div>

        </header>

        <div className="rt-resumen">
          <div>
            <b>Fecha de transferencia:</b> {fecha(t.fechaTransf)}
          </div>
          <div>
            <b>Estado:</b> {
              t.estado === 'C' ? 'COMPLETADO' : t.estado
            }
          </div>
        </div>

        <div className="rt-origen-destino">
          {bloque(
            'DATOS DE ORIGEN',
            t.codOfiRem,
            t.codAsigOr,
            origen
          )}

          {bloque(
            'DATOS DE DESTINO',
            t.codOfiDest,
            t.codAsigDe,
            destino
          )}
        </div>

        <div className="rt-subtitulo">
          DETALLE DE BIENES TRANSFERIDOS
        </div>

        <table>
          <colgroup>
            <col style={{ width: '5%' }} />
            <col style={{ width: '19%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '43%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '16%' }} />
          </colgroup>

          <thead>
            <tr>
              <th>N.º</th>
              <th>Código del activo</th>
              <th>Unidad</th>
              <th>Descripción del bien</th>
              <th>Cant.</th>
              <th>Condición actual</th>
            </tr>
          </thead>

          <tbody>
            {activos.map((d: any, i: number) => {
              const a = d.nroActivo || {};

              const marcaModelo = [
                a.codMarca?.desMarca,
                a.codModelo?.desModelo
              ].filter(Boolean).join(' / ');

              return (
                <tr key={d.id || i}>
                  <td className="rt-centro">{i + 1}</td>

                  <td>{a.codActivo || '-'}</td>

                  <td className="rt-centro">
                    {a.codUnidad?.desUnidad || '-'}
                  </td>

                  <td>
                    <div>{a.descripcion || '-'}</div>

                    {marcaModelo && (
                      <div>
                        <b>Marca / Modelo:</b> {marcaModelo}
                      </div>
                    )}

                    {a.nroSerie && (
                      <div>
                        <b>Serie:</b> {a.nroSerie}
                      </div>
                    )}
                  </td>

                  <td className="rt-centro">
                    {d.cantidad}
                  </td>

                  <td className="rt-centro">
                    {a.codCond?.desCond || '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="rt-total">
          <span>N.º de activos: {activos.length}</span>
          <span>Total de unidades: {total}</span>
        </div>

        <section className="rt-observaciones">
          <b>OBSERVACIONES:</b>
          <div className="rt-linea" />
          <div className="rt-linea" />
        </section>

        <section className="rt-cierre">

          <div className="rt-conformidad">
            Mediante la presente acta se deja constancia
            de la entrega y recepción de los bienes
            detallados, para su correspondiente registro
            y custodia por parte del responsable de destino.
          </div>

          <div className="transferencia-firmas">

            <div>
              <strong>ENTREGUÉ CONFORME</strong>
              <p>{origen.nombre}</p>
              <p>Código: {origen.codigo}</p>
              <p>Responsable saliente</p>
            </div>

            <div>
              <strong>RECIBÍ CONFORME</strong>
              <p>{destino.nombre}</p>
              <p>Código: {destino.codigo}</p>
              <p>Responsable entrante</p>
            </div>

            <div>
              <strong>VISTO BUENO</strong>
              <p>Departamento de Activo Fijo</p>
              <p>Firma y sello</p>
            </div>

          </div>

          <footer className="rt-pie">
            Sistema Integrado de Gestión de Activos Fijos
            — UAGRM
          </footer>

        </section>

      </div>
    </div>,
    document.body
  );
}
