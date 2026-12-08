import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { ACQUISITION_CAMPAIGN, campaignIsOpen } from '../src/components/auth/AcquisitionCampaign';

test('public promotion stays open after the former deadline without changing its cap', () => {
  expect(campaignIsOpen(Date.parse('2026-10-07T23:59:59-03:00'))).toBe(false);
  expect(campaignIsOpen(Date.parse('2027-01-02T00:00:00-03:00'))).toBe(true);
  expect(ACQUISITION_CAMPAIGN.limit).toBe(15);
});

test('public promotion copy no longer uses the old date or dated creative', () => {
  const docs = ['src/components/auth/AcquisitionCampaign.tsx', 'src/components/auth/SaasAccessScreen.tsx',
    'src/seo/pageMetadata.mjs', 'public/politica-comercial.html', 'public/politica-comercial.js'];
  for (const file of docs) {
    expect(readFileSync(file, 'utf8')).not.toMatch(/01\/01\/2027|2027-01-01|promocao-outubro\.webp/);
  }
});
