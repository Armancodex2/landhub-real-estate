import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Droplets,
  Flag,
  GitCompareArrows,
  Heart,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Route,
  Send,
  ShieldAlert,
  UserCheck,
  Zap,
} from 'lucide-react';
import { optionalAuthFetch } from '../lib/firebase.ts';
import {
  formatAreaConversions,
  formatINR,
  getVerificationCopy,
  type PropertyListing,
  type UserAccount,
} from '../types.ts';
import { PropertyLocationMap } from './MapsComponents.tsx';
import { PropertyCard } from './PropertyCard.tsx';

interface PropertyDetailViewProps {
  propertyId: number;
  user: UserAccount | null;
  similarProperties: PropertyListing[];
  comparedIds: number[];
  onBack: () => void;
  onOpenDetail: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onToggleCompare: (property: PropertyListing) => void;
  onOpenReport: (property: PropertyListing) => void;
  onOpenDisclaimer: () => void;
}

export const PropertyDetailView: React.FC<PropertyDetailViewProps> = ({
  propertyId,
  user,
  similarProperties,
  comparedIds,
  onBack,
  onOpenDetail,
  onToggleFavorite,
  onToggleCompare,
  onOpenReport,
  onOpenDisclaimer,
}) => {
  const [property, setProperty] = useState<PropertyListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  const [buyerName, setBuyerName] = useState(user?.fullName ?? '');
  const [buyerPhone, setBuyerPhone] = useState(user?.phone ?? '');
  const [buyerEmail, setBuyerEmail] = useState(user?.email ?? '');
  const [message, setMessage] = useState(
    'I am interested in this land parcel. Please share survey details and available dates for a site inspection.',
  );
  const [enquirySending, setEnquirySending] = useState(false);
  const [enquirySent, setEnquirySent] = useState(false);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setActiveImageIdx(0);
    setEnquirySent(false);

    optionalAuthFetch(`/api/properties/${propertyId}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load property.');
        if (active) setProperty(data.property);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load parcel.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [propertyId]);

  const handleSendEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!property) return;
    setEnquiryError(null);
    setEnquirySending(true);
    try {
      const res = await optionalAuthFetch('/api/enquiries', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: property.id,
          buyerName,
          buyerPhone,
          buyerEmail,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send enquiry.');
      setEnquirySent(true);
    } catch (err) {
      setEnquiryError(err instanceof Error ? err.message : 'Failed to submit enquiry.');
    } finally {
      setEnquirySending(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 md:px-6">
        <div className="h-96 animate-pulse rounded-2xl bg-emerald-950/5" />
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-base font-medium text-emerald-950">
          {error || 'Property listing is unavailable or pending approval.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-lg bg-emerald-950 px-5 py-2.5 text-sm font-medium text-white"
        >
          Back to Listings
        </button>
      </div>
    );
  }

  const verification = getVerificationCopy(property.verificationStatus);
  const areaConversions = formatAreaConversions(property.areaAcresNormalized);
  const isCompared = comparedIds.includes(property.id);
  const whatsappUrl = `https://wa.me/${property.contactWhatsapp.replace(/[^\d]/g, '')}?text=${encodeURIComponent(
    `Hello ${property.contactName}, I saw your land listing "${property.title}" on LandHub and would like to know more.`,
  )}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-emerald-950/75 hover:text-emerald-950"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Land Marketplace</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleCompare(property)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium ${
              isCompared
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-emerald-950/15 bg-white text-emerald-950 hover:bg-emerald-50'
            }`}
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            <span>{isCompared ? 'Added to Compare' : 'Compare'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleFavorite(property.id);
              setProperty((prev) =>
                prev ? { ...prev, isFavorite: !prev.isFavorite } : prev,
              );
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium ${
              property.isFavorite
                ? 'border-red-300 bg-red-50 text-red-700'
                : 'border-emerald-950/15 bg-white text-emerald-950 hover:bg-emerald-50'
            }`}
          >
            <Heart
              className="h-3.5 w-3.5"
              fill={property.isFavorite ? 'currentColor' : 'none'}
            />
            <span>{property.isFavorite ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenReport(property)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-950/15 bg-white px-3.5 py-2 text-xs font-medium text-emerald-950/75 hover:border-red-300 hover:text-red-700"
          >
            <Flag className="h-3.5 w-3.5" />
            <span>Report</span>
          </button>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid gap-8 lg:grid-cols-3">
        {/* Left 2 Columns: Gallery, Description, Features, Map */}
        <div className="space-y-8 lg:col-span-2">
          {/* Image Gallery */}
          <div className="space-y-3">
            <div className="aspect-16/10 w-full overflow-hidden rounded-2xl border border-emerald-950/12 bg-emerald-950/5">
              <img
                src={property.images[activeImageIdx] || property.images[0]}
                alt={property.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>

            {property.images.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {property.images.map((img, i) => (
                  <button
                    key={`${img.slice(0, 24)}_${i}`}
                    type="button"
                    onClick={() => setActiveImageIdx(i)}
                    className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                      activeImageIdx === i
                        ? 'border-amber-600'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${property.title} photo ${i + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {property.videos.length > 0 && (
              <div className="rounded-xl border border-emerald-950/12 bg-white p-4">
                <h4 className="mb-2 text-xs font-semibold text-emerald-950">
                  Site Walkthrough Video
                </h4>
                <video
                  src={property.videos[0]}
                  controls
                  className="max-h-72 w-full rounded-lg bg-black"
                />
              </div>
            )}
          </div>

          {/* Headline & Core Specs */}
          <div className="space-y-4 border-b border-emerald-950/10 pb-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-950/65">
              <span className="font-semibold text-emerald-900">{property.category}</span>
              <span aria-hidden="true">·</span>
              <span>
                {property.village ? `${property.village}, ` : ''}
                {property.city}, {property.district}, {property.state}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{property.viewsCount} views</span>
            </div>

            <h1 className="text-3xl font-semibold leading-tight text-emerald-950 md:text-4xl">
              {property.title}
            </h1>

            <div className="grid grid-cols-2 gap-4 rounded-xl border border-emerald-950/12 bg-emerald-50/35 p-4 md:grid-cols-4">
              <div>
                <div className="text-xs text-emerald-950/60">Expected Price</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-emerald-950">
                  {formatINR(property.expectedPriceInr)}
                </div>
              </div>
              <div>
                <div className="text-xs text-emerald-950/60">Price per Acre</div>
                <div className="mt-1 text-lg font-semibold tabular-nums text-emerald-950">
                  {formatINR(property.pricePerAcreInr)}
                </div>
              </div>
              <div>
                <div className="text-xs text-emerald-950/60">Total Area</div>
                <div className="mt-1 text-lg font-semibold tabular-nums text-emerald-950">
                  {property.areaValue} {property.areaUnit}
                </div>
              </div>
              <div>
                <div className="text-xs text-emerald-950/60">Area Conversions</div>
                <div className="mt-1 font-mono text-xs tabular-nums text-emerald-950/80">
                  {areaConversions.acres} Ac · {areaConversions.bigha} Bigha
                </div>
              </div>
            </div>
          </div>

          {/* Ownership Verification Status & Mandatory Legal Disclaimer */}
          <div className="space-y-3 rounded-xl border border-emerald-950/15 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {verification.tone === 'verified' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                ) : verification.tone === 'pending' ? (
                  <Clock className="h-5 w-5 text-amber-700" />
                ) : (
                  <ShieldAlert className="h-5 w-5 text-emerald-950/55" />
                )}
                <h2 className="text-lg font-semibold text-emerald-950">
                  Ownership &amp; Document Status: {verification.label}
                </h2>
              </div>
              {property.listingStatus !== 'approved' && (
                <span className="text-xs font-semibold text-amber-800">
                  Moderation Status: {property.listingStatus.replace('_', ' ')}
                </span>
              )}
            </div>

            <p className="text-sm leading-relaxed text-emerald-950/75">
              {property.verificationNote || verification.description}
            </p>

            {property.documentsSummary && property.documentsSummary.length > 0 && (
              <div className="border-t border-emerald-950/10 pt-3">
                <div className="text-xs font-semibold text-emerald-950/70">
                  Submitted Ownership Records (Protected — File Contents Restricted)
                </div>
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-emerald-950/80">
                  {property.documentsSummary.map((doc) => (
                    <span key={doc.id} className="inline-flex items-center gap-1.5">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 ${
                          doc.reviewStatus === 'verified'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      />
                      <span>
                        {doc.documentType} ({doc.reviewStatus})
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <strong>Legal Verification Notice:</strong> Buyers must independently verify title, ownership chain, encumbrances, land-use conversion permissions, and local revenue regulations before purchasing.{' '}
                <button
                  type="button"
                  onClick={onOpenDisclaimer}
                  className="font-semibold underline hover:text-amber-800"
                >
                  Read full due-diligence disclaimer
                </button>
              </div>
            </div>
          </div>

          {/* Description & Infrastructure */}
          <div className="space-y-5">
            <h2 className="text-2xl font-semibold text-emerald-950">Land Description &amp; Features</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-emerald-950/80">
              {property.description}
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-emerald-950/12 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                  <Route className="h-4 w-4 text-amber-700" />
                  <span>Road Connectivity</span>
                </div>
                <p className="mt-1.5 text-sm text-emerald-950/80">{property.roadConnectivity}</p>
              </div>

              <div className="rounded-xl border border-emerald-950/12 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                  <Droplets className="h-4 w-4 text-amber-700" />
                  <span>Water Availability</span>
                </div>
                <p className="mt-1.5 text-sm text-emerald-950/80">{property.waterAvailability}</p>
              </div>

              <div className="rounded-xl border border-emerald-950/12 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                  <Zap className="h-4 w-4 text-amber-700" />
                  <span>Electricity Availability</span>
                </div>
                <p className="mt-1.5 text-sm text-emerald-950/80">
                  {property.electricityAvailability}
                </p>
              </div>

              <div className="rounded-xl border border-emerald-950/12 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                  <MapPin className="h-4 w-4 text-amber-700" />
                  <span>Usage &amp; Zoning Details</span>
                </div>
                <p className="mt-1.5 text-sm text-emerald-950/80">{property.usageDetails}</p>
              </div>
            </div>
          </div>

          {/* Interactive Google Location Map */}
          <div className="space-y-4">
            <h2 className="text-2xl font-semibold text-emerald-950">Parcel Location Map</h2>
            <PropertyLocationMap
              lat={property.lat}
              lng={property.lng}
              title={property.title}
              address={property.address}
            />
          </div>
        </div>

        {/* Right Sticky Column: Seller Profile & Direct Contact + Enquiry Form */}
        <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-emerald-950/15 bg-white p-6 shadow-xs space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-emerald-950/10 pb-4">
              <div>
                <div className="text-xs text-emerald-950/60">Listed by Landowner / Seller</div>
                <h3 className="mt-0.5 text-lg font-semibold text-emerald-950">
                  {property.contactName || property.seller.fullName}
                </h3>
                {property.seller.verifiedAccount && (
                  <div className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-800">
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Identity-Checked Account</span>
                  </div>
                )}
              </div>
            </div>

            {/* Direct Contact Channels */}
            <div className="grid grid-cols-1 gap-2.5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-lg bg-emerald-800 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Chat on WhatsApp</span>
              </a>

              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={`tel:${property.contactPhone}`}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-emerald-950/20 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-50"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Call Seller</span>
                </a>
                <a
                  href={`mailto:${property.contactEmail}?subject=${encodeURIComponent(
                    `LandHub Enquiry: ${property.title}`,
                  )}`}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-emerald-950/20 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Email</span>
                </a>
              </div>
            </div>

            {/* Send Enquiry Form */}
            <div className="border-t border-emerald-950/10 pt-5">
              <h4 className="text-sm font-semibold text-emerald-950">Send Direct Enquiry</h4>
              {enquirySent ? (
                <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                  <p className="font-semibold">Enquiry sent to {property.contactName}</p>
                  <p className="mt-1">
                    You can track this enquiry and seller updates in your Buyer Dashboard.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSendEnquiry} className="mt-3 space-y-3">
                  {enquiryError && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      {enquiryError}
                    </div>
                  )}
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Your Full Name"
                    className="w-full rounded-lg border border-emerald-950/15 px-3 py-2 text-sm outline-none focus:border-amber-600"
                  />
                  <input
                    type="tel"
                    required
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="Mobile Number (+91)"
                    className="w-full rounded-lg border border-emerald-950/15 px-3 py-2 text-sm outline-none focus:border-amber-600"
                  />
                  <input
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="Email Address"
                    className="w-full rounded-lg border border-emerald-950/15 px-3 py-2 text-sm outline-none focus:border-amber-600"
                  />
                  <textarea
                    required
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full rounded-lg border border-emerald-950/15 px-3 py-2 text-sm outline-none focus:border-amber-600"
                  />
                  <button
                    type="submit"
                    disabled={enquirySending}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-950 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    <span>{enquirySending ? 'Sending Enquiry...' : 'Send Enquiry'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Similar Properties */}
      {similarProperties.length > 0 && (
        <section className="mt-14 border-t border-emerald-950/10 pt-10">
          <h2 className="text-2xl font-semibold text-emerald-950">Similar Land Parcels</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {similarProperties.slice(0, 3).map((item) => (
              <PropertyCard
                key={item.id}
                property={item}
                isCompared={comparedIds.includes(item.id)}
                onOpenDetail={onOpenDetail}
                onToggleFavorite={onToggleFavorite}
                onToggleCompare={onToggleCompare}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
