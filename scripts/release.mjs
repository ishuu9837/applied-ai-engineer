import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {currentISTDate, RELEASE_DATES, releaseDateFor, roadmap} from '../src/roadmap.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const queue = path.join(root, 'content/queue');
const live = path.join(root, 'content/live');
const catalogPath = path.join(live, 'catalog.json');
const dateArg = process.argv.find(arg => arg.startsWith('--date='));
const today = dateArg ? dateArg.slice(7) : currentISTDate();
const parsedDate = new Date(today + 'T00:00:00Z');
if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== today) {
  throw new Error(`Invalid date: ${today}`);
}

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const released = new Set(catalog.releasedDays);
const batches = [];

for (const [index, releaseDate] of RELEASE_DATES.entries()) {
  if (releaseDate > today) break;
  const expected = roadmap.map(({day}) => day).filter(day => releaseDateFor(day) === releaseDate);
  if (expected.every(day => released.has(day))) continue;

  const source = path.join(queue, `${releaseDate}.json`);
  if (!fs.existsSync(source)) {
    console.log(`Waiting for reviewed Days ${expected[0]}–${expected.at(-1)} in content/queue/${releaseDate}.json.`);
    break;
  }

  const batch = JSON.parse(fs.readFileSync(source, 'utf8'));
  if (batch.schemaVersion !== 1 || batch.batch !== index + 1 || batch.releaseDateIST !== releaseDate ||
      !Array.isArray(batch.days) || batch.days.length !== expected.length ||
      batch.days.some((lesson, i) => lesson?.day !== expected[i] || lesson.quiz?.length !== 5 ||
        !Array.isArray(lesson.quiz) || !Array.isArray(lesson.tasks) || lesson.tasks.length === 0)) {
    throw new Error(`Invalid batch ${releaseDate}: expected complete lessons for Days ${expected[0]}–${expected.at(-1)}`);
  }
  batches.push(batch);
}

// Validate every selected batch before writing lesson files. The catalog is
// replaced last so a retry can finish if an earlier write was interrupted.
for (const batch of batches) {
  for (const lesson of batch.days) {
    if (released.has(lesson.day)) continue;
    const filename = `day-${String(lesson.day).padStart(2, '0')}.json`;
    fs.writeFileSync(path.join(live, filename), JSON.stringify(lesson, null, 2) + '\n');
    released.add(lesson.day);
  }
  console.log(`Published Days ${batch.days[0].day}–${batch.days.at(-1).day}.`);
}

if (batches.length) {
  catalog.releasedDays = [...released].sort((a, b) => a - b);
  catalog.lastReleaseDate = today;
  catalog.updatedAtIST = today;
  delete catalog.notes;
  const temporaryCatalog = catalogPath + '.tmp';
  fs.writeFileSync(temporaryCatalog, JSON.stringify(catalog, null, 2) + '\n');
  fs.renameSync(temporaryCatalog, catalogPath);
}
console.log(`Release status: ${released.size}/${roadmap.length} days published on ${today}.`);
