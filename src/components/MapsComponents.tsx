import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Layers, MapPin, Navigation, Search } from 'lucide-react';
import { formatINR, getVerificationCopy, type PropertyListing } from '../types.ts';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const INDIA_CENTER = { lat: 21.1458, lng: 79.0882 };

export const LandHubMapsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (!MAPS_API_KEY) {
    return <>{children}</>;
  }
  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['places', 'marker']}
      language="en"
      region="IN"
    >
      {children}
    </APIProvider>
  );
};

// ---- Marker + Anchored InfoWindow ----
const ExplorerMarker: React.FC<{
  property: PropertyListing;
  isSelected: boolean;
  onSelect: (property: PropertyListing) => void;
  onOpenDetail: (id: number) => void;
}> = ({ property, isSelected, onSelect, onOpenDetail }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const verification = getVerificationCopy(property.verificationStatus);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: property.lat, lng: property.lng }}
        onClick={() => onSelect(property)}
        title={property.title}
      >
        <div
          className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums shadow-md transition-transform ${
            isSelected
              ? 'scale-110 border-amber-500 bg-amber-600 text-white'
              : 'border-emerald-950/20 bg-emerald-950 text-white hover:scale-105'
          }`}
        >
          {formatINR(property.expectedPriceInr)}
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={270}
          onCloseClick={() => onSelect(property)}
        >
          <div className="space-y-2 p-1 text-emerald-950">
            <img
              src={property.images[0]}
              alt={property.title}
              referrerPolicy="no-referrer"
              className="h-28 w-full rounded-md object-cover"
            />
            <div className="text-[11px] font-medium text-emerald-900/70">
              {property.category} · {property.areaValue} {property.areaUnit}
            </div>
            <h4 className="text-sm font-semibold leading-snug text-emerald-950 line-clamp-2">
              {property.title}
            </h4>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold tabular-nums text-emerald-950">
                {formatINR(property.expectedPriceInr)}
              </span>
              <span
                className={
                  verification.tone === 'verified'
                    ? 'font-medium text-emerald-800'
                    : verification.tone === 'pending'
                      ? 'font-medium text-amber-800'
                      : 'text-emerald-950/60'
                }
              >
                {verification.label}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenDetail(property.id)}
              className="w-full rounded-md bg-emerald-950 py-1.5 text-xs font-medium text-white hover:bg-emerald-900"
            >
              View Land Parcel
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

// ---- Map Bounds Auto-Fitter ----
const MapCameraController: React.FC<{
  properties: PropertyListing[];
  focusedProperty: PropertyListing | null;
}> = ({ properties, focusedProperty }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (focusedProperty) {
      map.panTo({ lat: focusedProperty.lat, lng: focusedProperty.lng });
      if ((map.getZoom() ?? 5) < 9) {
        map.setZoom(10);
      }
      return;
    }
    if (properties.length === 1) {
      map.panTo({ lat: properties[0].lat, lng: properties[0].lng });
      map.setZoom(11);
    } else if (properties.length > 1 && typeof google !== 'undefined' && google.maps) {
      const bounds = new google.maps.LatLngBounds();
      for (const p of properties) {
        bounds.extend({ lat: p.lat, lng: p.lng });
      }
      map.fitBounds(bounds, 48);
    }
  }, [map, properties, focusedProperty]);

  return null;
};

export const LandExplorerMap: React.FC<{
  properties: PropertyListing[];
  selectedPropertyId: number | null;
  onSelectProperty: (id: number | null) => void;
  onOpenDetail: (id: number) => void;
}> = ({ properties, selectedPropertyId, onSelectProperty, onOpenDetail }) => {
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid' | 'terrain'>('roadmap');
  const selectedProp = properties.find((p) => p.id === selectedPropertyId) ?? null;

  if (!MAPS_API_KEY) {
    return (
      <div className="flex h-[520px] flex-col items-center justify-center rounded-xl border border-emerald-950/15 bg-emerald-50/40 p-6 text-center">
        <MapPin className="h-8 w-8 text-emerald-900/50" />
        <p className="mt-3 text-sm font-medium text-emerald-950">
          Google Maps key is required for interactive map display.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[520px] w-full overflow-hidden rounded-xl border border-emerald-950/15 bg-emerald-50/30">
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-lg border border-emerald-950/15 bg-white/95 p-1 shadow-sm backdrop-blur-xs">
        <Layers className="ml-1.5 h-3.5 w-3.5 text-emerald-950/60" />
        {(['roadmap', 'hybrid', 'terrain'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setMapType(t)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
              mapType === t
                ? 'bg-emerald-950 text-white'
                : 'text-emerald-950/70 hover:bg-emerald-950/5'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={INDIA_CENTER}
        defaultZoom={5}
        mapTypeId={mapType}
        gestureHandling="greedy"
        internalUsageAttributionIds={ATTRIBUTION_IDS}
        style={{ width: '100%', height: '100%' }}
      >
        <MapCameraController properties={properties} focusedProperty={selectedProp} />
        {properties.map((prop) => (
          <ExplorerMarker
            key={prop.id}
            property={prop}
            isSelected={selectedPropertyId === prop.id}
            onSelect={(p) =>
              onSelectProperty(selectedPropertyId === p.id ? null : p.id)
            }
            onOpenDetail={onOpenDetail}
          />
        ))}
      </GoogleMap>
    </div>
  );
};

// ---- Single Property Detail Location Map ----
export const PropertyLocationMap: React.FC<{
  lat: number;
  lng: number;
  title: string;
  address: string;
}> = ({ lat, lng, title, address }) => {
  const [mapType, setMapType] = useState<'hybrid' | 'roadmap' | 'terrain'>('hybrid');

  if (!MAPS_API_KEY) {
    return (
      <div className="flex h-80 items-center justify-center rounded-xl border border-emerald-950/15 bg-emerald-50/40 text-sm text-emerald-950/70">
        Coordinates: {lat.toFixed(4)}, {lng.toFixed(4)}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-emerald-950/70">
          <span className="font-mono tabular-nums">
            {lat.toFixed(5)}° N, {lng.toFixed(5)}° E
          </span>
          <span className="mx-2" aria-hidden="true">·</span>
          <span>{address}</span>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-emerald-950/15 bg-white p-1">
          {(['hybrid', 'roadmap', 'terrain'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setMapType(t)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                mapType === t
                  ? 'bg-emerald-950 text-white'
                  : 'text-emerald-950/70 hover:bg-emerald-950/5'
              }`}
            >
              {t === 'hybrid' ? 'Satellite' : t}
            </button>
          ))}
        </div>
      </div>

      <div className="h-80 w-full overflow-hidden rounded-xl border border-emerald-950/15">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          center={{ lat, lng }}
          zoom={14}
          mapTypeId={mapType}
          gestureHandling="cooperative"
          internalUsageAttributionIds={ATTRIBUTION_IDS}
          style={{ width: '100%', height: '100%' }}
        >
          <AdvancedMarker position={{ lat, lng }} title={title}>
            <Pin background="#0D3B26" borderColor="#C59B27" glyphColor="#FFFFFF" scale={1.2} />
          </AdvancedMarker>
        </GoogleMap>
      </div>
    </div>
  );
};

// ---- Places (New) Autocomplete Hook ----
function useIndianLocationAutocomplete(inputString: string) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const trimmed = inputString.trim();

  useEffect(() => {
    if (!placesLib) return;
    if (trimmed.length < 3) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    if (lastFetchedKeyRef.current === trimmed) return;
    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setIsLoading(true);
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        includedRegionCodes: ['IN'],
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions);
          setIsLoading(false);
        })
        .catch((err) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          console.error('Places autocomplete failed:', err);
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === trimmed) {
        lastFetchedKeyRef.current = null;
      }
    };
  }, [placesLib, trimmed]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
  }, []);

  return { suggestions, isLoading, resetSession };
}

// ---- Sell Your Land Map Location Picker ----
export const SellLocationPickerMap: React.FC<{
  lat: number;
  lng: number;
  onChangePosition: (coords: {
    lat: number;
    lng: number;
    formattedAddress?: string;
    state?: string;
    district?: string;
    city?: string;
    village?: string;
  }) => void;
}> = ({ lat, lng, onChangePosition }) => {
  const placesLib = useMapsLibrary('places');
  const [searchQuery, setSearchQuery] = useState('');
  const [mapType, setMapType] = useState<'hybrid' | 'roadmap'>('hybrid');
  const { suggestions, isLoading, resetSession } = useIndianLocationAutocomplete(searchQuery);

  const reverseLookup = async (nextLat: number, nextLng: number) => {
    try {
      const res = await fetch(`/api/geocode/reverse?lat=${nextLat}&lng=${nextLng}`);
      if (!res.ok) {
        onChangePosition({ lat: nextLat, lng: nextLng });
        return;
      }
      const data = await res.json();
      if (data.available) {
        onChangePosition({
          lat: nextLat,
          lng: nextLng,
          formattedAddress: data.formattedAddress,
          state: data.state,
          district: data.district,
          city: data.city,
          village: data.village,
        });
      } else {
        onChangePosition({ lat: nextLat, lng: nextLng });
      }
    } catch {
      onChangePosition({ lat: nextLat, lng: nextLng });
    }
  };

  const handleSelectSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion,
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    const place = suggestion.placePrediction.toPlace();
    try {
      await place.fetchFields({
        fields: ['location', 'formattedAddress'],
      });
      resetSession();
      setSearchQuery('');
      const loc = place.location;
      if (loc) {
        const nextLat = loc.lat();
        const nextLng = loc.lng();
        await reverseLookup(nextLat, nextLng);
      }
    } catch (err) {
      console.error('Failed to fetch place fields:', err);
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <div className="flex items-center gap-2 rounded-lg border border-emerald-950/20 bg-white px-3 py-2">
          <Search className="h-4 w-4 text-emerald-950/50" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search village, taluka, district, or highway landmark in India..."
            className="w-full text-sm text-emerald-950 outline-none placeholder:text-emerald-950/45"
          />
          {isLoading && (
            <span className="text-xs text-emerald-950/50 whitespace-nowrap">Searching</span>
          )}
        </div>

        {suggestions.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-emerald-950/15 bg-white shadow-lg">
            {suggestions.map((s) => {
              const pred = s.placePrediction;
              if (!pred) return null;
              return (
                <li key={pred.placeId || pred.text.text}>
                  <button
                    type="button"
                    onClick={() => void handleSelectSuggestion(s)}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-emerald-950 hover:bg-emerald-50"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-amber-700" />
                    <span className="truncate">{pred.text.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950/70">
        <span className="flex items-center gap-1.5">
          <Navigation className="h-3.5 w-3.5 text-emerald-800" />
          Click anywhere on the map to place your exact land parcel pin.
        </span>
        <div className="flex items-center gap-2">
          <span className="font-mono tabular-nums">
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </span>
          <button
            type="button"
            onClick={() => setMapType((m) => (m === 'hybrid' ? 'roadmap' : 'hybrid'))}
            className="rounded-md border border-emerald-950/15 px-2.5 py-1 font-medium text-emerald-950 hover:bg-emerald-950/5"
          >
            {mapType === 'hybrid' ? 'Switch to Road Map' : 'Switch to Satellite'}
          </button>
        </div>
      </div>

      {MAPS_API_KEY ? (
        <div className="h-72 w-full overflow-hidden rounded-xl border border-emerald-950/15">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            center={{ lat, lng }}
            zoom={12}
            mapTypeId={mapType}
            gestureHandling="greedy"
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            onClick={(ev) => {
              const ll = ev.detail.latLng;
              if (ll) {
                void reverseLookup(ll.lat, ll.lng);
              }
            }}
            style={{ width: '100%', height: '100%' }}
          >
            <AdvancedMarker position={{ lat, lng }} title="Selected Land Parcel">
              <Pin background="#0D3B26" borderColor="#C59B27" glyphColor="#FFFFFF" scale={1.25} />
            </AdvancedMarker>
          </GoogleMap>
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-950/15 bg-emerald-50/40 p-4 text-xs text-emerald-950/75">
          Enter coordinates or wait for map key configuration. Current pin: {lat.toFixed(4)}, {lng.toFixed(4)}.
        </div>
      )}
    </div>
  );
};
