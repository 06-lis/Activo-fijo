
import ExcelJS from 'exceljs';
import { Matriz } from './matricesDashboard';

type ExcelValue = string | number | null | undefined;

interface ExcelSheet {
  name: string;
  rows: ExcelValue[][];
  matrices?: Matriz[];
}

const C = {
  azul: '173F70',
  azulOscuro: '102D50',
  azulMedio: '28639A',
  claro: 'EAF1F8',
  blanco: 'FFFFFF',
  borde: 'D3DFEB',
  texto: '243B53',
  verde: '218568',
  rojo: 'B54747',
  gris: 'F3F6FA'
};

const relleno = (color: string): ExcelJS.Fill => ({
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF' + color }
});

const moneda = '"Bs. " #,##0.00';

export const downloadExcelWorkbook = async (
  sheets: ExcelSheet[],
  filename: string
) => {
  const workbook = new ExcelJS.Workbook();

  workbook.creator = 'UAGRM - Activos Fijos';
  workbook.created = new Date();
  workbook.title = 'Informe técnico patrimonial';

  const fecha = new Date().toLocaleString('es-BO', {
    timeZone: 'America/La_Paz'
  });

  for (const sheet of sheets) {
    const ws = workbook.addWorksheet(sheet.name);
    const headers = sheet.rows[0] || [];
    const datos = sheet.rows.slice(1);
    const esResumen = sheet.name === 'Resumen';
    const matrices = sheet.matrices || [];

    const totalCols = Math.max(
      headers.length,
      esResumen ? 9 : 6,
      ...matrices.map(m => m.encabezados.length)
    );

    ws.properties.defaultRowHeight = 23;
    ws.properties.tabColor = {
      argb: 'FF' + C.azul
    };

    ws.views = [{
      state: 'frozen',
      ySplit: 4,
      showGridLines: false,
      zoomScale: 85
    }];

    ws.pageSetup = {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '1:4'
    };

    for (let col = 1; col <= totalCols; col++) {
      ws.getColumn(col).width = 19;
    }

    const bloque = (
      fila: number,
      inicio: number,
      fin: number,
      valor: ExcelValue,
      fondo: string,
      color: string,
      tamano = 11,
      alto = 28
    ) => {
      if (inicio !== fin) {
        ws.mergeCells(fila, inicio, fila, fin);
      }

      const cell = ws.getCell(fila, inicio);

      cell.value = valor ?? '';
      cell.fill = relleno(fondo);
      cell.font = {
        name: 'Calibri',
        size: tamano,
        bold: true,
        color: { argb: 'FF' + color }
      };

      cell.alignment = {
        horizontal: 'center',
        vertical: 'middle',
        wrapText: true
      };

      ws.getRow(fila).height = alto;

      return cell;
    };

    bloque(
      1, 1, totalCols,
      'UNIVERSIDAD AUTÓNOMA GABRIEL RENÉ MORENO',
      C.azulOscuro, C.blanco, 17, 38
    );

    bloque(
      2, 1, totalCols,
      'DEPARTAMENTO DE ACTIVOS FIJOS',
      C.azul, C.blanco, 12
    );

    bloque(
      3, 1, totalCols,
      'INFORME TÉCNICO | ' + sheet.name.toUpperCase(),
      C.azulMedio, C.blanco, 14, 32
    );

    bloque(
      4, 1, totalCols,
      'Fecha de emisión: ' + fecha,
      C.claro, C.azul, 10, 23
    );

    let fila = 6;

    const estiloCelda = (
      cell: ExcelJS.Cell,
      encabezado: boolean,
      alterna = false
    ) => {
      cell.font = {
        name: 'Calibri',
        size: 11,
        bold: encabezado,
        color: {
          argb: 'FF' + (
            encabezado ? C.blanco : C.texto
          )
        }
      };

      cell.fill = relleno(
        encabezado
          ? C.azul
          : alterna ? C.claro : C.blanco
      );

      cell.border = {
        top: {
          style: 'thin',
          color: { argb: 'FF' + C.borde }
        },
        bottom: {
          style: 'thin',
          color: { argb: 'FF' + C.borde }
        },
        left: {
          style: 'thin',
          color: { argb: 'FF' + C.borde }
        },
        right: {
          style: 'thin',
          color: { argb: 'FF' + C.borde }
        }
      };

      cell.alignment = {
        vertical: 'middle',
        horizontal: encabezado
          ? 'center'
          : typeof cell.value === 'number'
            ? 'right'
            : 'left',
        wrapText: true
      };
    };

    // TARJETAS DE INDICADORES

    if (esResumen) {
      bloque(
        fila++, 1, totalCols,
        'INDICADORES CLAVE DE GESTIÓN',
        C.azul, C.blanco, 13
      );

      fila++;

      const tarjetas = datos.filter(
        r => typeof r[1] === 'number'
      );

      tarjetas.forEach((r, index) => {
        const inicio = 1 + (index % 3) * 3;
        const fin = inicio + 2;
        const base = fila + Math.floor(index / 3) * 4;

        bloque(
          base, inicio, fin,
          String(r[0]).toUpperCase(),
          C.azulMedio, C.blanco, 11, 30
        );

        const color = String(r[0])
          .toLowerCase().includes('baja')
          ? C.rojo : C.azul;

        const valor = bloque(
          base + 1, inicio, fin,
          r[1],
          C.claro, color, 23, 44
        );

        valor.numFmt = r[2] === 'Bolivianos'
          ? moneda : '#,##0';

        bloque(
          base + 2, inicio, fin,
          r[2] || 'Registros del sistema',
          C.gris, C.texto, 10, 23
        );
      });

      fila += Math.ceil(tarjetas.length / 3) * 4;
      fila++;
    }

    // MATRICES TÉCNICAS

    for (const matriz of matrices) {
      bloque(
        fila++, 1, totalCols,
        matriz.titulo,
        C.azulOscuro, C.blanco, 13, 32
      );

      const cabecera = fila++;

      matriz.encabezados.forEach((h, i) => {
        const cell = ws.getCell(cabecera, i + 1);
        cell.value = h;
        estiloCelda(cell, true);
      });

      ws.getRow(cabecera).height = 40;

      const inicioDatos = fila;

      matriz.filas.forEach((valores, index) => {
        valores.forEach((valor, i) => {
          const col = i + 1;
          const cell = ws.getCell(fila, col);

          cell.value = valor ?? '';
          estiloCelda(cell, false, index % 2 !== 0);

          if (typeof valor === 'number') {
            cell.numFmt =
              matriz.porcentajes?.includes(col)
                ? '0.0%'
                : matriz.monetarias?.includes(col)
                  ? moneda
                  : '#,##0';
          }
        });

        ws.getRow(fila).height = 34;
        fila++;
      });

      const finDatos = fila - 1;

      if (matriz.filas.length === 0) {
        bloque(
          fila++, 1, totalCols,
          'No existen registros disponibles.',
          C.gris, C.texto
        );
      } else {
        // BARRAS VISUALES DENTRO DE CELDAS

        for (const col of matriz.barras || []) {
          const ref =
            ws.getCell(inicioDatos, col).address +
            ':' +
            ws.getCell(finDatos, col).address;

          ws.addConditionalFormatting({
            ref,
            rules: [{
              type: 'dataBar',
              priority: 1,
              cfvo: [
                { type: 'num', value: 0 },
                matriz.porcentajes?.includes(col)
                  ? { type: 'num', value: 1 }
                  : { type: 'max' }
              ]
            }]
          });
        }

        // MAPA DE CALOR PARA LOS MESES

        if (sheet.name === 'Ingresos') {
          ws.addConditionalFormatting({
            ref: `B${inicioDatos}:M${finDatos}`,
            rules: [{
              type: 'colorScale',
              priority: 2,
              cfvo: [
                { type: 'min' },
                { type: 'percentile', value: 50 },
                { type: 'max' }
              ],
              color: [
                { argb: 'FFF3F6FA' },
                { argb: 'FF9CC5E5' },
                { argb: 'FF28639A' }
              ]
            }]
          });
        }

        // FILA DE TOTALES

        matriz.encabezados.forEach((h, i) => {
          const col = i + 1;
          const cell = ws.getCell(fila, col);

          if (col === 1) {
            cell.value = 'TOTAL';
          } else if (
            matriz.porcentajes?.includes(col)
          ) {
            cell.value = '';
          } else if (
            matriz.filas.every(
              r => typeof r[i] === 'number'
            )
          ) {
            const desde =
              ws.getCell(inicioDatos, col).address;
            const hasta =
              ws.getCell(finDatos, col).address;

            cell.value = {
              formula: `SUM(${desde}:${hasta})`,
              result: matriz.filas.reduce(
                (s, r) => s + Number(r[i] || 0), 0
              )
            };

            cell.numFmt =
              matriz.monetarias?.includes(col)
                ? moneda : '#,##0';
          }

          estiloCelda(cell, true);
        });

        ws.getRow(fila).height = 30;
        fila++;
      }

      fila += 2;
    }

    // TABLA DETALLADA ORIGINAL

    bloque(
      fila++, 1, totalCols,
      esResumen
        ? 'DETALLE DE INDICADORES'
        : 'DETALLE DE REGISTROS',
      C.azulOscuro, C.blanco, 13, 32
    );

    const filaEncabezados = fila++;

    headers.forEach((h, i) => {
      const cell = ws.getCell(filaEncabezados, i + 1);
      cell.value = h ?? '';
      estiloCelda(cell, true);
    });

    ws.getRow(filaEncabezados).height = 34;

    datos.forEach((valores, index) => {
      valores.forEach((valor, i) => {
        const cell = ws.getCell(fila, i + 1);
        cell.value = valor ?? '';

        estiloCelda(cell, false, index % 2 !== 0);

        if (typeof valor === 'number') {
          const monetario =
            String(headers[i]).includes('Bs.') ||
            (esResumen &&
              i === 1 &&
              valores[2] === 'Bolivianos');

          cell.numFmt = monetario
            ? moneda : '#,##0';
        }
      });

      ws.getRow(fila).height = 30;
      fila++;
    });

    if (!esResumen && headers.length && datos.length) {
      ws.autoFilter = {
        from: {
          row: filaEncabezados,
          column: 1
        },
        to: {
          row: fila - 1,
          column: headers.length
        }
      };
    }

    // AJUSTE DE ANCHOS

    if (!esResumen) {
      for (let col = 1; col <= totalCols; col++) {
        let ancho = 15;

        for (const row of sheet.rows) {
          ancho = Math.max(
            ancho,
            String(row[col - 1] ?? '').length + 4
          );
        }

        for (const matriz of matrices) {
          ancho = Math.max(
            ancho,
            String(matriz.encabezados[col - 1] || '')
              .length + 4
          );

          for (const row of matriz.filas) {
            ancho = Math.max(
              ancho,
              String(row[col - 1] ?? '').length + 4
            );
          }
        }

        ws.getColumn(col).width = Math.min(55, ancho);
      }
    }

    // ALTURA PARA TEXTOS LARGOS

    ws.eachRow(row => {
      let lineas = 1;

      row.eachCell((cell, col) => {
        if (!cell.isMerged &&
            typeof cell.value === 'string') {
          const ancho = ws.getColumn(col).width || 19;

          lineas = Math.max(
            lineas,
            Math.ceil(cell.value.length / (ancho * 0.9))
          );
        }
      });

      row.height = Math.min(
        200,
        Math.max(row.height || 23, lineas * 15 + 8)
      );
    });

    fila++;

    bloque(
      fila, 1, totalCols,
      'UAGRM | Reporte generado automáticamente | ' +
      fecha,
      C.claro, C.azul, 10, 28
    );

    ws.headerFooter.oddFooter =
      '&LUAGRM - Activos Fijos&RPágina &P de &N';
  }

  const buffer = await workbook.xlsx.writeBuffer();

  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(
    () => URL.revokeObjectURL(url), 1000
  );
};
