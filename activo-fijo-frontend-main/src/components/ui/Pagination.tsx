
import React from 'react';

interface PaginationProps {
  pagina: number;
  totalRegistros: number;
  porPagina: number;
  onPaginaChange: (pagina: number) => void;
  onPorPaginaChange?: (cantidad: number) => void;
  opciones?: number[];
}

export default function Pagination({
  pagina,
  totalRegistros,
  porPagina,
  onPaginaChange,
  onPorPaginaChange,
  opciones = [20, 30, 50]
}: PaginationProps) {
  const totalPaginas = Math.max(
    1,
    Math.ceil(totalRegistros / porPagina)
  );

  const paginaActual = Math.min(
    Math.max(1, pagina),
    totalPaginas
  );

  const inicio = Math.max(
    1,
    Math.min(paginaActual - 2, totalPaginas - 4)
  );

  const paginas = Array.from(
    { length: Math.min(5, totalPaginas) },
    (_, i) => inicio + i
  );

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      width: '100%',
      boxSizing: 'border-box',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: '12px',
      padding: '12px',
      background: '#f8fafc',
      borderTop: '1px solid #cbd5e1'
    }}>

      <div style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px',
        flex: '1 1 0'
      }}>
        <span>
          Página {paginaActual} de {totalPaginas}
          {' · '}{totalRegistros} registros
        </span>

        {onPorPaginaChange && (
          <select
            aria-label="Registros por página"
            value={porPagina}
            onChange={e => {
              onPorPaginaChange(Number(e.target.value));
              onPaginaChange(1);
            }}
          >
            {opciones.map(n => (
              <option key={n} value={n}>
                {n} registros
              </option>
            ))}
          </select>
        )}
      </div>

      <div style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '5px',
        justifyContent: 'center'
      }}>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={paginaActual === 1}
          onClick={() => onPaginaChange(paginaActual - 1)}
        >
          Anterior
        </button>

        {paginas.map(n => (
          <button
            type="button"
            key={n}
            className={
              n === paginaActual
                ? 'btn btn-primary'
                : 'btn btn-secondary'
            }
            aria-current={n === paginaActual ? 'page' : undefined}
            onClick={() => onPaginaChange(n)}
          >
            {n}
          </button>
        ))}

        <button
          type="button"
          className="btn btn-secondary"
          disabled={paginaActual === totalPaginas}
          onClick={() => onPaginaChange(paginaActual + 1)}
        >
          Siguiente
        </button>
      </div>

      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        flex: '1 1 0',
        justifyContent: 'flex-end'
      }}>
        <span>Ir a:</span>

        <select
          aria-label="Ir a página"
          value={paginaActual}
          onChange={e => onPaginaChange(Number(e.target.value))}
        >
          {Array.from({ length: totalPaginas }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              Página {i + 1}
            </option>
          ))}
        </select>
      </div>

    </div>
  );
}
