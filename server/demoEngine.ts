import type {
  AnalyzeRequest,
  CivicAidAnalysis,
  CivicFact,
  JourneyCategory,
  TargetLanguage,
} from '../shared/types.js';
import { classifyDomainTrust } from './trustUtils.js';

function detectCategory(req: AnalyzeRequest): JourneyCategory {
  if (req.scenarioHint && req.scenarioHint !== 'general') {
    return req.scenarioHint;
  }
  const combined = `${req.inputText} ${req.attachments
    .map((a) => `${a.name} ${a.textContent ?? ''}`)
    .join(' ')}`.toLowerCase();

  if (
    /\b(flood|hurricane|tornado|wildfire|earthquake|evacuat|power out|downed line|storm|shelter|flash flood|911|gas leak|carbon monoxide|smoke|chest pain|can't breathe)\b/.test(
      combined,
    )
  ) {
    return 'emergency_weather';
  }
  if (
    /\b(traffic|highway|i-\d+|detour|bus|train|transit|commute|flight|bridge closed|lane closed|accident|delay|road closure)\b/.test(
      combined,
    )
  ) {
    return 'traffic_disruption';
  }
  if (
    /\b(boil water|public notice|municipal|ordinance|utility|shutoff|benefit|renewal|irs|dmv|citation|hearing|water advisory|city hall|permit|deadline)\b/.test(
      combined,
    )
  ) {
    return 'public_notice';
  }
  if (
    /\b(doctor|clinician|appointment|medication|mg|metformin|lisinopril|prescription|symptom|blood pressure|lab|a1c|clinic|medical|allergy|diagnosis|nurse|visit)\b/.test(
      combined,
    )
  ) {
    return 'medical_prep';
  }
  return 'general';
}

function mergeUserEditsAndFollowUps(
  base: CivicAidAnalysis,
  req: AnalyzeRequest,
): CivicAidAnalysis {
  const now = new Date().toISOString();
  let facts: CivicFact[] = [...base.facts];

  if (req.editedFacts && req.editedFacts.length > 0) {
    facts = req.editedFacts.map((f) => ({
      ...f,
      checkedAt: f.checkedAt ?? now,
    }));
  }

  if (req.locationContext && req.locationContext.trim()) {
    const loc = req.locationContext.trim();
    const existingIdx = facts.findIndex(
      (f) =>
        f.id === 'fact-location-context' ||
        f.label.toLowerCase().startsWith('location context'),
    );
    const locFact: CivicFact = {
      id: 'fact-location-context',
      label: 'Location context (user-permitted)',
      value: loc,
      provenance: 'user_provided',
      checkedAt: now,
    };
    if (existingIdx >= 0) {
      facts[existingIdx] = locFact;
    } else {
      facts.unshift(locFact);
    }
  }

  if (req.attachments.length > 0) {
    const attachmentSummary = req.attachments
      .map((a) => `${a.name} (${a.kind}, ${Math.max(1, Math.round(a.size / 1024))} KB)`)
      .join('; ');
    if (!facts.some((f) => f.id === 'fact-attachments')) {
      facts.push({
        id: 'fact-attachments',
        label: 'Attached files',
        value: attachmentSummary,
        provenance: 'user_provided',
        checkedAt: now,
        confidenceNote:
          'Demo Mode cannot inspect pixels or raw audio bytes with Gemini; add key text details or configure GEMINI_API_KEY for multimodal vision/audio parsing.',
      });
    }
  }

  const answeredFollowUps = (req.followUpAnswers ?? []).filter(
    (a) => a.answer.trim().length > 0,
  );

  for (const ans of answeredFollowUps) {
    const id = `fact-followup-${ans.questionId}`;
    const nextFact: CivicFact = {
      id,
      label: `Follow-up: ${ans.question}`,
      value: ans.answer.trim(),
      provenance: 'user_provided',
      checkedAt: now,
    };
    const existingIdx = facts.findIndex((f) => f.id === id);
    if (existingIdx >= 0) {
      facts[existingIdx] = nextFact;
    } else {
      facts.push(nextFact);
    }
  }

  const remainingQuestions = base.followUpQuestions.filter(
    (q) =>
      !answeredFollowUps.some((a) => a.questionId === q.id) &&
      !facts.some((f) => f.id === `fact-followup-${q.id}`),
  );

  let updatedSummary = base.summary;
  if (answeredFollowUps.length > 0) {
    updatedSummary += ` Additional details provided: ${answeredFollowUps
      .map((a) => `${a.answer.trim()}`)
      .join('; ')}.`;
  }

  return {
    ...base,
    createdAt: now,
    summary: updatedSummary,
    facts,
    followUpQuestions: remainingQuestions,
  };
}

function buildEmergencyWeatherDemo(now: string): CivicAidAnalysis {
  return {
    id: `demo-emergency-${Date.now()}`,
    createdAt: now,
    mode: 'demo',
    modelUsed: 'demo-mode (offline sample)',
    groundingUsed: false,
    category: 'emergency_weather',
    title: 'Severe Storm & Flash Flood Preparedness Plan',
    summary:
      'Your note describes rising water near basement stairs, flickering power, a household member who relies on refrigerated insulin, and an unverified social media rumor about a shelter at Central High School.',
    summaryProvenanceNote:
      'Summary reflects details you typed. Because Demo Mode is active, live local emergency alerts and shelter openings have NOT been checked against real-time feeds.',
    safety: {
      isEmergency: true,
      emergencyReason:
        'Potential active flooding, electrical hazard, and temperature-sensitive medical supply mentioned.',
      emergencyInstruction:
        'If water is entering living spaces, you smell gas, see downed power lines, or anyone is in immediate danger, call 911 (or your local emergency number) right now. CivicAid cannot contact emergency services on your behalf.',
      isMedical: true,
      medicalNotice:
        'For insulin storage limits or urgent health needs during a power outage, contact your pharmacist, clinician, or emergency services if someone becomes unwell. CivicAid does not provide medical advice.',
      clinicianQuestions: [
        'If power goes out for more than 4 hours, what is the safe room-temperature window for our specific insulin pen/vial?',
        'Where is the nearest backup pharmacy or clinic with generator power if replacement insulin is needed?',
      ],
      confirmationWarning:
        'CivicAid will never share your address or contact shelters/services unless you explicitly copy or initiate the call/message yourself.',
    },
    facts: [
      {
        id: 'ef-1',
        label: 'Immediate hazard reported',
        value: 'Water rising near basement steps and lights flickering',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'ef-2',
        label: 'Medical dependency',
        value: 'Household member uses refrigerated insulin',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'ef-3',
        label: 'Shelter rumor (unverified)',
        value: 'Neighbor texted that Central High School opened as a shelter',
        provenance: 'user_provided',
        confidenceNote:
          'Social/neighbor texts may be outdated. Verify with city emergency management or 211 before traveling.',
        checkedAt: now,
      },
      {
        id: 'ef-4',
        label: 'Flood electrical safety rule',
        value:
          'Never walk through floodwater or touch electrical panels/appliances while standing in water.',
        provenance: 'sourced_fact',
        sourceName: 'Ready.gov Flood Safety Guidelines (Reference Directory)',
        sourceUrl: 'https://www.ready.gov/floods',
        checkedAt: now,
      },
      {
        id: 'ef-5',
        label: 'Power outage food & medicine cooling',
        value:
          'Keep refrigerator doors closed to preserve cold temperatures (typically ~4 hours unopened) and prepare an insulated cooler with ice packs.',
        provenance: 'ai_suggestion',
        confidenceNote:
          'Check FDA/manufacturer guidance on your exact insulin product label.',
        checkedAt: now,
      },
    ],
    uncertainties: [
      {
        id: 'eu-1',
        description:
          'Whether Central High School is an officially open, staffed shelter right now.',
        impact:
          'Driving through flooded streets to an unconfirmed shelter increases road risk.',
      },
      {
        id: 'eu-2',
        description:
          'Your exact municipality/ZIP code and whether a mandatory evacuation or flash flood warning is active.',
        impact: 'Needed to look up official county alerts and road closures.',
      },
      {
        id: 'eu-3',
        description:
          'Whether floodwater is near your main electrical breaker box or furnace.',
        impact: 'Determines whether utility shutoff or immediate exit is required.',
      },
    ],
    followUpQuestions: [
      {
        id: 'eq-1',
        question: 'What city or ZIP code are you in?',
        whyItMatters:
          'Needed to identify your official local emergency management agency and 211 shelter line.',
        placeholder: 'e.g., Austin, TX 78701',
      },
      {
        id: 'eq-2',
        question: 'Is water touching any electrical outlets, appliances, or the breaker panel?',
        whyItMatters: 'Indicates immediate electrocution/fire risk requiring 911 or utility shutoff.',
        placeholder: 'Yes / No / Not sure (staying out of basement)',
      },
      {
        id: 'eq-3',
        question: 'Do you have an insulated cooler, ice packs, and a 3-day supply of medications?',
        whyItMatters: 'Helps prioritize medical supply protection before power drops.',
        placeholder: 'e.g., Have small cooler and 2 ice packs',
      },
    ],
    actions: [
      {
        id: 'ea-1',
        title: 'Move to higher ground and stay out of flooded basement areas',
        description:
          'Avoid standing water near outlets, breaker panels, or appliances. Call 911 immediately if water rises rapidly or you feel unsafe.',
        urgency: 'immediate',
        effort: 'low',
        timeframe: 'Right now (0–5 min)',
        provenance: 'sourced_fact',
        sourceName: 'Ready.gov Floods',
        sourceUrl: 'https://www.ready.gov/floods',
        checkedAt: now,
      },
      {
        id: 'ea-2',
        title: 'Protect refrigerated insulin and essential medications',
        description:
          'Gather medications, a cooler with ice packs (wrap insulin in a cloth so it does not freeze directly against ice), and backup prescriptions into a waterproof bag.',
        urgency: 'immediate',
        effort: 'low',
        timeframe: 'Next 5–10 min',
        provenance: 'ai_suggestion',
      },
      {
        id: 'ea-3',
        title: 'Verify official shelter status before driving',
        description:
          'Call 211 or check your county emergency management / Red Cross shelter map before heading to Central High School. Never drive through flooded roads ("Turn Around, Don\'t Drown").',
        urgency: 'urgent',
        effort: 'low',
        timeframe: 'Next 10–15 min',
        provenance: 'sourced_fact',
        sourceName: 'American Red Cross Shelter Locator',
        sourceUrl: 'https://www.redcross.org/get-help/disaster-relief-and-recovery-services/find-an-open-shelter.html',
        checkedAt: now,
        requiresConfirmation: true,
        callScript:
          'Hello, I am checking whether Central High School is an officially open emergency shelter right now, whether accessible backup power is available for refrigerated insulin, and which approach roads are open.',
      },
      {
        id: 'ea-4',
        title: 'Charge phones, locate flashlights, and pack IDs',
        description:
          'Plug in phones/power banks while lights are still flickering, switch off non-essential electronics, and keep IDs and insurance cards in a dry pouch.',
        urgency: 'soon',
        effort: 'medium',
        timeframe: 'Next 15–30 min',
        provenance: 'ai_suggestion',
      },
    ],
    resources: [
      {
        id: 'er-1',
        name: 'Emergency Services (911)',
        description: 'Call immediately for life-threatening flooding, electrical fire, or medical emergencies.',
        url: 'https://www.911.gov/',
        contactInfo: 'Dial 911 (US/Canada) or local emergency number',
        sourceAttribution: 'Official US 911 Public Safety Resource (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
      {
        id: 'er-2',
        name: 'National Weather Service Active Alerts',
        description: 'Official flash flood warnings, watches, and local radar.',
        url: 'https://www.weather.gov/',
        sourceAttribution: 'NOAA / National Weather Service (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
      {
        id: 'er-3',
        name: '211 Essential Community Services & Shelters',
        description: 'Verify local emergency shelters, warming/cooling centers, and utility assistance.',
        url: 'https://www.211.org/',
        contactInfo: 'Dial 211 or text your ZIP code',
        sourceAttribution: 'United Way 211 Network (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
      {
        id: 'er-4',
        name: 'Red Cross Open Shelter Map',
        description: 'Live map of confirmed American Red Cross emergency shelters.',
        url: 'https://www.redcross.org/get-help/disaster-relief-and-recovery-services/find-an-open-shelter.html',
        sourceAttribution: 'American Red Cross (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
    ],
    checklist: [
      {
        id: 'ec-1',
        text: 'Confirm everyone in the home is on an upper floor away from standing water',
        urgency: 'immediate',
        completed: false,
        provenance: 'sourced_fact',
      },
      {
        id: 'ec-2',
        text: 'Pack insulin + cooler/ice pack + waterproof bag with IDs & phone chargers',
        urgency: 'immediate',
        completed: false,
        provenance: 'ai_suggestion',
      },
      {
        id: 'ec-3',
        text: 'Check Weather.gov & call 211 to verify if Central High School is an official shelter',
        urgency: 'urgent',
        completed: false,
        provenance: 'sourced_fact',
      },
      {
        id: 'ec-4',
        text: 'Text a trusted contact your status before battery/cell service degrades',
        urgency: 'soon',
        completed: false,
        provenance: 'ai_suggestion',
      },
    ],
    demoNotice:
      'Demo Mode active: Showing structured offline guidance with official federal/national reference directories. Add a GEMINI_API_KEY on the server for live Google Search verification of local alerts and shelters.',
  };
}

function buildTrafficDisruptionDemo(now: string): CivicAidAnalysis {
  return {
    id: `demo-traffic-${Date.now()}`,
    createdAt: now,
    mode: 'demo',
    modelUsed: 'demo-mode (offline sample)',
    groundingUsed: false,
    category: 'traffic_disruption',
    title: 'Route Disruption Plan for Time-Sensitive Appointment',
    summary:
      'Your input notes a multi-lane closure on I-90 Eastbound near Exit 14 and suspended express bus service due to a water main break, while you need to reach Mercy Outpatient Clinic by 2:30 PM with an elderly parent who uses a walker.',
    summaryProvenanceNote:
      'Extracted from your description. Live DOT road reopening times and transit alerts are not queried in Demo Mode.',
    safety: {
      isEmergency: false,
      isMedical: false,
      confirmationWarning:
        'If you notify the clinic or book accessible transit/rideshare, review the details and confirm directly in your phone or transit app—CivicAid does not send messages automatically.',
    },
    facts: [
      {
        id: 'tf-1',
        label: 'Reported disruption',
        value: 'I-90 Eastbound closed near Exit 14; Express Bus 42 suspended for water main break',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'tf-2',
        label: 'Destination & deadline',
        value: 'Mercy Outpatient Clinic appointment at 2:30 PM',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'tf-3',
        label: 'Accessibility constraint',
        value: 'Traveling with an elderly parent who uses a walker (needs step-free / curb drop-off)',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'tf-4',
        label: 'Recommended buffer for accessible drop-off',
        value: 'Add 20–30 minutes beyond detour ETA for parking/drop-off and clinic check-in.',
        provenance: 'ai_suggestion',
        checkedAt: now,
      },
    ],
    uncertainties: [
      {
        id: 'tu-1',
        description: 'Current departure time and starting neighborhood/ZIP code.',
        impact: 'Determines whether local arterial roads or rail + short rideshare is feasible in time.',
      },
      {
        id: 'tu-2',
        description: 'Whether Mercy Outpatient Clinic has a late-arrival grace period or telehealth/reschedule option.',
        impact: 'Calling ahead may prevent losing the appointment slot.',
      },
      {
        id: 'tu-3',
        description: 'Exact detour corridors open around Exit 14.',
        impact: 'Requires checking live 511 / state DOT feed before leaving.',
      },
    ],
    followUpQuestions: [
      {
        id: 'tq-1',
        question: 'What time is it right now and where are you starting from?',
        whyItMatters: 'Lets us evaluate realistic buffer time and backup transit modes.',
        placeholder: 'e.g., 1:10 PM, starting near Oak Park',
      },
      {
        id: 'tq-2',
        question: 'Are you driving your own car or relying on public transit/rideshare?',
        whyItMatters: 'Determines whether accessible drop-off + parking or paratransit/rideshare is best.',
        placeholder: 'Driving / Transit / Rideshare',
      },
    ],
    actions: [
      {
        id: 'ta-1',
        title: 'Call Mercy Outpatient Clinic front desk to flag the highway closure',
        description:
          'Ask about their late-arrival grace window, valet/accessible entrance drop-off, or whether a same-day shift to a later slot is available if traffic stalls.',
        urgency: 'immediate',
        effort: 'low',
        timeframe: 'Now (3–5 min)',
        provenance: 'ai_suggestion',
        requiresConfirmation: true,
        callScript:
          'Hi, I am calling about a 2:30 PM appointment today at Mercy Outpatient Clinic. I-90 Eastbound near Exit 14 and Express Bus 42 are closed due to a water main break. I am bringing an elderly patient who uses a walker—what is your late-arrival grace window, and where is the closest curb drop-off?',
      },
      {
        id: 'ta-2',
        title: 'Check official 511 / local transit agency detour alerts',
        description:
          'Verify whether local parallel avenues around Exit 14 are also congested by water-main work before committing to a route.',
        urgency: 'urgent',
        effort: 'low',
        timeframe: 'Before departing (2 min)',
        provenance: 'sourced_fact',
        sourceName: 'FHWA National 511 Traffic Info',
        sourceUrl: 'https://www.fhwa.dot.gov/trafficinfo/511.htm',
        checkedAt: now,
      },
      {
        id: 'ta-3',
        title: 'Use a walker-friendly drop-off plan',
        description:
          'If driving, drop your parent at the clinic canopy/accessible entrance first before parking, or request a curb-to-curb accessible rideshare/paratransit pickup.',
        urgency: 'soon',
        effort: 'medium',
        timeframe: 'Upon arrival',
        provenance: 'ai_suggestion',
      },
    ],
    resources: [
      {
        id: 'tr-1',
        name: '511 Travel & Traffic Information Directory',
        description: 'Official state/regional DOT traffic closures, detours, and transit alerts.',
        url: 'https://www.fhwa.dot.gov/trafficinfo/511.htm',
        contactInfo: 'Dial 511 in supported US/Canada regions',
        sourceAttribution: 'U.S. Federal Highway Administration (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
      {
        id: 'tr-2',
        name: 'ADA / Paratransit & Accessible Transit Information',
        description: 'Federal Transit Administration guidance on accessible transit alternatives.',
        url: 'https://www.transit.dot.gov/ADA',
        sourceAttribution: 'U.S. Department of Transportation FTA (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
    ],
    checklist: [
      {
        id: 'tc-1',
        text: 'Call clinic front desk to note I-90 delay and confirm accessible entrance',
        urgency: 'immediate',
        completed: false,
        provenance: 'ai_suggestion',
      },
      {
        id: 'tc-2',
        text: 'Check 511 / live map for parallel route outside Exit 14 closure',
        urgency: 'urgent',
        completed: false,
        provenance: 'sourced_fact',
      },
      {
        id: 'tc-3',
        text: 'Pack walker, ID, insurance card, and water bottle; leave 25 min early',
        urgency: 'soon',
        completed: false,
        provenance: 'user_provided',
      },
    ],
    demoNotice:
      'Demo Mode active: Live I-90 / transit feed lookup requires a server GEMINI_API_KEY with Google Search grounding.',
  };
}

function buildPublicNoticeDemo(now: string): CivicAidAnalysis {
  return {
    id: `demo-notice-${Date.now()}`,
    createdAt: now,
    mode: 'demo',
    modelUsed: 'demo-mode (offline sample)',
    groundingUsed: false,
    category: 'public_notice',
    title: 'Plain-Language Breakdown: Municipal Water & Utility Notice',
    summary:
      'Your pasted notice mentions a precautionary boil-water advisory following a pressure drop in Pressure Zone 3, plus a separate municipal utility billing adjustment notice referencing a Friday 5:00 PM appeal/verification deadline.',
    summaryProvenanceNote:
      'Translated from the notice text you shared. Check your city water utility’s official website or phone line to verify whether the advisory is still active or lifted.',
    safety: {
      isEmergency: false,
      isMedical: false,
      confirmationWarning:
        'Do not share account numbers or personal IDs on unofficial links. Always confirm utility payment or appeal portals directly on your city’s official .gov site.',
    },
    facts: [
      {
        id: 'pf-1',
        label: 'Notice type',
        value: 'Precautionary Boil Water Advisory — Pressure Zone 3 (and utility account verification reference)',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'pf-2',
        label: 'Deadline mentioned',
        value: 'Friday at 5:00 PM for submitting meter/account verification if disputing charges',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'pf-3',
        label: 'CDC boil-water baseline',
        value:
          'During a boil water advisory, bring tap water used for drinking, brushing teeth, infant formula, or food prep to a rolling boil for at least 1 minute (3 minutes above 6,500 ft) and let cool.',
        provenance: 'sourced_fact',
        sourceName: 'CDC Emergency Water Safety',
        sourceUrl: 'https://www.cdc.gov/water-safety/about/how-to-make-water-safe-in-an-emergency.html',
        checkedAt: now,
      },
      {
        id: 'pf-4',
        label: 'Possible address overlap uncertainty',
        value:
          'Utility notices often apply only to specific pressure zones or street blocks rather than the entire city.',
        provenance: 'ai_suggestion',
        checkedAt: now,
      },
    ],
    uncertainties: [
      {
        id: 'pu-1',
        description: 'Whether your street address falls inside Pressure Zone 3.',
        impact: 'Determines if you must boil tap water now or if your block is unaffected.',
      },
      {
        id: 'pu-2',
        description: 'Whether the notice includes an official municipal .gov contact number or account ID.',
        impact: 'Needed to verify the notice is authentic and not a utility phishing scam.',
      },
    ],
    followUpQuestions: [
      {
        id: 'pq-1',
        question: 'Which city/water utility issued the notice?',
        whyItMatters: 'Lets CivicAid point you to the exact municipal portal or customer service line.',
        placeholder: 'e.g., City of Portland Water Bureau',
      },
      {
        id: 'pq-2',
        question: 'Do you have infants, immunocompromised household members, or pets relying on tap water?',
        whyItMatters: 'Helps prioritize bottled vs. boiled water precautions.',
        placeholder: 'Yes / No',
      },
    ],
    actions: [
      {
        id: 'pa-1',
        title: 'Switch to boiled or bottled water for drinking & brushing teeth until zone is confirmed',
        description:
          'Use bottled water or water brought to a rolling boil for 1 minute for drinking, cooking, washing produce, making ice, and brushing teeth.',
        urgency: 'immediate',
        effort: 'low',
        timeframe: 'Right now',
        provenance: 'sourced_fact',
        sourceName: 'CDC Water Safety',
        sourceUrl: 'https://www.cdc.gov/water-safety/about/how-to-make-water-safe-in-an-emergency.html',
        checkedAt: now,
      },
      {
        id: 'pa-2',
        title: 'Confirm your street address against the official utility map',
        description:
          'Look up your city water utility via its official website or phone number on your paper bill (not via shortened links in texts) to confirm Pressure Zone 3 boundaries.',
        urgency: 'urgent',
        effort: 'low',
        timeframe: 'Today (5 min)',
        provenance: 'ai_suggestion',
      },
      {
        id: 'pa-3',
        title: 'Prepare documentation before Friday 5:00 PM deadline (if disputing utility adjustment)',
        description:
          'Take a timestamped photo of your water meter and recent bill, then contact the utility billing office directly to request an itemized explanation or extension.',
        urgency: 'soon',
        effort: 'medium',
        timeframe: 'Before Friday 5:00 PM',
        provenance: 'ai_suggestion',
        requiresConfirmation: true,
        callScript:
          'Hello, I received a notice referencing an automated meter discrepancy adjustment with a Friday 5:00 PM deadline. Can you verify my meter reading, confirm whether my address is in Pressure Zone 3, and share the official .gov portal or mailing address for documentation?',
      },
    ],
    resources: [
      {
        id: 'pr-1',
        name: 'CDC: Making Water Safe During a Boil Water Advisory',
        description: 'Step-by-step official public health instructions for drinking, cooking, and bathing.',
        url: 'https://www.cdc.gov/water-safety/about/how-to-make-water-safe-in-an-emergency.html',
        sourceAttribution: 'Centers for Disease Control and Prevention (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
      {
        id: 'pr-2',
        name: 'USA.gov State & Local Government Directory',
        description: 'Find verified official municipal water and utility department contacts.',
        url: 'https://www.usa.gov/local-governments',
        sourceAttribution: 'U.S. General Services Administration (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
    ],
    checklist: [
      {
        id: 'pc-1',
        text: 'Boil drinking/cooking water for 1 min (or use bottled water) until status confirmed',
        urgency: 'immediate',
        completed: false,
        provenance: 'sourced_fact',
      },
      {
        id: 'pc-2',
        text: 'Turn off automatic ice maker and discard recent ice if in Pressure Zone 3',
        urgency: 'urgent',
        completed: false,
        provenance: 'ai_suggestion',
      },
      {
        id: 'pc-3',
        text: 'Check official city water map for Pressure Zone 3 boundaries',
        urgency: 'urgent',
        completed: false,
        provenance: 'ai_suggestion',
      },
      {
        id: 'pc-4',
        text: 'Photograph meter & submit billing verification before Friday 5:00 PM if needed',
        urgency: 'soon',
        completed: false,
        provenance: 'user_provided',
      },
    ],
    demoNotice:
      'Demo Mode active: Showing structured plain-language breakdown and CDC water safety references. Enable GEMINI_API_KEY to verify live municipal notices via Google Search.',
  };
}

function buildMedicalPrepDemo(now: string): CivicAidAnalysis {
  return {
    id: `demo-medical-${Date.now()}`,
    createdAt: now,
    mode: 'demo',
    modelUsed: 'demo-mode (offline sample)',
    groundingUsed: false,
    category: 'medical_prep',
    title: 'Clinician Visit Preparation Brief & Question Guide',
    summary:
      'Your notes mention three weeks of morning dizziness after starting Lisinopril 10 mg, home blood pressure readings around 108/68 to 132/82 mmHg, Metformin 500 mg twice daily, an A1C result of 7.1% from last month, and missed afternoon doses due to stomach upset.',
    summaryProvenanceNote:
      'Organized strictly from your notes to help you communicate clearly at your clinician visit. CivicAid does not interpret lab results clinically or adjust medications.',
    safety: {
      isEmergency: false,
      isMedical: true,
      medicalNotice:
        'Medical Preparation Notice: CivicAid helps organize your notes and suggest questions for a qualified clinician. It does not diagnose conditions, prescribe treatments, or replace professional medical care. Do not stop or change prescribed medications without speaking to your prescriber unless instructed for an urgent reaction. Seek urgent care or call 911 if you experience fainting, chest pain, severe shortness of breath, or sudden weakness.',
      clinicianQuestions: [
        'Could the morning dizziness be related to when I take Lisinopril 10 mg or my blood pressure dropping too low upon standing?',
        'Since Metformin 500 mg causes afternoon stomach upset, should we discuss extended-release options or taking it differently with meals?',
        'What home blood pressure range should prompt me to call the clinic before my next routine visit?',
        'With an A1C of 7.1% last month, are there specific nutrition, timing, or follow-up lab goals you recommend?',
      ],
      confirmationWarning:
        'Review all medication names, dosages, and readings before sharing this summary with your clinic or uploading it to a patient portal.',
    },
    facts: [
      {
        id: 'mf-1',
        label: 'Primary symptom timeline',
        value: 'Morning dizziness lasting ~3 weeks after starting Lisinopril',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'mf-2',
        label: 'Current medications noted',
        value: 'Lisinopril 10 mg (started ~3 weeks ago); Metformin 500 mg twice daily (afternoon dose sometimes skipped due to stomach upset)',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'mf-3',
        label: 'Home measurements & labs noted',
        value: 'Home BP range: 108/68 to 132/82 mmHg; A1C: 7.1% (last month)',
        provenance: 'user_provided',
        checkedAt: now,
      },
      {
        id: 'mf-4',
        label: 'Visit prep best practice',
        value:
          'Bring a written 3–7 day log of blood pressure readings (time of day + posture) and all medication/supplement bottles or exact doses.',
        provenance: 'sourced_fact',
        sourceName: 'AHRQ Question Builder for Clinician Visits',
        sourceUrl: 'https://www.ahrq.gov/questions/index.html',
        checkedAt: now,
      },
    ],
    uncertainties: [
      {
        id: 'mu-1',
        description: 'Whether dizziness happens specifically when standing up (orthostatic) and whether fainting has occurred.',
        impact: 'Important context for your clinician; fainting or chest pain warrants prompt medical evaluation.',
      },
      {
        id: 'mu-2',
        description: 'Exact time of day medications are taken and whether OTC supplements/NSAIDs are also used.',
        impact: 'Helps your clinician spot timing or interaction factors.',
      },
      {
        id: 'mu-3',
        description: 'Date and time of your upcoming appointment.',
        impact: 'Determines whether to call the clinic nurse line beforehand vs. wait for the visit.',
      },
    ],
    followUpQuestions: [
      {
        id: 'mq-1',
        question: 'When is your upcoming clinician appointment?',
        whyItMatters: 'If it is more than a few days away and dizziness is worsening, calling the clinic nurse line sooner may be appropriate.',
        placeholder: 'e.g., Thursday at 10:00 AM',
      },
      {
        id: 'mq-2',
        question: 'Does the dizziness happen mostly when standing up quickly, or at other times too?',
        whyItMatters: 'Helps organize clear symptom details for your doctor.',
        placeholder: 'e.g., Mostly when getting out of bed',
      },
      {
        id: 'mq-3',
        question: 'Are you taking any vitamins, herbal supplements, or over-the-counter pain relievers?',
        whyItMatters: 'Completes the medication list for your clinician.',
        placeholder: 'e.g., Vitamin D 1000 IU',
      },
    ],
    actions: [
      {
        id: 'ma-1',
        title: 'Call the clinic nurse line if dizziness causes near-fainting or worsens',
        description:
          'If your appointment is days away and dizziness makes standing unsafe, contact your clinic for guidance today—and seek emergency care for fainting or chest pain.',
        urgency: 'urgent',
        effort: 'low',
        timeframe: 'Today if symptoms interfere with safety',
        provenance: 'ai_suggestion',
        requiresConfirmation: true,
        callScript:
          'Hello, I am a patient with an upcoming visit. Over the past 3 weeks since starting Lisinopril 10 mg, I have had morning dizziness, with home blood pressure between 108/68 and 132/82. Should I be evaluated sooner or take specific safety precautions before my visit?',
      },
      {
        id: 'ma-2',
        title: 'Keep a 3-day symptom & blood pressure log before the visit',
        description:
          'Write down morning and evening blood pressure, whether you felt dizzy, and exact times you took Lisinopril and Metformin.',
        urgency: 'soon',
        effort: 'low',
        timeframe: 'Next 2–3 days',
        provenance: 'sourced_fact',
        sourceName: 'AHRQ Patient Visit Prep',
        sourceUrl: 'https://www.ahrq.gov/questions/index.html',
        checkedAt: now,
      },
      {
        id: 'ma-3',
        title: 'Print or copy your 4 prioritized clinician questions',
        description:
          'Bring the prepared question list and all prescription bottles/supplements so your clinician has accurate dosages.',
        urgency: 'routine',
        effort: 'low',
        timeframe: 'Day before visit',
        provenance: 'ai_suggestion',
      },
    ],
    resources: [
      {
        id: 'mr-1',
        name: 'AHRQ Question Builder (Preparing for Medical Visits)',
        description: 'Evidence-based checklist for organizing symptoms and questions before seeing a doctor.',
        url: 'https://www.ahrq.gov/questions/index.html',
        sourceAttribution: 'Agency for Healthcare Research and Quality (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
      {
        id: 'mr-2',
        name: 'MedlinePlus — Trusted Medication & Health Information',
        description: 'Plain-language medication fact sheets from the U.S. National Library of Medicine.',
        url: 'https://medlineplus.gov/druginformation.html',
        sourceAttribution: 'NIH / National Library of Medicine (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
    ],
    checklist: [
      {
        id: 'mc-1',
        text: 'Write down 3 days of morning/evening blood pressure readings & dizziness notes',
        urgency: 'soon',
        completed: false,
        provenance: 'sourced_fact',
      },
      {
        id: 'mc-2',
        text: 'Gather all prescription bottles, OTC meds, and supplements for the visit',
        urgency: 'soon',
        completed: false,
        provenance: 'ai_suggestion',
      },
      {
        id: 'mc-3',
        text: 'Copy or print the 4 clinician questions (Lisinopril timing, Metformin GI upset, BP targets, A1C)',
        urgency: 'routine',
        completed: false,
        provenance: 'ai_suggestion',
      },
      {
        id: 'mc-4',
        text: 'Confirm appointment date/time and arrange safe transport if still feeling dizzy',
        urgency: 'urgent',
        completed: false,
        provenance: 'ai_suggestion',
      },
    ],
    demoNotice:
      'Demo Mode active: Organized from your sample medical notes without diagnosing or prescribing. Always review notes with a qualified clinician.',
  };
}

function buildCustomDemo(req: AnalyzeRequest, category: JourneyCategory, now: string): CivicAidAnalysis {
  const raw = req.inputText.trim();
  const excerpt = raw.length > 220 ? `${raw.slice(0, 217)}...` : raw;
  const lower = raw.toLowerCase();
  const isEmergency =
    category === 'emergency_weather' ||
    /\b(911|emergency|bleeding|chest pain|can't breathe|unconscious|fire|gas leak|flood|trapped)\b/.test(
      lower,
    );
  const isMedical =
    category === 'medical_prep' ||
    /\b(doctor|clinic|symptom|medication|pain|dose|mg|prescription|allergy|nurse|hospital)\b/.test(
      lower,
    );

  // Extract simple sentence-like clauses as user_provided facts so custom inputs feel responsive
  const snippets = raw
    .split(/[\n.;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6)
    .slice(0, 4);

  const extractedFacts: CivicFact[] =
    snippets.length > 0
      ? snippets.map((s, idx) => ({
          id: `cf-${idx + 1}`,
          label: `Detail ${idx + 1} from your input`,
          value: s,
          provenance: 'user_provided' as const,
          checkedAt: now,
        }))
      : [
          {
            id: 'cf-1',
            label: 'Input received',
            value:
              req.attachments.length > 0
                ? `Uploaded ${req.attachments.length} file(s) without additional typed description.`
                : 'Brief input provided.',
            provenance: 'user_provided' as const,
            checkedAt: now,
          },
        ];

  return {
    id: `demo-custom-${Date.now()}`,
    createdAt: now,
    mode: 'demo',
    modelUsed: 'demo-mode (offline sample)',
    groundingUsed: false,
    category,
    title:
      category === 'traffic_disruption'
        ? 'Custom Travel & Disruption Action Plan (Demo)'
        : category === 'public_notice'
          ? 'Custom Public Notice Breakdown (Demo)'
          : category === 'medical_prep'
            ? 'Custom Clinician Visit Preparation (Demo)'
            : category === 'emergency_weather'
              ? 'Custom Safety & Emergency Triage (Demo)'
              : 'Structured Situation Brief & Next Steps (Demo)',
    summary: excerpt
      ? `You shared: "${excerpt}" Because CivicAid is currently running in Demo Mode (no server GEMINI_API_KEY configured), your details have been organized structurally below without live Gemini multimodal parsing or live Google Search verification.`
      : 'You attached files without accompanying text. In Demo Mode, CivicAid cannot inspect image/audio bytes directly; please add text details or configure GEMINI_API_KEY for full multimodal analysis.',
    summaryProvenanceNote:
      'Extracted details reflect your input verbatim; recommended steps and resources below are unverified Demo Mode suggestions until checked with live Gemini + Google Search.',
    safety: {
      isEmergency,
      emergencyReason: isEmergency
        ? 'Your input includes terms often associated with an urgent safety or medical situation.'
        : undefined,
      emergencyInstruction: isEmergency
        ? 'If anyone is in immediate danger or experiencing a medical emergency, contact local emergency services (e.g., 911) immediately. CivicAid does not contact emergency services.'
        : undefined,
      isMedical,
      medicalNotice: isMedical
        ? 'Medical Preparation Notice: CivicAid only helps organize your notes and prepare questions for a qualified clinician. It does not diagnose, prescribe, or replace professional medical care.'
        : undefined,
      clinicianQuestions: isMedical
        ? [
            'Based on these notes and timeline, what warning signs mean I should seek urgent care?',
            'Are any changes needed to my current medications, schedule, or follow-up tests?',
          ]
        : undefined,
      confirmationWarning:
        'Never submit personal data or contact services automatically; review every detail before sharing.',
    },
    facts: extractedFacts,
    uncertainties: [
      {
        id: 'cu-1',
        description:
          'Live web verification was not performed because Demo Mode has no GEMINI_API_KEY.',
        impact: 'Official hours, advisories, and local phone numbers must be verified directly.',
      },
      {
        id: 'cu-2',
        description: 'Exact location, deadline, or target agency may still be missing.',
        impact: 'Adding location or timeline helps narrow down official local resources.',
      },
    ],
    followUpQuestions: [
      {
        id: 'cq-1',
        question: 'What city, county, or agency is involved?',
        whyItMatters: 'Needed to identify the right official local service.',
        placeholder: 'e.g., Seattle, WA / Metro Transit',
      },
      {
        id: 'cq-2',
        question: 'What is the most urgent deadline or constraint?',
        whyItMatters: 'Helps order immediate vs. later checklist steps.',
        placeholder: 'e.g., Need to arrive by 3:00 PM today',
      },
    ],
    actions: [
      {
        id: 'ca-1',
        title: 'Confirm immediate safety and urgent deadlines first',
        description: isEmergency
          ? 'Prioritize personal safety and contact 911/local emergency responders if there is any immediate threat.'
          : 'Identify any hard deadline today and verify the primary official phone number or portal before acting.',
        urgency: isEmergency ? 'immediate' : 'urgent',
        effort: 'low',
        timeframe: 'Next 5–10 min',
        provenance: 'ai_suggestion',
      },
      {
        id: 'ca-2',
        title: 'Review and edit the extracted facts above',
        description:
          'Correct any missing dates, names, or constraints in the Fact Editor and answer the follow-up questions to refine your checklist.',
        urgency: 'soon',
        effort: 'low',
        timeframe: 'Next 5 min',
        provenance: 'ai_suggestion',
      },
    ],
    resources: [
      {
        id: 'cr-1',
        name: '211 Community Helpline',
        description: 'Connects residents to verified local emergency, utility, transit, and health resources.',
        url: 'https://www.211.org/',
        contactInfo: 'Dial 211 (US/Canada)',
        sourceAttribution: 'United Way 211 (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
      {
        id: 'cr-2',
        name: 'USA.gov Official Services Finder',
        description: 'Directory of official local, state, and federal public agencies.',
        url: 'https://www.usa.gov/',
        sourceAttribution: 'U.S. General Services Administration (Reference Directory)',
        verificationStatus: 'official_directory',
        checkedAt: now,
      },
    ],
    checklist: [
      {
        id: 'cc-1',
        text: 'Verify key dates, addresses, and phone numbers from the original source',
        urgency: 'urgent',
        completed: false,
        provenance: 'ai_suggestion',
      },
      {
        id: 'cc-2',
        text: 'Add missing location or deadline details and update guidance',
        urgency: 'soon',
        completed: false,
        provenance: 'ai_suggestion',
      },
    ],
    demoNotice:
      'Demo Mode active: Your custom input was parsed locally without Gemini AI. Set GEMINI_API_KEY in .env on the server for live multimodal analysis and Google Search grounding.',
  };
}

const LANGUAGE_NAMES: Record<TargetLanguage, string> = {
  en: 'English',
  es: 'Spanish (Español)',
  hi: 'Hindi (हिन्दी)',
  fr: 'French (Français)',
  ar: 'Arabic (العربية)',
  zh: 'Chinese (中文)',
};

function applyTrustAndReadingOptions(
  analysis: CivicAidAnalysis,
  req: AnalyzeRequest,
): CivicAidAnalysis {
  const readingLevel = req.readingLevel ?? 'standard';
  const targetLanguage = req.targetLanguage ?? 'en';

  const enrichedResources = analysis.resources.map((r) => ({
    ...r,
    domainTrust: r.domainTrust ?? classifyDomainTrust(r.url),
  }));

  let summary = analysis.summary;
  let demoNotice = analysis.demoNotice;

  if (readingLevel === 'simple') {
    // Make summary crisper & add plain-language framing in Demo Mode
    const firstSentence = summary.split(/(?<=[.!?])\s+/)[0] ?? summary;
    summary = `Plain-language view: ${firstSentence} Focus on the Immediate steps first, then check the official links below.`;
  }

  if (targetLanguage !== 'en') {
    const langLabel = LANGUAGE_NAMES[targetLanguage];
    demoNotice = `${demoNotice ?? ''} Full ${langLabel} translation is available in Live Gemini mode (set GEMINI_API_KEY in .env). Demo Mode keeps English text so offline medical and emergency terms are never mistranslated.`.trim();
  }

  return {
    ...analysis,
    summary,
    demoNotice,
    readingLevel,
    targetLanguage,
    resources: enrichedResources,
  };
}

export function buildDemoAnalysis(req: AnalyzeRequest): CivicAidAnalysis {
  const now = new Date().toISOString();
  const category = detectCategory(req);
  const textLower = req.inputText.toLowerCase();

  let base: CivicAidAnalysis;
  if (
    req.scenarioHint === 'emergency_weather' ||
    (category === 'emergency_weather' &&
      textLower.includes('insulin') &&
      textLower.includes('central high'))
  ) {
    base = buildEmergencyWeatherDemo(now);
  } else if (
    req.scenarioHint === 'traffic_disruption' ||
    (category === 'traffic_disruption' &&
      (textLower.includes('i-90') || textLower.includes('mercy outpatient')))
  ) {
    base = buildTrafficDisruptionDemo(now);
  } else if (
    req.scenarioHint === 'public_notice' ||
    (category === 'public_notice' &&
      (textLower.includes('pressure zone 3') || textLower.includes('boil')))
  ) {
    base = buildPublicNoticeDemo(now);
  } else if (
    req.scenarioHint === 'medical_prep' ||
    (category === 'medical_prep' &&
      (textLower.includes('lisinopril') || textLower.includes('metformin')))
  ) {
    base = buildMedicalPrepDemo(now);
  } else if (req.inputText.trim().length === 0 && req.attachments.length === 0) {
    base = buildCustomDemo(req, category, now);
  } else {
    base = buildCustomDemo(req, category, now);
  }

  return applyTrustAndReadingOptions(mergeUserEditsAndFollowUps(base, req), req);
}
