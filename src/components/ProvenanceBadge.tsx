import {
  ShieldCheck,
  Sparkles,
  User,
  AlertTriangle,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import type {
  DomainTrustTier,
  EffortLevel,
  ProvenanceType,
  ResourceLink,
  UrgencyLevel,
} from '../../shared/types';
import { formatCheckedTime } from '../utils/fileHelpers';

export function ProvenanceBadge({
  provenance,
  checkedAt,
  userEdited,
}: {
  provenance: ProvenanceType;
  checkedAt?: string;
  userEdited?: boolean;
}) {
  if (provenance === 'user_provided') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-800">
        <User className="h-3 w-3" aria-hidden="true" />
        {userEdited ? 'User-edited' : 'User-provided'}
      </span>
    );
  }
  if (provenance === 'sourced_fact') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
        Sourced{checkedAt ? ` • Checked ${formatCheckedTime(checkedAt)}` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900">
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      AI suggestion — verify
    </span>
  );
}

export function UrgencyBadge({ urgency }: { urgency: UrgencyLevel }) {
  const styles: Record<UrgencyLevel, string> = {
    immediate: 'border-red-300 bg-red-50 text-red-900',
    urgent: 'border-orange-300 bg-orange-50 text-orange-900',
    soon: 'border-sky-300 bg-sky-50 text-sky-900',
    routine: 'border-slate-300 bg-slate-100 text-slate-800',
  };
  const labels: Record<UrgencyLevel, string> = {
    immediate: 'Immediate',
    urgent: 'Urgent',
    soon: 'Soon',
    routine: 'Routine',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[urgency]}`}
    >
      {urgency === 'immediate' ? (
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Clock className="h-3 w-3" aria-hidden="true" />
      )}
      {labels[urgency]}
    </span>
  );
}

export function EffortBadge({ effort }: { effort: EffortLevel }) {
  const labels: Record<EffortLevel, string> = {
    low: 'Low effort',
    medium: 'Medium effort',
    high: 'Higher effort',
  };
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
      {labels[effort]}
    </span>
  );
}

export function ResourceVerificationBadge({
  status,
  checkedAt,
}: {
  status: ResourceLink['verificationStatus'];
  checkedAt: string;
}) {
  if (status === 'google_search_verified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Verified via Google Search • {formatCheckedTime(checkedAt)}
      </span>
    );
  }
  if (status === 'official_directory') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
        Official Directory • Checked {formatCheckedTime(checkedAt)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900">
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      Unverified AI suggestion — confirm before relying
    </span>
  );
}

export function DomainTrustBadge({ tier }: { tier?: DomainTrustTier }) {
  if (!tier) return null;
  if (tier === 'gov_edu') {
    return (
      <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
        Official .gov / .edu
      </span>
    );
  }
  if (tier === 'public_safety_org') {
    return (
      <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-900">
        Public Safety Org
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
      General Web
    </span>
  );
}
