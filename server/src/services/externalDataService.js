const mockarooIndiaDataset = require('../data/mockarooIndiaSeed.json');
const env = require('../config/env');

async function safeFetchJson(url, timeoutMs = 4000) {
  const controller = new AbortController();
  let timer;
  try {
    const res = await Promise.race([
      fetch(url, { signal: controller.signal }),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Timeout after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * Fetches sample user/driver profiles & avatars from RandomUser.me (nat=in) and FakerAPI,
 * combined with Mockaroo-structured Indian hospital/ambulance dataset (or live Mockaroo API if key provided).
 * Gracefully degrades to local dataset if external APIs are offline or rate-limited.
 */
async function fetchExternalDemoEnrichment(count = 8) {
  const [randomUserRes, fakerRes, mockarooLive] = await Promise.all([
    safeFetchJson(`https://randomuser.me/api/?results=${count}&nat=in`),
    safeFetchJson(`https://fakerapi.it/api/v2/persons?_quantity=${count}`),
    env.mockarooApiKey && env.mockarooDatasetUrl
      ? safeFetchJson(`${env.mockarooDatasetUrl}${env.mockarooDatasetUrl.includes('?') ? '&' : '?'}key=${encodeURIComponent(env.mockarooApiKey)}`)
      : Promise.resolve(null),
  ]);

  const randomUsers = Array.isArray(randomUserRes?.results)
    ? randomUserRes.results.map((u) => ({
        fullName: `${u.name?.first || 'Indian'} ${u.name?.last || 'Citizen'}`.trim(),
        email: u.email,
        phone: u.cell || u.phone,
        gender: u.gender === 'female' ? 'Female' : u.gender === 'male' ? 'Male' : 'Other',
        dob: u.dob?.date ? new Date(u.dob.date) : new Date('1993-04-12'),
        age: u.dob?.age || 31,
        avatar: u.picture?.large || u.picture?.medium || '',
        city: u.location?.city || 'New Delhi',
        state: u.location?.state || 'Delhi',
        source: 'randomuser.me',
      }))
    : [];

  const fakerPersons = Array.isArray(fakerRes?.data)
    ? fakerRes.data.map((p) => ({
        fullName: `${p.firstname || 'Sample'} ${p.lastname || 'User'}`.trim(),
        email: p.email,
        phone: p.phone,
        dob: p.birthday ? new Date(p.birthday) : new Date('1992-08-15'),
        gender: p.gender === 'female' ? 'Female' : p.gender === 'male' ? 'Male' : 'Other',
        source: 'fakerapi.it',
      }))
    : [];

  return {
    randomUsers,
    fakerPersons,
    mockarooIndiaCities: Array.isArray(mockarooLive) ? null : mockarooIndiaDataset.cities,
    mockarooLiveRecords: Array.isArray(mockarooLive) ? mockarooLive : [],
    sourcesUsed: [
      ...(randomUsers.length ? ['RandomUser.me (nat=in)'] : []),
      ...(fakerPersons.length ? ['FakerAPI.it'] : []),
      mockarooLive ? 'Mockaroo Live API' : 'Mockaroo India Schema JSON',
    ],
  };
}

module.exports = {
  fetchExternalDemoEnrichment,
  mockarooIndiaDataset,
};
