import React, { useCallback, useMemo, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, RotateCcw, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from './useAutocompleteSuggestions';
import { dispatchGmpQuotaIfExceeded } from '../../utils/maps';

export interface SelectedGooglePlace {
  placeId: string;
  name: string;
  formattedAddress: string;
  location: { lat: number; lng: number };
}

interface CampusPlaceAutocompleteProps {
  centerLat?: number;
  centerLng?: number;
  placeholder?: string;
  onPlaceSelect: (place: SelectedGooglePlace) => void;
  onClear?: () => void;
}

export const CampusPlaceAutocomplete: React.FC<CampusPlaceAutocompleteProps> = ({
  centerLat,
  centerLng,
  placeholder = 'Search any campus or nearby city place via Google Places...',
  onPlaceSelect,
  onClear,
}) => {
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState('');
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const requestOptions = useMemo<Partial<google.maps.places.AutocompleteRequest>>(() => {
    if (typeof centerLat === 'number' && typeof centerLng === 'number') {
      return {
        locationBias: {
          center: { lat: centerLat, lng: centerLng },
          radius: 15000,
        },
      };
    }
    return {};
  }, [centerLat, centerLng]);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(inputValue, requestOptions);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;

      const place = suggestion.placePrediction.toPlace();
      setFetchingDetails(true);
      setDetailsError(null);

      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
        });

        const loc = place.location;
        if (!loc) {
          setDetailsError('Selected place does not have map coordinates.');
          return;
        }

        const resolved: SelectedGooglePlace = {
          placeId: place.id || suggestion.placePrediction.placeId || '',
          name: place.displayName || suggestion.placePrediction.text.text,
          formattedAddress: place.formattedAddress || '',
          location: {
            lat: typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat),
            lng: typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng),
          },
        };

        setInputValue(resolved.name);
        resetSession();
        onPlaceSelect(resolved);
      } catch (err: unknown) {
        dispatchGmpQuotaIfExceeded(err);
        setDetailsError('Unable to load place details right now.');
        console.error('Place detail fetch failed:', err);
      } finally {
        setFetchingDetails(false);
      }
    },
    [placesLib, onPlaceSelect, resetSession]
  );

  const handleClear = () => {
    setInputValue('');
    setDetailsError(null);
    resetSession();
    onClear?.();
  };

  return (
    <div className="relative w-full">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-[#F5C518] absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            setDetailsError(null);
          }}
          placeholder={placeholder}
          className="w-full bg-[#0B0D11] border border-[#2A2E35] focus:border-[#F5C518] rounded-xl pl-9 pr-9 py-2 text-xs text-white placeholder-[#6B7280] outline-none"
        />
        {(isLoading || fetchingDetails) && (
          <Loader2 className="w-3.5 h-3.5 text-[#F5C518] animate-spin absolute right-8" />
        )}
        {inputValue && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2.5 text-[#9CA3AF] hover:text-white cursor-pointer"
            aria-label="Clear Google Places search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {(error || detailsError) && (
        <div className="mt-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-300 flex items-center justify-between gap-2">
          <span>{detailsError || 'Place search unavailable. Check connection or quota.'}</span>
          {error && (
            <button
              type="button"
              onClick={retry}
              className="text-[#F5C518] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" /> Retry
            </button>
          )}
        </div>
      )}

      {suggestions.length > 0 && (
        <ul className="absolute z-40 left-0 right-0 mt-1.5 max-h-56 overflow-y-auto rounded-xl bg-[#141821] border border-[#2A2E35] shadow-2xl divide-y divide-[#2A2E35]">
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelectSuggestion(suggestion)}
                  className="w-full text-left px-3 py-2.5 hover:bg-[#1E2430] text-xs flex items-start gap-2 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#F5C518] shrink-0 mt-0.5" />
                  <span className="text-[#E5E7EB] leading-snug">{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
