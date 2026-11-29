export interface ActivoAgrupado {
  key: string;
  codInicio: string;
  codFin: string;
  codigoLabel: string;
  descripcion: string;
  grupo: string;
  cantidad: number;
}

function splitCode(code: string): { prefix: string; num: number | null } {
  const m = (code || '').match(/^(.*?)(\d+)$/);
  if (!m) return { prefix: code || '', num: null };
  const fullDigits = m[2];
  if (fullDigits.length >= 4) {
    const tail = fullDigits.slice(-4);
    const head = m[1] + fullDigits.slice(0, -4);
    return { prefix: head, num: parseInt(tail, 10) };
  }
  return { prefix: m[1], num: parseInt(fullDigits, 10) };
}

export function agruparActivosPorRango(
  items: Array<{ codActivo?: string; descripcion?: string; grupo?: string; cantidad?: number }>
): ActivoAgrupado[] {
  if (!items || items.length === 0) return [];

  const sorted = [...items].sort((a, b) => {
    const da = (a.descripcion || '').trim().toLowerCase();
    const db = (b.descripcion || '').trim().toLowerCase();
    if (da !== db) return da.localeCompare(db);
    return (a.codActivo || '').localeCompare(b.codActivo || '');
  });

  const result: ActivoAgrupado[] = [];

  for (const it of sorted) {
    const code = (it.codActivo || '').trim();
    const desc = (it.descripcion || 'Sin descripción').trim();
    const grp = (it.grupo || '').trim();
    const qty = it.cantidad && it.cantidad > 0 ? it.cantidad : 1;
    const { prefix, num } = splitCode(code);

    const last = result[result.length - 1];
    if (last && num !== null) {
      const lastSplit = splitCode(last.codFin);
      const sameDesc = last.descripcion.toLowerCase() === desc.toLowerCase();
      const sameGrp = last.grupo.toLowerCase() === grp.toLowerCase();
      const consecutive = lastSplit.num !== null && lastSplit.prefix === prefix && num === lastSplit.num + 1;

      if (sameDesc && sameGrp && consecutive && qty === 1) {
        last.codFin = code;
        last.cantidad += 1;
        last.codigoLabel = `${last.codInicio} — ${last.codFin}`;
        continue;
      }
    }

    result.push({
      key: `${code}_${result.length}`,
      codInicio: code,
      codFin: code,
      codigoLabel: code || '-',
      descripcion: desc,
      grupo: grp,
      cantidad: qty,
    });
  }

  return result;
}
