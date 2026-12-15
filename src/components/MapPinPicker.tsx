import { useEffect, useRef } from 'react';
import L from 'leaflet';

interface MapPinPickerProps {
  lat: number;
  lng: number;
  zoom?: number;
  height?: number;
  interactive?: boolean;
  onChange?: (lat: number, lng: number) => void;
}

const PIN_ICON = L.divIcon({
  className: 'custom-civic-pin',
  html: `<div style="width:24px;height:24px;border-radius:50% 50% 50% 0;background:#1d4ed8;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);transform:rotate(-45deg);"></div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 24],
});

export function MapPinPicker({
  lat,
  lng,
  zoom = 15,
  height = 220,
  interactive = true,
  onChange,
}: MapPinPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom,
      zoomControl: true,
      dragging: interactive,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([lat, lng], {
      icon: PIN_ICON,
      draggable: interactive,
    }).addTo(map);

    if (interactive) {
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onChangeRef.current?.(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
      });
      map.on('click', (e: L.LeafletMouseEvent) => {
        marker.setLatLng(e.latlng);
        onChangeRef.current?.(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      });
    }

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    markerRef.current.setLatLng([lat, lng]);
    mapRef.current.setView([lat, lng], zoom, { animate: true });
  }, [lat, lng, zoom]);

  return <div ref={containerRef} style={{ width: '100%', height: `${height}px` }} />;
}
