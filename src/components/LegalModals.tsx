import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileWarning, ShieldCheck, X } from 'lucide-react';

interface LegalModalProps {
  mode: 'privacy' | 'terms' | 'disclaimer' | null;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ mode, onClose }) => {
  if (!mode) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-emerald-950/15 bg-white p-6 md:p-8 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-lg text-emerald-950/60 hover:bg-emerald-950/5 hover:text-emerald-950"
          aria-label="Close legal dialog"
        >
          <X className="h-5 w-5" />
        </button>

        {mode === 'disclaimer' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-amber-800">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 className="text-2xl font-semibold text-emerald-950">
                Mandatory Buyer Due-Diligence Disclaimer
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-emerald-950/80">
              LandHub is an online real estate marketplace connecting landowners and prospective buyers across India. We do not act as a title insurer, legal counsel, or government land registry authority.
            </p>
            <div className="rounded-lg border border-amber-300/70 bg-amber-50/70 p-4 text-sm leading-relaxed text-amber-950">
              Buyers must independently verify title, chain of ownership, encumbrances, pending litigation, RERA/revenue records (7/12 Extract, Jamabandi, RTC/Pahani, Khatauni, Encumbrance Certificate), land-use conversion permissions (NA / CLU / Section 118 / tribal or agricultural ceiling rules), physical boundaries, and applicable state and local regulations before executing any agreement or transferring funds.
            </div>
            <p className="text-sm leading-relaxed text-emerald-950/80">
              A &ldquo;Document Checked&rdquo; status indicates only that seller-supplied files were visually inspected against listing metadata by our moderation desk. LandHub never claims legal ownership is guaranteed.
            </p>
          </div>
        )}

        {mode === 'privacy' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-900">
              <ShieldCheck className="h-5 w-5 shrink-0" />
              <h2 className="text-2xl font-semibold text-emerald-950">Privacy Policy</h2>
            </div>
            <p className="text-sm leading-relaxed text-emerald-950/80">
              LandHub collects only the account details, property particulars, and contact preferences required to operate land discovery, seller enquiries, and listing moderation.
            </p>
            <div className="space-y-2.5 text-sm leading-relaxed text-emerald-950/80">
              <p>
                <strong>Protected Ownership Documents:</strong> Title deeds, 7/12 extracts, Jamabandi copies, and encumbrance records uploaded by sellers are stored in private, access-controlled server storage. They are never exposed on public listing pages and may only be inspected by the uploading seller and authorized LandHub moderation administrators.
              </p>
              <p>
                <strong>Location &amp; Maps Services:</strong> Interactive mapping and address search integrate Google Maps Platform services and are subject to the Google Privacy Policy and Google Maps End User Additional Terms of Service.
              </p>
              <p>
                <strong>Enquiry Data:</strong> Contact details submitted in buyer enquiries are shared solely with the respective property seller to coordinate site visits and discussions.
              </p>
            </div>
          </div>
        )}

        {mode === 'terms' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-900">
              <FileWarning className="h-5 w-5 shrink-0" />
              <h2 className="text-2xl font-semibold text-emerald-950">Terms &amp; Conditions</h2>
            </div>
            <div className="space-y-2.5 text-sm leading-relaxed text-emerald-950/80">
              <p>
                <strong>1. Seller Representations:</strong> By publishing a parcel on LandHub, sellers affirm they are the lawful owner or duly authorized representative, and that all acreage, pricing, connectivity, and document uploads are accurate and non-fraudulent.
              </p>
              <p>
                <strong>2. Listing Moderation:</strong> All newly submitted listings enter administrative moderation. LandHub reserves the right to reject, unpublish, or permanently remove listings flagged for misrepresentation or missing authority.
              </p>
              <p>
                <strong>3. Independent Verification:</strong> Buyers agree to conduct independent legal and revenue verification through a qualified property advocate before paying any token amount or executing a Sale Deed.
              </p>
              <p>
                <strong>4. Prohibited Conduct:</strong> Scraping, spam enquiries, fake listings, and unauthorized sharing of private documents are strictly prohibited and result in immediate account suspension.
              </p>
            </div>
          </div>
        )}

        <div className="mt-6 flex justify-end border-t border-emerald-950/10 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-emerald-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-900"
          >
            Acknowledge &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};

interface ReportModalProps {
  propertyId: number | null;
  propertyTitle: string;
  defaultEmail?: string;
  onClose: () => void;
  onSubmitted: () => void;
}

export const ReportListingModal: React.FC<ReportModalProps> = ({
  propertyId,
  propertyTitle,
  defaultEmail = '',
  onClose,
  onSubmitted,
}) => {
  const [email, setEmail] = useState(defaultEmail);
  const [reason, setReason] = useState('Suspected Fake or Misleading Listing');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!propertyId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId,
          reporterEmail: email,
          reason,
          details,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit report.');
      }
      setDone(true);
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-lg rounded-xl border border-emerald-950/15 bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-lg text-emerald-950/60 hover:bg-emerald-950/5"
          aria-label="Close report modal"
        >
          <X className="h-5 w-5" />
        </button>

        <h3 className="text-xl font-semibold text-emerald-950">Report Property Listing</h3>
        <p className="mt-1 text-sm text-emerald-950/65 line-clamp-1">{propertyTitle}</p>

        {done ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <p className="font-medium">Report received by moderation team</p>
                <p className="mt-1 text-emerald-800/80">
                  Our administrators will review this parcel and suspend listings found to violate marketplace policies.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg bg-emerald-950 py-2.5 text-sm font-medium text-white hover:bg-emerald-900"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {error}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-emerald-950/75">
                Your Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-emerald-950/75">
                Reason for Reporting
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full rounded-lg border border-emerald-950/15 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
              >
                <option>Suspected Fake or Misleading Listing</option>
                <option>Incorrect Location Pin or Acreage</option>
                <option>Ownership Dispute or Encumbrance Issue</option>
                <option>Property Already Sold</option>
                <option>Unresponsive or Fraudulent Contact</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-emerald-950/75">
                Additional Details
              </label>
              <textarea
                required
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share details that will help our verification team investigate..."
                className="mt-1 w-full rounded-lg border border-emerald-950/15 px-3.5 py-2.5 text-sm outline-none focus:border-amber-600"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-emerald-950/15 px-4 py-2 text-sm font-medium text-emerald-950 hover:bg-emerald-950/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-red-700 px-5 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
