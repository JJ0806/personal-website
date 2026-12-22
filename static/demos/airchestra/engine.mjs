// Pure geometry, instrument mapping and temporal logic (no DOM or audio).
export const QUICK_HOLES = ['L:index', 'L:middle', 'L:ring'];
export const FULL_HOLES = ['L:thumb', ...QUICK_HOLES, 'R:index', 'R:middle', 'R:ring', 'R:little'];
export const NOTES = [
  ['C5',72,'11111111'], ['D5',74,'11111110'], ['E5',76,'11111100'],
  ['F5',77,'11111011'], ['G5',79,'11110000'], ['A5',81,'11100000'],
  ['B5',83,'11000000'], ['C6',84,'10100000']
].map(([name,midi,pattern])=>({name,midi,pattern}));
export const QUICK_NOTES = NOTES.filter(n=>[79,81,83].includes(n.midi)).reverse()
  .map(n=>({...n,pattern:n.pattern.slice(1,4)}));
export const notesFor = mode=>mode==='quick'?QUICK_NOTES:NOTES;
export const holesFor = mode=>mode==='quick'?QUICK_HOLES:FULL_HOLES;
export const frequency = midi=>440*2**((midi-69)/12);
export function mapNote(states,mode) {
  if(states.length!==holesFor(mode).length || states.some(s=>s!==0&&s!==1)) return null;
  return notesFor(mode).find(n=>n.pattern===states.join(''))?.midi??null;
}
export const distance = (a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
export function angle(a,b,c) {
  if(![a,b,c].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))) return null;
  const u=a.map((v,i)=>v-b[i]),v=c.map((x,i)=>x-b[i]);
  const d=Math.hypot(...u)*Math.hypot(...v);
  if(d<1e-8) return null;
  return Math.acos(Math.max(-1,Math.min(1,u.reduce((s,x,i)=>s+x*v[i],0)/d)))*180/Math.PI;
}
const FINGERS={thumb:[1,2,3,4],index:[5,6,7,8],middle:[9,10,11,12],ring:[13,14,15,16],little:[17,18,19,20]};
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mean=points=>points[0].map((_,i)=>points.reduce((s,p)=>s+p[i],0)/points.length);
// World landmarks are preferred. Image fallback corrects aspect ratio before measuring.
export function coordinates(points,world,width,height) {
  if(world?.length===21) return world.map(p=>[p.x,p.y,p.z]);
  if(points?.length!==21 || !width || !height) return null;
  return points.map(p=>[p.x*width,p.y*height,p.z*width]);
}
export function bendScore(points,finger) {
  if(!points || points.length!==21 || !points.every(p=>p.length===3&&p.every(Number.isFinite))) return null;
  const ids=FINGERS[finger]; if(!ids) return null;
  const [a,b,c,d]=ids.map(i=>points[i]), palm=mean([points[0],points[5],points[9],points[13],points[17]]);
  const size=(distance(points[0],points[9])+distance(points[5],points[17]))/2;
  const pip=angle(a,b,c),dip=angle(b,c,d);
  if(size<1e-8 || pip===null || dip===null) return null;
  if(finger==='thumb') {
    // Thumb opposition can be expressed more as proximity than as joint flexion.
    return .35*clamp((180-pip)/95)+.15*clamp((180-dip)/95)+.5*clamp((1.25-distance(d,palm)/size)/1.1);
  }
  return .48*clamp((180-pip)/100)+.22*clamp((180-dip)/85)+.30*clamp((1.65-distance(d,palm)/size)/1.35);
}
export class FingerFilter {
  constructor(){this.reset();}
  reset(){this.value=null;this.state=null;}
  push(score,{open=.35,closed=.5}={}){
    if(score===null || !Number.isFinite(score)){this.reset();return null;}
    this.value=this.value===null?score:.55*score+.45*this.value;
    if(this.value>=closed)this.state=1;
    else if(this.value<=open)this.state=0;
    return this.state; // retain last reliable state in hysteresis band
  }
}
export function calibration(open,closed) {
  if(!Number.isFinite(open)||!Number.isFinite(closed)||closed-open<.15)return null;
  return {open:open+.35*(closed-open),closed:open+.65*(closed-open)};
}
export class NoteMachine {
  constructor({debounce=65,lossTimeout=120}={}) {
    this.debounce=debounce;this.lossTimeout=lossTimeout;this.reset();
  }
  reset(){this.current=null;this.candidate=null;this.since=null;this.lastSeen=null;this.transitionMs=null;}
  update(note,tracked,now) {
    if(!tracked){
      this.candidate=null;this.since=null;
      if(this.lastSeen===null||now-this.lastSeen>=this.lossTimeout)this.current=null;
      return this.current;
    }
    this.lastSeen=now;
    if(note!==this.candidate||this.since===null){this.candidate=note;this.since=now;}
    if(note!==this.current&&now-this.since>=this.debounce){
      this.current=note;this.transitionMs=now-this.since;
    }
    return this.current;
  }
}
