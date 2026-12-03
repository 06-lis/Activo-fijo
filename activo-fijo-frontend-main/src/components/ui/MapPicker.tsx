import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface MapPickerProps {
  lat: number;
  lng: number;
  interactive?: boolean;
  height?: number;
  label?: string;
  originLat?: number | null;
  originLng?: number | null;
  routeCoords?: [number, number][];
  onSelect?: (lat: number, lng: number) => void;
}

const DEFAULT_LAT = -17.7760;
const DEFAULT_LNG = -63.1955;

export default function MapPicker({
  lat,
  lng,
  interactive = false,
  height = 240,
  label,
  originLat,
  originLng,
  routeCoords,
  onSelect,
}: MapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const originMarkerRef = useRef<L.CircleMarker | null>(null);
  const routeLayerRef = useRef<L.Polyline | null>(null);
  const tileLayerRef = useRef<L.Layer | null>(null);
  const [capa, setCapa] = useState<'satelite' | 'calles'>('calles');
  const [busquedaMapa, setBusquedaMapa] = useState('');
  const [buscando, setBuscando] = useState(false);

  const validLat = !isNaN(lat) && lat !== 0 ? lat : DEFAULT_LAT;
  const validLng = !isNaN(lng) && lng !== 0 ? lng : DEFAULT_LNG;

  const buscarEnMapa = async () => {
    const q = busquedaMapa.trim();
    if (!q) return;
    setBuscando(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q + ' Santa Cruz Bolivia')}`;
      const res = await fetch(url);
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const nextLat = Number(parseFloat(data[0].lat).toFixed(6));
        const nextLng = Number(parseFloat(data[0].lon).toFixed(6));
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([nextLat, nextLng]);
          mapRef.current.setView([nextLat, nextLng], 18);
        }
        if (interactive && onSelect) {
          onSelect(nextLat, nextLng);
        }
      } else {
        alert('No se encontró ese lugar en el mapa. Intenta con otro nombre o haz clic directo en el mapa.');
      }
    } catch {
      alert('No se pudo consultar el buscador de mapas.');
    } finally {
      setBuscando(false);
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [validLat, validLng],
      zoom: 18,
      maxZoom: 21,
    });

    const calles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxNativeZoom: 19,
      maxZoom: 21,
    });
    calles.addTo(map);
    tileLayerRef.current = calles;

    const marker = L.circleMarker([validLat, validLng], {
      radius: 9,
      fillColor: '#dc2626',
      color: '#ffffff',
      weight: 3,
      opacity: 1,
      fillOpacity: 0.95,
    }).addTo(map);

    if (label) {
      marker.bindTooltip(label, { permanent: false, direction: 'top' });
    }

    if (interactive && onSelect) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        const nextLat = Number(e.latlng.lat.toFixed(6));
        const nextLng = Number(e.latlng.lng.toFixed(6));
        marker.setLatLng([nextLat, nextLng]);
        onSelect(nextLat, nextLng);
      });
    }

    mapRef.current = map;
    markerRef.current = marker;

    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      originMarkerRef.current = null;
      routeLayerRef.current = null;
      tileLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Actualizar capa (Calles OSM vs Satélite con etiquetas)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    if (capa === 'satelite') {
      const satBase = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Esri World Imagery', maxNativeZoom: 17, maxZoom: 21 }
      );
      const roadsLabels = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Esri Reference', maxNativeZoom: 17, maxZoom: 21 }
      );
      const placesLabels = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { attribution: 'Esri Places', maxNativeZoom: 17, maxZoom: 21 }
      );
      const group = L.layerGroup([satBase, roadsLabels, placesLabels]);
      group.addTo(map);
      tileLayerRef.current = group;
    } else {
      const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
        maxNativeZoom: 19,
        maxZoom: 21,
      });
      osmLayer.addTo(map);
      tileLayerRef.current = osmLayer;
    }
  }, [capa]);

  // Mover marcador cuando cambian las coordenadas
  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
      markerRef.current.setLatLng([lat, lng]);
      if (!routeCoords || routeCoords.length === 0) {
        mapRef.current.setView([lat, lng], mapRef.current.getZoom());
      }
    }
  }, [lat, lng, routeCoords]);

  // Dibujar origen y línea de ruta cuando estén disponibles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (originMarkerRef.current) {
      map.removeLayer(originMarkerRef.current);
      originMarkerRef.current = null;
    }
    if (routeLayerRef.current) {
      map.removeLayer(routeLayerRef.current);
      routeLayerRef.current = null;
    }

    if (originLat != null && originLng != null) {
      const originMarker = L.circleMarker([originLat, originLng], {
        radius: 8,
        fillColor: '#2563eb',
        color: '#ffffff',
        weight: 3,
        opacity: 1,
        fillOpacity: 0.95,
      }).addTo(map);
      originMarker.bindTooltip('Tu ubicación', { permanent: false, direction: 'top' });
      originMarkerRef.current = originMarker;
    }

    if (routeCoords && routeCoords.length > 1) {
      const poly = L.polyline(routeCoords, {
        color: '#2563eb',
        weight: 5,
        opacity: 0.85,
      }).addTo(map);
      routeLayerRef.current = poly;
      map.fitBounds(poly.getBounds(), { padding: [24, 24] });
    } else if (originLat != null && originLng != null && !isNaN(lat) && !isNaN(lng)) {
      const bounds = L.latLngBounds([
        [originLat, originLng],
        [lat, lng],
      ]);
      map.fitBounds(bounds, { padding: [24, 24] });
    }
  }, [originLat, originLng, routeCoords, lat, lng]);

  return (
    <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', overflow: 'hidden', background: '#f8fafc' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '6px 10px',
          background: '#f1f5f9',
          borderBottom: '1px solid #e2e8f0',
          fontSize: '11px',
        }}
      >
        <span style={{ fontWeight: 700, color: '#1e293b' }}>
          {interactive ? 'Haz clic en el mapa para ajustar el punto' : 'Ubicación en Mapa'}
        </span>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button
            type="button"
            onClick={() => setCapa('calles')}
            style={{
              padding: '3px 8px',
              borderRadius: '4px',
              border: '1px solid #cbd5e1',
              fontSize: '10.5px',
              fontWeight: 700,
              cursor: 'pointer',
              background: capa === 'calles' ? '#1a3c6e' : '#ffffff',
              color: capa === 'calles' ? '#ffffff' : '#334155',
            }}
          >
            Calles (OSM)
          </button>
          <button
            type="button"
            onClick={() => setCapa('satelite')}
            style={{
              padding: '3px 8px',
              borderRadius: '4px',
              border: '1px solid #cbd5e1',
              fontSize: '10.5px',
              fontWeight: 700,
              cursor: 'pointer',
              background: capa === 'satelite' ? '#1a3c6e' : '#ffffff',
              color: capa === 'satelite' ? '#ffffff' : '#334155',
            }}
          >
            Satélite
          </button>
        </div>
      </div>
      {interactive && (
        <div style={{ display: 'flex', gap: '6px', padding: '6px 8px', background: '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
          <input
            type="text"
            value={busquedaMapa}
            onChange={e => setBusquedaMapa(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); buscarEnMapa(); } }}
            placeholder="Buscar facultad, módulo o calle (ej: UAGRM FICCT)..."
            style={{ flex: 1, padding: '4px 8px', fontSize: '11.5px', border: '1px solid #cbd5e1', borderRadius: '4px' }}
          />
          <button
            type="button"
            onClick={buscarEnMapa}
            disabled={buscando}
            style={{
              padding: '4px 10px',
              fontSize: '11px',
              fontWeight: 700,
              borderRadius: '4px',
              border: 'none',
              background: '#1a3c6e',
              color: '#ffffff',
              cursor: 'pointer',
            }}
          >
            {buscando ? '...' : 'Buscar'}
          </button>
        </div>
      )}
      <div ref={containerRef} style={{ width: '100%', height: `${height}px` }} />
    </div>
  );
}
