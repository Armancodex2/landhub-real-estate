import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Eye,
  FileLock2,
  LogOut,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatINR,
  type ActivityLogItem,
  type DocumentMetadata,
  type EnquiryItem,
  type PropertyListing,
  type ReportItem,
  type UserAccount,
} from '../types.ts';
import { PropertyCard } from './PropertyCard.tsx';

interface DashboardsProps {
  user: UserAccount;
  comparedIds: number[];
  onOpenDetail: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onToggleCompare: (property: PropertyListing) => void;
  onStartSellLand: () => void;
  onUserUpdated: (user: UserAccount) => void;
  onSignOut: () => void;
}

export const Dashboards: React.FC<DashboardsProps> = ({
  user,
  comparedIds,
  onOpenDetail,
  onToggleFavorite,
  onToggleCompare,
  onStartSellLand,
  onUserUpdated,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<'buyer' | 'seller' | 'admin'>(
    user.role === 'admin' ? 'admin' : user.role === 'seller' ? 'seller' : 'buyer',
  );

  // Buyer & Seller state
  const [favoritesList, setFavoritesList] = useState<PropertyListing[]>([]);
  const [sellerListings, setSellerListings] = useState<PropertyListing[]>([]);
  const [sentEnquiries, setSentEnquiries] = useState<EnquiryItem[]>([]);
  const [receivedEnquiries, setReceivedEnquiries] = useState<EnquiryItem[]>([]);
  const [loadingUserPanel, setLoadingUserPanel] = useState(true);

  // Profile form state
  const [profileName, setProfileName] = useState(user.fullName);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [profileCity, setProfileCity] = useState(user.city);
  const [profileSaving, setProfileSaving] = useState(false);

  // Admin state
  const [adminData, setAdminData] = useState<{
    properties: Array<PropertyListing & { sellerName: string; sellerEmail: string }>;
    documents: DocumentMetadata[];
    users: UserAccount[];
    enquiries: EnquiryItem[];
    reports: ReportItem[];
    activityLogs: ActivityLogItem[];
  } | null>(null);
  const [adminTab, setAdminTab] = useState<
    'listings' | 'documents' | 'users' | 'enquiries' | 'reports' | 'activity'
  >('listings');
  const [inspectedDoc, setInspectedDoc] = useState<{
    id: number;
    documentType: string;
    fileName: string;
    mimeType: string;
    fileDataBase64: string;
    reviewStatus: string;
  } | null>(null);

  const loadUserWorkspace = useCallback(async () => {
    setLoadingUserPanel(true);
    try {
      const [favRes, enqRes, sellRes] = await Promise.all([
        authFetch('/api/favorites'),
        authFetch('/api/enquiries/mine'),
        authFetch('/api/seller/listings'),
      ]);
      if (favRes.ok) {
        const f = await favRes.json();
        setFavoritesList(f.favorites ?? []);
      }
      if (enqRes.ok) {
        const e = await enqRes.json();
        setSentEnquiries(e.sent ?? []);
        setReceivedEnquiries(e.received ?? []);
      }
      if (sellRes.ok) {
        const s = await sellRes.json();
        setSellerListings(s.listings ?? []);
      }
    } finally {
      setLoadingUserPanel(false);
    }
  }, []);

  const loadAdminOverview = useCallback(async () => {
    if (user.role !== 'admin') return;
    const res = await authFetch('/api/admin/overview');
    if (res.ok) {
      const data = await res.json();
      setAdminData(data);
    }
  }, [user.role]);

  useEffect(() => {
    void loadUserWorkspace();
    if (user.role === 'admin') {
      void loadAdminOverview();
    }
  }, [loadUserWorkspace, loadAdminOverview, user.role]);

  const handleSaveProfile = async (nextRole?: 'buyer' | 'seller') => {
    setProfileSaving(true);
    try {
      const res = await authFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profileName,
          phone: profilePhone,
          city: profileCity,
          role: nextRole,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        onUserUpdated(data.user);
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handleUpdateEnquiryStatus = async (
    enquiryId: number,
    status: EnquiryItem['status'],
  ) => {
    const res = await authFetch(`/api/enquiries/${enquiryId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadUserWorkspace();
    }
  };

  const handleDeleteListing = async (id: number) => {
    const res = await authFetch(`/api/properties/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadUserWorkspace();
      if (user.role === 'admin') await loadAdminOverview();
    }
  };

  // Admin Handlers
  const handleModerateListing = async (
    id: number,
    payload: { listingStatus?: string; featured?: boolean; verificationNote?: string },
  ) => {
    const res = await authFetch(`/api/admin/properties/${id}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (res.ok) await loadAdminOverview();
  };

  const handleInspectDocument = async (docId: number) => {
    const res = await authFetch(`/api/documents/${docId}`);
    if (res.ok) {
      const data = await res.json();
      setInspectedDoc(data.document);
    }
  };

  const handleReviewDocument = async (
    docId: number,
    reviewStatus: 'verified' | 'rejected',
  ) => {
    const res = await authFetch(`/api/admin/documents/${docId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({
        reviewStatus,
        reviewRemarks:
          reviewStatus === 'verified'
            ? 'Ownership extract checked and matched against parcel details.'
            : 'Document unreadable or mismatch detected during review.',
      }),
    });
    if (res.ok) {
      setInspectedDoc(null);
      await loadAdminOverview();
    }
  };

  const handleToggleUser = async (
    targetUserId: number,
    payload: { verifiedAccount?: boolean; isSuspended?: boolean },
  ) => {
    const res = await authFetch(`/api/admin/users/${targetUserId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (res.ok) await loadAdminOverview();
  };

  const handleResolveReport = async (
    reportId: number,
    status: string,
    removeListing = false,
  ) => {
    const res = await authFetch(`/api/admin/reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, removeListing }),
    });
    if (res.ok) await loadAdminOverview();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-emerald-950/10 pb-6">
        <div>
          <div className="text-xs font-medium text-emerald-950/60">
            Account Workspace · {user.role.toUpperCase()}
          </div>
          <h1 className="mt-1 text-3xl font-semibold text-emerald-950">
            Welcome, {user.fullName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-lg bg-emerald-950/5 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('buyer')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'buyer'
                  ? 'bg-white text-emerald-950 shadow-xs'
                  : 'text-emerald-950/70'
              }`}
            >
              Buyer View
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('seller')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'seller'
                  ? 'bg-white text-emerald-950 shadow-xs'
                  : 'text-emerald-950/70'
              }`}
            >
              Seller View
            </button>
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'admin'
                    ? 'bg-emerald-950 text-white shadow-xs'
                    : 'text-emerald-950/70'
                }`}
              >
                Admin Console
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-950/15 px-3.5 py-2 text-xs font-medium text-emerald-950 hover:bg-emerald-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* BUYER DASHBOARD */}
      {activeTab === 'buyer' && (
        <div className="mt-8 space-y-10">
          <section>
            <h2 className="text-2xl font-semibold text-emerald-950">
              Saved Favourites ({favoritesList.length})
            </h2>
            {loadingUserPanel ? (
              <div className="mt-4 h-40 animate-pulse rounded-xl bg-emerald-950/5" />
            ) : favoritesList.length === 0 ? (
              <div className="mt-4 rounded-xl border border-emerald-950/12 bg-emerald-50/30 p-8 text-center text-sm text-emerald-950/70">
                No saved land parcels yet. Tap the heart icon on any listing to save it here.
              </div>
            ) : (
              <div className="mt-5 grid gap-6 md:grid-cols-3">
                {favoritesList.map((prop) => (
                  <PropertyCard
                    key={prop.id}
                    property={prop}
                    isCompared={comparedIds.includes(prop.id)}
                    onOpenDetail={onOpenDetail}
                    onToggleFavorite={(id) => {
                      onToggleFavorite(id);
                      setFavoritesList((prev) => prev.filter((p) => p.id !== id));
                    }}
                    onToggleCompare={onToggleCompare}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <h2 className="text-2xl font-semibold text-emerald-950">
                Sent Enquiries ({sentEnquiries.length})
              </h2>
              <div className="mt-4 overflow-hidden rounded-xl border border-emerald-950/12 bg-white">
                {sentEnquiries.length === 0 ? (
                  <div className="p-6 text-sm text-emerald-950/65">
                    You have not sent any buyer enquiries yet.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-emerald-950/10 bg-emerald-50/40 text-emerald-950/70">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Land Parcel</th>
                        <th className="px-4 py-3 font-semibold">Message</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-950/10">
                      {sentEnquiries.map((enq) => (
                        <tr key={enq.id}>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => onOpenDetail(enq.propertyId)}
                              className="font-semibold text-emerald-950 hover:underline"
                            >
                              {enq.propertyTitle}
                            </button>
                            <div className="text-[11px] text-emerald-950/60">
                              {enq.propertyLocation}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-emerald-950/75 line-clamp-2">
                            {enq.message}
                          </td>
                          <td className="px-4 py-3 font-medium capitalize text-emerald-900">
                            {enq.status.replace(/_/g, ' ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Profile Card */}
            <div className="rounded-xl border border-emerald-950/12 bg-white p-5 space-y-3.5">
              <h3 className="text-lg font-semibold text-emerald-950">Account Profile</h3>
              <div>
                <label className="block text-xs font-medium text-emerald-950/70">Full Name</label>
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-emerald-950/70">Phone</label>
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-emerald-950/70">City</label>
                <input
                  type="text"
                  value={profileCity}
                  onChange={(e) => setProfileCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3 py-2 text-sm outline-none focus:border-amber-600"
                />
              </div>
              <button
                type="button"
                disabled={profileSaving}
                onClick={() => void handleSaveProfile()}
                className="w-full rounded-lg bg-emerald-950 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                {profileSaving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SELLER DASHBOARD */}
      {activeTab === 'seller' && (
        <div className="mt-8 space-y-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-semibold text-emerald-950">
              My Land Listings ({sellerListings.length})
            </h2>
            <button
              type="button"
              onClick={onStartSellLand}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-950 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
            >
              <Plus className="h-4 w-4" />
              <span>List New Land Parcel</span>
            </button>
          </div>

          {sellerListings.length === 0 ? (
            <div className="rounded-xl border border-emerald-950/12 bg-emerald-50/30 p-8 text-center">
              <p className="text-sm text-emerald-950/75">
                You haven&apos;t listed any land parcels yet.
              </p>
              <button
                type="button"
                onClick={onStartSellLand}
                className="mt-4 rounded-lg bg-emerald-950 px-5 py-2.5 text-xs font-semibold text-white"
              >
                Sell Your Land
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-emerald-950/12 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-emerald-950/10 bg-emerald-50/40 text-emerald-950/70">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Parcel</th>
                    <th className="px-4 py-3 font-semibold">Price</th>
                    <th className="px-4 py-3 font-semibold">Moderation</th>
                    <th className="px-4 py-3 font-semibold">Documents</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/10">
                  {sellerListings.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(item.id)}
                          className="font-semibold text-emerald-950 hover:underline"
                        >
                          {item.title}
                        </button>
                        <div className="text-[11px] text-emerald-950/60">
                          {item.city}, {item.state} · {item.areaValue} {item.areaUnit}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {formatINR(item.expectedPriceInr)}
                      </td>
                      <td className="px-4 py-3 font-medium capitalize">
                        {item.listingStatus.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3">
                        <div>{item.verificationStatus.replace('_', ' ')}</div>
                        <div className="text-[11px] text-emerald-950/55">
                          {item.documents?.length ?? 0} file(s)
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(item.id)}
                            className="rounded-md border border-emerald-950/15 px-2.5 py-1 hover:bg-emerald-50"
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteListing(item.id)}
                            className="rounded-md border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Received Buyer Enquiries */}
          <section>
            <h2 className="text-2xl font-semibold text-emerald-950">
              Buyer Enquiries Received ({receivedEnquiries.length})
            </h2>
            <div className="mt-4 overflow-x-auto rounded-xl border border-emerald-950/12 bg-white">
              {receivedEnquiries.length === 0 ? (
                <div className="p-6 text-sm text-emerald-950/65">
                  Buyer enquiries for your properties will appear here.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-emerald-950/10 bg-emerald-50/40 text-emerald-950/70">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Buyer</th>
                      <th className="px-4 py-3 font-semibold">Property</th>
                      <th className="px-4 py-3 font-semibold">Message</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-950/10">
                    {receivedEnquiries.map((enq) => (
                      <tr key={enq.id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-emerald-950">{enq.buyerName}</div>
                          <div className="text-[11px] text-emerald-950/65">
                            {enq.buyerPhone} · {enq.buyerEmail}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-emerald-950">
                          {enq.propertyTitle}
                        </td>
                        <td className="px-4 py-3 text-emerald-950/75">{enq.message}</td>
                        <td className="px-4 py-3">
                          <select
                            value={enq.status}
                            onChange={(e) =>
                              void handleUpdateEnquiryStatus(
                                enq.id,
                                e.target.value as EnquiryItem['status'],
                              )
                            }
                            className="rounded-md border border-emerald-950/15 bg-white px-2 py-1 text-xs"
                          >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="site_visit_scheduled">Site Visit Scheduled</option>
                            <option value="closed">Closed</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ADMIN DASHBOARD */}
      {activeTab === 'admin' && user.role === 'admin' && adminData && (
        <div className="mt-8 space-y-8">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <div className="rounded-xl border border-emerald-950/12 bg-white p-4">
              <div className="text-xs text-emerald-950/60">Total Listings</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-950">
                {adminData.properties.length}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-950/12 bg-white p-4">
              <div className="text-xs text-emerald-950/60">Pending Review</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-amber-700">
                {adminData.properties.filter((p) => p.listingStatus === 'pending_review').length}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-950/12 bg-white p-4">
              <div className="text-xs text-emerald-950/60">Ownership Docs</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-950">
                {adminData.documents.length}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-950/12 bg-white p-4">
              <div className="text-xs text-emerald-950/60">Registered Users</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-950">
                {adminData.users.length}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-950/12 bg-white p-4">
              <div className="text-xs text-emerald-950/60">Open Reports</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-red-700">
                {adminData.reports.filter((r) => r.status === 'open').length}
              </div>
            </div>
          </div>

          {/* Sub-navigation */}
          <div className="flex flex-wrap gap-1 border-b border-emerald-950/10 pb-3">
            {(
              [
                ['listings', 'Listings Moderation'],
                ['documents', 'Document Verification'],
                ['users', 'Buyers & Sellers'],
                ['enquiries', 'Enquiries'],
                ['reports', 'Reported Properties'],
                ['activity', 'Activity Monitor'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setAdminTab(key)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  adminTab === key
                    ? 'bg-emerald-950 text-white'
                    : 'text-emerald-950/70 hover:bg-emerald-950/5'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {adminTab === 'listings' && (
            <div className="overflow-x-auto rounded-xl border border-emerald-950/12 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-emerald-950/10 bg-emerald-50/40 text-emerald-950/70">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Property</th>
                    <th className="px-4 py-3 font-semibold">Seller</th>
                    <th className="px-4 py-3 font-semibold">Price</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Verification</th>
                    <th className="px-4 py-3 font-semibold text-right">Moderation Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/10">
                  {adminData.properties.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(p.id)}
                          className="font-semibold text-emerald-950 hover:underline"
                        >
                          {p.title}
                        </button>
                        <div className="text-[11px] text-emerald-950/60">
                          {p.city}, {p.state}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{p.sellerName}</div>
                        <div className="text-[11px] text-emerald-950/55">{p.sellerEmail}</div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {formatINR(p.expectedPriceInr)}
                      </td>
                      <td className="px-4 py-3 font-medium capitalize">
                        {p.listingStatus.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3 capitalize">
                        {p.verificationStatus.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void handleModerateListing(p.id, { listingStatus: 'approved' })
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-800 px-2.5 py-1 text-white hover:bg-emerald-900"
                          >
                            <Check className="h-3 w-3" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleModerateListing(p.id, { listingStatus: 'rejected' })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-amber-900 hover:bg-amber-100"
                          >
                            <X className="h-3 w-3" />
                            <span>Reject</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleModerateListing(p.id, { featured: !p.featured })
                            }
                            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 ${
                              p.featured
                                ? 'border-amber-500 bg-amber-500 text-white'
                                : 'border-emerald-950/15 text-emerald-950'
                            }`}
                          >
                            <Star className="h-3 w-3" />
                            <span>{p.featured ? 'Featured' : 'Feature'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleModerateListing(p.id, { listingStatus: 'removed' })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {adminTab === 'documents' && (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-xl border border-emerald-950/12 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-emerald-950/10 bg-emerald-50/40 text-emerald-950/70">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Document Type</th>
                      <th className="px-4 py-3 font-semibold">File Name</th>
                      <th className="px-4 py-3 font-semibold">Property ID</th>
                      <th className="px-4 py-3 font-semibold">Review Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-950/10">
                    {adminData.documents.map((doc) => (
                      <tr key={doc.id}>
                        <td className="px-4 py-3 font-semibold text-emerald-950">
                          {doc.documentType}
                        </td>
                        <td className="px-4 py-3">{doc.fileName}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">#{doc.propertyId}</td>
                        <td className="px-4 py-3 capitalize font-medium">{doc.reviewStatus}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleInspectDocument(doc.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-950/20 px-2.5 py-1 hover:bg-emerald-50"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Inspect</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReviewDocument(doc.id, 'verified')}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-800 px-2.5 py-1 text-white hover:bg-emerald-900"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Verify</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReviewDocument(doc.id, 'rejected')}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50"
                            >
                              <span>Reject</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {inspectedDoc && (
                <div className="rounded-xl border border-emerald-950/20 bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
                      <FileLock2 className="h-4 w-4 text-emerald-800" />
                      <span>
                        Protected Document: {inspectedDoc.documentType} ({inspectedDoc.fileName})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedDoc(null)}
                      className="text-xs text-emerald-950/60 hover:text-emerald-950"
                    >
                      Close Preview
                    </button>
                  </div>
                  {inspectedDoc.mimeType.startsWith('image/') ? (
                    <img
                      src={`data:${inspectedDoc.mimeType};base64,${inspectedDoc.fileDataBase64}`}
                      alt={inspectedDoc.fileName}
                      className="max-h-96 rounded-lg border border-emerald-950/10"
                    />
                  ) : inspectedDoc.mimeType === 'text/plain' ? (
                    <pre className="whitespace-pre-wrap rounded-lg bg-emerald-50/50 p-4 text-xs text-emerald-950">
                      {atob(inspectedDoc.fileDataBase64)}
                    </pre>
                  ) : (
                    <a
                      href={`data:${inspectedDoc.mimeType};base64,${inspectedDoc.fileDataBase64}`}
                      download={inspectedDoc.fileName}
                      className="inline-block rounded-lg bg-emerald-950 px-4 py-2 text-xs font-medium text-white"
                    >
                      Download Protected Document ({inspectedDoc.fileName})
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {adminTab === 'users' && (
            <div className="overflow-x-auto rounded-xl border border-emerald-950/12 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-emerald-950/10 bg-emerald-50/40 text-emerald-950/70">
                  <tr>
                    <th className="px-4 py-3 font-semibold">User</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Contact</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/10">
                  {adminData.users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-semibold text-emerald-950">{u.fullName}</td>
                      <td className="px-4 py-3 capitalize">{u.role}</td>
                      <td className="px-4 py-3">
                        <div>{u.email || '—'}</div>
                        <div className="text-[11px] text-emerald-950/55">{u.phone || '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        {u.isSuspended ? (
                          <span className="font-medium text-red-700">Suspended</span>
                        ) : u.verifiedAccount ? (
                          <span className="font-medium text-emerald-800">Verified</span>
                        ) : (
                          <span className="text-emerald-950/65">Active</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.role !== 'admin' && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleUser(u.id, {
                                  verifiedAccount: !u.verifiedAccount,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-950/20 px-2.5 py-1 hover:bg-emerald-50"
                            >
                              <UserCheck className="h-3 w-3" />
                              <span>{u.verifiedAccount ? 'Unverify' : 'Verify Account'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleUser(u.id, { isSuspended: !u.isSuspended })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50"
                            >
                              <Ban className="h-3 w-3" />
                              <span>{u.isSuspended ? 'Restore' : 'Suspend'}</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {adminTab === 'enquiries' && (
            <div className="overflow-x-auto rounded-xl border border-emerald-950/12 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-emerald-950/10 bg-emerald-50/40 text-emerald-950/70">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Buyer</th>
                    <th className="px-4 py-3 font-semibold">Property</th>
                    <th className="px-4 py-3 font-semibold">Message</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-950/10">
                  {adminData.enquiries.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{e.buyerName}</div>
                        <div className="text-[11px] text-emerald-950/60">
                          {e.buyerPhone} · {e.buyerEmail}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium">{e.propertyTitle}</td>
                      <td className="px-4 py-3 text-emerald-950/75">{e.message}</td>
                      <td className="px-4 py-3 capitalize">{e.status.replace(/_/g, ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {adminTab === 'reports' && (
            <div className="overflow-x-auto rounded-xl border border-emerald-950/12 bg-white">
              {adminData.reports.length === 0 ? (
                <div className="p-6 text-sm text-emerald-950/65">
                  No reported properties in the queue.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-emerald-950/10 bg-emerald-50/40 text-emerald-950/70">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Listing</th>
                      <th className="px-4 py-3 font-semibold">Reporter</th>
                      <th className="px-4 py-3 font-semibold">Reason &amp; Details</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-950/10">
                    {adminData.reports.map((rep) => (
                      <tr key={rep.id}>
                        <td className="px-4 py-3 font-semibold">{rep.propertyTitle}</td>
                        <td className="px-4 py-3">{rep.reporterEmail}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-red-800">{rep.reason}</div>
                          <div className="text-emerald-950/70">{rep.details}</div>
                        </td>
                        <td className="px-4 py-3 capitalize">{rep.status}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleResolveReport(rep.id, 'dismissed', false)}
                              className="rounded-md border border-emerald-950/15 px-2.5 py-1 hover:bg-emerald-50"
                            >
                              Dismiss
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleResolveReport(rep.id, 'resolved', true)}
                              className="rounded-md bg-red-700 px-2.5 py-1 text-white hover:bg-red-800"
                            >
                              Remove Listing
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {adminTab === 'activity' && (
            <div className="rounded-xl border border-emerald-950/12 bg-white divide-y divide-emerald-950/10">
              {adminData.activityLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-emerald-950">{log.actorName}</span>
                    <span className="mx-1.5 text-emerald-950/40">·</span>
                    <span className="text-emerald-950/80">{log.summary}</span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-emerald-950/50">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'admin' && user.role !== 'admin' && (
        <div className="mt-8 rounded-xl border border-emerald-950/15 bg-white p-8 text-center text-sm text-emerald-950/75">
          <ShieldCheck className="mx-auto h-8 w-8 text-emerald-900/50" />
          <p className="mt-2">Administrator role required to access moderation controls.</p>
        </div>
      )}
    </div>
  );
};
