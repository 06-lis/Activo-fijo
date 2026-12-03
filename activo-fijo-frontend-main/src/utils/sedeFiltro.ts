/**
 * Extrae el prefijo de Sede (Nivel 1) de un código de oficina (ej. "3-02-01" -> "3").
 */
export function getSedePrefix(codDpto?: string | null): string {
  if (!codDpto) return '';
  return String(codDpto).trim().split('-')[0].toUpperCase();
}

/**
 * Determina si un responsable/empleado pertenece jerárquicamente a la oficina destino
 * (acepta Nivel 1 como "3", Nivel 2 como "2-01", o Nivel 3 exacto como "2-01-02").
 */
export function responsablePerteneceAOficina(
  responsable: any,
  oficinaDestino: any
): boolean {
  const destCode = String(oficinaDestino?.codDpto || '').trim().toUpperCase();
  const empCode = String(responsable?.codEmp?.codOfic?.codDpto || '').trim().toUpperCase();
  if (!destCode || !empCode) return false;
  return destCode === empCode || destCode.startsWith(`${empCode}-`);
}

/**
 * Filtra la lista de responsables priorizando los asignados a la oficina/facultad/sede
 * de oficinaDestino (Nivel 3 -> Nivel 2 -> Nivel 1). Si no hay ninguno, devuelve todos.
 */
export function filtrarResponsablesPorSede(
  todosResponsables: any[],
  oficinaDestino: any,
  mostrarTodos = false
): { lista: any[]; filtradoPorSede: boolean; sedeNombre: string } {
  if (!todosResponsables || !oficinaDestino || mostrarTodos) {
    return { lista: todosResponsables || [], filtradoPorSede: false, sedeNombre: '' };
  }

  // 1. Coincidencia jerárquica exacta (Nivel 3, Nivel 2 o Nivel 1 asignado al empleado)
  const porJerarquia = todosResponsables.filter((r) =>
    responsablePerteneceAOficina(r, oficinaDestino)
  );
  if (porJerarquia.length > 0) {
    return {
      lista: porJerarquia,
      filtradoPorSede: true,
      sedeNombre: oficinaDestino.desDpto || oficinaDestino.codDpto,
    };
  }

  // 2. Respaldo por Sede (Nivel 1) si nadie coincidió más específicamente
  const targetPrefix = getSedePrefix(oficinaDestino?.codDpto);
  const porSede = targetPrefix
    ? todosResponsables.filter(
        (r) => getSedePrefix(r?.codEmp?.codOfic?.codDpto) === targetPrefix
      )
    : [];
  if (porSede.length > 0) {
    let root = oficinaDestino;
    while (root?.codPadre) {
      root = root.codPadre;
    }
    return {
      lista: porSede,
      filtradoPorSede: true,
      sedeNombre: root?.desDpto || `Sede ${targetPrefix}`,
    };
  }

  return { lista: todosResponsables, filtradoPorSede: false, sedeNombre: '' };
}
