import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/* Map of route path → page title */
const PAGE_TITLES: Record<string, string> = {
  '/':                       'Inicio',
  '/dashboard':              'Inicio',
  '/ingresos':               'Ingresos',
  '/activos':                'Activos Fijos',
  '/asignaciones':           'Asignaciones',
  '/transferencias':         'Transferencias',
  '/bajas':                  'Bajas de Activos',
  '/vehiculos':              'Flota de Vehículos',
  '/inmuebles':              'Inmuebles',
  '/mis-activos':            'Mis Activos',
  '/depreciaciones':         'Depreciaciones',
  '/revaluos':               'Revalúos',
  '/ufvs':                   'Tasas UFV',
  '/adquisiciones':          'Adquisiciones',
  '/reportes':               'Reportes',
  '/gestionar-incidencias':  'Gestión de Incidencias',
  '/devoluciones':           'Devoluciones',
  '/certificado-liberacion': 'Certificado de Liberación',
  '/logs':                   'Bitácora de Auditoría',
  '/usuarios':               'Usuarios del Sistema',
  '/roles':                  'Roles y Permisos',
  '/grupos':                 'Grupos de Activos',
  '/oficinas':               'Oficinas / Dependencias',
  '/proveedores':            'Proveedores',
  '/marcas':                 'Marcas y Modelos',
  '/especificaciones':       'Materiales, Partes y Unidades',
  '/catalogos':              'Otros Catálogos y Parámetros',
  '/condiciones':            'Condiciones',
  '/estados':                'Estados de Activo',
  '/unidades':               'Unidades de Medida',
  '/gestiones':              'Gestiones Fiscales',
  '/partes':                 'Partes / Componentes',
  '/tipos':                  'Tipos de Activo',
  '/materiales':             'Tipos de Material',
  '/funciones':              'Funciones Administrativas',
};

const PAGE_DESCRIPTIONS: Record<string, string> = {
  '/':                       'Resumen general y estado actual de los activos fijos.',
  '/dashboard':              'Resumen general y estado actual de los activos fijos.',
  '/ingresos':               'Permite registrar el ingreso de nuevos bienes a la institución.',
  '/activos':                'Permite generar, consultar y administrar los activos registrados.',
  '/asignaciones':           'Permite asignar activos a responsables y unidades.',
  '/transferencias':         'Permite trasladar activos entre responsables y ubicaciones.',
  '/bajas':                  'Permite registrar la baja o retiro formal de bienes.',
  '/vehiculos':              'Permite gestionar ficha técnica, SOAT, ITV y conductor de vehículos.',
  '/inmuebles':              'Permite registrar datos catastrales e inspección técnica (I.T.E.) de inmuebles.',
  '/mis-activos':            'Permite consultar los bienes asignados bajo tu custodia actual.',
  '/reportes':               'Permite generar y exportar reportes e inventarios del sistema.',
  '/gestionar-incidencias':  'Permite revisar y dar seguimiento a fallas o novedades reportadas.',
  '/devoluciones':           'Permite registrar y verificar la devolución de activos asignados.',
  '/certificado-liberacion': 'Permite emitir certificados de liberación de bienes.',
  '/logs':                   'Permite consultar el historial de cambios y acciones del sistema.',
  '/usuarios':               'Permite administrar cuentas, empleados y accesos al sistema.',
  '/roles':                  'Permite configurar roles y permisos de acceso por módulo.',
  '/grupos':                 'Permite clasificar los bienes contables y definir su vida útil.',
  '/oficinas':               'Permite administrar campus, edificios, unidades y su ubicación GPS.',
  '/proveedores':            'Permite registrar y administrar empresas proveedoras de bienes.',
  '/marcas':                 'Permite gestionar el catálogo de marcas y modelos de activos.',
  '/especificaciones':       'Permite administrar materiales, partes y unidades de medida.',
  '/catalogos':              'Permite configurar estados, condiciones, tipos y gestiones fiscales.',
};

interface TopbarProps {
  onLogout: () => void;
}

export default function Topbar({ onLogout }: TopbarProps) {
  const { user } = useAuth();
  const location = useLocation();
  const title = PAGE_TITLES[location.pathname] ?? 'Sistema de Activos Fijos';
  const description = PAGE_DESCRIPTIONS[location.pathname] ?? '';

  return (
    <header className="topbar">
      <div className="topbar-left" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
        <h2 className="topbar-title" style={{ margin: 0, lineHeight: 1.2 }}>{title}</h2>
        {description && (
          <span style={{ fontSize: '0.76rem', color: '#e2e8f0', fontWeight: 400, lineHeight: 1.2 }}>
            {description}
          </span>
        )}
      </div>
      <div className="topbar-right">
        <div className="topbar-user">
          <span className="topbar-user-icon">&#9689;</span>
          <span className="topbar-user-email">{user?.email}</span>
        </div>
        <button className="topbar-logout-btn" onClick={onLogout}>
          Cerrar Sesión
        </button>
      </div>
    </header>
  );
}
