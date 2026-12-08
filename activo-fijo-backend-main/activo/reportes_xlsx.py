import io
import json
import logging
from datetime import datetime
from django.http import HttpResponse, JsonResponse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.chart import BarChart, DoughnutChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.chart.series import DataPoint
from openpyxl.formatting.rule import DataBarRule

logger = logging.getLogger(__name__)


THIN_GRAY = Side(style='thin', color='CBD5E1')
MED_NAVY = Side(style='medium', color='0D47A1')
BORDER_CELL = Border(left=THIN_GRAY, right=THIN_GRAY, top=THIN_GRAY, bottom=THIN_GRAY)

KPI_ACCENTS = ['2563EB', '10B981', 'F59E0B', 'EF4444']
POWERBI_PALETTE = [
    '2563EB',  # Cobalt Blue
    '10B981',  # Emerald
    'F59E0B',  # Amber
    '8B5CF6',  # Violet
    '06B6D4',  # Cyan
    'EF4444',  # Coral Red
    'EC4899',  # Pink
    '14B8A6',  # Teal
    '4F46E5',  # Indigo
    '84CC16',  # Lime
]


def _safe_num(val):
    if isinstance(val, (int, float)):
        return val
    if isinstance(val, str):
        cleaned = val.replace('Bs.', '').replace('Bs', '').replace(',', '').strip()
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


def _build_resumen_sheet(wb, titulo, kpis, resumenes, total_rows):
    ws = wb.active
    ws.title = 'Resumen Ejecutivo'
    ws.views.sheetView[0].showGridLines = False

    # Fondo tipo lienzo Power BI (#F1F5F9)
    canvas_fill = PatternFill('solid', fgColor='F1F5F9')
    for r_bg in range(1, 52):
        for c_bg in range(1, 16):
            ws.cell(row=r_bg, column=c_bg).fill = canvas_fill

    # Banner institucional (B1:M3)
    ws.merge_cells('B1:M1')
    ws['B1'] = 'UNIVERSIDAD AUTÓNOMA "GABRIEL RENÉ MORENO" — DEPARTAMENTO DE ACTIVO FIJO'
    ws['B1'].font = Font(name='Calibri', size=11, bold=True, color='FFFFFF')
    ws['B1'].fill = PatternFill('solid', fgColor='0F172A')
    ws['B1'].alignment = Alignment(horizontal='left', vertical='center', indent=1)
    ws.row_dimensions[1].height = 24

    ws.merge_cells('B2:M2')
    ws['B2'] = f'REPORTE EJECUTIVO DE AUDITORÍA: {titulo.upper()}'
    ws['B2'].font = Font(name='Calibri', size=14, bold=True, color='FFFFFF')
    ws['B2'].fill = PatternFill('solid', fgColor='0D47A1')
    ws['B2'].alignment = Alignment(horizontal='left', vertical='center', indent=1)
    ws.row_dimensions[2].height = 28

    ws.merge_cells('B3:M3')
    ahora = datetime.now().strftime('%d/%m/%Y %H:%M')
    ws['B3'] = f'Generado el: {ahora}   |   Registros incluidos en el análisis: {total_rows}'
    ws['B3'].font = Font(name='Calibri', size=10, italic=True, color='334155')
    ws['B3'].fill = PatternFill('solid', fgColor='E2E8F0')
    ws['B3'].alignment = Alignment(horizontal='left', vertical='center', indent=1)
    ws.row_dimensions[3].height = 20

    # Tarjetas KPI (Fila 5-6)
    ws.row_dimensions[4].height = 10
    ws.row_dimensions[5].height = 18
    ws.row_dimensions[6].height = 28
    ws.row_dimensions[7].height = 12

    kpi_list = (kpis or [])[:4]
    col_starts = [2, 5, 8, 11]  # B, E, H, K (cada tarjeta ocupa 3 columnas menos 1 de espacio, o 3 juntas)
    for idx, kpi in enumerate(kpi_list):
        c_start = col_starts[idx]
        c_end = c_start + 2
        accent_color = KPI_ACCENTS[idx % len(KPI_ACCENTS)]
        accent_side = Side(style='thick', color=accent_color)

        ws.merge_cells(start_row=5, start_column=c_start, end_row=5, end_column=c_end)
        ws.merge_cells(start_row=6, start_column=c_start, end_row=6, end_column=c_end)

        lbl_cell = ws.cell(row=5, column=c_start, value=str(kpi.get('label', '')).upper())
        lbl_cell.font = Font(name='Calibri', size=9, bold=True, color='64748B')
        lbl_cell.alignment = Alignment(horizontal='center', vertical='center')

        val_cell = ws.cell(row=6, column=c_start, value=str(kpi.get('value', '')))
        val_cell.font = Font(name='Calibri', size=15, bold=True, color='0F172A')
        val_cell.alignment = Alignment(horizontal='center', vertical='center')

        for col_i in range(c_start, c_end + 1):
            top_c = ws.cell(row=5, column=col_i)
            bot_c = ws.cell(row=6, column=col_i)
            top_c.fill = PatternFill('solid', fgColor='FFFFFF')
            bot_c.fill = PatternFill('solid', fgColor='FFFFFF')
            top_c.border = Border(
                top=accent_side,
                left=THIN_GRAY if col_i == c_start else None,
                right=THIN_GRAY if col_i == c_end else None,
            )
            bot_c.border = Border(
                bottom=THIN_GRAY,
                left=THIN_GRAY if col_i == c_start else None,
                right=THIN_GRAY if col_i == c_end else None,
            )

    # Bloques de Resumen + Gráficos nativos Excel
    current_row = 8
    for r_idx, bloque in enumerate((resumenes or [])[:2]):
        titulo_bloque = bloque.get('titulo', f'Resumen {r_idx + 1}')
        tipo_grafico = bloque.get('tipoGrafico', 'bar')  # 'bar' | 'barh' | 'doughnut'
        col_cat = bloque.get('colCategoria', 'Categoría')
        col_val = bloque.get('colValor', 'Cantidad')
        es_moneda = bool(bloque.get('esMoneda', False))
        datos = (bloque.get('datos') or [])[:10]

        if not datos:
            continue

        # Título de tabla resumen
        ws.merge_cells(start_row=current_row, start_column=2, end_row=current_row, end_column=5 if es_moneda else 4)
        t_cell = ws.cell(row=current_row, column=2, value=titulo_bloque)
        t_cell.font = Font(name='Calibri', size=11, bold=True, color='0F172A')
        t_cell.alignment = Alignment(horizontal='left', vertical='center')
        ws.row_dimensions[current_row].height = 22

        header_row = current_row + 1
        ws.row_dimensions[header_row].height = 22
        headers_res = [col_cat, 'Cant.', col_val, '%'] if es_moneda else [col_cat, col_val, '%']
        for c_off, h_text in enumerate(headers_res):
            hc = ws.cell(row=header_row, column=2 + c_off, value=h_text)
            hc.font = Font(name='Calibri', size=10, bold=True, color='FFFFFF')
            hc.fill = PatternFill('solid', fgColor='1E3A8A')
            hc.alignment = Alignment(horizontal='left' if c_off == 0 else 'right', vertical='center')
            hc.border = BORDER_CELL

        total_bloque = sum(float(item.get('valor', 0) or 0) for item in datos) or 1.0
        data_start = header_row + 1
        for i, item in enumerate(datos):
            row_num = data_start + i
            ws.row_dimensions[row_num].height = 20
            fill_row = PatternFill('solid', fgColor='F8FAFC' if i % 2 == 1 else 'FFFFFF')
            val_num = float(item.get('valor', 0) or 0)

            c1 = ws.cell(row=row_num, column=2, value=str(item.get('label', '-')))
            c1.font = Font(name='Calibri', size=10, bold=True, color='1E293B')
            c1.alignment = Alignment(horizontal='left', vertical='center')
            c1.fill = fill_row
            c1.border = BORDER_CELL

            if es_moneda:
                c_qty = ws.cell(row=row_num, column=3, value=int(item.get('cantidad', 0)))
                c_qty.font = Font(name='Calibri', size=10, color='334155')
                c_qty.number_format = '#,##0'
                c_qty.alignment = Alignment(horizontal='right', vertical='center')
                c_qty.fill = fill_row
                c_qty.border = BORDER_CELL

                c_val = ws.cell(row=row_num, column=4, value=val_num)
                c_val.font = Font(name='Calibri', size=10, bold=True, color='0F172A')
                c_val.number_format = '#,##0.00'
                c_val.alignment = Alignment(horizontal='right', vertical='center')
                c_val.fill = fill_row
                c_val.border = BORDER_CELL

                c_pct = ws.cell(row=row_num, column=5, value=val_num / total_bloque)
                c_pct.font = Font(name='Calibri', size=10, bold=True, color='2563EB')
                c_pct.number_format = '0.0%'
                c_pct.alignment = Alignment(horizontal='right', vertical='center')
                c_pct.fill = fill_row
                c_pct.border = BORDER_CELL
            else:
                c_val = ws.cell(row=row_num, column=3, value=val_num)
                c_val.font = Font(name='Calibri', size=10, bold=True, color='0F172A')
                c_val.number_format = '#,##0'
                c_val.alignment = Alignment(horizontal='right', vertical='center')
                c_val.fill = fill_row
                c_val.border = BORDER_CELL

                c_pct = ws.cell(row=row_num, column=4, value=val_num / total_bloque)
                c_pct.font = Font(name='Calibri', size=10, bold=True, color='2563EB')
                c_pct.number_format = '0.0%'
                c_pct.alignment = Alignment(horizontal='right', vertical='center')
                c_pct.fill = fill_row
                c_pct.border = BORDER_CELL

        data_end = data_start + len(datos) - 1
        val_col_idx = 4 if es_moneda else 3
        pct_col_letter = get_column_letter(val_col_idx + 1)
        ws.conditional_formatting.add(
            f'{pct_col_letter}{data_start}:{pct_col_letter}{data_end}',
            DataBarRule(start_type='num', start_value=0, end_type='max', color=POWERBI_PALETTE[r_idx % len(POWERBI_PALETTE)])
        )

        # Gráfico nativo Excel con paleta Power BI
        if tipo_grafico == 'doughnut':
            chart = DoughnutChart()
            chart.holeSize = 55
            chart.title = titulo_bloque
            chart.varyColors = True
            data_ref = Reference(ws, min_col=val_col_idx, min_row=header_row, max_row=data_end)
            cats_ref = Reference(ws, min_col=2, min_row=data_start, max_row=data_end)
            chart.add_data(data_ref, titles_from_data=True)
            chart.set_categories(cats_ref)
            if chart.series:
                pts = []
                for p_idx in range(len(datos)):
                    pt = DataPoint(idx=p_idx)
                    pt.graphicalProperties.solidFill = POWERBI_PALETTE[p_idx % len(POWERBI_PALETTE)]
                    pt.graphicalProperties.line.solidFill = 'FFFFFF'
                    pts.append(pt)
                chart.series[0].data_points = pts
            chart.dataLabels = DataLabelList()
            chart.dataLabels.showPercent = True
            chart.dataLabels.showVal = False
            chart.dataLabels.showCatName = False
            chart.dataLabels.showSerName = False
            chart.dataLabels.showLeaderLines = True
            chart.legend.position = 'r'
            chart.width = 17.5
            chart.height = 9.5
        else:
            chart = BarChart()
            chart.type = 'bar' if tipo_grafico == 'barh' else 'col'
            chart.title = titulo_bloque
            chart.varyColors = True
            chart.gapWidth = 65
            chart.legend = None
            data_ref = Reference(ws, min_col=val_col_idx, min_row=header_row, max_row=data_end)
            cats_ref = Reference(ws, min_col=2, min_row=data_start, max_row=data_end)
            chart.add_data(data_ref, titles_from_data=True)
            chart.set_categories(cats_ref)
            if chart.series:
                pts = []
                for p_idx in range(len(datos)):
                    pt = DataPoint(idx=p_idx)
                    pt.graphicalProperties.solidFill = POWERBI_PALETTE[p_idx % len(POWERBI_PALETTE)]
                    pt.graphicalProperties.line.noFill = True
                    pts.append(pt)
                chart.series[0].data_points = pts
            chart.dataLabels = DataLabelList()
            chart.dataLabels.showVal = True
            chart.dataLabels.showSerName = False
            chart.dataLabels.showCatName = False
            chart.y_axis.majorGridlines = None
            chart.x_axis.majorGridlines = None
            chart.width = 17.5
            chart.height = 9.0

        ws.add_chart(chart, f'G{current_row}')
        current_row = max(data_end + 3, current_row + 19)

    # Anchos de columnas del Resumen Ejecutivo
    ws.column_dimensions['A'].width = 3
    ws.column_dimensions['B'].width = 30
    ws.column_dimensions['C'].width = 12
    ws.column_dimensions['D'].width = 16
    ws.column_dimensions['E'].width = 11
    ws.column_dimensions['F'].width = 3
    for col_let in ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N']:
        ws.column_dimensions[col_let].width = 12


def _build_detalle_sheet(wb, titulo, headers, rows):
    ws = wb.create_sheet(title='Detalle Completo')
    total_cols = max(len(headers), 1)
    last_col_letter = get_column_letter(total_cols)

    # Encabezado institucional
    ws.merge_cells(f'A1:{last_col_letter}1')
    ws['A1'] = f'U.A.G.R.M. — DEPARTAMENTO DE ACTIVO FIJO | DETALLE: {titulo.upper()}'
    ws['A1'].font = Font(name='Calibri', size=12, bold=True, color='FFFFFF')
    ws['A1'].fill = PatternFill('solid', fgColor='0F172A')
    ws['A1'].alignment = Alignment(horizontal='left', vertical='center', indent=1)
    ws.row_dimensions[1].height = 24

    ws.merge_cells(f'A2:{last_col_letter}2')
    ws['A2'] = f'Fecha de emisión: {datetime.now().strftime("%d/%m/%Y %H:%M")}   |   Total registros: {len(rows)}'
    ws['A2'].font = Font(name='Calibri', size=10, italic=True, color='334155')
    ws['A2'].fill = PatternFill('solid', fgColor='E2E8F0')
    ws['A2'].alignment = Alignment(horizontal='left', vertical='center', indent=1)
    ws.row_dimensions[2].height = 19
    ws.row_dimensions[3].height = 8

    # Cabecera de tabla (Fila 4)
    header_row = 4
    ws.row_dimensions[header_row].height = 24
    col_widths = [len(str(h)) + 4 for h in headers]

    for c_idx, h_text in enumerate(headers, start=1):
        cell = ws.cell(row=header_row, column=c_idx, value=str(h_text))
        cell.font = Font(name='Calibri', size=10, bold=True, color='FFFFFF')
        cell.fill = PatternFill('solid', fgColor='0D47A1')
        cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        cell.border = BORDER_CELL

    # Filas de datos
    for r_idx, row_data in enumerate(rows, start=5):
        fill_row = PatternFill('solid', fgColor='F8FAFC' if r_idx % 2 == 1 else 'FFFFFF')
        for c_idx, raw_val in enumerate(row_data, start=1):
            header_name = str(headers[c_idx - 1]).lower() if c_idx - 1 < len(headers) else ''
            es_col_moneda = any(k in header_name for k in ['valor', 'costo', 'monto', 'bs', 'dep.', 'depreciación'])
            es_col_numero = any(k in header_name for k in ['total activos', 'cantidad', '%'])

            val_to_write = raw_val
            num_fmt = None
            horiz_align = 'left'

            if es_col_moneda or es_col_numero:
                parsed = _safe_num(raw_val)
                if parsed is not None:
                    val_to_write = parsed
                    num_fmt = '#,##0.00' if es_col_moneda else '#,##0'
                    horiz_align = 'right'

            cell = ws.cell(row=r_idx, column=c_idx, value=val_to_write)
            cell.font = Font(name='Calibri', size=10, color='0F172A')
            cell.fill = fill_row
            cell.border = BORDER_CELL
            cell.alignment = Alignment(horizontal=horiz_align, vertical='center', wrap_text=True)
            if num_fmt:
                cell.number_format = num_fmt

            str_len = len(str(raw_val or ''))
            if str_len + 3 > col_widths[c_idx - 1]:
                col_widths[c_idx - 1] = min(str_len + 3, 46)

    for c_idx, width in enumerate(col_widths, start=1):
        ws.column_dimensions[get_column_letter(c_idx)].width = max(width, 12)

    last_row = max(4 + len(rows), 4)
    ws.freeze_panes = 'A5'
    ws.auto_filter.ref = f'A4:{last_col_letter}{last_row}'


def export_reporte_xlsx(request):
    from activo.schema.auth_helper import get_authenticated_user_from_request
    if not get_authenticated_user_from_request(request):
        return JsonResponse({'error': 'Autenticación requerida'}, status=401)
    if request.method != 'POST':
        return JsonResponse({'error': 'Método no permitido'}, status=405)

    try:
        payload = json.loads(request.body.decode('utf-8'))
        tipo = payload.get('tipo', 'reporte')
        titulo = payload.get('titulo', 'Reporte de Activos Fijos')
        kpis = payload.get('kpis', [])
        resumenes = payload.get('resumenes', [])
        headers = payload.get('headers', [])
        rows = payload.get('rows', [])

        wb = Workbook()
        _build_resumen_sheet(wb, titulo, kpis, resumenes, len(rows))
        _build_detalle_sheet(wb, titulo, headers, rows)

        buffer = io.BytesIO()
        wb.save(buffer)
        buffer.seek(0)

        fecha_str = datetime.now().strftime('%Y-%m-%d')
        filename = f'Reporte_{tipo}_{fecha_str}.xlsx'
        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response
    except Exception:
        logger.exception("Error al generar reporte XLSX")
        return JsonResponse({'error': 'Error al generar el reporte XLSX.'}, status=500)
