import React, { useEffect } from 'react';

interface PaginationBarProps {
  paginaActual: number;
  totalPaginas: number;
  totalRegistros: number;
  mostrando?: number;
  etiqueta?: string;
  onPageChange: (nuevaPagina: number) => void;
  siempreVisible?: boolean;
}

export default function PaginationBar({
  paginaActual,
  totalPaginas,
  totalRegistros,
  mostrando,
  etiqueta = 'registros',
  onPageChange,
  siempreVisible = false,
}: PaginationBarProps) {
  const totalPagsSegura = Math.max(1, totalPaginas);
  const paginaSegura = Math.min(Math.max(1, paginaActual), totalPagsSegura);

  useEffect(() => {
    if (totalPagsSegura <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight' && paginaSegura < totalPagsSegura) {
        onPageChange(paginaSegura + 1);
      } else if (e.key === 'ArrowLeft' && paginaSegura > 1) {
        onPageChange(paginaSegura - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paginaSegura, totalPagsSegura, onPageChange]);

  if (!siempreVisible && totalPagsSegura <= 1) return null;

  return (
    <div
      style={{
        width: '100%',
        boxSizing: 'border-box',
        marginTop: '14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '10px',
        background: '#ffffff',
        border: '1px solid #cbd5e1',
        borderRadius: '8px',
        padding: '10px 16px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      }}
    >
      <span style={{ color: '#475569', fontSize: '0.84rem', fontWeight: 600 }}>
        Página {paginaSegura} de {totalPagsSegura}
        {typeof mostrando === 'number'
          ? ` — Mostrando ${mostrando} de ${totalRegistros} ${etiqueta}`
          : ` — ${totalRegistros} ${etiqueta}`}{' '}

      </span>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, paginaSegura - 1))}
          disabled={paginaSegura <= 1}
          style={{
            padding: '8px 16px',
            borderRadius: '6px',
            border: '1px solid #94a3b8',
            background: paginaSegura <= 1 ? '#f1f5f9' : '#ffffff',
            color: paginaSegura <= 1 ? '#94a3b8' : '#1e293b',
            fontSize: '0.84rem',
            fontWeight: 700,
            cursor: paginaSegura <= 1 ? 'not-allowed' : 'pointer',
          }}
        >
          &laquo; Anterior
        </button>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPagsSegura, paginaSegura + 1))}
          disabled={paginaSegura >= totalPagsSegura}
          style={{
            padding: '8px 16px',
            borderRadius: '6px',
            border: 'none',
            background: paginaSegura >= totalPagsSegura ? '#cbd5e1' : '#1a3c6e',
            color: '#ffffff',
            fontSize: '0.84rem',
            fontWeight: 700,
            cursor: paginaSegura >= totalPagsSegura ? 'not-allowed' : 'pointer',
          }}
        >
          Siguiente &raquo;
        </button>
      </div>
    </div>
  );
}
