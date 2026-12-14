import { COUNTRIES } from '../data/countries.js';

const EXPECTED_TOTAL = 197;
const EXPECTED_REGIONS = {
  아시아: 49,
  유럽: 45,
  아프리카: 54,
  아메리카: 35,
  오세아니아: 14
};

const REQUIRED_FIELDS = ['code', 'name', 'region', 'tier', 'capital', 'clueGeo', 'clueFlag', 'tip'];

async function validate() {
  const errors = [];

  if (COUNTRIES.length !== EXPECTED_TOTAL) {
    errors.push(`Expected ${EXPECTED_TOTAL} countries, found ${COUNTRIES.length}`);
  }

  const codeSet = new Set();
  const nameSet = new Set();
  const regionCounts = {};
  const tierCounts = { 1: 0, 2: 0, 3: 0 };

  for (const c of COUNTRIES) {
    for (const field of REQUIRED_FIELDS) {
      const val = c[field];
      if (val === undefined || val === null || String(val).trim() === '') {
        errors.push(`[${c.code || '?'}] Missing or empty field: ${field}`);
      }
    }

    if (!/^[a-z]{2}$/.test(c.code)) {
      errors.push(`[${c.code}] Invalid ISO code format (must be 2 lowercase letters)`);
    }

    if (codeSet.has(c.code)) {
      errors.push(`Duplicate code: ${c.code}`);
    }
    codeSet.add(c.code);

    if (nameSet.has(c.name)) {
      errors.push(`Duplicate name: ${c.name}`);
    }
    nameSet.add(c.name);

    regionCounts[c.region] = (regionCounts[c.region] || 0) + 1;

    if (![1, 2, 3].includes(c.tier)) {
      errors.push(`[${c.code}] Invalid tier: ${c.tier}`);
    } else {
      tierCounts[c.tier]++;
    }

    if (c.clueGeo && c.name && c.clueGeo.includes(c.name)) {
      errors.push(`[${c.code}] clueGeo leaks country name "${c.name}": ${c.clueGeo}`);
    }

    if (c.clueFlag && c.name && c.clueFlag.includes(c.name)) {
      errors.push(`[${c.code}] clueFlag leaks country name "${c.name}": ${c.clueFlag}`);
    }

    if (!Array.isArray(c.similar) || c.similar.length === 0) {
      errors.push(`[${c.code}] similar must be a non-empty array`);
    }
  }

  for (const [region, expected] of Object.entries(EXPECTED_REGIONS)) {
    const actual = regionCounts[region] || 0;
    if (actual !== expected) {
      errors.push(`Region "${region}" count mismatch: expected ${expected}, got ${actual}`);
    }
  }

  for (const region of Object.keys(regionCounts)) {
    if (!(region in EXPECTED_REGIONS)) {
      errors.push(`Unexpected region: ${region}`);
    }
  }

  for (const c of COUNTRIES) {
    if (!Array.isArray(c.similar)) continue;
    for (const sim of c.similar) {
      if (!codeSet.has(sim)) {
        errors.push(`[${c.code}] similar code "${sim}" does not exist in 197-country list`);
      }
      if (sim === c.code) {
        errors.push(`[${c.code}] similar contains self code`);
      }
    }
  }

  console.log('--- Schema & Distribution Summary ---');
  console.log(`Total: ${COUNTRIES.length}`);
  console.log('Regions:', regionCounts);
  console.log('Tiers:', tierCounts);

  if (errors.length > 0) {
    console.error(`\n❌ Schema validation failed with ${errors.length} error(s):`);
    for (const err of errors) console.error(' -', err);
    process.exit(1);
  }
  console.log('✅ Schema, uniqueness, region counts, clue leak check, and similar refs passed!');

  // FlagCDN HTTP 200 verification
  console.log('\nChecking FlagCDN (https://flagcdn.com/w320/{code}.png) HEAD responses...');
  const concurrency = 20;
  const queue = [...COUNTRIES];
  const cdnFailures = [];
  let checked = 0;

  async function worker() {
    while (queue.length > 0) {
      const c = queue.shift();
      const url = `https://flagcdn.com/w320/${c.code}.png`;
      try {
        const res = await fetch(url, { method: 'HEAD' });
        if (res.status !== 200) {
          cdnFailures.push(`${c.code} (${c.name}): HTTP ${res.status}`);
        }
      } catch (err) {
        cdnFailures.push(`${c.code} (${c.name}): ${err.message}`);
      }
      checked++;
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (cdnFailures.length > 0) {
    console.error(`\n❌ FlagCDN check failed (${cdnFailures.length}/${checked}):`);
    for (const f of cdnFailures) console.error(' -', f);
    process.exit(1);
  }

  console.log(`✅ All ${checked} FlagCDN URLs returned HTTP 200!`);
}

validate();
