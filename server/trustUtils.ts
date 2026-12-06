import type { DomainTrustTier } from '../shared/types.js';

const PUBLIC_SAFETY_DOMAINS = [
  'redcross.org',
  '211.org',
  'unitedway.org',
  'who.int',
  'mayoclinic.org',
  'heart.org',
  'diabetes.org',
  'ahrq.gov',
  'medlineplus.gov',
];

export function classifyDomainTrust(rawUrl: string): DomainTrustTier {
  try {
    const hostname = new URL(rawUrl).hostname.toLowerCase();
    if (
      hostname.endsWith('.gov') ||
      hostname.endsWith('.edu') ||
      hostname.endsWith('.mil') ||
      hostname.includes('.gov.')
    ) {
      return 'gov_edu';
    }
    if (
      PUBLIC_SAFETY_DOMAINS.some(
        (d) => hostname === d || hostname.endsWith(`.${d}`),
      )
    ) {
      return 'public_safety_org';
    }
    return 'general_web';
  } catch {
    return 'general_web';
  }
}
