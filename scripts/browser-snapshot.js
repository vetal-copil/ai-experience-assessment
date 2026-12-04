// Paste into the DevTools console on https://stacy.olympics.com/en/paris-2024/competition-schedule
// Downloads footy-bundle.json; then run: npm run import-bundle -- path/to/footy-bundle.json
(async () => {
  const get = async (name) => {
    const res = await fetch(`/OG2024/data/${name}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${name}`);
    return res.json();
  };
  const schedule = await get('SCH_StartList~comp=OG2024~disc=FBL~lang=ENG.json');
  const matches = {};
  for (const unit of schedule.schedules) {
    if (unit.start?.length !== 2) continue;
    matches[unit.code] = await get(`RES_ByRSC_H2H~comp=OG2024~disc=FBL~rscResult=${unit.code}~lang=ENG.json`);
    console.log(Object.keys(matches).length, unit.code);
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify({ schedule, matches })], { type: 'application/json' }));
  link.download = 'footy-bundle.json';
  link.click();
})();
