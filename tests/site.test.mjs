import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {roadmap, releaseDateFor, currentISTDate, isAvailable} from '../src/roadmap.js';
import {calculateXP,rankFor,BUG_HUNTS} from '../src/gamification.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const batch=JSON.parse(fs.readFileSync(path.join(root,'content/queue/2026-11-06.json'),'utf8'));
test('20 consecutive curriculum days with correct three-day release dates',()=>{
 assert.equal(roadmap.length,20);
 assert.deepEqual(roadmap.map(x=>x.day),Array.from({length:20},(_,i)=>i+1));
 assert.equal(releaseDateFor(1),'2026-11-06');
 assert.equal(releaseDateFor(3),'2026-11-06');
 assert.equal(releaseDateFor(4),'2026-11-07');
 assert.equal(releaseDateFor(6),'2026-11-07');
 assert.equal(releaseDateFor(19),'2026-11-12');
 assert.equal(releaseDateFor(20),'2026-11-12');
});
test('November 6 releases three lessons only if published',()=>{
 assert.equal(isAvailable(1,[1,2,3],'2026-11-05'),false);
 assert.equal(isAvailable(1,[],'2026-11-06'),false);
 assert.equal(isAvailable(3,[1,2,3],'2026-11-06'),true);
 assert.equal(isAvailable(4,[1,2,3],'2026-11-07'),false);
});
test('India time zone formats deterministically',()=>{
 assert.equal(currentISTDate(new Date('2026-11-05T18:30:00Z')),'2026-11-06');
});
test('first prepared batch contains three complete days',()=>{
 assert.equal(batch.releaseDateIST,'2026-11-06');
 assert.equal(batch.days.length,3);
 for(const [i,d] of batch.days.entries()){
  assert.equal(d.day,i+1);
  assert.equal(d.quiz.length,5);
  assert.equal(d.interview.length,3);
  assert.equal(d.agenda.length,5);
  assert.ok(d.tasks.length>=3);
  for(const c of d.concepts){assert.ok(c.deep.length>=300);assert.ok(c.mentalModel);assert.ok(c.pitfall);}
  for(const item of d.tasks){assert.equal(item.hints.length,3); assert.ok(item.reference?.code, `${item.id} missing solution code`);assert.ok(item.reference.expected);assert.ok(item.reference.run);}
 }
});
test('public build never exposes queued unpublished content',()=>{
 execFileSync(process.execPath,['scripts/build.mjs'],{cwd:root,stdio:'pipe'});
 assert.equal(fs.existsSync(path.join(root,'dist/content/queue')),false);
 assert.equal(fs.existsSync(path.join(root,'dist/content/live/catalog.json')),true);
 assert.equal(fs.existsSync(path.join(root,'dist/.nojekyll')),true);
 const published=JSON.parse(fs.readFileSync(path.join(root,'dist/content/live/catalog.json'),'utf8'));
 for(const day of published.releasedDays){
  const filename=`day-${String(day).padStart(2,'0')}.json`;
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'dist/content/live',filename),'utf8')).day,day);
 }
});

test('XP model and bug hunt reward exactly one correct submission',()=>{
 const data={tasks:{d1a:true,d1b:false},quiz:{1:{submitted:true,score:3}},done:[1],bugHunts:{1:BUG_HUNTS[1].answer}};
 assert.equal(calculateXP(data),20+30+40+25);
 assert.equal(rankFor(115).name,'Navigator');
});

function releaseFixture(t){
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'academy-release-'));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 for(const file of ['package.json','src/roadmap.js','scripts/release.mjs']){
  fs.mkdirSync(path.dirname(path.join(temp,file)),{recursive:true});
  fs.copyFileSync(path.join(root,file),path.join(temp,file));
 }
 fs.mkdirSync(path.join(temp,'content/live'),{recursive:true});
 fs.mkdirSync(path.join(temp,'content/queue'),{recursive:true});
 const catalog=path.join(temp,'content/live/catalog.json');
 fs.writeFileSync(catalog,JSON.stringify({schemaVersion:1,releasedDays:[]}));
 function prepare(date){
  fs.copyFileSync(path.join(root,'content/queue',date+'.json'),path.join(temp,'content/queue',date+'.json'));
 }
 function publish(date){
  return execFileSync(process.execPath,['scripts/release.mjs','--date='+date],{cwd:temp,encoding:'utf8',stdio:['ignore','pipe','pipe']});
 }
 return {temp,catalog,prepare,publish};
}

test('missing batch keeps later lessons queued and preserves a repeat run',t=>{
 const {catalog,prepare,publish}=releaseFixture(t);
 prepare('2026-11-06');
 prepare('2026-11-08');
 assert.match(publish('2026-12-02'),/Waiting for reviewed Days 4–6/);
 const published=fs.readFileSync(catalog,'utf8');
 assert.deepEqual(JSON.parse(published).releasedDays,[1,2,3]);
 assert.match(publish('2026-12-03'),/3\/20 days published/);
 assert.equal(fs.readFileSync(catalog,'utf8'),published);
});

test('malformed batch leaves previously validated batches uncommitted',t=>{
 const {temp,catalog,prepare,publish}=releaseFixture(t);
 prepare('2026-11-06');
 fs.writeFileSync(path.join(temp,'content/queue/2026-11-07.json'),'{}');
 assert.throws(()=>publish('2026-11-07'),/Invalid batch 2026-11-07/);
 assert.deepEqual(JSON.parse(fs.readFileSync(catalog,'utf8')).releasedDays,[]);
 assert.deepEqual(fs.readdirSync(path.dirname(catalog)),['catalog.json']);
});

test('complete curriculum publishes with consistent catalog and lesson files',t=>{
 const {temp,catalog,prepare,publish}=releaseFixture(t);
 for(const date of new Set(roadmap.map(({day})=>releaseDateFor(day)))) prepare(date);
 assert.match(publish('2026-12-02'),/20\/20 days published/);
 const expected=roadmap.map(({day})=>day);
 assert.deepEqual(JSON.parse(fs.readFileSync(catalog,'utf8')).releasedDays,expected);
 const ids=new Set();
 for(const {day,title} of roadmap){
  const filename=`day-${String(day).padStart(2,'0')}.json`;
  const lesson=JSON.parse(fs.readFileSync(path.join(temp,'content/live',filename),'utf8'));
  const built=JSON.parse(fs.readFileSync(path.join(root,'content/live',filename),'utf8'));
  assert.equal(lesson.day,day);
  assert.equal(lesson.title,title);
  assert.equal(built.day,day);
  assert.equal(lesson.agenda.length,5);
  assert.ok(lesson.tasks.length>=3);
  assert.equal(lesson.quiz.length,5);
  for(const question of lesson.quiz){
   assert.equal(new Set(question.choices).size,4);
   assert.ok(question.choices[question.answer]);
  }
  for(const task of lesson.tasks){
   assert.equal(ids.has(task.id),false);
   assert.equal(task.hints.length,3);
   assert.ok(task.reference.code && task.reference.run && task.reference.expected);
   ids.add(task.id);
  }
  if(day>3) assert.deepEqual(lesson,built);
 }
 assert.deepEqual(
  JSON.parse(fs.readFileSync(path.join(root,'content/live/catalog.json'),'utf8')).releasedDays,
  expected
 );
});
