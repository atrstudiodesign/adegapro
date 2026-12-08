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

test('personalized offer separates included months from optional continuation', () => {
  const campaign = readFileSync('src/components/auth/AcquisitionCampaign.tsx', 'utf8');
  const signup = readFileSync('src/components/auth/SaasAccessScreen.tsx', 'utf8');
  const policy = readFileSync('public/politica-comercial.html', 'utf8');
  for (const copy of [campaign, signup, policy]) {
    expect(copy).toMatch(/R\$ 349/);
    expect(copy).toMatch(/6 meses sem mensalidade/);
    expect(copy).toMatch(/R\$ 74,50\/mês/);
    expect(copy).not.toMatch(/R\$ 1\.246,20|8 meses por R\$ 74,90/);
  }
  expect(policy).toMatch(/R\$ 796,00/);
});
