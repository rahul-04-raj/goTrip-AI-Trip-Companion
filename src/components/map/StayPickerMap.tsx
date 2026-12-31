"use client";

import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import type { StayBase } from "@/types/trip";

interface StayPickerMapProps {
  centerLat: number;
  centerLng: number;
  areas: StayBase[];
  selectedAreaIndex: number;
  hoveredAreaIndex?: number | null;
  onSelectArea: (index: number) => void;
}

export function StayPickerMap({
  centerLat,
  centerLng,
  areas,
  selectedAreaIndex,
  hoveredAreaIndex,
  onSelectArea,
}: StayPickerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [centerLng, centerLat],
      zoom: 12.2,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [centerLat, centerLng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const bounds = new maplibregl.LngLatBounds();

    areas.forEach((area, idx) => {
      const isSelected = idx === selectedAreaIndex;
      const isHovered = idx === hoveredAreaIndex;

      // Hotel sub-pins for active area
      if (isSelected) {
        for (const h of area.nearbyHotels) {
          const pin = document.createElement("div");
          pin.className =
            "h-3 w-3 rounded-full border-2 border-white bg-ink shadow-sm";
          pin.title = h.name;
          const hm = new maplibregl.Marker({ element: pin })
            .setLngLat([h.lng, h.lat])
            .addTo(map);
          markersRef.current.push(hm);
          bounds.extend([h.lng, h.lat]);
        }
      }

      // Main neighborhood pill marker
      const el = document.createElement("button");
      el.type = "button";
      el.className =
        "cursor-pointer whitespace-nowrap rounded-full border-2 px-3 py-1 font-sans text-[12px] font-semibold shadow-md transition-all duration-150";
      el.style.borderColor = "#FFFFFF";
      el.style.backgroundColor = isSelected ? "#0F766E" : isHovered ? "#115E59" : "#FFFFFF";
      el.style.color = isSelected || isHovered ? "#FFFFFF" : "#1C1917";
      el.style.transform = isSelected ? "scale(1.08)" : isHovered ? "scale(1.04)" : "scale(1)";
      el.style.zIndex = isSelected ? "20" : isHovered ? "15" : "5";
      el.textContent = `${idx + 1}. ${area.name}`;
      el.addEventListener("click", () => onSelectArea(idx));

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([area.lng, area.lat])
        .addTo(map);
      markersRef.current.push(marker);
      bounds.extend([area.lng, area.lat]);
    });

    if (!bounds.isEmpty() && areas.length > 0) {
      map.fitBounds(bounds, { padding: 80, maxZoom: 14, duration: 550 });
    }
  }, [areas, selectedAreaIndex, hoveredAreaIndex, onSelectArea]);

  return (
    <div className="relative h-full w-full bg-surface-subtle">
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-3 rounded-full border border-border bg-surface/95 px-3 py-1.5 text-[11.5px] font-medium text-ink-secondary shadow-sm backdrop-blur-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-brand" />
          Selected zone
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-ink" />
          Mapped hotels
        </span>
      </div>
    </div>
  );
}
