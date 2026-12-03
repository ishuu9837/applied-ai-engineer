import {phases, roadmap, releaseDateFor, isAvailable} from './roadmap.js';
import {calculateXP, rankFor, BUG_HUNTS} from './gamification.js';
const $ = (selector) => document.querySelector(selector);
const escapeHTML = (value='') => String(value).replace(/[&<>"']/g, char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const formatDay = (day) => String(day).padStart(2,'0');
const safeUrl = (url) => /^https:\/\//.test(url||'') ? escapeHTML(url) : '#';
const PROGRESS_KEY = 'aae-bootcamp-progress-v1';
const defaults = {checklist:[], tasks:{}, hints:{}, acknowledged:{}, quiz:{}, notes:{}, done:[], coachScores:{}, stageDone:{},bugHunts:{}};
function readProgress(){
 try {const raw=JSON.parse(localStorage.getItem(PROGRESS_KEY)||'{}'); if(raw && typeof raw==='object' && !Array.isArray(raw)) return {...structuredClone(defaults),...raw};}
 catch(err){console.warn('Saved progress unavailable',err);}
 return structuredClone(defaults);
}
let progress=readProgress();
progress.bugHunts ||= {};
let catalog={releasedDays:[],updatedAtIST:null};
let lessons=new Map();
let lessonLoadFailed=false;
const failedLessonDays=new Set();
let loadingLessons=false;
let selectedTab='learn';
let focusSeconds=25*60,focusRunning=false;
let activeAgendaIndex=0;
const day0 = [
 {id:'databricks',name:'Create Databricks Free Edition account',url:'https://www.databricks.com/learn/free-edition'},
 {id:'github',name:'Confirm GitHub public repository is ready',url:'https://github.com/ishuu9837'},
 {id:'colab',name:'Open a blank Colab notebook',url:'https://colab.research.google.com'},
 {id:'kaggle',name:'Sign in to Kaggle notebooks',url:'https://www.kaggle.com/code'},
 {id:'llm',name:'Review Gemini API free-tier availability (no keys in this site)',url:'https://ai.google.dev/gemini-api/docs/pricing'}
];
function persist(){
 try{localStorage.setItem(PROGRESS_KEY,JSON.stringify(progress));}
 catch(err){console.warn('Local storage unavailable',err);}
}
const has=(list,item)=>Array.isArray(list)&&list.includes(item);
const toggle=(list,item)=>has(list,item)?list.filter(x=>x!==item):[...list,item];
function currentRoute(){let raw;try{raw=decodeURIComponent(location.hash.replace(/^#\/?/,'').trim());}catch{return 'home';}if(!raw||raw==='login'||raw==='signup'||raw==='landing-main')return 'landing';return raw;}
const navigate=(route)=>{location.hash=`/${route}`;window.scrollTo({top:0,behavior:'smooth'});};
function openDay(day){if(!isAvailable(day,catalog.releasedDays))return; selectedTab='learn';navigate(`day/${day}`);}
function stageKey(day,tab){return `${day}:${tab}`;}
function taskIsDone(id){return !!progress.tasks[id];}
function percent(){return Math.round(progress.done.length/20*100);}
function currentXP(){return calculateXP(progress,lessons);}
function rank(){return rankFor(currentXP());}
function canCompleteDay(day){const lesson=lessons.get(day);return !!lesson&&lesson.tasks.every(t=>taskIsDone(t.id))&&!!progress.quiz[day]?.submitted;}
function latestAvailable(){return [...catalog.releasedDays].filter(d=>isAvailable(d,catalog.releasedDays)).sort((a,b)=>a-b);}
function menuLink(route,label,glyph){
 const current=currentRoute();
 const active=current===route || (route==='curriculum' && current.startsWith('day/'));
 return `<button class="nav-link ${active?'active':''}" ${active?'aria-current="page"':''} data-action="nav" data-route="${route}" type="button"><span class="nav-glyph" aria-hidden="true">${glyph}</span>${label}</button>`;
}
function shell(content){
 const route=currentRoute();
 const section=route.startsWith('day/')?`Curriculum / Day ${formatDay(Number(route.split('/')[1]))}`:({home:'Overview',curriculum:'Curriculum',projects:'Projects',progress:'Progress',settings:'Settings'}[route]??'Overview');
 const status=lessonLoadFailed?'Some lesson data could not be loaded':catalog.releasedDays.length?`${catalog.releasedDays.length} lessons published`:'Loading lessons';
 return `<div class="layout">
  <aside class="sidebar">
   <a class="brand" href="#/" aria-label="Field Academy home"><span class="mark" aria-hidden="true"><img src="./assets/logo.webp" alt="" width="26" height="26"></span><span>Field Academy</span></a>
   <nav class="nav" aria-label="Main navigation">${menuLink('home','Overview','⌂')}${menuLink('curriculum','Curriculum','≡')}${menuLink('projects','Projects','◇')}${menuLink('progress','Progress','↗')}${menuLink('settings','Settings','⚙')}</nav>
   <div class="sidebar-bottom"><div class="goal-card">
    <div class="row-between"><strong>Course progress</strong><span>${progress.done.length}/20</span></div>
    <progress value="${progress.done.length}" max="20" aria-label="Lessons completed"></progress>
    <span class="tiny">Saved on this device</span>
   </div></div>
  </aside>
  <div class="main"><header class="topbar"><span class="breadcrumb">${section}</span><span class="status-line"><i class="status-dot ${lessonLoadFailed||!catalog.releasedDays.length?'wait':''}" aria-hidden="true"></i>${status}</span></header>
   <main class="content">${content}<footer class="creator-credit"><a href="https://ishuu.me" target="_blank" rel="noopener noreferrer">Made by I⚡️H</a></footer></main>
  </div>
 </div>`;
}
function renderHome(){
 const available=latestAvailable();
 const next=available.find(day=>!has(progress.done,day));
 const mission=roadmap.find(day=>day.day===next);
 const currentRank=rank();
 const title=mission?`Day ${formatDay(next)} · ${escapeHTML(mission.title)}`:available.length===roadmap.length?'All lessons complete':'Explore the curriculum';
 const description=mission?'Work through the lesson, try the exercises, and record what you built.':available.length===roadmap.length?'Revisit a lesson or use your project notes to prepare a demo.':'Browse the roadmap and open any published lesson.';
 return `<header class="page-intro"><h1 class="page-title">Learning overview</h1><p class="sublead">Continue your course or pick a lesson from the curriculum.</p></header>
 <div class="dashboard-grid">
  <section class="mission-card" aria-labelledby="next-lesson"><p class="eyebrow">${mission?'Up next':'Course status'}</p><h2 id="next-lesson">${title}</h2><p>${description}</p>
   <div class="action-row"><button class="btn" data-action="nav" data-route="${next?`day/${next}`:'curriculum'}">${next?'Continue lesson':'View curriculum'} <span aria-hidden="true">↗</span></button></div>
  </section>
  <section class="card timer-card" aria-labelledby="focus-title"><h2 id="focus-title">Focus timer</h2><div class="focus-time" id="focus-display">${formatSeconds(focusSeconds)}</div><div class="action-row"><button class="btn btn-small" data-action="timer-toggle">${focusRunning?'Pause':'Start'} focus</button><button class="btn btn-small btn-outline" data-action="timer-reset">Reset</button></div></section>
 </div>
 <div class="stat-grid" aria-label="Learning activity">
  <div class="stat"><strong class="stat-value">${progress.done.length}<small>/20</small></strong><span class="stat-label">Lessons complete</span></div>
  <div class="stat"><strong class="stat-value">${Object.values(progress.tasks).filter(Boolean).length}</strong><span class="stat-label">Labs checked off</span></div>
  <div class="stat"><strong class="stat-value">${currentXP()}<small> XP</small></strong><span class="stat-label">${escapeHTML(currentRank.name)} rank</span></div>
 </div>
 <div class="section-head"><h2>Build your portfolio</h2><button class="section-link" data-action="nav" data-route="projects">View project briefs →</button></div>${projectCards()}
 <div class="section-head"><h2>Set up your tools</h2></div>
 <div class="card"><div class="d0-grid">${day0.map(item=>`<div class="d0-item"><div class="row-start"><input id="setup-${item.id}" type="checkbox" data-action="setup" data-id="${item.id}" ${has(progress.checklist,item.id)?'checked':''}/><div><label for="setup-${item.id}">${escapeHTML(item.name)}</label><br><a class="text-link" href="${safeUrl(item.url)}" target="_blank" rel="noopener noreferrer">Official resource ↗</a></div></div></div>`).join('')}</div></div>`;
}
function projectCards(){
 return `<div class="project-grid">
  <article class="project-card"><div class="project-route" aria-label="Data to Model to API"><span>Data</span><b aria-hidden="true">→</b><span>Model</span><b aria-hidden="true">→</b><span>API</span></div><div class="project-body"><span class="project-badge">Days 04–09</span><h3>Invoice scoring API</h3><p>Train and track an invoice-risk baseline, then serve a versioned score through FastAPI.</p><div class="stack"><span class="tag">PySpark</span><span class="tag">MLflow</span><span class="tag">FastAPI</span></div></div></article>
  <article class="project-card project-assistant"><div class="project-route" aria-label="Query to Evidence to Answer"><span>Query</span><b aria-hidden="true">→</b><span>Evidence</span><b aria-hidden="true">→</b><span>Answer</span></div><div class="project-body"><span class="project-badge">Days 10–16</span><h3>Customer support assistant</h3><p>Retrieve policy evidence, return useful citations, and measure answer quality against a test set.</p><div class="stack"><span class="tag">RAG</span><span class="tag">Evaluation</span><span class="tag">Tool calling</span></div></div></article>
 </div>`;
}
function dayTile(item){const ready=isAvailable(item.day,catalog.releasedDays);const done=has(progress.done,item.day);const date=releaseDateFor(item.day);return `<button class="day-tile ${ready?'ready':'locked'} ${done?'done':''}" data-action="open-day" data-day="${item.day}" ${ready?'':'disabled'} aria-label="Day ${item.day}, ${escapeHTML(item.title)}, ${ready?'available':'locked'}"><div class="row-between" style="width:100%"><span class="day-num">DAY ${formatDay(item.day)}</span><span class="lock">${done?'●':ready?'↗':'○'}</span></div><div class="tile-title">${escapeHTML(item.title)}</div><div class="tile-status">${done?'Completed':ready?'Open lesson':date?`UNLOCKS ${date.slice(5)}`:'COMING SOON'}</div></button>`;}
function renderCurriculum(){return `<h1 class="page-title">Curriculum</h1><p class="sublead">Follow 20 lessons from Python and SQL foundations to a scoring API and a customer support assistant.</p><div class="inline-note" style="margin-top:20px">Hint ladder: explanation → hint → pseudocode → reference code. Reference code requires your own confirmation of an attempt or 20 minutes stuck.</div>${phases.map(p=>`<section class="roadmap-phase"><div class="row-between"><div><h2>${escapeHTML(p.label)}</h2><p>${escapeHTML(p.description)}</p></div><span class="tiny">${escapeHTML(p.range)}</span></div><div class="days-grid">${roadmap.filter(d=>d.phase===p.key).map(dayTile).join('')}</div></section>`).join('')}`;}
function stageId(stage){return stage.label.toLowerCase().replace(/\s+/g,'-');}
function timeline(day){
 const lesson=lessons.get(day);
 return `<div class="timeline" role="tablist" aria-label="Lesson stages" data-stage-tabs>${lesson.agenda.map(stage=>{
  const id=stageId(stage);
  const active=selectedTab===id;
  const done=progress.stageDone[stageKey(day,id)];
  return `<button type="button" class="time-step ${active?'active':''} ${done?'done':''}" id="stage-${id}" data-action="tab" data-tab="${id}" role="tab" aria-selected="${active}" aria-controls="lesson-panel" tabindex="${active?0:-1}"><strong>${escapeHTML(stage.label)}</strong><small>${escapeHTML(stage.time)}</small>${done?'<span class="stage-check"><span aria-hidden="true">✓</span><span class="visually-hidden">Reviewed</span></span>':''}</button>`;
 }).join('')}</div>`;
}
function diagram(concepts){return `<div class="diagram">${concepts.map((node,i)=>`<div class="diagram-item"><div class="diagram-box">${escapeHTML(node)}</div>${i<concepts.length-1?'<span class="diagram-arrow">→</span>':''}</div>`).join('')}</div>`;}
function renderLearn(lesson){return `<div class="section-head"><h2>Learning objectives and worked examples</h2><span class="tiny">READ · REASON · APPLY</span></div>${lesson.learningPath?.length?`<div class="field-guide">${lesson.learningPath.map((item,i)=>`<article class="guide-chapter"><div class="chapter-head"><span class="chapter-numeral">${String(i+1).padStart(2,"0")}</span><div><div class="eyebrow">GUIDED EXPLANATION</div><h3>${escapeHTML(item.title)}</h3></div></div><div class="chapter-main"><span class="guide-label">WHY IT MATTERS AND HOW IT WORKS</span><p class="deep-prose">${escapeHTML(item.explanation)}</p><span class="guide-label">WORKED EXAMPLE / PRACTICAL CHECK</span><p class="deep-prose">${escapeHTML(item.example)}</p></div></article>`).join("")}</div>`:""}<div class="section-head"><h2>Deep-dive field guide</h2><span class="tiny">LEARN · 60 MIN · SIMPLE → DEEP</span></div><div class="field-guide">${lesson.concepts.map((c,i)=>`<article class="guide-chapter"><div class="chapter-head"><span class="chapter-numeral">${String(i+1).padStart(2,'0')}</span><div><div class="eyebrow">CHAPTER ${i+1} / ${lesson.concepts.length}</div><h3>${escapeHTML(c.title)}</h3></div></div><div class="chapter-main"><span class="guide-label">THE IDEA</span><p>${escapeHTML(c.body)}</p>${c.deep?`<span class="guide-label">UNDER THE HOOD</span><p class="deep-prose">${escapeHTML(c.deep)}</p>`:''}<div class="guide-pair"><div><span class="guide-label">MENTAL MODEL</span><p>${escapeHTML(c.mentalModel||'Explain in your own words what problem this solves.')}</p></div><div><span class="guide-label">QUICK PRACTICE</span><p>${escapeHTML(c.exercise||'Create your own tiny example.')}</p></div></div>${c.pitfall?`<div class="guide-pitfall"><b>⚠ Watch for</b> ${escapeHTML(c.pitfall)}</div>`:''}</div></article>`).join('')}</div><div class="section-head"><h2>System thinking</h2></div><div class="card">${diagram(lesson.diagram)}<p>Explain every arrow aloud in 30 seconds, then give one failure case.</p></div><div class="section-head"><h2>Victory condition</h2></div><div class="inline-note">${escapeHTML(lesson.outcome)}</div>`;}
function renderHint(task){let level=Math.min(3,Math.max(0,Number(progress.hints[task.id]||0)));return `<div class="hint-box"><span class="hint-label">HINT LADDER · ${level} / 3 revealed</span>${level===0?'<p>Try for at least 10 minutes. Explain the input, output and one failure case before requesting help.</p>':''}${task.hints.slice(0,level).map((h,i)=>`<div style="margin-top:11px"><strong style="font-size:12px">${['Concept','Hint','Pseudocode'][i]}</strong><p>${escapeHTML(h)}</p></div>`).join('')}${level<3?`<div class="hint-actions"><button class="btn btn-small btn-outline" data-action="reveal-hint" data-id="${task.id}">${['Show concept prompt','Get a hint','See pseudocode'][level]}</button></div>`:''}</div>${task.reference?`<div style="margin-top:12px"><label class="ref-check"><input type="checkbox" data-action="ack" data-id="${task.id}" ${progress.acknowledged[task.id]?'checked':''}/><span>I attempted this task myself <strong>or</strong> spent at least 20 minutes stuck. Only then reveal reference code.</span></label>${progress.acknowledged[task.id]&&level===3?`<div class="reference"><div class="hint-label">SOLUTION VAULT · OPENED AFTER YOUR ATTEMPT</div><div class="tiny" style="margin-top:4px">Run: ${escapeHTML(task.reference.run)}</div><div class="code-toolbar"><span>${escapeHTML(task.reference.language||"code")}</span><button class="copy-code" type="button" data-action="copy-code" data-id="${task.id}">Copy solution</button></div><pre><code>${escapeHTML(task.reference.code)}</code></pre><div class="expected"><b>Expected:</b> ${escapeHTML(task.reference.expected)}</div></div>`:`<p class="tiny">${level<3?'Reveal all three hints and acknowledge an attempt to access reference code.':'Reference code stays hidden until you confirm an attempt.'}</p>`}</div>`:''}`;}
function renderBuild(lesson){return `<div class="section-head"><h2>Step-by-step build walkthrough</h2><span class="tiny">PLAN → IMPLEMENT → TEST → SHIP</span></div>${lesson.buildPlan?.length?`<div class="field-guide">${lesson.buildPlan.map(step=>`<article class="guide-chapter"><div class="chapter-head"><span class="chapter-numeral">${String(step.step).padStart(2,"0")}</span><div><div class="eyebrow">BUILD STAGE ${step.step}</div><h3>${escapeHTML(step.title)}</h3></div></div><div class="chapter-main"><p class="deep-prose">${escapeHTML(step.detail)}</p></div></article>`).join("")}</div>`:""}<div class="section-head"><h2>Write the core logic</h2><span class="tiny">3.5 hours · ${lesson.tasks.length} tasks</span></div><div class="inline-note">You own the implementation. The website will not execute Python or SQL, and checking a task is self-reported. Paste code into ChatGPT with “review my code” for a correctness, cost, security and test review.</div><div class="lab-list" style="margin-top:17px">${lesson.tasks.map((task,i)=>`<div class="lab-card"><div class="lab-head"><div><div class="eyebrow">LAB ${i+1} / ${lesson.tasks.length} · ${task.minutes} MIN</div><h3>${escapeHTML(task.title)}</h3></div><span class="chip">${taskIsDone(task.id)?'DONE':'YOUR TURN'}</span></div><p>${escapeHTML(task.brief)}</p><div class="deliver"><strong>Deliverable:</strong> ${escapeHTML(task.deliverable)}</div>${renderHint(task)}${task.checks.length?`<div style="margin-top:12px"><div class="hint-label">CHECK YOUR WORK</div><div class="pillrow" style="margin-top:8px">${task.checks.map(c=>`<span class="pill">${escapeHTML(c)}</span>`).join('')}</div></div>`:''}<label class="check-row" style="margin-top:13px"><input type="checkbox" data-action="task-check" data-id="${task.id}" ${taskIsDone(task.id)?'checked':''}/><span style="font-size:13px;color:var(--ink)">I completed and tested this task on my machine.</span></label></div>`).join('')}</div>`;}
function renderBreak(lesson){const hunt=BUG_HUNTS[lesson.day],chosen=progress.bugHunts?.[lesson.day];return `<div class="section-head"><h2>Bug Hunt Arena</h2><span class="tiny">BREAK IT · 30 MIN · +25 XP FOR THE CORRECT ANSWER</span></div>${hunt?`<div class="bug-arena"><div class="bug-kicker">⚡ ${escapeHTML(hunt.tag)} / FIELD INCIDENT</div><h3>${escapeHTML(hunt.title)}</h3><p>${escapeHTML(hunt.scenario)}</p><div class="bug-options">${hunt.options.map((o,i)=>`<button class="bug-option ${chosen===i?'picked':''} ${chosen!==undefined&&i===hunt.answer?'is-right':''}" data-action="bug-choice" data-day="${lesson.day}" data-choice="${i}" ${chosen!==undefined?'disabled':''}><span class="bug-choice-letter">${String.fromCharCode(65+i)}</span>${escapeHTML(o)}</button>`).join('')}</div>${chosen!==undefined?`<div class="bug-feedback"><strong>${chosen===hunt.answer?'INCIDENT RESOLVED · +25 XP':'NOT QUITE · TRY A NEW CHALLENGE TOMORROW'}</strong><p>${escapeHTML(hunt.explanation)}</p></div>`:'<div class="bug-tip">Choose one response. The explanation unlocks after your attempt.</div>'}</div>`:''}<div class="section-head"><h2>Real debugging lab</h2></div><div class="card"><div class="eyebrow">BREAK IT ON PURPOSE</div><h3 style="margin-top:10px">${escapeHTML(lesson.break.title)}</h3><p>${escapeHTML(lesson.break.challenge)}</p><div class="inline-note warn-note" style="margin-top:15px"><strong>Debugging direction:</strong> ${escapeHTML(lesson.break.diagnose)}</div></div><p class="tiny">Record the failure, root cause, fix and regression test. Never demonstrate an unsafe action with real credentials or workloads.</p>`;}
function renderReview(lesson){let quiz=progress.quiz[lesson.day]||{};return `<div class="section-head"><h2>Knowledge check</h2><span class="tiny">Five questions · answers hidden</span></div><div class="card"><p>Select one answer per question, then submit to see explanations. This checks concepts, not code correctness.</p>${lesson.quiz.map((item,i)=>`<div class="quiz-question"><h4>${i+1}. ${escapeHTML(item.question)}</h4><div class="answer-options">${item.choices.map((choice,j)=>`<label class="answer"><input type="radio" name="quiz-${i}" value="${j}" ${quiz.answers?.[i]===j?'checked':''} ${quiz.submitted?'disabled':''}><span>${escapeHTML(choice)}</span></label>`).join('')}</div>${quiz.submitted?`<div class="quiz-answer ${quiz.answers[i]===item.answer?'':'wrong'}">${quiz.answers[i]===item.answer?'Correct':'Incorrect'} · ${escapeHTML(item.explanation)}</div>`:''}</div>`).join('')}<div class="row-between" style="margin-top:16px"><div>${quiz.submitted?`<strong>Quiz result: ${quiz.score}/5</strong><div class="tiny">Recorded as a quiz score, not your coaching grade.</div>`:'<span class="tiny">All questions are required.</span>'}</div><button class="btn" data-action="${quiz.submitted?'quiz-retry':'quiz-submit'}" data-day="${lesson.day}">${quiz.submitted?'Try again':'Submit quiz'}</button></div></div><div class="section-head"><h2>One-page cheat sheet</h2></div><div class="card"><ol class="num-list">${lesson.cheatsheet.map(t=>`<li>${escapeHTML(t)}</li>`).join('')}</ol><button class="btn btn-small btn-outline" data-action="copy-cheat" data-day="${lesson.day}">Copy cheat sheet</button></div><div class="section-head"><h2>Interview rehearsal</h2><span class="tiny">3 questions · answer out loud</span></div><div class="card"><ol class="num-list">${lesson.interview.map(t=>`<li>${escapeHTML(t)}</li>`).join('')}</ol></div>`;}
function renderShip(lesson){const complete=canCompleteDay(lesson.day);return `<div class="section-head"><h2>Ship your work</h2><span class="tiny">30 minutes</span></div><div class="card"><ol class="num-list">${lesson.ship.map(t=>`<li>${escapeHTML(t)}</li>`).join('')}</ol><div class="field" style="margin:20px 0"><label for="day-notes">Build log / what broke / real numbers</label><textarea id="day-notes" data-action="notes" data-day="${lesson.day}" placeholder="What did you build, test and observe? Do not invent benchmark numbers.">${escapeHTML(progress.notes[lesson.day]||'')}</textarea></div><div class="field" style="margin-bottom:18px"><label for="coach-score">Coach score, if given in chat (optional, 0–10)</label><input class="score-input" id="coach-score" type="number" min="0" max="10" step="1" data-action="coach-score" data-day="${lesson.day}" value="${escapeHTML(progress.coachScores[lesson.day]??'')}" placeholder="—"/></div><div class="inline-note">To mark the day complete, check every lab task and submit the quiz. This is an honest self-report; code isn't automatically graded on this website.</div><div class="action-row"><button class="btn" data-action="mark-done" data-day="${lesson.day}" ${complete?'':'disabled'}>${has(progress.done,lesson.day)?'Reopen completed day':'Mark day complete'}</button><button class="btn btn-outline" data-action="nav" data-route="progress">View progress</button></div></div>`;}
function renderLesson(day){const lesson=lessons.get(day);if(lessonLoadFailed && (!catalog.releasedDays.length || (isAvailable(day,catalog.releasedDays) && !lesson)))return `<div class="eyebrow">DAY ${formatDay(day)}</div><h1 class="page-title">Lesson temporarily unavailable.</h1><p class="sublead">The lesson data could not be loaded. Reload this page to try again.</p>`;if(!lesson||!isAvailable(day,catalog.releasedDays))return `<div class="eyebrow">DAY ${formatDay(day)} · LOCKED</div><h1 class="page-title">Not published yet.</h1><div class="empty"><strong>Scheduled release: ${releaseDateFor(day)||'TBD'}</strong><p>Up to three reviewed lessons are released per midnight batch. If the reviewed content was not queued, the automation will not invent it.</p></div><div class="action-row"><button class="btn" data-action="nav" data-route="curriculum">Back to curriculum</button></div>`;const nextDay=day+1;return `<header class="lesson-heading"><div><div class="eyebrow">DAY ${formatDay(day)} / 20 · ${escapeHTML(lesson.tier.name)}</div><h1>${escapeHTML(lesson.title)}</h1><p>${escapeHTML(lesson.tagline)}</p></div><nav class="day-nav" aria-label="Lesson navigation"><button class="btn btn-outline" type="button" data-action="nav" data-route="curriculum">All days</button><button class="btn" type="button" data-action="open-day" data-day="${nextDay}" ${isAvailable(nextDay,catalog.releasedDays)?'':'disabled'} title="Next day">Next →</button></nav></header><div class="inline-note"><strong>Free-tier check:</strong> ${escapeHTML(lesson.tier.status)} <a href="${safeUrl(lesson.tier.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Verify official limits ↗</a></div><div class="section-head"><h2>Lesson stages</h2></div>${timeline(day)}<section id="lesson-panel" role="tabpanel" aria-labelledby="stage-${escapeHTML(selectedTab)}" tabindex="0"><div class="agenda-detail">${escapeHTML((lesson.agenda.find(stage=>stageId(stage)===selectedTab)||lesson.agenda[0]).detail)}</div>${selectedTab==='learn'?renderLearn(lesson):selectedTab==='build'?renderBuild(lesson):selectedTab==='break-it'?renderBreak(lesson):selectedTab==='review'?renderReview(lesson):renderShip(lesson)}<div class="action-row" style="margin-top:26px"><button class="btn btn-outline" data-action="stage-toggle" data-day="${day}" data-stage="${escapeHTML(selectedTab)}">${progress.stageDone[stageKey(day,selectedTab)]?'Undo stage self-check':'Mark this stage reviewed'}</button><span class="tiny">Stages are self-reported.</span></div></section>`;}
function renderProjects(){return `<h1 class="page-title">Portfolio projects</h1><p class="sublead">Each project needs a README, clear problem, architecture, how to run, tests, demo, measured results, limitations, cost notes and truthful resume bullet. Projects are intentionally unfinished until you build them.</p><div style="margin-top:24px">${projectCards()}</div><div class="section-head"><h2>Deliverable contract</h2></div><div class="read-grid"><div class="card"><h3>Project 1 · Data + ML</h3><p>Start with a dataset licence and prediction-time definition. Build ingestion → quality → features → baseline → tracked model → scoring API. Keep target leakage out, and report actual holdout metrics.</p><div class="pillrow" style="margin-top:15px"><span class="pill">Real test split</span><span class="pill">No fake drift</span><span class="pill">Batch + API</span></div></div><div class="card"><h3>Project 2 · Customer assistant</h3><p>Answer grounded document questions. Measure retrieval first, add genuine BM25 + vector fusion, then guarded tool calling. Keep the mock CRM explicitly labeled synthetic and protect private data.</p><div class="pillrow" style="margin-top:15px"><span class="pill">50+ test questions</span><span class="pill">Measured retrieval</span><span class="pill">Safe tool calls</span></div></div></div><div class="section-head"><h2>The quality gate</h2></div><div class="card"><ol class="num-list"><li>Tests are reproducible, with actual outputs recorded.</li><li>Data and model licences are verified at source.</li><li>Secrets remain outside Git and browser JavaScript.</li><li>README lists trade-offs, failure cases, costs, and what you would improve.</li><li>All numbers on GitHub and your resume come from your own runs.</li></ol></div>`;}
function renderProgress(){const daysCompleted=[...progress.done].sort((a,b)=>a-b);return `<h1 class="page-title">Your progress</h1><p class="sublead">Progress is saved in this browser only. It does not verify code, run an evaluator, or sync across devices.</p><div class="rank-banner" style="margin:22px 0"><div class="rank-medal">✦</div><div class="rank-copy"><span class="eyebrow">EXPERIENCE</span><h2>${escapeHTML(rank().name)} <small>${currentXP()} XP</small></h2><div class="rank-sub">Quizzes, lab self-checks, bug hunts and completed days</div></div></div><div class="stat-grid"><div class="stat"><div class="stat-value">${progress.done.length}/20</div><div class="stat-label">Days finished</div></div><div class="stat"><div class="stat-value">${Object.keys(progress.quiz).filter(k=>progress.quiz[k]?.submitted).length}</div><div class="stat-label">Quizzes submitted</div></div><div class="stat"><div class="stat-value">${Object.values(progress.tasks).filter(Boolean).length}</div><div class="stat-label">Labs self-checked</div></div></div><div class="card" style="margin-top:20px"><div class="row-between"><h3>Completion</h3><strong>${percent()}%</strong></div><div class="progress-track"><i style="width:${percent()}%"></i></div><div style="margin-top:20px">${roadmap.map(item=>`<div class="progress-item"><div><strong style="font-size:12px">Day ${formatDay(item.day)}</strong> <span class="text-muted">${escapeHTML(item.title)}</span></div><div class="tiny">${has(daysCompleted,item.day)?`COMPLETED${progress.coachScores[item.day]!==undefined?' · Coach '+progress.coachScores[item.day]+'/10':''}`:isAvailable(item.day,catalog.releasedDays)?'AVAILABLE':'LOCKED'}</div></div>`).join('')}</div></div><div class="action-row"><button class="btn" data-action="export-progress">Export progress JSON</button><button class="btn btn-outline" data-action="nav" data-route="curriculum">Continue learning</button></div>`;}
function renderSettings(){return `<h1 class="page-title">Settings</h1><p class="sublead">Manage the progress saved on this device and see how the course is published.</p><div class="read-grid" style="margin-top:25px"><div class="card"><h3>Local progress</h3><p>No account or login is required. Your missions, quizzes, XP and notes are saved in this browser. Progress is not synced between devices.</p><div class="action-row"><button class="btn btn-small" data-action="export-progress">Export JSON backup</button><button class="btn btn-small btn-danger" data-action="reset-progress">Reset progress…</button></div></div><div class="card"><h3>Privacy</h3><p>Learning progress stays on your device. Export a backup before clearing browser data or changing devices. No private cloud storage or user accounts are used.</p></div><div class="card"><h3>Publishing</h3><p>Three-day batches are prepared and validated before release. Missing lessons are not auto-generated.</p><p>Last recorded release: ${escapeHTML(catalog.lastReleaseDate||'Not yet published')}.</p></div><div class="card"><h3>Coaching contract</h3><p>Ask “Start Day 1” in ChatGPT to begin the interactive six-hour session. The website is your interactive game companion.</p></div></div>`;}

let feedbackTimer;
function toast(message){
 const feedback=$('#feedback');
 feedback.textContent=message;
 clearTimeout(feedbackTimer);
 feedbackTimer=setTimeout(()=>{feedback.textContent='';},4000);
}

function formatSeconds(seconds){const m=Math.floor(seconds/60),s=seconds%60;return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;}
function render(){const route=currentRoute();const isLanding=route==='landing';document.body.classList.toggle('landing-mode',isLanding);if(isLanding){$('#app').innerHTML='';return;}let page;if(route.startsWith('day/')){const n=Number(route.split('/')[1]);page=n>=1&&n<=20?renderLesson(n):renderCurriculum();}else if(route==='curriculum')page=renderCurriculum();else if(route==='projects')page=renderProjects();else if(route==='progress')page=renderProgress();else if(route==='settings')page=renderSettings();else page=renderHome();$('#app').innerHTML=shell(page);}

async function reloadLessons(){
 if(loadingLessons)return;
 loadingLessons=true;
 try{
  const response=await fetch('./content/live/catalog.json',{cache:'no-store'});
  if(!response.ok)throw new Error(`catalog HTTP ${response.status}`);
  const updated=await response.json();
  if(!Array.isArray(updated.releasedDays) || updated.releasedDays.some(day=>!roadmap.some(item=>item.day===day))){
   throw new Error('Invalid catalog');
  }
  const catalogChanged=JSON.stringify(updated)!==JSON.stringify(catalog);
  const daysToFetch=updated.releasedDays.filter(day=>catalogChanged || !lessons.has(day) || failedLessonDays.has(day));
  if(!catalogChanged && !daysToFetch.length && !lessonLoadFailed)return;

  const cached=new Map([...lessons].filter(([day])=>updated.releasedDays.includes(day)));
  const results=await Promise.allSettled(daysToFetch.map(async day=>{
   const response=await fetch(`./content/live/day-${formatDay(day)}.json`,{cache:'no-store'});
   if(!response.ok)throw new Error(`Lesson ${day} HTTP ${response.status}`);
   const lesson=await response.json();
   if(lesson.day!==day)throw new Error(`Unexpected data for Lesson ${day}`);
   return lesson;
  }));
  let changed=catalogChanged;
  failedLessonDays.clear();
  for(const [index,result] of results.entries()){
   const day=daysToFetch[index];
   if(result.status==='fulfilled'){
    cached.set(day,result.value);
    changed=true;
   }else{
    console.error('Could not load lesson',result.reason);
    failedLessonDays.add(day);
   }
  }
  const failed=failedLessonDays.size>0;
  const statusChanged=lessonLoadFailed!==failed;
  catalog=updated;
  lessons=cached;
  lessonLoadFailed=failed;
  if(changed || statusChanged)render();
 }catch(error){
  console.error('Could not load lesson catalog',error);
  if(!lessonLoadFailed){
   lessonLoadFailed=true;
   render();
  }
 }finally{
  loadingLessons=false;
 }
}

document.addEventListener('click',async event=>{const button=event.target.closest('[data-action]');if(!button || button.matches('input,textarea'))return;const action=button.dataset.action;const day=Number(button.dataset.day||0);if(['nav','open-day','tab','timer-toggle','timer-reset','reveal-hint','quiz-submit','quiz-retry','copy-cheat','mark-done','stage-toggle','export-progress','reset-progress','bug-choice','copy-code'].includes(action))event.preventDefault();
 switch(action){
 case 'nav':navigate(button.dataset.route);break;
 case 'open-day':openDay(day);break;
 case 'tab':selectedTab=button.dataset.tab;render();$(`#stage-${selectedTab}`)?.focus();break;
 case 'timer-toggle':focusRunning=!focusRunning;render();break;
 case 'timer-reset':focusRunning=false;focusSeconds=25*60;render();break;
 case 'reveal-hint':progress.hints[button.dataset.id]=Math.min(3,(progress.hints[button.dataset.id]||0)+1);persist();render();break;
 case 'bug-choice':{
  if (BUG_HUNTS[day] && progress.bugHunts[day]===undefined){progress.bugHunts[day]=Number(button.dataset.choice);persist();render();}break;}
 case 'copy-code':{
  const id=button.dataset.id,task=[...lessons.values()].flatMap(x=>x.tasks).find(x=>x.id===id);
  if(!task?.reference || !progress.acknowledged[id] || (progress.hints[id]||0)<3){toast('Complete the hint ladder and attempt first.');break;}
  try{await navigator.clipboard.writeText(task.reference.code);toast('Reference solution copied.');}catch{toast('Clipboard unavailable.');}break;}
 case 'quiz-submit':{
  const lesson=lessons.get(day),answers=[];for(let i=0;i<5;i++){const checked=document.querySelector(`input[name="quiz-${i}"]:checked`);if(!checked){toast('Answer all five questions first.');return;}answers.push(Number(checked.value));}
  progress.quiz[day]={submitted:true,answers,score:lesson.quiz.filter((q,i)=>q.answer===answers[i]).length};persist();render();break;}
 case 'quiz-retry':delete progress.quiz[day];persist();render();break;
 case 'copy-cheat':{const lesson=lessons.get(day);const text=`Day ${day}: ${lesson.title}\n`+lesson.cheatsheet.map((t,i)=>`${i+1}. ${t}`).join('\n');try{await navigator.clipboard.writeText(text);toast('Cheat sheet copied.');}catch{toast('Copy unavailable in this browser.');}break;}
 case 'mark-done':if(canCompleteDay(day)){progress.done=toggle(progress.done,day);persist();render();}break;
 case 'stage-toggle':{const k=stageKey(day,button.dataset.stage);progress.stageDone[k]=!progress.stageDone[k];persist();render();break;}
 case 'export-progress':{const payload=JSON.stringify({exportedAt:new Date().toISOString(),progress},null,2);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([payload],{type:'application/json'}));a.download='applied-ai-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);break;}
 case 'reset-progress':if(confirm('Reset all locally saved tasks, quiz results, scores and notes? This cannot be undone unless you exported them.')){progress=structuredClone(defaults);persist();render();}break;
 }});
document.addEventListener('keydown',event=>{
 const tabs=event.target.closest('[data-stage-tabs]');
 if(!tabs || event.target.getAttribute('role')!=='tab')return;
 const options=[...tabs.querySelectorAll('[role="tab"]')];
 const current=options.indexOf(event.target);
 const next={ArrowRight:(current+1)%options.length,ArrowLeft:(current+options.length-1)%options.length,Home:0,End:options.length-1}[event.key];
 if(next===undefined)return;
 event.preventDefault();
 options[next].click();
});
document.addEventListener('change',event=>{const input=event.target;const action=input.dataset.action;if(action==='setup')progress.checklist=toggle(progress.checklist,input.dataset.id);if(action==='task-check')progress.tasks[input.dataset.id]=input.checked;if(action==='ack')progress.acknowledged[input.dataset.id]=input.checked;if(action==='coach-score'){const value=input.value.trim();if(value==='')delete progress.coachScores[input.dataset.day];else if(Number.isInteger(Number(value))&&Number(value)>=0&&Number(value)<=10)progress.coachScores[input.dataset.day]=Number(value);else{toast('Coach score must be an integer 0 to 10.');return;}}if(['setup','task-check','ack','coach-score'].includes(action)){persist();render();}});
document.addEventListener('input',event=>{if(event.target.dataset.action==='notes'){progress.notes[event.target.dataset.day]=event.target.value;persist();}});
window.addEventListener('hashchange',()=>{selectedTab='learn';render();});
setInterval(()=>{if(focusRunning&&focusSeconds>0){focusSeconds--;const display=$('#focus-display');if(display)display.textContent=formatSeconds(focusSeconds);if(focusSeconds===0){focusRunning=false;toast('Focus block finished. Take a short break.');render();}}},1000);
setInterval(()=>{reloadLessons();},60000);
reloadLessons();
render();
