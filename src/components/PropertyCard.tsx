import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  GitCompareArrows,
  Heart,
  MapPin,
  ShieldAlert,
  Trees,
} from 'lucide-react';
import { formatINR, getVerificationCopy, type PropertyListing } from '../types.ts';

interface PropertyCardProps {
  property: PropertyListing;
  isCompared: boolean;
  onOpenDetail: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onToggleCompare: (property: PropertyListing) => void;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  isCompared,
  onOpenDetail,
  onToggleFavorite,
  onToggleCompare,
}) => {
  const [imgError, setImgError] = useState(false);
  const verification = getVerificationCopy(property.verificationStatus);
  const heroImg = property.images[0];

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-emerald-950/12 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-950/25 hover:shadow-md">
      <div className="relative aspect-4/3 w-full overflow-hidden bg-emerald-950/5">
        {heroImg && !imgError ? (
          <img
            src={heroImg}
            alt={property.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            onClick={() => onOpenDetail(property.id)}
            className="h-full w-full cursor-pointer object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            onClick={() => onOpenDetail(property.id)}
            className="flex h-full w-full cursor-pointer flex-col items-center justify-center bg-linear-to-br from-emerald-950/10 to-amber-500/10 p-4 text-center"
          >
            <Trees className="h-8 w-8 text-emerald-900/50" />
            <span className="mt-2 text-xs font-medium text-emerald-950/70">
              {property.category}
            </span>
          </div>
        )}

        <div className="absolute right-3 top-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare(property);
            }}
            title={isCompared ? 'Remove from comparison' : 'Compare parcel'}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium backdrop-blur-xs transition-colors ${
              isCompared
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-white/40 bg-emerald-950/75 text-white hover:bg-emerald-950'
            }`}
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            <span className="whitespace-nowrap">{isCompared ? 'Compared' : 'Compare'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(property.id);
            }}
            aria-label={property.isFavorite ? 'Remove from favourites' : 'Save to favourites'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border backdrop-blur-xs transition-colors ${
              property.isFavorite
                ? 'border-amber-500 bg-white text-red-600'
                : 'border-white/40 bg-emerald-950/75 text-white hover:bg-emerald-950'
            }`}
          >
            <Heart
              className="h-4 w-4"
              fill={property.isFavorite ? 'currentColor' : 'none'}
            />
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        {/* Zero-pill unboxed metadata kicker */}
        <div className="flex items-center gap-1.5 text-xs text-emerald-950/60">
          <span className="font-medium text-emerald-900">{property.category}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">
            {property.city}, {property.state}
          </span>
        </div>

        <h3
          onClick={() => onOpenDetail(property.id)}
          className="mt-1.5 cursor-pointer text-lg font-semibold leading-snug text-emerald-950 transition-colors group-hover:text-emerald-800 line-clamp-2"
        >
          {property.title}
        </h3>

        <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-950/65">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-700" />
          <span className="truncate">
            {property.village ? `${property.village}, ` : ''}
            {property.district} District
          </span>
        </div>

        {/* Explicit Verification Line (icon + text, never hue-only) */}
        <div className="mt-3 flex items-center gap-1.5 text-xs">
          {verification.tone === 'verified' ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
          ) : verification.tone === 'pending' ? (
            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-emerald-950/45" />
          )}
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

        <div className="mt-auto pt-4">
          <div className="flex items-baseline justify-between border-t border-emerald-950/10 pt-3.5">
            <div>
              <div className="text-xl font-semibold tabular-nums text-emerald-950">
                {formatINR(property.expectedPriceInr)}
              </div>
              <div className="text-xs tabular-nums text-emerald-950/60">
                {formatINR(property.pricePerAcreInr)} / acre
              </div>
            </div>

            <div className="text-right">
              <div className="text-sm font-semibold tabular-nums text-emerald-950">
                {property.areaValue} {property.areaUnit}
              </div>
              <button
                type="button"
                onClick={() => onOpenDetail(property.id)}
                className="mt-0.5 text-xs font-semibold text-amber-800 hover:text-amber-900 hover:underline whitespace-nowrap"
              >
                Explore Parcel
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
