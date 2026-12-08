import React from 'react';

type Opcion = { value: string; label: string };
type Criterio = Opcion & { placeholder?: string; tipo?: 'text' | 'date'; opciones?: Opcion[] };
type Props = {
  valor: string;
  onCambio: (valor: string) => void;
  criterios?: Criterio[];
  campo?: string;
  onCampo?: (campo: string) => void;
  placeholder?: string;
  onLimpiar?: () => void;
  ancho?: string;
};
const entrada: React.CSSProperties = { flex: 1, minWidth: 0, width: '100%', height: '100%', padding: '0 10px', border: 'none', borderRadius: 0, background: '#ffffff', color: '#17365d', fontSize: '14px', boxSizing: 'border-box', margin: 0, boxShadow: 'none' };
export default function BuscadorInteligente({ valor, onCambio, placeholder = 'Buscar...', onLimpiar, ancho = '390px' }: Props) {
  return (
    <div role="search" style={{ display: 'flex', alignItems: 'center', width: ancho, maxWidth: '100%', height: '40px', background: '#ffffff', border: '1px solid #94a9bf', borderRadius: '4px', boxSizing: 'border-box', flex: `0 1 ${ancho}` }}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" style={{ marginLeft: 12, flexShrink: 0 }}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
      <input autoComplete="off" aria-label="Buscar" type="text" placeholder={placeholder} value={valor} onChange={e => onCambio(e.target.value)} style={entrada} />
      <button type="button" title="Limpiar búsqueda" aria-label="Limpiar búsqueda" onClick={() => onLimpiar ? onLimpiar() : onCambio('')} style={{ width: '32px', height: '100%', flexShrink: 0, border: 'none', borderRadius: '0 3px 3px 0', background: '#ffffff', color: '#64748b', fontSize: '20px', cursor: 'pointer', padding: 0, margin: 0 }}>×</button>
    </div>
  );
}

export function coincideBusqueda(campos: Record<string, unknown>, campo: string, valor: string): boolean {
  const normalizar = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const q = normalizar(valor);
  return !q || (campo === 'todos' ? Object.values(campos) : [campos[campo]]).some(v => normalizar(v).includes(q));
}
