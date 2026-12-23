'use strict';
/* Unit tests: extract pure-logic script from index.html and test it. No deps. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/<script id="app">([\s\S]*?)<\/script>/);
if (!m) { console.error('FAIL: app script not found'); process.exit(1); }
const sandbox = { module: { exports: {} }, console,
  crypto: require('crypto').webcrypto, TextEncoder, TextDecoder, btoa, atob };
vm.createContext(sandbox);
vm.runInContext(m[1], sandbox);
const A = sandbox.module.exports;

let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; console.log('  ok - ' + name); } else { fail++; console.log('  FAIL - ' + name); } }
function eq(a, b, name) { ok(JSON.stringify(a) === JSON.stringify(b), name + ' (got ' + JSON.stringify(a) + ')'); }

console.log('== i18n completeness ==');
const langs = Object.keys(A.I18N);
eq(langs.sort(), ['en', 'zh-CN', 'zh-HK'], 'three languages present');
const baseKeys = Object.keys(A.I18N['zh-HK']).sort();
for (const l of langs) eq(Object.keys(A.I18N[l]).sort(), baseKeys, l + ' has same keys as zh-HK');
for (const l of langs) {
  const empty = Object.entries(A.I18N[l]).filter(([, v]) =>
    (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.length !== 7));
  eq(empty.map(e => e[0]), [], l + ' no empty strings / weekday arrays length 7');
}
ok(typeof A.I18N['zh-HK'].todaySummary === 'function' && A.I18N['zh-HK'].todaySummary(1, 3).includes('3'), 'todaySummary function works');

console.log('== timetable / today filter ==');
const s = A.demoState();
const elderId = s.elders[0].id;
// 2026-12-19 is a Saturday (dow 6)
const sat = new Date(2026, 11, 19);
eq(sat.getDay(), 6, 'fixture date is Saturday');
eq(A.medsForDate(s, elderId, sat).map(x => x.time), ['08:00', '13:00', '21:00'], 'today meds sorted by time');
s.meds.push({ id: 'mwf', elderId, name: 'MWF', dose: '1', time: '09:00', meal: 'any', days: [1, 3, 5], note: '', active: true });
ok(!A.medsForDate(s, elderId, sat).some(x => x.id === 'mwf'), 'Mon/Wed/Fri med excluded on Saturday');
const mon = new Date(2026, 11, 21);
ok(A.medsForDate(s, elderId, mon).some(x => x.id === 'mwf'), 'Mon/Wed/Fri med included on Monday');
s.meds.push({ id: 'off', elderId, name: 'Off', dose: '1', time: '07:00', meal: 'any', days: [0,1,2,3,4,5,6], note: '', active: false });
ok(!A.medsForDate(s, elderId, sat).some(x => x.id === 'off'), 'inactive med excluded');
eq(A.medsForDate(s, 'nobody', sat), [], 'other elder gets no meds');

console.log('== appointments ==');
const appt = A.nextAppointment(s, elderId, sat);
ok(appt && appt.hospital.includes('示範'), 'next appointment found');
eq(A.daysUntil(appt.date, new Date()), 7, 'demo appointment is 7 days out from today');
eq(A.nextAppointment(s, elderId, new Date(2030, 0, 1)), null, 'past appointments ignored');
eq(A.daysUntil('2026-12-19', sat), 0, 'daysUntil today = 0');
eq(A.daysUntil('2026-12-20', sat), 1, 'daysUntil tomorrow = 1');

console.log('== ICS export ==');
const ics = A.buildICS(s, elderId, new Date(2026, 11, 19, 7, 0, 0));
ok(ics.startsWith('BEGIN:VCALENDAR\r\n'), 'ICS header + CRLF');
ok(ics.trimEnd().endsWith('END:VCALENDAR'), 'ICS footer');
ok((ics.match(/BEGIN:VEVENT/g) || []).length === 5, 'ICS has 4 meds + 1 appointment events');
ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH,FR,SA'), 'daily med RRULE all days');
ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR'), 'MWF med RRULE correct');
ok(ics.includes('DTSTART:20261219T080000'), 'med DTSTART today 08:00 floating local');
ok(ics.includes('TRIGGER:-P1D'), 'appointment 1-day-before alarm');
ok(!/[^\r]\n/.test(ics), 'ICS uses CRLF only');
const escState = A.demoState();
escState.meds[0].name = 'A;B,C\\D';
ok(A.buildICS(escState, escState.elders[0].id).includes('A\\;B\\,C\\\\D'), 'ICS escaping ; , \\');

console.log('== export / import round-trip ==');
const exported = A.exportData(s);
eq(exported.app, 'ElderMedicationCard', 'export tagged with app name');
const back = A.validateImport(JSON.parse(JSON.stringify(exported)));
eq(back.meds.length, s.meds.length, 'round-trip meds count');
eq(back.elders[0].name, s.elders[0].name, 'round-trip elder name');
eq(back.appointments.length, 1, 'round-trip appointments');
eq(back.currentElderId, elderId, 'round-trip current elder');
let threw = false; try { A.validateImport(null); } catch (e) { threw = true; }
ok(threw, 'import null rejected');
threw = false; try { A.validateImport({ app: 'OtherApp' }); } catch (e) { threw = true; }
ok(threw, 'import wrong app rejected');
threw = false; try { A.validateImport({ meds: 'nope' }); } catch (e) { threw = true; }
ok(threw, 'import non-array meds rejected');
const cleaned = A.validateImport({ elders: [{ id: 'e1', name: 'X' }],
  meds: [{ id: 'm1', elderId: 'e1', name: 'Y', dose: '1', time: '99:99', meal: 'bogus', days: [1, 9, 'x'] }],
  appointments: [{ id: 'a1', elderId: 'e1', date: 'not-a-date' }] });
eq(cleaned.meds[0].time, '08:00', 'bad time sanitised');
eq(cleaned.meds[0].meal, 'any', 'bad meal sanitised');
eq(cleaned.meds[0].days, [1], 'bad days filtered');
eq(cleaned.appointments.length, 0, 'bad appointment date dropped');

console.log('== templates / demo honesty ==');
ok(A.TEMPLATES.length >= 5, 'at least 5 schedule templates');
for (const tp of A.TEMPLATES) {
  ok(tp.title['zh-HK'] && tp.title['zh-CN'] && tp.title.en, 'template ' + tp.id + ' trilingual title');
  ok(tp.meds.every(x => /^\d{2}:\d{2}$/.test(x.time)), 'template ' + tp.id + ' valid times');
}
ok(s.elders[0].name.includes('示範'), 'demo data clearly labelled 示範');
ok(s.contacts[0].phone === '00000000', 'demo phone is dummy number');

console.log('== offline / privacy / no-ads static checks ==');
// Update-check banner: same-origin version.json only. Strip its block, then
// verify the rest of the page makes no external requests at all.
const ucBlock = (html.match(/<!-- update-check:start -->[\s\S]*?<!-- update-check:end -->/) || [''])[0];
const htmlNoUc = html.replace(/<!-- update-check:start -->[\s\S]*?<!-- update-check:end -->/, '');
ok(!!ucBlock, 'update-check block present');
ok(ucBlock.includes('urls.push("version.json")'), 'update-check only queues same-origin version.json');
ok(!/https?:\/\//.test(ucBlock), 'update-check block has no external http(s) URL');
ok(!/XMLHttpRequest|sendBeacon/.test(ucBlock), 'update-check block has no XHR/beacon');
ok((ucBlock.match(/fetch\(/g) || []).length === 1 && ucBlock.includes('fetch(urls[i]'), 'update-check single fetch of queued same-origin version.json');
ok(!/urls\.push\((?!")/.test(ucBlock) && (ucBlock.match(/urls\.push\(/g) || []).length === 1, 'update-check queues exactly one URL (version.json)');
ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(htmlNoUc), 'no fetch/XHR/beacon outside update-check block');
ok(!/https?:\/\//.test(htmlNoUc.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')), 'no external http(s) resources in index.html (svg xmlns excepted)');
ok(!/<script[^>]+src=/.test(html), 'no external scripts');
ok(!/<link[^>]+rel="stylesheet"/.test(html), 'no external stylesheets');
ok(!/adsense|googletagmanager|analytics|廣告（示範位）/i.test(html), 'no ads / tracking (sensitive app)');
ok(html.includes('localStorage'), 'data stored locally');
ok(html.includes('唔提供醫療建議'), 'medical disclaimer present (zh-HK)');
ok(html.includes('no medical advice'), 'medical disclaimer present (en)');
ok(html.includes('唔及原生鬧鐘'), 'honest reminder limitation stated');
ok(html.includes('tel:'), 'one-tap tel: links');
ok(html.includes('@media print'), 'print stylesheet present');
ok(html.includes('speechSynthesis'), 'read-aloud present');
ok(html.includes('aria-pressed') && html.includes('aria-live') && html.includes('skip'), 'aria basics present');

console.log('== visit report ==');
const rs=A.demoState(); const rid=rs.elders[0].id; const rnow=new Date(2026,11,22);
rs.taken[Object.keys(rs.taken)[0]||'2026-12-22']={}; // ensure object
rs.taken['2026-12-22']={[rs.meds[0].id]:'2026-12-22T08:01:00'};
rs.taken['2026-12-21']={[rs.meds[0].id]:'x',[rs.meds[1].id]:'x'};
rs.taken['2026-12-01']={[rs.meds[0].id]:'old'}; // outside 14d window (Dec 9-22)
const rep=A.buildVisitReport(rs,rid,'zh-HK',rnow);
ok(rep.includes('覆診一頁報告')&&rep.includes('示範藥 A'),'report title + meds zh-HK');
ok(rep.includes('撳咗「食咗」3／應食 42 次'),'report total 3/42 in 14d window (got: '+rep.split('\n').filter(x=>x.includes('應食'))[0]+')');
ok(rep.includes('唔代表真係食咗'),'report honest caveat');
ok(A.buildVisitReport(rs,rid,'en',rnow).includes('One-page visit report'),'report en');
ok(A.buildVisitReport(rs,rid,'zh-CN',rnow).includes('复诊一页报告'),'report zh-CN');
ok(A.buildVisitReport(A.defaultState(),null,'zh-HK',rnow).includes('未有設定藥物'),'report empty state');
ok(!rep.includes('00000000'),'report excludes contact phone (privacy minimisation)');


console.log('== CareMate import + restore point ==');
const cmBackup={app:'CareMateHK',version:1,lang:'zh-HK',currentElderId:'e-cm',
 elders:[{id:'e-cm',name:'婆婆',note:'',allergy:'青霉素',conditions:'血壓跟進',clinic:'示範醫院',district:'沙田區'}],
 meds:[{id:'m-cm',elderId:'e-cm',name:'藥甲',dose:'1 粒',time:'08:00',meal:'after',days:[0,1,2,3,4,5,6],note:'',active:true,stock:28,expiry:'2027-06-01',pharmacy:'示範藥房'}],
 appointments:[{id:'a-cm',elderId:'e-cm',date:'2027-01-05',time:'09:30',hospital:'醫院',dept:'內科',doctor:'醫生',items:'身份證',transport:'的士',note:'',postNote:'照抄指示',followUp:'抽血'}],
 contacts:[{id:'c-cm',elderId:'e-cm',name:'仔',phone:'12345678',relation:'家人'}],
 taken:{'2026-12-22':{'m-cm':true,'bad':false},'not-a-date':{'m-cm':true},'2026-12-21':'nope'}};
const cmIn=A.importCareMate(cmBackup);
eq(cmIn.elders[0].allergy,'青霉素','CareMate allergy preserved');
eq(cmIn.elders[0].clinic,'示範醫院','CareMate clinic preserved');
ok(cmIn.meds[0].note.includes('到期日 2027-06-01')&&cmIn.meds[0].note.includes('示範藥房'),'expiry+pharmacy into med note');
ok(!('stock' in cmIn.meds[0]),'stale stock not carried over');
ok(cmIn.appointments[0].note.includes('內科')&&cmIn.appointments[0].note.includes('照抄指示'),'dept+postNote into appt note');
eq(cmIn.taken,{'2026-12-22':{'m-cm':true}},'taken sanitised (bad keys/values dropped)');
eq(cmIn.currentElderId,'e-cm','CareMate current elder preserved');
threw=false;try{A.importCareMate({app:'ElderMedicationCard'});}catch(e){threw=true;}
ok(threw,'own backup rejected by CareMate importer');
const cmRound=A.validateImport(JSON.parse(JSON.stringify(A.exportData(cmIn))));
eq(cmRound.elders[0].allergy,'青霉素','allergy survives Elder export/import round-trip');
const rp=A.makeRestorePoint(cmIn,new Date(2026,11,22,20,30));
eq(A.restorePointState(rp).meds[0].name,'藥甲','restore point restores meds');
threw=false;try{A.restorePointState({nope:1});}catch(e){threw=true;}
ok(threw,'bad restore point rejected');
for(const l of ['zh-HK','zh-CN','en'])ok(A.I18N[l].importCareMate&&A.I18N[l].undoImport&&A.I18N[l].allergy,l+' import/restore i18n present');

console.log('== encrypted backup ==');
(async()=>{
  const plain=A.exportData(A.demoState());
  const env=await A.encryptBackup(plain,'correct horse battery');
  ok(A.isEncryptedBackup(env)&&env.cipher==='AES-GCM-256'&&env.iterations>=100000,'encrypted envelope params');
  ok(!JSON.stringify(env).includes('示範藥'),'no plaintext medicine name in encrypted file');
  const back=await A.decryptBackup(env,'correct horse battery');
  eq(back.app,'ElderMedicationCard','decrypt round-trip');
  let bad=false;try{await A.decryptBackup(env,'wrong password here');}catch(e){bad=true;}
  ok(bad,'wrong password rejected');
  const tampered=JSON.parse(JSON.stringify(env));
  tampered.data=(tampered.data[0]==='A'?'B':'A')+tampered.data.slice(1);
  bad=false;try{await A.decryptBackup(tampered,'correct horse battery');}catch(e){bad=true;}
  ok(bad,'tampered file rejected');
  bad=false;try{await A.encryptBackup(plain,'short');}catch(e){bad=true;}
  ok(bad,'short password rejected');
  for(const l of ['zh-HK','zh-CN','en'])ok(A.I18N[l].encExport&&A.I18N[l].encHint&&A.I18N[l].encWrong,l+' encrypted-backup i18n present');
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
