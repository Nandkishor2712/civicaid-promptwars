import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { app } from '../dist-server/server/index.js';

const chromePath = fs.existsSync(
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
)
  ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  : 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

async function runE2E() {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const consoleErrors = [];

  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    // 1. Accessibility toggles (Large Text + High Contrast)
    await page.getByRole('button', { name: 'A+' }).click();
    await page.getByRole('button', { name: 'Contrast' }).click();
    const rootClasses = await page.locator('#root > div').getAttribute('class');
    assert.ok(rootClasses.includes('civicaid-large-text'));
    assert.ok(rootClasses.includes('civicaid-high-contrast'));

    // 2. Empty input triggers error state cleanly
    await page.getByRole('button', { name: /Organize & Find Next Steps/i }).click();
    await page.getByRole('alert').waitFor({ state: 'visible' });

    // 3. Public Notice journey with sample SVG attachment preview
    await page
      .getByRole('button', {
        name: /Run sample: Confusing Public Notice or News Update/i,
      })
      .click();

    await page.getByText('water-utility-notice-flyer.svg').waitFor({ state: 'visible' });
    await page.getByText('1. What Your Input Says (Concise Summary)').waitFor({ state: 'visible' });
    await page.getByText('Official .gov / .edu').first().waitFor({ state: 'visible' });

    // 4. Filter actions & open confirmation modal for Call Script
    await page.getByRole('button', { name: 'Immediate & Urgent' }).click();
    await page.getByRole('button', { name: 'All Steps' }).click();
    await page.getByRole('button', { name: 'Copy Script' }).first().click();
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Cancel' }).click();

    // 5. Severe weather journey + follow-up refinement (verify NO duplicate location fact)
    await page
      .getByRole('button', {
        name: /Run sample: Severe Weather \/ Local Emergency/i,
      })
      .click();

    await page
      .getByText('Emergency Safety Instruction — Contact Local Emergency Services')
      .waitFor({ state: 'visible' });

    await page
      .getByLabel('What city or ZIP code are you in?')
      .fill('Austin, TX 78701');
    await page.getByRole('button', { name: /Update Guidance with Answers/i }).click();
    await page.getByText('Follow-up: What city or ZIP code are you in?').waitFor({
      state: 'visible',
    });

    const locFactCount = await page
      .getByText('Location context (user-permitted)', { exact: true })
      .count();
    assert.equal(locFactCount, 1, 'Location context fact must not duplicate');

    // 6. Checklist toggle, custom item, Save & Saved Lists drawer
    await page.getByPlaceholder('Add your own checklist step...').fill('Charge backup lantern');
    await page.getByRole('button', { name: 'Add Step' }).click();
    await page.getByText('Charge backup lantern').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /Save Action List/i }).click();
    await page.getByRole('button', { name: /Saved Lists \(1\)/i }).click();
    await page.getByText('Saved Action Lists (1)').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Close saved lists' }).click();

    // 7. Medical visit journey
    await page
      .getByRole('button', {
        name: /Run sample: Medical Notes for a Clinician Visit/i,
      })
      .click();
    await page
      .getByText('Clinician Visit Preparation — Not Medical Advice')
      .waitFor({ state: 'visible' });
    await page.getByText('Suggested Questions for Your Clinician').waitFor({ state: 'visible' });

    // 8. Print confirmation modal & Clear My Data
    await page.getByRole('button', { name: /Print \/ PDF/i }).first().click();
    await page.getByText('Print or Save 1-Page Brief as PDF?').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Cancel' }).click();

    // 9. Mobile responsiveness check (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(overflow, false, 'Mobile viewport must not horizontally overflow');

    // 10. Clear My Data
    await page.getByRole('button', { name: /Clear My Data/i }).click();
    await page.getByRole('button', { name: 'Delete All Data' }).click();
    await page.getByText('Saved Lists (0)').waitFor({ state: 'visible' });

    assert.equal(
      consoleErrors.length,
      0,
      `Expected 0 browser console errors, got: ${consoleErrors.join('; ')}`,
    );
    console.log('E2E_PASS: All 10 CivicAid desktop & mobile assertions passed with 0 console errors.');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(() => resolve()));
  }
}

runE2E().catch((err) => {
  console.error('E2E_FAIL:', err);
  process.exit(1);
});
