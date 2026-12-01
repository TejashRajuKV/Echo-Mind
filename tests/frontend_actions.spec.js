const { test, expect } = require('@playwright/test');

const apiOrigin = 'http://localhost:8080';
const analysis = {
  classification: 'Suspicious',
  score: 45,
  explanation: 'Mocked analysis result for deterministic browser tests.',
  evidence: 'Insufficient independent evidence.',
  evidence_sources: [
    {publisher: 'Example', title: 'Test evidence', date: '2025-01-01', url: 'https://example.org/evidence', stance: 'neutral', authority_score: 80},
    {publisher: 'Second publisher', title: 'Newer evidence', date: '2025-02-01', url: 'https://example.com/evidence', stance: 'neutral', authority_score: 70},
  ],
  consensus: {
    status: 'Unverified / Insufficient Independent Evidence',
    detail: 'Test fixture contains no live evidence.',
    consensus_direction: 'unknown',
    consensus_percentage: 0,
    supporting_sources_count: 0,
    refuting_sources_count: 0,
    neutral_sources_count: 0,
    independent_publisher_count: 0,
    conflict_detected: false,
  },
  credibility_breakdown: {
    source_convergence_score: 50,
    evidence_authority_score: 50,
    publisher_independence_score: 40,
    formula_explanation: 'Deterministic test fixture.',
  },
  gamification: { points: 10, badges: [], badge_earned: null },
  personalization: { category: 'General', tip: 'Check the primary source.' },
  tips: ['Open the original source.'],
  subclaims: [],
};

async function mockApi(page) {
  // Keep the suite hermetic and avoid waiting for external font/icon CDNs.
  await page.context().route('https://**/*', route => route.abort());
  await page.context().route(apiOrigin + '/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === '/analyze') {
      const payload = {
        ...analysis,
        explanation: '<img src=x onerror=alert(1)><script id="xss-probe">alert(1)</script>Mocked analysis result.',
      };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
    }
    if (path === '/evolution') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        claim: url.searchParams.get('claim'), timeline: [], verdict_drift_detected: false,
      }) });
    }
    if (path === '/monitor/subscribe') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        status: 'subscribed', message: 'Subscribed successfully!',
      }) });
    }
    if (path === '/report') {
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Mock report</title><h1>Mock report opened</h1>' });
    }
    if (path === '/document/analyze') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        document_integrity_score: 80, total_passages: 2, total_claims_extracted: 1,
        verified_claims: [{
          paragraph_num: 1, estimated_page: 1, verdict: 'Suspicious', score: 40,
          claim_text: 'Mock document claim', surrounding_context: 'Mock context',
        }],
      }) });
    }
    if (path === '/transparency') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        citation_coverage_pct: 80, retrieval_success_pct: 90, unresolved_conflict_pct: 10,
        average_latency_ms: 120, eval_benchmark_accuracy: 'Not measured', open_human_corrections: 0,
      }) });
    }
    if (path === '/correction') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        status: 'received', message: 'Correction received into audit queue!',
      }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

async function loadAnalysis(page) {
  await mockApi(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.locator('#claimInput').fill('A deterministic test claim');
  await page.locator('#checkClaim').click();
  await expect(page.locator('.action-toolbar')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await loadAnalysis(page);
});

test('claim analysis renders safely and removes executable markup', async ({ page }) => {
  await expect(page.locator('.verdict-title')).toContainText('Suspicious');
  await expect(page.locator('#demoOutput #xss-probe')).toHaveCount(0);
  await expect(page.locator('#demoOutput [onerror]')).toHaveCount(0);
  await expect(page.locator('#demoOutput')).toContainText('Mocked analysis result.');
});

test('evolution timeline action calls API and opens a modal', async ({ page }) => {
  await page.locator('#btnViewEvolution').click();
  await expect(page.locator('#echoModalBackdrop')).toContainText('Claim Evolution');
});

test('monitor action submits subscription and shows confirmation', async ({ page }) => {
  await page.locator('#btnMonitorClaim').click();
  await page.locator('#monitorEmailInput').fill('tester@example.com');
  await page.locator('#btnConfirmMonitor').click();
  await expect(page.locator('#monitorStatusMsg')).toContainText('Subscribed successfully!');
});

test('share report action opens report in a new tab', async ({ page, context }) => {
  await page.locator('#btnShareReport').click();
  await expect(page.locator('#echoModalBackdrop')).toContainText('A report link is ready');
  const popupPromise = context.waitForEvent('page');
  await page.locator('.share-preview-link').click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  await expect(popup.locator('h1')).toHaveText('Mock report opened');
});

test('document scan action submits pasted content and renders results', async ({ page }) => {
  await page.locator('.action-toolbar-more summary').click();
  await page.locator('#btnOpenDocAnalysis').click();
  await page.locator('#docTitleInput').fill('Mock document');
  await page.locator('#docContentInput').fill('A paragraph with a claim.');
  await page.locator('#btnRunDocScan').click();
  await expect(page.locator('#docScanResults')).toContainText('Document Integrity Score');
  await expect(page.locator('#docScanResults')).toContainText('Mock document claim');
});

test('transparency action fetches and renders dashboard metrics', async ({ page }) => {
  await page.locator('.action-toolbar-more summary').click();
  await page.locator('#btnOpenTransparency').click();
  await expect(page.locator('#echoModalBackdrop')).toContainText('Citation Coverage');
  await expect(page.locator('#echoModalBackdrop')).toContainText('120 ms');
});

test('correction action submits feedback and displays acknowledgement', async ({ page }) => {
  await page.locator('.action-toolbar-more summary').click();
  await page.locator('#btnSubmitCorrection').click();
  await page.locator('#corrUrlInput').fill('https://example.org/primary-evidence');
  await page.locator('#corrRationaleInput').fill('Mocked primary evidence rationale.');
  await page.locator('#btnSendCorrection').click();
  await expect(page.locator('#corrStatusMsg')).toContainText('Correction received into audit queue!');
});


test('empty evidence shows no verdict or formula score', async ({ page }) => {
  await page.route(apiOrigin + '/analyze', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ ...analysis, evidence_sources: [] }),
  }));
  await page.locator('#checkClaim').click();
  await expect(page.locator('.verdict-title')).toHaveText('Not verified');
  await expect(page.locator('.score-number')).toHaveText('—');
  await expect(page.locator('.credibility-formula-card')).toHaveCount(0);
  await expect(page.locator('#btnExportEvidence')).toBeDisabled();
});

test('export downloads cited sources', async ({ page }) => {
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btnExportEvidence').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
});

test('evidence tools sort, filter, copy citations, and save the completed check', async ({ page }) => {
  await page.locator('#sourceSort').selectOption('newest');
  await expect(page.locator('.source-card').first()).toContainText('Newer evidence');
  await page.locator('#sourcePublisherFilter').selectOption('Example');
  await expect(page.locator('.source-card:visible')).toHaveCount(1);

  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new Error('Clipboard unavailable'); };
  });
  await page.locator('#copyVisibleCitations').click();
  await expect(page.locator('#citationText')).toHaveValue('Example · Test evidence · 2025-01-01 · https://example.org/evidence');
  await page.locator('#modalCloseBtn').click();

  await page.locator('#btnShareReport').click();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#downloadCheckSnapshot').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('echo-mind-check.txt');
  const record = await require('node:fs/promises').readFile(await download.path(), 'utf8');
  expect(record).toContain('Claim: A deterministic test claim');
  expect(record).toContain('Assessment: Suspicious');
  expect(record).toContain('https://example.org/evidence');
  expect(record).toContain('https://example.com/evidence');
});

test('image extraction lets users review text before replacing their claim', async ({ page }) => {
  await page.route(apiOrigin + '/message/ocr', async route => {
    expect(route.request().postData()).toContain('claim.png');
    expect(route.request().postData()).not.toContain('allow_cloud');
    await route.fulfill({ json: { text: 'Extracted claim from the image' } });
  });
  await page.locator('.image-check > summary').click();
  await page.locator('#claimImage').setInputFiles({
    name: 'claim.png', mimeType: 'image/png', buffer: Buffer.from('mock image'),
  });
  await page.locator('#extractClaimImage').click();
  await expect(page.locator('#extractedClaimText')).toHaveValue('Extracted claim from the image');
  await expect(page.locator('#claimInput')).toHaveValue('A deterministic test claim');
  await page.locator('#extractedClaimText').fill('Corrected image claim');
  await page.locator('#useImageClaim').click();
  await expect(page.locator('#claimInput')).toHaveValue('Corrected image claim');
});

test('image preview and exact comparison stay in the browser', async ({ page }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jN3sAAAAASUVORK5CYII=', 'base64');
  let uploads = 0;
  await page.route(apiOrigin + '/message/ocr', route => {
    uploads += 1;
    return route.abort();
  });
  await page.locator('.image-check > summary').click();
  await page.locator('#claimImage').setInputFiles({ name: 'first.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('#claimImagePreview')).toBeVisible();
  await expect(page.locator('#imageFileDetails')).toContainText('1 × 1 px');
  await page.locator('.image-research summary').click();
  const comparison = page.locator('#compareClaimImage');
  await comparison.setInputFiles({ name: 'copy.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('#imageCompareStatus')).toContainText('Exact file match');
  const changed = Buffer.from(png);
  changed[changed.length - 1] ^= 1;
  await comparison.setInputFiles({ name: 'changed.png', mimeType: 'image/png', buffer: changed });
  await expect(page.locator('#imageCompareStatus')).toContainText('The files differ');
  await page.locator('#claimImage').setInputFiles([]);
  await expect(comparison).toBeDisabled();
  await expect(page.locator('#imagePreviewPanel')).toBeHidden();
  expect(uploads).toBe(0);
});

test('mobile screenshot check produces a shareable evidence reply', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(apiOrigin + '/message/ocr', route => route.fulfill({ json: { text: 'The Moon reflects sunlight.' } }));
  await page.route(apiOrigin + '/analyze', route => route.fulfill({ json: {
    ...analysis, classification: 'Trustworthy',
    evidence_sources: analysis.evidence_sources.map(source => ({ ...source, stance: 'supports' })),
  } }));
  await page.locator('.image-check > summary').click();
  await page.locator('#claimImage').setInputFiles({
    name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from('sample'),
  });
  await page.locator('#extractClaimImage').click();
  await page.locator('#useImageClaim').click();
  await page.locator('#checkClaim').click();
  await expect(page.locator('.evidence-brief')).toContainText('Supported by evidence');
  await page.evaluate(() => {
    navigator.clipboard.writeText = async text => { window.copiedReply = text; };
  });
  await page.locator('#copyCheckReply').click();
  const reply = await page.locator('#checkReplyText').inputValue();
  expect(reply).toContain('The Moon reflects sunlight.');
  expect(reply).toContain('https://example.org/evidence');
  expect(reply).toContain('https://example.com/evidence');
  expect(reply).not.toContain('sess_');
  await page.locator('#confirmCheckReply').click();
  await expect(page.locator('#checkReplyStatus')).toHaveText('Reply copied.');
  expect(await page.evaluate(() => window.copiedReply)).toBe(reply);
});

test('saved recheck compares snapshots, reports failure, and survives reload', async ({ page }) => {
  await page.route(apiOrigin + '/history', route => route.fulfill({ json: {
    history: [{ claim: 'A deterministic test claim', verdict: 'Suspicious' }],
  } }));
  await page.route(apiOrigin + '/analyze', route => {
    const body = route.request().postDataJSON();
    if (!body.force_refresh) return route.fulfill({ json: analysis });
    return route.fulfill({ json: {
      ...analysis, classification: 'False', evidence_sources: [
        { ...analysis.evidence_sources[0], stance: 'refutes' },
        { ...analysis.evidence_sources[1], url: 'https://example.net/new', stance: 'refutes' },
      ],
    } });
  });
  await page.locator('#checkClaim').click();
  await page.locator('#claimLibrary > summary').click();
  await page.locator('[data-save-claim]').click();
  await page.locator('[data-library-view="saved"]').click();
  const request = page.waitForRequest(req => req.url() === apiOrigin + '/analyze' && req.postDataJSON().force_refresh === true);
  await page.locator('[data-recheck-claim]').click();
  await request;
  await expect(page.locator('.evidence-brief')).toContainText('Refuted by evidence');
  await expect(page.locator('.saved-check-comparison')).toContainText('1 new, 1 removed sources');
  await page.reload();
  await page.locator('#claimLibrary > summary').click();
  await page.locator('[data-library-view="saved"]').click();
  await expect(page.locator('.saved-check-comparison')).toContainText('Not verified → Refuted by evidence');
  await page.route(apiOrigin + '/analyze', route => route.fulfill({ status: 503, json: {} }));
  await page.locator('[data-recheck-claim]').click();
  await expect(page.locator('#libraryStatus')).toContainText('previous saved check is still available');
  await expect(page.locator('.saved-check-comparison')).toContainText('1 new, 1 removed sources');
});

test('worked examples are usable without live APIs', async ({ page }) => {
  await page.route(apiOrigin + '/**', route => route.abort());
  await page.locator('.worked-examples > summary').click();
  await page.getByText('Forwarded message · Why do seasons change?').click();
  await expect(page.getByRole('link', { name: 'NASA Earth facts' })).toBeVisible();
  await page.getByText('Screenshot · Does the Moon make its own light?').click();
  await page.locator('#checkSampleScreenshot').click();
  await expect(page.locator('#sampleScreenshotResult')).toContainText('Refuted.');
  await page.locator('#exampleScreenshotText').fill('The Moon reflects sunlight.');
  await page.locator('#checkSampleScreenshot').click();
  await expect(page.locator('#sampleScreenshotResult')).toContainText('Supported.');
  await page.getByText('Photo · When and where was Earthrise taken?').click();
  await expect(page.getByText(/Bill Anders captured this photo/)).toBeVisible();
});

test('evidence brief distinguishes conflict, no matches, and provider failure', async ({ page }) => {
  const cases = [
    [{ ...analysis, consensus: { conflict_detected: true } }, 'Evidence conflicts'],
    [{ ...analysis, evidence_sources: [] }, 'No matching evidence was retrieved'],
    [{ ...analysis, evidence_sources: [], api_decision: { routes: {
      live_news: { provider_status: [{ status: 'rate_limited' }] },
    } } }, 'A source search failed'],
  ];
  for (const [result, message] of cases) {
    await page.route(apiOrigin + '/analyze', route => route.fulfill({ json: result }));
    await page.locator('#checkClaim').click();
    await expect(page.locator('.evidence-brief')).toContainText(message);
  }
});
