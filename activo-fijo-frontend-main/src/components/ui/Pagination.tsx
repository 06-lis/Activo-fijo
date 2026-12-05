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
}: PaginationProps) {
  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / porPagina));
  const paginaActual = Math.min(Math.max(1, pagina), totalPaginas);

  if (totalPaginas <= 1) return null;

  return (
    <div className="pagination">
      <span>
        Página {paginaActual} de {totalPaginas} ({totalRegistros} registros)
      </span>
      <div className="pagination-controls">
        <button
          type="button"
          className="pagination-btn"
          onClick={() => onPaginaChange(Math.max(1, paginaActual - 1))}
          disabled={paginaActual === 1}
        >
          &laquo; Anterior
        </button>
        <button
          type="button"
          className="pagination-btn"
          onClick={() => onPaginaChange(Math.min(totalPaginas, paginaActual + 1))}
          disabled={paginaActual === totalPaginas}
        >
          Siguiente &raquo;
        </button>
      </div>
    </div>
  );
}
