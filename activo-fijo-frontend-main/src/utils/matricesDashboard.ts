
type Fila = (string | number | null)[];

export interface Matriz {
  titulo: string;
  encabezados: string[];
  filas: Fila[];
  porcentajes?: number[];
  monetarias?: number[];
  barras?: number[];
}

const numero = (v: any): number =>
  Number.isFinite(Number(v)) ? Number(v) : 0;

const porcentaje = (a: number, b: number) =>
  b > 0 ? a / b : 0;

const grupoPrincipal = (activo: any): string => {
  let grupo = activo?.codGrupo;

  while (grupo?.codPadre) {
    grupo = grupo.codPadre;
  }

  return grupo
    ? `${grupo.codHijo || ''} - ${grupo.desGrupo || 'Sin descripción'}`
    : 'Sin clasificación';
};

// MATRIZ OPERATIVA

export function matrizOperativa(
  activos?: any[],
  ingresos?: any[],
  asignaciones?: any[]
): Matriz {
  const filas: Fila[] = [];

  const agregar = (
    nombre: string,
    registros: any[],
    condicion: (r: any) => boolean
  ) => {
    const total = registros.length;
    const vigentes = registros.filter(condicion).length;

    filas.push([
      nombre,
      total,
      vigentes,
      total - vigentes,
      porcentaje(vigentes, total)
    ]);
  };

  if (activos) {
    agregar('Activos fijos', activos, a => a.aB !== 'B');
  }

  if (ingresos) {
    agregar('Ingresos', ingresos,
      i => i.estado === 'A' || i.estado === '1');
  }

  if (asignaciones) {
    agregar('Asignaciones', asignaciones,
      a => a.estado === 'A');
  }

  return {
    titulo: 'MATRIZ DE CONTROL OPERATIVO',
    encabezados: [
      'Indicador', 'Total', 'Activos / vigentes',
      'Otros estados', '% Vigentes'
    ],
    filas,
    porcentajes: [5],
    barras: [5]
  };
}

// MATRIZ PATRIMONIAL

export function matrizActivos(activos: any[]): Matriz {
  const grupos = new Map<string, {
    vigentes: number;
    bajas: number;
    monto: number;
  }>();

  activos.forEach(a => {
    const nombre = grupoPrincipal(a);

    const g = grupos.get(nombre) || {
      vigentes: 0,
      bajas: 0,
      monto: 0
    };

    if (a.aB === 'B') {
      g.bajas++;
    } else {
      g.vigentes++;
      g.monto += numero(a.monto);
    }

    grupos.set(nombre, g);
  });

  const filas: Fila[] = Array.from(grupos.entries())
    .sort((a, b) =>
      (b[1].vigentes + b[1].bajas) -
      (a[1].vigentes + a[1].bajas))
    .map(([nombre, g]) => [
      nombre,
      g.vigentes,
      g.bajas,
      g.vigentes + g.bajas,
      porcentaje(g.vigentes + g.bajas, activos.length),
      g.monto
    ]);

  return {
    titulo: 'MATRIZ DE INVENTARIO PATRIMONIAL',
    encabezados: [
      'Grupo principal', 'Vigentes', 'Bajas',
      'Total', '% Participación', 'Valor vigente (Bs.)'
    ],
    filas,
    porcentajes: [5],
    monetarias: [6],
    barras: [5]
  };
}

// MATRIZ MENSUAL DE INGRESOS

export function matrizIngresos(ingresos: any[]): Matriz {
  const gestiones = new Map<string, number[]>();

  ingresos.forEach(i => {
    const fecha = String(i.fechaRecep || '');
    const gestion = String(
      i.gestion || fecha.slice(0, 4) || 'Sin gestión'
    );

    const mes = /^\d{4}-\d{2}-\d{2}$/.test(fecha)
      ? Number(fecha.slice(5, 7))
      : 0;

    const meses = gestiones.get(gestion) ||
      Array(13).fill(0);

    meses[mes >= 1 && mes <= 12 ? mes - 1 : 12]++;

    gestiones.set(gestion, meses);
  });

  const filas: Fila[] = Array.from(gestiones.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([gestion, meses]) => [
      gestion,
      ...meses,
      meses.reduce((a, b) => a + b, 0)
    ]);

  return {
    titulo: 'MATRIZ MENSUAL DE RECEPCIÓN DE INGRESOS',
    encabezados: [
      'Gestión', 'Ene', 'Feb', 'Mar', 'Abr',
      'May', 'Jun', 'Jul', 'Ago', 'Sep',
      'Oct', 'Nov', 'Dic', 'Sin fecha', 'Total'
    ],
    filas,
    barras: [15]
  };
}

// MATRIZ DE ASIGNACIONES POR OFICINA

export function matrizAsignaciones(
  asignaciones: any[]
): Matriz {
  const oficinas = new Map<string, {
    activas: number;
    otras: number;
  }>();

  asignaciones.forEach(a => {
    const o = a.codOfic;

    const nombre = o
      ? `[${o.codOfic}] ${o.desDpto}`
      : 'Sin oficina';

    const registro = oficinas.get(nombre) || {
      activas: 0,
      otras: 0
    };

    if (a.estado === 'A') {
      registro.activas++;
    } else {
      registro.otras++;
    }

    oficinas.set(nombre, registro);
  });

  const filas: Fila[] = Array.from(oficinas.entries())
    .sort((a, b) => b[1].activas - a[1].activas)
    .map(([nombre, r]) => [
      nombre,
      r.activas,
      r.otras,
      r.activas + r.otras,
      porcentaje(r.activas, r.activas + r.otras)
    ]);

  return {
    titulo: 'MATRIZ DE ASIGNACIONES POR OFICINA',
    encabezados: [
      'Oficina', 'Activas', 'Otros estados',
      'Total', '% Activas'
    ],
    filas,
    porcentajes: [5],
    barras: [5]
  };
}

// MATRIZ FINANCIERA

export function matrizDepreciaciones(
  depreciaciones: any[]
): Matriz {
  const grupos = new Map<string, {
    cantidad: number;
    adquisicion: number;
    acumulada: number;
    neto: number;
  }>();

  depreciaciones.forEach(d => {
    const nombre = grupoPrincipal(d.nroActivo);

    const g = grupos.get(nombre) || {
      cantidad: 0,
      adquisicion: 0,
      acumulada: 0,
      neto: 0
    };

    g.cantidad++;
    g.adquisicion += numero(d.nroActivo?.monto);
    g.acumulada += numero(d.acumulada);
    g.neto += numero(d.valorActual);

    grupos.set(nombre, g);
  });

  const filas: Fila[] = Array.from(grupos.entries())
    .sort((a, b) => b[1].adquisicion - a[1].adquisicion)
    .map(([nombre, g]) => [
      nombre,
      g.cantidad,
      g.adquisicion,
      g.acumulada,
      g.neto,
      porcentaje(g.acumulada, g.adquisicion)
    ]);

  return {
    titulo: 'MATRIZ DE DEPRECIACIÓN REGISTRADA',
    encabezados: [
      'Grupo principal', 'Bienes con depreciación',
      'Adquisición (Bs.)', 'Acumulada (Bs.)',
      'Valor neto (Bs.)', '% Depreciación'
    ],
    filas,
    monetarias: [3, 4, 5],
    porcentajes: [6],
    barras: [6]
  };
}

// MATRIZ DE BAJAS

export function matrizBajas(bajas: any[]): Matriz {
  const motivos = new Map<string, {
    cantidad: number;
    valor: number;
  }>();

  bajas.forEach(b => {
    const motivo = String(b.motivo || 'Sin motivo');
    const fecha = String(b.fechaBajaEf || b.fechaBajaTe || '');
    const periodo = fecha.slice(0, 7) || 'Sin fecha';
    const clave = `${periodo}|${motivo}`;

    const g = motivos.get(clave) || {
      cantidad: 0,
      valor: 0
    };

    g.cantidad++;
    g.valor += numero(b.valorFinal);

    motivos.set(clave, g);
  });

  const filas: Fila[] = Array.from(motivos.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([clave, g]) => [
      ...clave.split('|'),
      g.cantidad,
      g.valor,
      porcentaje(g.cantidad, bajas.length)
    ]);

  return {
    titulo: 'MATRIZ DE BAJAS POR PERÍODO Y MOTIVO',
    encabezados: [
      'Período', 'Motivo registrado', 'Cantidad',
      'Valor final (Bs.)', '% Participación'
    ],
    filas,
    monetarias: [4],
    porcentajes: [5],
    barras: [5]
  };
}
