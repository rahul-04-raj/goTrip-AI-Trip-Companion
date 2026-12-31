"use client";

import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import type { StayBase, TripStop } from "@/types/trip";

interface TripMapProps {
  centerLat: number;
  centerLng: number;
  stops: TripStop[];
  stayBase?: StayBase;
  hoveredStopId?: string | null;
  selectedStopId?: string | null;
  onSelectStop?: (stopId: string) => void;
  onHoverStop?: (stopId: string | null) => void;
}

const ROUTE_SOURCE_ID = "gotrip-day-route";
const ROUTE_LAYER_ID = "gotrip-day-route-line";

export function TripMap({
  centerLat,
  centerLng,
  stops,
  stayBase,
  hoveredStopId,
  selectedStopId,
  onSelectStop,
  onHoverStop,
}: TripMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, { marker: maplibregl.Marker; el: HTMLButtonElement }>>(new Map());
  const stayMarkerRef = useRef<maplibregl.Marker | null>(null);
  const loadedRef = useRef(false);

  // Initialize map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [centerLng, centerLat],
      zoom: 12.5,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      loadedRef.current = true;
      map.addSource(ROUTE_SOURCE_ID, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#0F766E",
          "line-width": 2.5,
          "line-opacity": 0.72,
          "line-dasharray": [1.5, 1.5],
        },
      });
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach(({ marker }) => marker.remove());
      markersRef.current.clear();
      stayMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
    };
  }, [centerLat, centerLng]);

  // Sync markers and route polyline
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach(({ marker }) => marker.remove());
    markersRef.current.clear();
    stayMarkerRef.current?.remove();

    if (stayBase) {
      const stayEl = document.createElement("div");
      stayEl.className =
        "flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-ink text-white shadow-md";
      stayEl.title = `Base area: ${stayBase.name}`;
      stayEl.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>`;
      stayMarkerRef.current = new maplibregl.Marker({ element: stayEl })
        .setLngLat([stayBase.lng, stayBase.lat])
        .addTo(map);
    }

    const bounds = new maplibregl.LngLatBounds();
    const routeCoords: Array<[number, number]> = [];

    stops.forEach((stop, idx) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className =
        "flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-brand font-mono text-[11px] font-semibold text-white shadow-md transition-transform duration-150";
      const pinColor =
        stop.category === "adventure"
          ? "#0284C7"
          : stop.category === "nature"
          ? "#059669"
          : stop.category === "culture"
          ? "#4338CA"
          : stop.category === "food"
          ? "#E04F16"
          : "#0B6B63";
      el.style.backgroundColor = pinColor;
      el.textContent = String(idx + 1);
      el.title = `${idx + 1}. ${stop.name} (${stop.startTime})`;

      el.addEventListener("mouseenter", () => onHoverStop?.(stop.id));
      el.addEventListener("mouseleave", () => onHoverStop?.(null));
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectStop?.(stop.id);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map);

      markersRef.current.set(stop.id, { marker, el });
      bounds.extend([stop.lng, stop.lat]);

      if (stop.transitFromPrev?.geometry && stop.transitFromPrev.geometry.length > 1) {
        routeCoords.push(...stop.transitFromPrev.geometry);
      } else {
        routeCoords.push([stop.lng, stop.lat]);
      }
    });

    if (stayBase) bounds.extend([stayBase.lng, stayBase.lat]);

    const updateRoute = () => {
      const source = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (!source) return;
      if (stops.length < 2) {
        source.setData({ type: "FeatureCollection", features: [] });
        return;
      }
      source.setData({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: routeCoords },
      });
    };

    if (loadedRef.current) {
      updateRoute();
    } else {
      map.once("load", updateRoute);
    }

    if (!bounds.isEmpty() && stops.length > 0) {
      map.fitBounds(bounds, { padding: 64, maxZoom: 14.5, duration: 550 });
    }
  }, [stops, stayBase, onHoverStop, onSelectStop]);

  // Highlight hovered/selected pin
  useEffect(() => {
    markersRef.current.forEach(({ el }, id) => {
      const active = id === hoveredStopId || id === selectedStopId;
      el.style.transform = active ? "scale(1.28)" : "scale(1)";
      el.style.zIndex = active ? "20" : "1";
      el.style.boxShadow = active
        ? "0 0 0 4px rgba(15, 118, 110, 0.28), 0 6px 14px rgba(28,25,23,0.22)"
        : "0 2px 6px rgba(28,25,23,0.18)";
    });
  }, [hoveredStopId, selectedStopId]);

  return (
    <div className="relative h-full w-full bg-surface-subtle">
      <div ref={containerRef} className="h-full w-full" />
      {/* Clean floating legend */}
      <div className="pointer-events-none absolute bottom-4 left-4 flex flex-wrap items-center gap-3 rounded-full border border-border bg-surface/95 px-3.5 py-1.5 text-[11.5px] font-medium text-ink-secondary shadow-sm backdrop-blur-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-adventure" />
          Adventure
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-nature" />
          Nature
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-culture" />
          Heritage
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-accent" />
          Dining
        </span>
        {stayBase && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-ink" />
            Stay base
          </span>
        )}
      </div>
    </div>
  );
}
