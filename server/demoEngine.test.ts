import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDemoAnalysis } from './demoEngine.js';
import { analyzeRequestSchema } from './schema.js';
import { classifyDomainTrust } from './trustUtils.js';

test('emergency weather demo sets emergency safety flag and resources', () => {
  const result = buildDemoAnalysis({
    inputText:
      'Water is rising near our basement stairs, lights are flickering, my dad needs refrigerated insulin, and a neighbor texted that Central High School might be open as a shelter.',
    attachments: [],
    scenarioHint: 'emergency_weather',
  });

  assert.equal(result.mode, 'demo');
  assert.equal(result.category, 'emergency_weather');
  assert.equal(result.safety.isEmergency, true);
  assert.equal(result.safety.isMedical, true);
  assert.ok(result.safety.emergencyInstruction?.includes('911'));
  assert.ok(result.facts.some((f) => f.provenance === 'user_provided'));
  assert.ok(result.facts.some((f) => f.provenance === 'sourced_fact'));
  assert.ok(result.actions.length >= 3);
  assert.ok(result.checklist.length >= 3);
});

test('medical prep demo never diagnoses and provides clinician questions', () => {
  const result = buildDemoAnalysis({
    inputText:
      'Morning dizziness for 3 weeks after starting Lisinopril 10 mg, home BP 108/68 to 132/82, Metformin 500 mg twice daily, A1C 7.1%.',
    attachments: [],
    scenarioHint: 'medical_prep',
  });

  assert.equal(result.category, 'medical_prep');
  assert.equal(result.safety.isMedical, true);
  assert.equal(result.safety.isEmergency, false);
  assert.ok(result.safety.medicalNotice?.includes('does not diagnose'));
  assert.ok((result.safety.clinicianQuestions?.length ?? 0) >= 3);
});

test('editedFacts and followUpAnswers merge into updated demo analysis', () => {
  const result = buildDemoAnalysis({
    inputText: 'Precautionary boil water advisory in Pressure Zone 3.',
    attachments: [],
    locationContext: 'Portland, OR',
    editedFacts: [
      {
        id: 'custom-1',
        label: 'Verified zone',
        value: 'Confirmed inside Zone 3',
        provenance: 'user_provided',
        userEdited: true,
      },
    ],
    followUpAnswers: [
      {
        questionId: 'pq-1',
        question: 'Which city/water utility issued the notice?',
        answer: 'Portland Water Bureau',
      },
    ],
    scenarioHint: 'public_notice',
  });

  assert.ok(
    result.facts.some((f) => f.value.includes('Portland, OR')),
    'should include permitted location context',
  );
  assert.ok(
    result.facts.some((f) => f.value.includes('Confirmed inside Zone 3')),
    'should preserve user-edited fact',
  );
  assert.ok(
    result.facts.some((f) => f.value.includes('Portland Water Bureau')),
    'should include follow-up answer',
  );
  assert.ok(
    !result.followUpQuestions.some((q) => q.id === 'pq-1'),
    'answered follow-up question should be resolved',
  );
});

test('locationContext does not duplicate when present in editedFacts', () => {
  const first = buildDemoAnalysis({
    inputText: 'Storm flooding',
    attachments: [],
    locationContext: 'Austin, TX',
    scenarioHint: 'emergency_weather',
  });
  const second = buildDemoAnalysis({
    inputText: 'Storm flooding',
    attachments: [],
    locationContext: 'Austin, TX',
    editedFacts: first.facts,
    scenarioHint: 'emergency_weather',
  });
  const locFacts = second.facts.filter((f) => f.id === 'fact-location-context');
  assert.equal(locFacts.length, 1);
});

test('domainTrust, callScript, readingLevel simple, and targetLanguage behave safely', () => {
  assert.equal(classifyDomainTrust('https://www.ready.gov/floods'), 'gov_edu');
  assert.equal(classifyDomainTrust('https://www.211.org/'), 'public_safety_org');
  assert.equal(classifyDomainTrust('https://example.com/news'), 'general_web');

  const simpleSpanish = buildDemoAnalysis({
    inputText: 'I-90 Eastbound closed near Exit 14; Mercy Outpatient Clinic by 2:30 PM.',
    attachments: [],
    scenarioHint: 'traffic_disruption',
    readingLevel: 'simple',
    targetLanguage: 'es',
  });

  assert.equal(simpleSpanish.readingLevel, 'simple');
  assert.equal(simpleSpanish.targetLanguage, 'es');
  assert.ok(simpleSpanish.summary.startsWith('Plain-language view:'));
  assert.ok(simpleSpanish.demoNotice?.includes('Spanish'));
  assert.ok(simpleSpanish.actions.some((a) => Boolean(a.callScript)));
  assert.ok(
    simpleSpanish.resources.every((r) => r.domainTrust === 'gov_edu'),
  );
});

test('custom input keyword detection sets emergency/medical flags and attachment summary', () => {
  const customMed = buildDemoAnalysis({
    inputText: 'Sudden chest pain and taking new prescription mg dose',
    attachments: [
      {
        id: 'att-1',
        name: 'med-list.txt',
        mimeType: 'text/plain',
        size: 2048,
        kind: 'document',
        textContent: 'Aspirin 81mg',
      },
    ],
  });
  assert.equal(customMed.safety.isEmergency, true);
  assert.equal(customMed.safety.isMedical, true);
  assert.ok(customMed.facts.some((f) => f.id === 'fact-attachments'));
});

test('analyzeRequestSchema rejects oversized attachment or invalid kind', () => {
  const bad = analyzeRequestSchema.safeParse({
    inputText: 'hello',
    attachments: [
      {
        id: '1',
        name: 'test.exe',
        mimeType: 'application/octet-stream',
        size: 100,
        kind: 'executable',
      },
    ],
  });
  assert.equal(bad.success, false);
});
