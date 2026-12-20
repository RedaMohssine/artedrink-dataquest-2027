// Prints the key figures of the platform engine. Run: python build_platform.py DATA --check, then node check_engine.js
const E=require('./engine.js'); const db=require('./_data_check.json');
const st={year:'2017-18',channel:'All',branch:'All',brands:[],threshold:0.95,reference:'ly',includeCampaigns:false,excludeTop3:false,reaction:0.5};
const d=E.decision(db,st); console.log('withheld',d.withheld.toFixed(0),'n',d.used.length,'budget',d.budget.toFixed(0),'gross',d.gross.toFixed(0),'pts',d.pts.toFixed(2),'gBelow',d.gBelow.toFixed(0),'value0.5',d.value(0.5).toFixed(0),'nonCamp share',(d.nonCamp/d.budget).toFixed(3),'top3',d.top3Share.toFixed(2));
console.log('2016-17',E.decision(db,{...st,year:'2016-17'}).withheld.toFixed(0));
console.log('test1',E.test1(db,st).map(r=>[r.label,r.withheld.toFixed(0),(100*r.withheld/r.budget).toFixed(1),r.n]));
console.log('byClass',E.byClass(db,st));
console.log('drift',E.drift(db,st));
console.log('flee',E.flee(db,st));
console.log('rotation',E.rotation(db,st).map(r=>[r.channel,r.branch,r.ratio.toFixed(1),(r.share*100).toFixed(0),r.net.toFixed(0),r.moved.toFixed(0)]));
for (const lv of ['account','branch','channel']) for (const p of ['all','recent']) {const t=E.test2(db,st,lv,p); console.log(lv,p,t.wape.map(x=>x.toFixed(1)),'gap',t.gap.toFixed(1),'ci',t.ci.map(x=>x.toFixed(1)),'p',t.pBetter,'better',t.better,'cases',t.cases);}
