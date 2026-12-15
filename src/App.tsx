import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitCompareArrows,
  Grid2x2,
  Map as MapIcon,
  MapPin,
  Menu,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal.tsx';
import { Dashboards } from './components/Dashboards.tsx';
import { LegalModal, ReportListingModal } from './components/LegalModals.tsx';
import { LandExplorerMap, LandHubMapsProvider } from './components/MapsComponents.tsx';
import { PropertyCard } from './components/PropertyCard.tsx';
import { PropertyDetailView } from './components/PropertyDetailView.tsx';
import { SellLandFlow } from './components/SellLandFlow.tsx';
import {
  auth,
  authFetch,
  getActiveBearerToken,
  logOut,
  optionalAuthFetch,
} from './lib/firebase.ts';
import {
  formatAreaConversions,
  formatINR,
  getVerificationCopy,
  LAND_CATEGORIES,
  POPULAR_INDIAN_STATES,
  type PropertyListing,
  type SearchFilterState,
  type UserAccount,
} from './types.ts';

type AppPage =
  | 'home'
  | 'browse'
  | 'map'
  | 'detail'
  | 'compare'
  | 'sell'
  | 'dashboard';

const POPULAR_CORRIDORS = [
  {
    name: 'Ludhiana & Doaba Belt',
    state: 'Punjab',
    focus: 'Canal-irrigated agricultural acreage',
    image: '/src/assets/images/land_agricultural_punjab_1797334052827.jpg',
  },
  {
    name: 'Pune–Alibaug Corridor',
    state: 'Maharashtra',
    focus: 'Highway commercial & coastal farmhouses',
    image: '/src/assets/images/land_farmhouse_alibaug_1797334054059.jpg',
  },
  {
    name: 'Coorg & Malnad Hills',
    state: 'Karnataka',
    focus: 'Coffee estate plots & timbered retreats',
    image: '/src/assets/images/land_residential_plot_coorg_1797334053084.jpg',
  },
  {
    name: 'Shimla & Kotgarh Ridge',
    state: 'Himachal Pradesh',
    focus: 'Terraced apple orchards & valley slopes',
    image: '/src/assets/images/land_orchard_himachal_1797334054367.jpg',
  },
];

const TESTIMONIALS = [
  {
    quote:
      'Before listing on LandHub, local brokers brought unqualified inquiries for months. Within three weeks of pinning our Jagraon parcel with canal irrigation details, we hosted four direct site inspections with serious buyers.',
    name: 'Harpreet Singh Gill',
    role: 'Agricultural Landowner, Ludhiana (Punjab)',
  },
  {
    quote:
      'Seeing exact coordinates on the satellite map alongside honest document review status saved us multiple wasted trips. Our advocate verified the 7/12 extract directly and we closed our Khalapur commercial parcel smoothly.',
    name: 'Meenakshi Iyer',
    role: 'Director, Sahyadri Cold Chain Warehousing (Pune)',
  },
  {
    quote:
      'Comparing three Coorg estate plots side by side—by price per acre, approach road width, and water source—made our family decision completely transparent.',
    name: 'Rohan & Ananya Rao',
    role: 'Estate Plot Buyers, Bengaluru (Karnataka)',
  },
];

export default function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [selectedPropertyId, setSelectedPropertyId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<UserAccount | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDefaultRole, setAuthDefaultRole] = useState<'buyer' | 'seller'>('buyer');

  const [properties, setProperties] = useState<PropertyListing[]>([]);
  const [loadingProperties, setLoadingProperties] = useState(true);
  const [propertiesError, setPropertiesError] = useState<string | null>(null);

  const [filters, setFilters] = useState<SearchFilterState>({
    q: '',
    category: 'All',
    state: 'All',
    minPrice: '',
    maxPrice: '',
    minArea: '',
    verification: 'all',
    sort: 'newest',
  });

  const [selectedMapPropertyId, setSelectedMapPropertyId] = useState<number | null>(null);
  const [comparedProperties, setComparedProperties] = useState<PropertyListing[]>([]);

  const [legalModalMode, setLegalModalMode] = useState<
    'privacy' | 'terms' | 'disclaimer' | null
  >(null);
  const [reportTarget, setReportTarget] = useState<PropertyListing | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  // Listen for Google Maps Demo Key quota errors
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Sync Firebase auth session
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        const token = await getActiveBearerToken();
        if (!token) {
          setUser(null);
        }
        return;
      }
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
        }
      } catch {
        // Ignore transient sync failures
      }
    });
    return () => unsub();
  }, []);

  const fetchProperties = useCallback(async (activeFilters: SearchFilterState) => {
    setLoadingProperties(true);
    setPropertiesError(null);
    try {
      const params = new URLSearchParams();
      if (activeFilters.q.trim()) params.set('q', activeFilters.q.trim());
      if (activeFilters.category !== 'All') params.set('category', activeFilters.category);
      if (activeFilters.state !== 'All') params.set('state', activeFilters.state);
      if (activeFilters.minPrice) params.set('minPrice', activeFilters.minPrice);
      if (activeFilters.maxPrice) params.set('maxPrice', activeFilters.maxPrice);
      if (activeFilters.minArea) params.set('minArea', activeFilters.minArea);
      if (activeFilters.verification !== 'all') {
        params.set('verification', activeFilters.verification);
      }
      if (activeFilters.sort) params.set('sort', activeFilters.sort);

      const res = await optionalAuthFetch(`/api/properties?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load properties.');
      }
      setProperties(data.properties ?? []);
    } catch (err) {
      setPropertiesError(
        err instanceof Error ? err.message : 'Unable to load properties.',
      );
    } finally {
      setLoadingProperties(false);
    }
  }, []);

  useEffect(() => {
    void fetchProperties(filters);
  }, [fetchProperties, filters]);

  const handleNavigate = (nextPage: AppPage) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDetail = (id: number) => {
    setSelectedPropertyId(id);
    handleNavigate('detail');
  };

  const handleToggleFavorite = async (propertyId: number) => {
    if (!user) {
      setAuthDefaultRole('buyer');
      setAuthModalOpen(true);
      showToast('Please sign in to save land parcels to your favourites.');
      return;
    }
    try {
      const res = await authFetch(`/api/favorites/${propertyId}`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setProperties((prev) =>
          prev.map((p) =>
            p.id === propertyId ? { ...p, isFavorite: data.isFavorite } : p,
          ),
        );
        showToast(
          data.isFavorite ? 'Saved to your favourites.' : 'Removed from favourites.',
        );
      }
    } catch {
      showToast('Could not update favourites.');
    }
  };

  const handleToggleCompare = (property: PropertyListing) => {
    setComparedProperties((prev) => {
      const exists = prev.some((p) => p.id === property.id);
      if (exists) {
        showToast('Removed parcel from comparison.');
        return prev.filter((p) => p.id !== property.id);
      }
      if (prev.length >= 4) {
        showToast('You can compare up to 4 land parcels at a time.');
        return prev;
      }
      showToast('Added parcel to comparison list.');
      return [...prev, property];
    });
  };

  const handleSignOut = async () => {
    await logOut();
    setUser(null);
    handleNavigate('home');
    showToast('Signed out of LandHub.');
  };

  const featuredListings = useMemo(() => {
    const feat = properties.filter((p) => p.featured);
    return (feat.length > 0 ? feat : properties).slice(0, 3);
  }, [properties]);

  const recentListings = useMemo(() => properties.slice(0, 3), [properties]);
  const comparedIds = useMemo(
    () => comparedProperties.map((p) => p.id),
    [comparedProperties],
  );

  const selectedDetailProperty = useMemo(
    () => properties.find((p) => p.id === selectedPropertyId) ?? null,
    [properties, selectedPropertyId],
  );

  const similarProperties = useMemo(() => {
    if (!selectedDetailProperty) return properties.slice(0, 3);
    return properties
      .filter(
        (p) =>
          p.id !== selectedDetailProperty.id &&
          (p.category === selectedDetailProperty.category ||
            p.state === selectedDetailProperty.state),
      )
      .slice(0, 3);
  }, [properties, selectedDetailProperty]);

  return (
    <LandHubMapsProvider>
      <div className="min-h-screen flex flex-col bg-white text-emerald-950">
        {/* Google Maps Quota Warning Banner (only shown when quota error triggers) */}
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Strict 3-Zone Top Bar */}
        <header className="sticky top-0 z-40 border-b border-emerald-950/10 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 md:px-6">
            {/* Zone 1: Single clean wordmark */}
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="font-display text-2xl font-bold tracking-tight text-emerald-950 whitespace-nowrap shrink-0"
            >
              LandHub
            </button>

            {/* Zone 2: 4 concise single-line nav links */}
            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-emerald-950/75">
              <button
                type="button"
                onClick={() => handleNavigate('browse')}
                className={`hover:text-emerald-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                  page === 'browse' ? 'text-emerald-950 underline' : ''
                }`}
              >
                Browse Land
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('map')}
                className={`hover:text-emerald-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                  page === 'map' ? 'text-emerald-950 underline' : ''
                }`}
              >
                Map Explorer
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('compare')}
                className={`hover:text-emerald-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  page === 'compare' ? 'text-emerald-950 underline' : ''
                }`}
              >
                Compare ({comparedProperties.length})
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={() => handleNavigate('dashboard')}
                  className={`hover:text-emerald-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                    page === 'dashboard' ? 'text-emerald-950 underline' : ''
                  }`}
                >
                  {user.role === 'admin' ? 'Admin Console' : 'Dashboard'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthDefaultRole('buyer');
                    setAuthModalOpen(true);
                  }}
                  className="hover:text-emerald-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              )}
            </nav>

            {/* Zone 3: 1 primary CTA + mobile drawer toggle */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAuthDefaultRole('seller');
                  handleNavigate('sell');
                }}
                className="rounded-lg bg-emerald-950 px-4 py-2 text-xs md:text-sm font-semibold text-white transition-colors hover:bg-emerald-900 whitespace-nowrap shrink-0"
              >
                Sell Your Land
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-950/15 text-emerald-950 md:hidden"
                aria-label="Toggle navigation menu"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="border-t border-emerald-950/10 bg-white px-4 py-3 md:hidden">
              <div className="flex flex-col gap-2 text-sm font-medium text-emerald-950">
                <button
                  type="button"
                  onClick={() => handleNavigate('browse')}
                  className="py-2 text-left"
                >
                  Browse Land
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('map')}
                  className="py-2 text-left"
                >
                  Map Explorer
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('compare')}
                  className="py-2 text-left"
                >
                  Compare ({comparedProperties.length})
                </button>
                {user ? (
                  <button
                    type="button"
                    onClick={() => handleNavigate('dashboard')}
                    className="py-2 text-left"
                  >
                    {user.role === 'admin' ? 'Admin Console' : 'Dashboard'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setAuthModalOpen(true);
                    }}
                    className="py-2 text-left"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>
          )}
        </header>

        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 rounded-lg border border-amber-500/40 bg-emerald-950 px-4 py-3 text-xs font-medium text-white shadow-lg">
            {toastMessage}
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1">
          {page === 'home' && (
            <>
              {/* Hero Section */}
              <section className="relative overflow-hidden bg-emerald-950">
                <img
                  src="/src/assets/images/hero_indian_farmland_1797334052966.jpg"
                  alt="Fertile agricultural land and scenic estates across India"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover opacity-55"
                />
                <div className="absolute inset-0 bg-linear-to-b from-emerald-950/75 via-emerald-950/55 to-emerald-950/85" />

                <div className="relative mx-auto max-w-7xl px-4 py-16 md:px-6 md:py-24">
                  <div className="max-w-3xl space-y-4">
                    <h1
                      className="text-4xl font-semibold leading-tight text-white md:text-6xl"
                      style={{ textWrap: 'balance' }}
                    >
                      Find Your Perfect Piece of Land.
                    </h1>
                    <p className="max-w-xl text-base text-white/85 md:text-lg">
                      Discover, explore and buy verified land across India. Agricultural acreage, commercial highway parcels, residential plots, and countryside farmhouses.
                    </p>
                  </div>

                  {/* 5-Field Search Bar */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleNavigate('browse');
                    }}
                    className="mt-8 rounded-2xl border border-white/15 bg-white p-3 shadow-xl md:p-4"
                  >
                    <div className="grid gap-3 md:grid-cols-6">
                      <div className="md:col-span-2">
                        <label className="block px-1 text-[11px] font-semibold text-emerald-950/65">
                          Location
                        </label>
                        <input
                          type="text"
                          value={filters.q}
                          onChange={(e) =>
                            setFilters((f) => ({ ...f, q: e.target.value }))
                          }
                          placeholder="City, district, village or state"
                          className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3 py-2 text-sm text-emerald-950 outline-none focus:border-amber-600"
                        />
                      </div>

                      <div>
                        <label className="block px-1 text-[11px] font-semibold text-emerald-950/65">
                          Land Type
                        </label>
                        <select
                          value={filters.category}
                          onChange={(e) =>
                            setFilters((f) => ({ ...f, category: e.target.value }))
                          }
                          className="mt-1 w-full rounded-lg border border-emerald-950/15 bg-white px-3 py-2 text-sm text-emerald-950 outline-none focus:border-amber-600"
                        >
                          {LAND_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block px-1 text-[11px] font-semibold text-emerald-950/65">
                          Min Price
                        </label>
                        <select
                          value={filters.minPrice}
                          onChange={(e) =>
                            setFilters((f) => ({ ...f, minPrice: e.target.value }))
                          }
                          className="mt-1 w-full rounded-lg border border-emerald-950/15 bg-white px-3 py-2 text-sm text-emerald-950 outline-none focus:border-amber-600"
                        >
                          <option value="">Any</option>
                          <option value="2500000">₹25 Lakh</option>
                          <option value="5000000">₹50 Lakh</option>
                          <option value="10000000">₹1 Cr</option>
                          <option value="25000000">₹2.5 Cr</option>
                          <option value="50000000">₹5 Cr</option>
                        </select>
                      </div>

                      <div>
                        <label className="block px-1 text-[11px] font-semibold text-emerald-950/65">
                          Max Price
                        </label>
                        <select
                          value={filters.maxPrice}
                          onChange={(e) =>
                            setFilters((f) => ({ ...f, maxPrice: e.target.value }))
                          }
                          className="mt-1 w-full rounded-lg border border-emerald-950/15 bg-white px-3 py-2 text-sm text-emerald-950 outline-none focus:border-amber-600"
                        >
                          <option value="">Any</option>
                          <option value="15000000">₹1.5 Cr</option>
                          <option value="30000000">₹3 Cr</option>
                          <option value="60000000">₹6 Cr</option>
                          <option value="100000000">₹10 Cr</option>
                        </select>
                      </div>

                      <div>
                        <label className="block px-1 text-[11px] font-semibold text-emerald-950/65">
                          Min Area (Acres)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={filters.minArea}
                          onChange={(e) =>
                            setFilters((f) => ({ ...f, minArea: e.target.value }))
                          }
                          placeholder="e.g. 1.5"
                          className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3 py-2 text-sm text-emerald-950 outline-none focus:border-amber-600"
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-950/10 pt-3">
                      <div className="flex flex-wrap items-center gap-4 text-xs text-emerald-950/65">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-800" />
                          <span>Clear Verified vs Unverified Status</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-amber-700" />
                          <span>Exact Google Maps Pin Locations</span>
                        </span>
                      </div>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-950 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-900"
                      >
                        <Search className="h-4 w-4" />
                        <span>Search Land</span>
                      </button>
                    </div>
                  </form>
                </div>
              </section>

              {/* Featured Land Listings */}
              <section className="mx-auto max-w-7xl px-4 py-14 md:px-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="text-3xl font-semibold text-emerald-950">
                      Featured Land Listings
                    </h2>
                    <p className="mt-1 text-sm text-emerald-950/65">
                      High-demand agricultural, commercial, and estate parcels with full boundary details.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('browse')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-900 hover:text-amber-800"
                  >
                    <span>Explore all parcels</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {loadingProperties ? (
                  <div className="mt-6 grid gap-6 md:grid-cols-3">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-96 animate-pulse rounded-xl bg-emerald-950/5"
                      />
                    ))}
                  </div>
                ) : propertiesError ? (
                  <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
                    {propertiesError}
                  </div>
                ) : (
                  <div className="mt-6 grid gap-6 md:grid-cols-3">
                    {featuredListings.map((prop) => (
                      <PropertyCard
                        key={prop.id}
                        property={prop}
                        isCompared={comparedIds.includes(prop.id)}
                        onOpenDetail={handleOpenDetail}
                        onToggleFavorite={(id) => void handleToggleFavorite(id)}
                        onToggleCompare={handleToggleCompare}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Popular Locations */}
              <section className="border-y border-emerald-950/10 bg-emerald-50/35 py-14">
                <div className="mx-auto max-w-7xl px-4 md:px-6">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <h2 className="text-3xl font-semibold text-emerald-950">
                        Popular Land Corridors Across India
                      </h2>
                      <p className="mt-1 text-sm text-emerald-950/65">
                        Select a region to browse active listings and inspect locations on the interactive map.
                      </p>
                    </div>
                  </div>

                  <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {POPULAR_CORRIDORS.map((loc) => (
                      <button
                        key={loc.state}
                        type="button"
                        onClick={() => {
                          setFilters((f) => ({ ...f, state: loc.state, q: '' }));
                          handleNavigate('browse');
                        }}
                        className="group overflow-hidden rounded-xl border border-emerald-950/12 bg-white text-left transition-all hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <div className="aspect-4/3 overflow-hidden bg-emerald-950/5">
                          <img
                            src={loc.image}
                            alt={loc.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-4">
                          <div className="text-xs font-medium text-amber-800">{loc.state}</div>
                          <h3 className="mt-0.5 text-base font-semibold text-emerald-950">
                            {loc.name}
                          </h3>
                          <p className="mt-1 text-xs text-emerald-950/65">{loc.focus}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Recently Added Properties */}
              <section className="mx-auto max-w-7xl px-4 py-14 md:px-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="text-3xl font-semibold text-emerald-950">
                      Recently Added Properties
                    </h2>
                    <p className="mt-1 text-sm text-emerald-950/65">
                      Freshly approved farmland, residential plots, and orchards directly from owners.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('map')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-900 hover:text-amber-800"
                  >
                    <MapIcon className="h-4 w-4" />
                    <span>Open Map Explorer</span>
                  </button>
                </div>

                <div className="mt-6 grid gap-6 md:grid-cols-3">
                  {recentListings.map((prop) => (
                    <PropertyCard
                      key={`recent_${prop.id}`}
                      property={prop}
                      isCompared={comparedIds.includes(prop.id)}
                      onOpenDetail={handleOpenDetail}
                      onToggleFavorite={(id) => void handleToggleFavorite(id)}
                      onToggleCompare={handleToggleCompare}
                    />
                  ))}
                </div>
              </section>

              {/* How It Works */}
              <section className="border-t border-emerald-950/10 bg-emerald-950 py-16 text-white">
                <div className="mx-auto max-w-7xl px-4 md:px-6">
                  <div className="max-w-2xl">
                    <h2 className="text-3xl font-semibold text-white">
                      How LandHub Works
                    </h2>
                    <p className="mt-2 text-sm text-white/75">
                      Transparent discovery from initial map screening to direct landowner inspection and independent legal due diligence.
                    </p>
                  </div>

                  <div className="mt-10 grid gap-8 md:grid-cols-3">
                    <div className="border-t border-white/20 pt-5">
                      <div className="font-mono text-xs text-amber-400">01</div>
                      <h3 className="mt-2 text-xl font-semibold text-white">
                        Search by Acreage, Price &amp; Map Pin
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/75">
                        Filter parcels across agricultural, commercial, residential, and farmhouse categories. Inspect road frontage and terrain directly on Google Maps.
                      </p>
                    </div>

                    <div className="border-t border-white/20 pt-5">
                      <div className="font-mono text-xs text-amber-400">02</div>
                      <h3 className="mt-2 text-xl font-semibold text-white">
                        Check Document Review Status
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/75">
                        Every listing clearly marks whether ownership documents (7/12, Jamabandi, Sale Deed) were checked by moderation or remain unverified.
                      </p>
                    </div>

                    <div className="border-t border-white/20 pt-5">
                      <div className="font-mono text-xs text-amber-400">03</div>
                      <h3 className="mt-2 text-xl font-semibold text-white">
                        Connect Directly &amp; Verify Title
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/75">
                        Reach sellers via WhatsApp, phone, or enquiry form to arrange site visits, then conduct independent revenue and title checks with your advocate.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Testimonials */}
              <section className="mx-auto max-w-7xl px-4 py-14 md:px-6">
                <h2 className="text-3xl font-semibold text-emerald-950">
                  Trusted by Landowners &amp; Buyers
                </h2>
                <div className="mt-7 grid gap-6 md:grid-cols-3">
                  {TESTIMONIALS.map((t) => (
                    <blockquote
                      key={t.name}
                      className="flex flex-col justify-between rounded-xl border border-emerald-950/12 bg-white p-6"
                    >
                      <p className="text-sm leading-relaxed text-emerald-950/80">
                        &ldquo;{t.quote}&rdquo;
                      </p>
                      <footer className="mt-5 border-t border-emerald-950/10 pt-3.5">
                        <div className="text-sm font-semibold text-emerald-950">
                          {t.name}
                        </div>
                        <div className="text-xs text-emerald-950/60">{t.role}</div>
                      </footer>
                    </blockquote>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* BROWSE & MAP EXPLORER VIEWS */}
          {(page === 'browse' || page === 'map') && (
            <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-emerald-950/10 pb-5">
                <div>
                  <h1 className="text-3xl font-semibold text-emerald-950">
                    {page === 'map' ? 'Interactive Land Map Explorer' : 'Browse Land Across India'}
                  </h1>
                  <p className="mt-1 text-sm text-emerald-950/65 tabular-nums">
                    Showing {properties.length} approved land parcel{properties.length === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex rounded-lg bg-emerald-950/5 p-1">
                    <button
                      type="button"
                      onClick={() => setPage('browse')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                        page === 'browse'
                          ? 'bg-white text-emerald-950 shadow-xs'
                          : 'text-emerald-950/70'
                      }`}
                    >
                      <Grid2x2 className="h-3.5 w-3.5" />
                      <span>Grid View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPage('map')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                        page === 'map'
                          ? 'bg-white text-emerald-950 shadow-xs'
                          : 'text-emerald-950/70'
                      }`}
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      <span>Map View</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Filter Toolbar */}
              <div className="mt-5 grid gap-3 rounded-xl border border-emerald-950/12 bg-emerald-50/30 p-4 md:grid-cols-6">
                <input
                  type="text"
                  value={filters.q}
                  onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
                  placeholder="Search location or title..."
                  className="rounded-lg border border-emerald-950/15 bg-white px-3 py-2 text-xs outline-none focus:border-amber-600 md:col-span-2"
                />

                <select
                  value={filters.state}
                  onChange={(e) => setFilters((f) => ({ ...f, state: e.target.value }))}
                  className="rounded-lg border border-emerald-950/15 bg-white px-3 py-2 text-xs outline-none focus:border-amber-600"
                >
                  {POPULAR_INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st === 'All' ? 'All States' : st}
                    </option>
                  ))}
                </select>

                <select
                  value={filters.category}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, category: e.target.value }))
                  }
                  className="rounded-lg border border-emerald-950/15 bg-white px-3 py-2 text-xs outline-none focus:border-amber-600"
                >
                  {LAND_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'All' ? 'All Land Types' : cat}
                    </option>
                  ))}
                </select>

                <select
                  value={filters.verification}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, verification: e.target.value }))
                  }
                  className="rounded-lg border border-emerald-950/15 bg-white px-3 py-2 text-xs outline-none focus:border-amber-600"
                >
                  <option value="all">Any Verification</option>
                  <option value="verified">Document Checked</option>
                  <option value="documents_submitted">Docs Under Review</option>
                  <option value="unverified">Unverified</option>
                </select>

                <select
                  value={filters.sort}
                  onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value }))}
                  className="rounded-lg border border-emerald-950/15 bg-white px-3 py-2 text-xs outline-none focus:border-amber-600"
                >
                  <option value="newest">Newest First</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="area_desc">Largest Area First</option>
                </select>
              </div>

              {page === 'map' ? (
                <div className="mt-6 grid gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <LandExplorerMap
                      properties={properties}
                      selectedPropertyId={selectedMapPropertyId}
                      onSelectProperty={setSelectedMapPropertyId}
                      onOpenDetail={handleOpenDetail}
                    />
                  </div>
                  <div className="max-h-[520px] space-y-3 overflow-y-auto pr-1 lg:col-span-5">
                    {properties.length === 0 ? (
                      <div className="rounded-xl border border-emerald-950/12 p-6 text-center text-sm text-emerald-950/65">
                        No matching parcels found. Try clearing filters.
                      </div>
                    ) : (
                      properties.map((p) => {
                        const active = selectedMapPropertyId === p.id;
                        return (
                          <div
                            key={p.id}
                            onClick={() => setSelectedMapPropertyId(p.id)}
                            className={`flex cursor-pointer gap-3.5 rounded-xl border p-3 transition-colors ${
                              active
                                ? 'border-amber-600 bg-amber-50/40'
                                : 'border-emerald-950/12 bg-white hover:border-emerald-950/25'
                            }`}
                          >
                            <img
                              src={p.images[0]}
                              alt={p.title}
                              referrerPolicy="no-referrer"
                              className="h-24 w-28 shrink-0 rounded-lg object-cover"
                            />
                            <div className="flex flex-1 flex-col justify-between">
                              <div>
                                <div className="text-[11px] text-emerald-950/60">
                                  {p.category} · {p.city}, {p.state}
                                </div>
                                <h3 className="mt-0.5 text-sm font-semibold text-emerald-950 line-clamp-1">
                                  {p.title}
                                </h3>
                              </div>
                              <div className="flex items-center justify-between pt-2">
                                <span className="text-sm font-semibold tabular-nums text-emerald-950">
                                  {formatINR(p.expectedPriceInr)} · {p.areaValue} {p.areaUnit}
                                </span>
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    handleOpenDetail(p.id);
                                  }}
                                  className="text-xs font-semibold text-amber-800 hover:underline"
                                >
                                  Details
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-6">
                  {properties.length === 0 ? (
                    <div className="rounded-xl border border-emerald-950/12 bg-emerald-50/30 p-10 text-center">
                      <p className="text-sm text-emerald-950/75">
                        No land listings match your current filters.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setFilters({
                            q: '',
                            category: 'All',
                            state: 'All',
                            minPrice: '',
                            maxPrice: '',
                            minArea: '',
                            verification: 'all',
                            sort: 'newest',
                          })
                        }
                        className="mt-3 rounded-lg bg-emerald-950 px-4 py-2 text-xs font-medium text-white"
                      >
                        Reset All Filters
                      </button>
                    </div>
                  ) : (
                    <div className="grid gap-6 md:grid-cols-3">
                      {properties.map((prop) => (
                        <PropertyCard
                          key={prop.id}
                          property={prop}
                          isCompared={comparedIds.includes(prop.id)}
                          onOpenDetail={handleOpenDetail}
                          onToggleFavorite={(id) => void handleToggleFavorite(id)}
                          onToggleCompare={handleToggleCompare}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* PROPERTY DETAILS PAGE */}
          {page === 'detail' && selectedPropertyId && (
            <PropertyDetailView
              propertyId={selectedPropertyId}
              user={user}
              similarProperties={similarProperties}
              comparedIds={comparedIds}
              onBack={() => handleNavigate('browse')}
              onOpenDetail={handleOpenDetail}
              onToggleFavorite={(id) => void handleToggleFavorite(id)}
              onToggleCompare={handleToggleCompare}
              onOpenReport={(p) => setReportTarget(p)}
              onOpenDisclaimer={() => setLegalModalMode('disclaimer')}
            />
          )}

          {/* COMPARE PROPERTIES PAGE */}
          {page === 'compare' && (
            <div className="mx-auto max-w-6xl px-4 py-10 md:px-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-emerald-950/10 pb-5">
                <div>
                  <h1 className="text-3xl font-semibold text-emerald-950">
                    Compare Land Parcels
                  </h1>
                  <p className="mt-1 text-sm text-emerald-950/65">
                    Side-by-side comparison of price per acre, total area, utilities, and verification status.
                  </p>
                </div>
                {comparedProperties.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setComparedProperties([])}
                    className="rounded-lg border border-emerald-950/15 px-4 py-2 text-xs font-medium text-emerald-950 hover:bg-emerald-50"
                  >
                    Clear Selection
                  </button>
                )}
              </div>

              {comparedProperties.length === 0 ? (
                <div className="mt-8 rounded-2xl border border-emerald-950/12 bg-emerald-50/30 p-10 text-center">
                  <GitCompareArrows className="mx-auto h-8 w-8 text-emerald-900/50" />
                  <p className="mt-3 text-sm text-emerald-950/75">
                    Select &ldquo;Compare&rdquo; on up to 4 land parcels to analyze pricing, acreage, and connectivity side by side.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleNavigate('browse')}
                    className="mt-4 rounded-lg bg-emerald-950 px-5 py-2.5 text-xs font-semibold text-white"
                  >
                    Browse Properties
                  </button>
                </div>
              ) : (
                <div className="mt-6 overflow-x-auto rounded-xl border border-emerald-950/12 bg-white">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="border-b border-emerald-950/10 bg-emerald-50/40">
                      <tr>
                        <th className="w-44 px-4 py-3.5 font-semibold text-emerald-950/70">
                          Attribute
                        </th>
                        {comparedProperties.map((p) => (
                          <th key={p.id} className="px-4 py-3.5 font-semibold text-emerald-950">
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(p.id)}
                                className="text-left hover:underline"
                              >
                                {p.title}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleCompare(p)}
                                className="text-emerald-950/50 hover:text-red-700"
                                aria-label="Remove"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-950/10">
                      <tr>
                        <td className="px-4 py-3 font-medium text-emerald-950/70">Category</td>
                        {comparedProperties.map((p) => (
                          <td key={p.id} className="px-4 py-3">{p.category}</td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-emerald-950/70">Location</td>
                        {comparedProperties.map((p) => (
                          <td key={p.id} className="px-4 py-3">
                            {p.city}, {p.district}, {p.state}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-emerald-950/70">Expected Price</td>
                        {comparedProperties.map((p) => (
                          <td key={p.id} className="px-4 py-3 font-semibold tabular-nums">
                            {formatINR(p.expectedPriceInr)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-emerald-950/70">Price / Acre</td>
                        {comparedProperties.map((p) => (
                          <td key={p.id} className="px-4 py-3 tabular-nums">
                            {formatINR(p.pricePerAcreInr)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-emerald-950/70">Area</td>
                        {comparedProperties.map((p) => {
                          const conv = formatAreaConversions(p.areaAcresNormalized);
                          return (
                            <td key={p.id} className="px-4 py-3 tabular-nums">
                              <div className="font-semibold">
                                {p.areaValue} {p.areaUnit}
                              </div>
                              <div className="text-[11px] text-emerald-950/55">
                                {conv.acres} Ac / {conv.bigha} Bigha
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-emerald-950/70">Verification</td>
                        {comparedProperties.map((p) => {
                          const v = getVerificationCopy(p.verificationStatus);
                          return (
                            <td key={p.id} className="px-4 py-3">
                              <span className="inline-flex items-center gap-1">
                                {v.tone === 'verified' ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                                ) : (
                                  <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                                )}
                                <span>{v.label}</span>
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-emerald-950/70">Road Access</td>
                        {comparedProperties.map((p) => (
                          <td key={p.id} className="px-4 py-3">{p.roadConnectivity}</td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-emerald-950/70">Water</td>
                        {comparedProperties.map((p) => (
                          <td key={p.id} className="px-4 py-3">{p.waterAvailability}</td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-emerald-950/70">Electricity</td>
                        {comparedProperties.map((p) => (
                          <td key={p.id} className="px-4 py-3">{p.electricityAvailability}</td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* SELL YOUR LAND FLOW */}
          {page === 'sell' && (
            <SellLandFlow
              user={user}
              onRequireAuth={() => {
                setAuthDefaultRole('seller');
                setAuthModalOpen(true);
              }}
              onCancel={() => handleNavigate('home')}
              onPublished={(newPropertyId) => {
                showToast('Land listing submitted for moderation review!');
                void fetchProperties(filters);
                handleOpenDetail(newPropertyId);
              }}
            />
          )}

          {/* BUYER, SELLER & ADMIN DASHBOARDS */}
          {page === 'dashboard' && (
            user ? (
              <Dashboards
                user={user}
                comparedIds={comparedIds}
                onOpenDetail={handleOpenDetail}
                onToggleFavorite={(id) => void handleToggleFavorite(id)}
                onToggleCompare={handleToggleCompare}
                onStartSellLand={() => handleNavigate('sell')}
                onUserUpdated={(updated) => setUser(updated)}
                onSignOut={() => void handleSignOut()}
              />
            ) : (
              <div className="mx-auto max-w-lg px-4 py-16 text-center">
                <h2 className="text-2xl font-semibold text-emerald-950">Sign In Required</h2>
                <p className="mt-2 text-sm text-emerald-950/70">
                  Access your saved favourites, seller listings, and enquiries by signing in.
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="mt-5 rounded-lg bg-emerald-950 px-6 py-2.5 text-sm font-medium text-white"
                >
                  Sign In to LandHub
                </button>
              </div>
            )
          )}
        </main>

        {/* Quiet Legal & Navigation Footer */}
        <footer className="border-t border-emerald-950/10 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-10 md:px-6">
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4 text-xs leading-relaxed text-emerald-950/80">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                <strong>Marketplace Due-Diligence Disclaimer:</strong> LandHub connects land buyers and sellers and visually reviews seller-submitted documents only where indicated. Buyers must independently verify title, chain of ownership, encumbrances, land-use conversion permissions, and applicable local/state regulations before purchasing.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-emerald-950/10 pt-6 text-xs text-emerald-950/65">
              <div className="flex items-center gap-3">
                <span className="font-display text-base font-bold text-emerald-950">
                  LandHub
                </span>
                <span>·</span>
                <span>© {new Date().getFullYear()} LandHub Marketplace India</span>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => setLegalModalMode('disclaimer')}
                  className="hover:text-emerald-950 hover:underline"
                >
                  Buyer Disclaimer
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModalMode('privacy')}
                  className="hover:text-emerald-950 hover:underline"
                >
                  Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModalMode('terms')}
                  className="hover:text-emerald-950 hover:underline"
                >
                  Terms &amp; Conditions
                </button>
              </div>
            </div>
          </div>
        </footer>

        {/* Modals */}
        <AuthModal
          open={authModalOpen}
          defaultRole={authDefaultRole}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={(u) => {
            setUser(u);
            showToast(`Signed in as ${u.fullName}`);
            void fetchProperties(filters);
          }}
        />

        <LegalModal mode={legalModalMode} onClose={() => setLegalModalMode(null)} />

        <ReportListingModal
          propertyId={reportTarget?.id ?? null}
          propertyTitle={reportTarget?.title ?? ''}
          defaultEmail={user?.email ?? ''}
          onClose={() => setReportTarget(null)}
          onSubmitted={() => showToast('Report submitted to LandHub moderation team.')}
        />
      </div>
    </LandHubMapsProvider>
  );
}
