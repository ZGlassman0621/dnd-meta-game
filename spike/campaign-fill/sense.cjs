// SPIKE: sense signals job 1's validators do not judge. Run: node sense.cjs (from this folder).
const fs=require('fs');const J=f=>fs.readFileSync(f,'utf8').trim().split('\n').map(JSON.parse);
const C=J(__dirname+'/results-C.jsonl'),B=J(__dirname+'/results-B.jsonl');
const AB={Acrobatics:'Dexterity','Animal Handling':'Wisdom',Arcana:'Intelligence',Athletics:'Strength',Deception:'Charisma',History:'Intelligence',Insight:'Wisdom',Intimidation:'Charisma',Investigation:'Intelligence',Medicine:'Wisdom',Nature:'Intelligence',Perception:'Wisdom',Performance:'Charisma',Persuasion:'Charisma',Religion:'Intelligence','Sleight of Hand':'Dexterity',Stealth:'Dexterity',Survival:'Wisdom',Strength:'Strength',Dexterity:'Dexterity',Constitution:'Constitution',Intelligence:'Intelligence',Wisdom:'Wisdom',Charisma:'Charisma'};
function f(list){let n=0,bare=0,same=0,parent=0,other=0;const ex={};for(const p of list)for(const c of p.checks||[]){n++;const m=Object.keys(AB).find(k=>k.toLowerCase()===c.purpose.trim().replace(/\.$/,'').toLowerCase());if(!m)continue;bare++;if(m===c.check)same++;else if(AB[m]===AB[c.check])parent++;else{other++;const k=m+'=>'+c.check;ex[k]=(ex[k]||0)+1}}return{n,bare,same,sameAbility:parent,other,ex:Object.entries(ex).sort((a,b)=>b[1]-a[1]).slice(0,6)}}
console.log('C',JSON.stringify(f(C.map(r=>r.piece))));console.log('B',JSON.stringify(f(B.flatMap(r=>r.pieces.map(p=>p.piece)))));
// does the bare label correlate with type/rep
for(const t of ['quest','place'])console.log(t,JSON.stringify(f(C.filter(r=>r.type==t).map(r=>r.piece))));
const leak=/\bsecret(ly)?\b|only \w+( \S+)? knows|hides? /i;
const ps=C.filter(r=>r.type=='person');const bps=B.flatMap(r=>r.pieces).filter(p=>p.type=='person');
console.log('motivation hints secrecy C',ps.filter(r=>r.piece.secret&&leak.test(r.piece.motivation)).length,'/',ps.filter(r=>r.piece.secret).length,' B',bps.filter(p=>p.piece.secret&&leak.test(p.piece.motivation)).length,'/',bps.filter(p=>p.piece.secret).length);
const hw=l=>l.filter(p=>/heirloom/i.test(JSON.stringify(p.piece))).length;console.log('heirloom C',hw(ps),ps.length,'B',hw(bps),bps.length);
console.log('facts flagged pc knows=1',[ps,bps].map(l=>l.flatMap(p=>p.piece.facts).filter(x=>x.knowledgeFlags.some(k=>k.id=='pc'&&k.knows==1)).length+'/'+l.flatMap(p=>p.piece.facts).length).join(' B '));

console.log('truncated/other',C.filter(r=>r.text.length<200).length);

let m=0;for(const r of C)if(r.ms>8000)m++;console.log('calls over 8s',m,'max',Math.max(...C.map(r=>r.ms)),'total C min',C.reduce((a,r)=>a+r.ms,0)/60000,'B min',B.reduce((a,r)=>a+r.ms,0)/60000);
console.log('monster cells',JSON.stringify(C.filter(r=>!r.pass).map(r=>r.piece.dangers)));
