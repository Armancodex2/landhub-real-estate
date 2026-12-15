import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileLock2,
  ImagePlus,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatAreaConversions,
  formatINR,
  type UserAccount,
} from '../types.ts';
import { SellLocationPickerMap } from './MapsComponents.tsx';

interface UploadedDoc {
  documentType: string;
  fileName: string;
  mimeType: string;
  fileDataBase64: string;
}

interface SellLandFlowProps {
  user: UserAccount | null;
  onRequireAuth: () => void;
  onCancel: () => void;
  onPublished: (propertyId: number) => void;
}

const SAMPLE_GALLERY_OPTIONS = [
  {
    label: 'Irrigated Farmland',
    url: '/src/assets/images/land_agricultural_punjab_1797334052827.jpg',
  },
  {
    label: 'Hill Estate Plot',
    url: '/src/assets/images/land_residential_plot_coorg_1797334053084.jpg',
  },
  {
    label: 'Highway Commercial',
    url: '/src/assets/images/land_commercial_highway_1797334053783.jpg',
  },
  {
    label: 'Farmhouse Retreat',
    url: '/src/assets/images/land_farmhouse_alibaug_1797334054059.jpg',
  },
  {
    label: 'Mountain Orchard',
    url: '/src/assets/images/land_orchard_himachal_1797334054367.jpg',
  },
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Document read failed'));
    reader.readAsDataURL(file);
  });
}

export const SellLandFlow: React.FC<SellLandFlowProps> = ({
  user,
  onRequireAuth,
  onCancel,
  onPublished,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Agricultural');
  const [description, setDescription] = useState('');
  const [usageDetails, setUsageDetails] = useState('');

  const [stateName, setStateName] = useState('Maharashtra');
  const [district, setDistrict] = useState('Pune');
  const [city, setCity] = useState('Mulshi');
  const [village, setVillage] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(18.5011);
  const [lng, setLng] = useState(73.5131);

  const [areaValue, setAreaValue] = useState('3.5');
  const [areaUnit, setAreaUnit] = useState<'Acres' | 'Bigha' | 'Sq. Yards'>('Acres');
  const [expectedPriceInr, setExpectedPriceInr] = useState('14000000');
  const [manualPricePerAcre, setManualPricePerAcre] = useState('');
  const [roadConnectivity, setRoadConnectivity] = useState('24 ft Paved Panchayat Road');
  const [waterAvailability, setWaterAvailability] = useState('Functional Borewell & Canal Access');
  const [electricityAvailability, setElectricityAvailability] = useState('3-Phase Grid Line at Boundary');

  const [images, setImages] = useState<string[]>([
    '/src/assets/images/hero_indian_farmland_1797334052966.jpg',
  ]);
  const [videos, setVideos] = useState<string[]>([]);
  const [documents, setDocuments] = useState<UploadedDoc[]>([]);
  const [docType, setDocType] = useState('7/12 Extract / Jamabandi');

  const [contactName, setContactName] = useState(user?.fullName ?? '');
  const [contactPhone, setContactPhone] = useState(user?.phone ?? '');
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [contactWhatsapp, setContactWhatsapp] = useState(user?.phone ?? '');

  const [attestationChecked, setAttestationChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedAcres = useMemo(() => {
    const val = Number(areaValue) || 0;
    if (areaUnit === 'Bigha') return val * 0.619;
    if (areaUnit === 'Sq. Yards') return val / 4840;
    return val;
  }, [areaValue, areaUnit]);

  const computedPricePerAcre = useMemo(() => {
    if (manualPricePerAcre && Number(manualPricePerAcre) > 0) {
      return Number(manualPricePerAcre);
    }
    const price = Number(expectedPriceInr) || 0;
    if (price <= 0 || normalizedAcres <= 0) return 0;
    return Math.round(price / normalizedAcres);
  }, [expectedPriceInr, manualPricePerAcre, normalizedAcres]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 6);
    const urls = await Promise.all(files.map(fileToDataUrl));
    setImages((prev) => [...prev, ...urls].slice(0, 8));
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 2);
    const urls = await Promise.all(files.map(fileToDataUrl));
    setVideos((prev) => [...prev, ...urls].slice(0, 2));
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 4);
    const parsed = await Promise.all(
      files.map(async (f) => ({
        documentType: docType,
        fileName: f.name,
        mimeType: f.type || 'application/octet-stream',
        fileDataBase64: await fileToBase64(f),
      })),
    );
    setDocuments((prev) => [...prev, ...parsed].slice(0, 5));
  };

  const handlePublish = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!attestationChecked) {
      setError('Please confirm the ownership & accuracy declaration before publishing.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await authFetch('/api/properties', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          description,
          usageDetails,
          state: stateName,
          district,
          city,
          village,
          address: address || `${village ? village + ', ' : ''}${city}, ${district}, ${stateName}`,
          lat,
          lng,
          areaValue: Number(areaValue),
          areaUnit,
          expectedPriceInr: Number(expectedPriceInr),
          pricePerAcreInr: computedPricePerAcre,
          roadConnectivity,
          waterAvailability,
          electricityAvailability,
          images,
          videos,
          documents,
          contactName: contactName || user.fullName,
          contactPhone: contactPhone || user.phone,
          contactEmail: contactEmail || user.email,
          contactWhatsapp: contactWhatsapp || contactPhone || user.phone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not publish land listing.');
      }
      onPublished(data.property.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publishing failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-emerald-950/12 bg-white p-8 shadow-sm">
          <h1 className="text-3xl font-semibold text-emerald-950">Sell Your Land on LandHub</h1>
          <p className="mt-3 text-sm text-emerald-950/70">
            Sign in or register a free Seller account via Google, Email OTP, or Mobile OTP to pin your parcel on Google Maps, upload protected ownership documents, and connect with verified buyers.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-emerald-950/15 px-5 py-2.5 text-sm font-medium text-emerald-950 hover:bg-emerald-950/5"
            >
              Back to Marketplace
            </button>
            <button
              type="button"
              onClick={onRequireAuth}
              className="rounded-lg bg-emerald-950 px-6 py-2.5 text-sm font-medium text-white hover:bg-emerald-900"
            >
              Sign In as Seller
            </button>
          </div>
        </div>
      </div>
    );
  }

  const conversions = formatAreaConversions(normalizedAcres);
  const stepTitles = [
    '01. Parcel Overview',
    '02. Location & Map Pin',
    '03. Area, Price & Utilities',
    '04. Media & Documents',
    '05. Preview & Publish',
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-emerald-950/10 pb-5">
        <div>
          <h1 className="text-3xl font-semibold text-emerald-950">Sell Your Land</h1>
          <p className="mt-1 text-sm text-emerald-950/65">
            Create a structured, transparent land listing with map coordinates and protected title records.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-emerald-950/15 px-4 py-2 text-xs font-medium text-emerald-950 hover:bg-emerald-950/5"
        >
          Exit Listing Builder
        </button>
      </div>

      {/* Stepper */}
      <div className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-5">
        {stepTitles.map((label, index) => {
          const sNum = (index + 1) as 1 | 2 | 3 | 4 | 5;
          const active = step === sNum;
          const completed = step > sNum;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(sNum)}
              className={`rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                active
                  ? 'border-emerald-950 bg-emerald-950 text-white'
                  : completed
                    ? 'border-emerald-800/30 bg-emerald-50 text-emerald-950'
                    : 'border-emerald-950/12 bg-white text-emerald-950/65 hover:border-emerald-950/25'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-emerald-950/12 bg-white p-6 md:p-8">
        {step === 1 && (
          <div className="space-y-5">
            <h2 className="text-xl font-semibold text-emerald-950">Parcel Overview & Usage</h2>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Land Listing Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Fertile Irrigated Agricultural Land with Canal Frontage"
                  className="mt-1.5 w-full rounded-lg border border-emerald-950/15 px-4 py-2.5 text-sm outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Land Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-emerald-950/15 bg-white px-4 py-2.5 text-sm outline-none focus:border-amber-600"
                >
                  <option value="Agricultural">Agricultural</option>
                  <option value="Residential Plot">Residential Plot</option>
                  <option value="Commercial">Commercial</option>
                  <option value="Farmhouse">Farmhouse</option>
                  <option value="Orchard & Estate">Orchard &amp; Estate</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Agricultural / Commercial Usage Details *
                </label>
                <input
                  type="text"
                  value={usageDetails}
                  onChange={(e) => setUsageDetails(e.target.value)}
                  placeholder="e.g. Multi-crop farming, orchard, warehouse, or NA residential"
                  className="mt-1.5 w-full rounded-lg border border-emerald-950/15 px-4 py-2.5 text-sm outline-none focus:border-amber-600"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Complete Land Description *
                </label>
                <textarea
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe soil type, terrain level, boundary demarcation, distance to nearest highway or town, and current cultivation or zoning status..."
                  className="mt-1.5 w-full rounded-lg border border-emerald-950/15 px-4 py-2.5 text-sm outline-none focus:border-amber-600"
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <h2 className="text-xl font-semibold text-emerald-950">
              Location Details &amp; Exact Google Maps Pin
            </h2>
            <div className="grid gap-4 md:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">State *</label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">District *</label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">City / Taluka *</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">Village / Locality</label>
                <input
                  type="text"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Full Parcel Address / Survey Landmark
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Auto-fills from map click or enter landmark"
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
            </div>

            <SellLocationPickerMap
              lat={lat}
              lng={lng}
              onChangePosition={(coords) => {
                setLat(coords.lat);
                setLng(coords.lng);
                if (coords.formattedAddress) setAddress(coords.formattedAddress);
                if (coords.state) setStateName(coords.state);
                if (coords.district) setDistrict(coords.district);
                if (coords.city) setCity(coords.city);
                if (coords.village) setVillage(coords.village);
              }}
            />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <h2 className="text-xl font-semibold text-emerald-950">
              Land Area, Pricing &amp; Infrastructure
            </h2>
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Total Land Area *
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={areaValue}
                    onChange={(e) => setAreaValue(e.target.value)}
                    className="w-full rounded-lg border border-emerald-950/15 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-amber-600"
                  />
                  <select
                    value={areaUnit}
                    onChange={(e) =>
                      setAreaUnit(e.target.value as 'Acres' | 'Bigha' | 'Sq. Yards')
                    }
                    className="rounded-lg border border-emerald-950/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-amber-600"
                  >
                    <option value="Acres">Acres</option>
                    <option value="Bigha">Bigha</option>
                    <option value="Sq. Yards">Sq. Yards</option>
                  </select>
                </div>
                <p className="mt-1.5 font-mono text-xs tabular-nums text-emerald-950/60">
                  Equivalent: {conversions.acres} Acres · {conversions.bigha} Bigha · {conversions.sqYards} Sq. Yards
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Expected Selling Price (INR) *
                </label>
                <input
                  type="number"
                  min="10000"
                  step="50000"
                  value={expectedPriceInr}
                  onChange={(e) => setExpectedPriceInr(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-amber-600"
                />
                <p className="mt-1.5 text-xs tabular-nums text-emerald-900">
                  Formatted: <strong>{formatINR(Number(expectedPriceInr) || 0)}</strong>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Price per Acre (INR — auto-calculated if blank)
                </label>
                <input
                  type="number"
                  value={manualPricePerAcre}
                  onChange={(e) => setManualPricePerAcre(e.target.value)}
                  placeholder={String(computedPricePerAcre)}
                  className="mt-1.5 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-amber-600"
                />
                <p className="mt-1 text-xs tabular-nums text-emerald-950/60">
                  Effective rate: {formatINR(computedPricePerAcre)} / acre
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Road Connectivity
                </label>
                <input
                  type="text"
                  value={roadConnectivity}
                  onChange={(e) => setRoadConnectivity(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Water Availability
                </label>
                <input
                  type="text"
                  value={waterAvailability}
                  onChange={(e) => setWaterAvailability(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">
                  Electricity Availability
                </label>
                <input
                  type="text"
                  value={electricityAvailability}
                  onChange={(e) => setElectricityAvailability(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
                />
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-emerald-950">
                Photos, Videos &amp; Protected Ownership Documents
              </h2>
              <p className="mt-1 text-xs text-emerald-950/65">
                Ownership records are stored privately and never displayed publicly. Only LandHub verification administrators and you can inspect them.
              </p>
            </div>

            {/* Photos */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-emerald-950/80">
                  Property Photos ({images.length}/8)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-950/20 px-3 py-1.5 text-xs font-medium text-emerald-950 hover:bg-emerald-50">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Upload Photos</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => void handlePhotoUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                {SAMPLE_GALLERY_OPTIONS.map((opt) => (
                  <button
                    key={opt.url}
                    type="button"
                    onClick={() =>
                      setImages((prev) =>
                        prev.includes(opt.url) ? prev : [...prev, opt.url].slice(0, 8),
                      )
                    }
                    className="rounded-md border border-emerald-950/12 bg-emerald-50/40 px-2.5 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100/60"
                  >
                    + Use {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {images.map((src, idx) => (
                  <div
                    key={`${src.slice(0, 32)}_${idx}`}
                    className="relative aspect-4/3 overflow-hidden rounded-lg border border-emerald-950/15"
                  >
                    <img
                      src={src}
                      alt={`Parcel photo ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute right-1.5 top-1.5 rounded-md bg-emerald-950/80 p-1 text-white hover:bg-red-700"
                      aria-label="Remove photo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Videos */}
            <div className="border-t border-emerald-950/10 pt-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-950/80">
                  Drone / Site Walkthrough Video ({videos.length}/2)
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-950/20 px-3 py-1.5 text-xs font-medium text-emerald-950 hover:bg-emerald-50">
                  <Video className="h-3.5 w-3.5" />
                  <span>Upload Video</span>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={(e) => void handleVideoUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>
              {videos.length > 0 && (
                <div className="text-xs text-emerald-800">
                  {videos.length} walkthrough video attached for buyer review.
                </div>
              )}
            </div>

            {/* Protected Ownership Documents */}
            <div className="rounded-xl border border-emerald-950/15 bg-emerald-50/35 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
                <FileLock2 className="h-4 w-4 text-emerald-800" />
                <span>Protected Ownership Documents (Optional for Unverified, Required for Document Check)</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="rounded-lg border border-emerald-950/15 bg-white px-3 py-2 text-xs outline-none focus:border-amber-600"
                >
                  <option>7/12 Extract / Jamabandi</option>
                  <option>Sale Deed / Title Deed</option>
                  <option>Encumbrance Certificate</option>
                  <option>Mutation / Khatauni</option>
                  <option>NA / CLU Conversion Order</option>
                </select>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-900">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Attach PDF / Image</span>
                  <input
                    type="file"
                    accept=".pdf,image/*,.txt"
                    multiple
                    onChange={(e) => void handleDocumentUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>

              {documents.length > 0 && (
                <ul className="space-y-1.5 text-xs">
                  {documents.map((doc, i) => (
                    <li
                      key={`${doc.fileName}_${i}`}
                      className="flex items-center justify-between rounded-md border border-emerald-950/10 bg-white px-3 py-2"
                    >
                      <span>
                        <strong>{doc.documentType}</strong> — {doc.fileName}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDocuments((prev) => prev.filter((_, idx) => idx !== i))}
                        className="text-red-700 hover:underline"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Seller Contact */}
            <div className="grid gap-4 border-t border-emerald-950/10 pt-5 md:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">Contact Name *</label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">Phone Number *</label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">Email Address *</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-950/75">WhatsApp Number (with 91)</label>
                <input
                  type="tel"
                  value={contactWhatsapp}
                  onChange={(e) => setContactWhatsapp(e.target.value)}
                  placeholder="919876543210"
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-6">
            <div className="flex items-center gap-2 text-emerald-950">
              <Eye className="h-5 w-5 text-amber-700" />
              <h2 className="text-xl font-semibold">Live Listing Preview &amp; Publish</h2>
            </div>

            <div className="grid gap-6 rounded-xl border border-emerald-950/12 bg-emerald-50/25 p-5 md:grid-cols-3">
              <div className="aspect-4/3 overflow-hidden rounded-lg border border-emerald-950/10 bg-white">
                <img
                  src={images[0]}
                  alt={title || 'Land preview'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <div className="text-xs text-emerald-950/60">
                  {category} · {city}, {district}, {stateName}
                </div>
                <h3 className="text-2xl font-semibold text-emerald-950">
                  {title || 'Untitled Land Parcel'}
                </h3>
                <p className="text-sm text-emerald-950/75 line-clamp-3">
                  {description || 'No description entered yet.'}
                </p>
                <div className="grid grid-cols-2 gap-3 pt-2 text-xs md:grid-cols-4">
                  <div>
                    <div className="text-emerald-950/55">Expected Price</div>
                    <div className="font-semibold tabular-nums text-emerald-950">
                      {formatINR(Number(expectedPriceInr) || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-emerald-950/55">Rate per Acre</div>
                    <div className="font-semibold tabular-nums text-emerald-950">
                      {formatINR(computedPricePerAcre)}
                    </div>
                  </div>
                  <div>
                    <div className="text-emerald-950/55">Area</div>
                    <div className="font-semibold tabular-nums text-emerald-950">
                      {areaValue} {areaUnit}
                    </div>
                  </div>
                  <div>
                    <div className="text-emerald-950/55">Verification State</div>
                    <div className="font-semibold text-amber-800">
                      {documents.length > 0 ? 'Documents Submitted' : 'Unverified Listing'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-amber-300/70 bg-amber-50/50 p-4 text-xs leading-relaxed text-emerald-950">
              <input
                type="checkbox"
                checked={attestationChecked}
                onChange={(e) => setAttestationChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-emerald-900"
              />
              <span>
                I confirm that I am the lawful owner or duly authorized seller of this land parcel, all location coordinates, acreage, and documents submitted are genuine, and I understand the listing will enter moderation and display an honest verification status until documents are checked.
              </span>
            </label>
          </div>
        )}

        {/* Footer Controls */}
        <div className="mt-8 flex items-center justify-between border-t border-emerald-950/10 pt-5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5) : s))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-950/15 px-4 py-2.5 text-sm font-medium text-emerald-950 hover:bg-emerald-950/5 disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Previous</span>
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s < 5 ? ((s + 1) as 1 | 2 | 3 | 4 | 5) : s))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-900"
            >
              <span>Continue</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handlePublish()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{submitting ? 'Publishing Listing...' : 'Publish Land Listing'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
