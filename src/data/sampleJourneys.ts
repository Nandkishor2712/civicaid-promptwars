import type { AttachmentInput, JourneyCategory } from '../../shared/types';

export interface SampleJourney {
  id: string;
  category: JourneyCategory;
  title: string;
  shortLabel: string;
  description: string;
  badgeText: string;
  sampleText: string;
  suggestedLocation?: string;
  sampleAttachment?: AttachmentInput;
}

const SAMPLE_LAB_NOTES = `PATIENT PORTAL EXPORT (UNORGANIZED NOTES)
- 03 weeks ago: Started Lisinopril 10 mg once daily
- Morning dizziness when standing up from bed
- Home BP log: 108/68, 114/72, 126/78, 132/82 mmHg
- Metformin 500 mg BID (skipped afternoon dose 2x this week due to nausea)
- Lab Portal (last month): Hemoglobin A1C = 7.1%`;

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

const SAMPLE_NOTICE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="240" viewBox="0 0 520 240">
  <rect width="520" height="240" fill="#fffbeb" stroke="#d97706" stroke-width="4" rx="12"/>
  <rect x="0" y="0" width="520" height="46" fill="#b45309"/>
  <text x="20" y="30" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#ffffff">MUNICIPAL WATER UTILITY — PUBLIC NOTICE</text>
  <text x="20" y="80" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#1e293b">PRECAUTIONARY BOIL WATER ADVISORY: PRESSURE ZONE 3</text>
  <text x="20" y="110" font-family="Arial, sans-serif" font-size="13" fill="#334155">Municipal Code 14.08: Main pressure drop detected overnight.</text>
  <text x="20" y="136" font-family="Arial, sans-serif" font-size="13" fill="#334155">Boil tap water 1 min before drinking, cooking, or brushing teeth.</text>
  <text x="20" y="172" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#9a3412">BILLING NOTICE: Submit meter verification before Friday 5:00 PM.</text>
  <text x="20" y="208" font-family="Arial, sans-serif" font-size="12" fill="#475569">Verify status at your city's official .gov water portal.</text>
</svg>`;

export const SAMPLE_JOURNEYS: SampleJourney[] = [
  {
    id: 'journey-weather',
    category: 'emergency_weather',
    title: 'Severe Weather / Local Emergency',
    shortLabel: 'Storm & Flood',
    badgeText: 'Safety Triage',
    description:
      'Rising basement water, flickering power, refrigerated insulin, and an unverified shelter text.',
    sampleText:
      'Heavy rain has been pouring for 3 hours and water is now rising near our basement stairs. The kitchen lights keep flickering. My dad lives with us and uses refrigerated insulin. A neighbor just texted saying Central High School might be open as an emergency shelter, but I do not know if that is official or if the roads there are flooded.',
    suggestedLocation: 'Austin, TX',
  },
  {
    id: 'journey-traffic',
    category: 'traffic_disruption',
    title: 'Traffic Disruption Affecting a Trip',
    shortLabel: 'Transit & Route',
    badgeText: 'Time-Sensitive',
    description:
      'Highway lane closure + suspended bus before a 2:30 PM clinic appointment with an elderly parent.',
    sampleText:
      'Just heard on local radio that I-90 Eastbound is closed near Exit 14 and Express Bus 42 is suspended because of a water main break. I need to get my 78-year-old mother to Mercy Outpatient Clinic by 2:30 PM today. She uses a walker so we cannot walk far from a bus stop or parking garage.',
    suggestedLocation: 'Chicago, IL',
  },
  {
    id: 'journey-notice',
    category: 'public_notice',
    title: 'Confusing Public Notice or News Update',
    shortLabel: 'Public Notice',
    badgeText: 'Plain Language',
    description:
      'Dense municipal water boil advisory & billing notice flyer with a Friday deadline.',
    sampleText:
      'CITY WATER UTILITY PUBLIC NOTICE — Pursuant to Municipal Code 14.08, a Precautionary Boil Water Advisory is in effect for Pressure Zone 3 following overnight main pressure loss. Additionally, customers flagged for automated meter discrepancy adjustments must submit meter verification prior to Friday at 5:00 PM to avoid estimated surcharge billing. Is my block affected and what do I actually need to do today?',
    suggestedLocation: 'Portland, OR',
    sampleAttachment: {
      id: 'sample-notice-flyer',
      name: 'water-utility-notice-flyer.svg',
      mimeType: 'image/svg+xml',
      size: SAMPLE_NOTICE_SVG.length,
      kind: 'image',
      dataBase64: utf8ToBase64(SAMPLE_NOTICE_SVG),
    },
  },
  {
    id: 'journey-medical',
    category: 'medical_prep',
    title: 'Medical Notes for a Clinician Visit',
    shortLabel: 'Clinician Visit',
    badgeText: 'Visit Prep',
    description:
      'Messy symptom notes, medications, home blood pressure readings, and lab portal excerpt.',
    sampleText:
      'Notes before my doctor visit: dizzy in the mornings for about 3 weeks since starting Lisinopril 10 mg. Home blood pressure readings have been between 108/68 and 132/82. Also taking Metformin 500 mg twice a day, though I skipped the afternoon pill twice this week because of stomach upset. Lab portal showed A1C 7.1% last month. Want help organizing this and knowing what questions to ask.',
    sampleAttachment: {
      id: 'sample-lab-notes',
      name: 'portal-visit-notes.txt',
      mimeType: 'text/plain',
      size: SAMPLE_LAB_NOTES.length,
      kind: 'document',
      textContent: SAMPLE_LAB_NOTES,
    },
  },
];
