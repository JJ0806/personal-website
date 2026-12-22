import test from 'node:test';
import assert from 'node:assert/strict';
import {angle,bendScore,coordinates,calibration,FingerFilter,NoteMachine,mapNote,frequency,NOTES,QUICK_NOTES} from '../static/demos/airchestra/engine.mjs';
import {identifyHands} from '../static/demos/airchestra/tracker.mjs';

test('angles handle straight, perpendicular, invalid and degenerate joints',()=>{
  assert.equal(angle([-1,0,0],[0,0,0],[1,0,0]),180);
  assert.equal(angle([0,1,0],[0,0,0],[1,0,0]),90);
  assert.equal(angle([0,0,0],[0,0,0],[1,0,0]),null);
  assert.equal(angle([NaN,0,0],[0,0,0],[1,0,0]),null);
});
test('geometry is scale invariant and distinguishes a bent finger with synthetic joints',()=>{
  const p=Array.from({length:21},()=>[0,0,0]);
  p[5]=[-1,1,0];p[9]=[0,1.2,0];p[13]=[.5,1,0];p[17]=[1,1,0];
  p[6]=[-1,2,0];p[7]=[-1,3,0];p[8]=[-1,4,0];
  const extended=bendScore(p,'index');
  p[7]=[-1,2,1];p[8]=[-1,1,1];
  const bent=bendScore(p,'index');
  assert.ok(extended<.35);assert.ok(bent>.5);
  assert.ok(Math.abs(bent-bendScore(p.map(x=>x.map(v=>v*5+3)),'index'))<1e-9);
  assert.equal(bendScore(null,'index'),null);
  assert.equal(bendScore(Array.from({length:21},()=>[0,0,0]),'thumb'),null);
});
test('all 8 MVP combinations: only B5 A5 G5 map',()=>{
  for(let i=0;i<8;i++){const s=i.toString(2).padStart(3,'0');assert.equal(mapNote(s.split('').map(Number),'quick'),QUICK_NOTES.find(n=>n.pattern===s)?.midi??null);}
});
test('all 256 full-scale combinations: only eight specified notes map',()=>{
  for(let i=0;i<256;i++){const s=i.toString(2).padStart(8,'0');assert.equal(mapNote(s.split('').map(Number),'full'),NOTES.find(n=>n.pattern===s)?.midi??null);}
  assert.deepEqual(NOTES.map(n=>n.midi),[72,74,76,77,79,81,83,84]);
  assert.equal(mapNote([1,null,1],'quick'),null);
});
test('A5 is 880Hz; G5 and B5 are correct',()=>{
  assert.equal(frequency(81),880);assert.ok(Math.abs(frequency(79)-783.99)<.01);assert.ok(Math.abs(frequency(83)-987.77)<.01);
});
test('filter hysteresis tolerates transient noise, rejects unknown',()=>{
  const f=new FingerFilter();assert.equal(f.push(.2),0);assert.equal(f.push(.5),0);assert.equal(f.push(.9),1);assert.equal(f.push(.3),1);assert.equal(f.push(0),0);assert.equal(f.push(null),null);
});
test('calibration requires separation and derives per-finger thresholds',()=>{
  assert.equal(calibration(.4,.5),null);assert.equal(calibration(NaN,.8),null);const t=calibration(.1,.9);assert.ok(t.open>.1&&t.closed<.9&&t.open<t.closed);
});
test('stable notes transition without restarting, transient patterns rejected, loss times out',()=>{
  const m=new NoteMachine();assert.equal(m.update(83,true,0),null);assert.equal(m.update(83,true,64),null);assert.equal(m.update(83,true,65),83);
  assert.equal(m.update(81,true,80),83);assert.equal(m.update(79,true,100),83);assert.equal(m.update(83,true,120),83);
  assert.equal(m.update(81,true,140),83);assert.equal(m.update(81,true,205),81);
  assert.equal(m.update(null,false,324),81);assert.equal(m.update(null,false,325),null);
});
test('unsupported sustained fingering silences; reset clears candidate',()=>{
  const m=new NoteMachine();m.update(79,true,0);m.update(79,true,65);m.update(null,true,100);assert.equal(m.update(null,true,165),null);m.update(83,true,200);m.reset();assert.equal(m.update(83,true,400),null);
});
test('hand label confidence, swapping and duplicate selection',()=>{
  const landmarks=[['a'],['b'],['c']];const handedness=[[{categoryName:'Left',score:.8}],[{categoryName:'Left',score:.9}],[{categoryName:'Right',score:.2}]];
  assert.deepEqual(identifyHands({landmarks,handedness}).L.landmarks,['b']);
  assert.equal(identifyHands({landmarks,handedness}).R,undefined);assert.deepEqual(identifyHands({landmarks,handedness},true).R.landmarks,['b']);
});
test('image coordinate fallback corrects aspect ratio and world coordinates preferred',()=>{
  const img=Array.from({length:21},()=>({x:.5,y:.5,z:.1}));assert.deepEqual(coordinates(img,null,640,480)[0],[320,240,64]);assert.deepEqual(coordinates(img,img,640,480)[0],[.5,.5,.1]);
});

test('Web Audio voice sets pitch, does not retrigger same note, releases and closes (mock context)',async()=>{
  const {RecorderAudio}=await import('../static/demos/airchestra/audio.mjs');
  let starts=0,stops=0;const freqs=[];
  const param=()=>({value:0,setValueAtTime(v){this.value=v;},linearRampToValueAtTime(v){this.value=v;},cancelAndHoldAtTime(){},setTargetAtTime(v){this.value=v;}});
  class Context{
    currentTime=0;state='suspended';destination={};
    async resume(){this.state='running';}
    async close(){this.state='closed';}
    createGain(){return {gain:param(),connect(){},disconnect(){}};}
    createOscillator(){const frequency=param();return {frequency,connect(){},start(){starts++;freqs.push(frequency.value);},stop(){stops++;}};}
  }
  globalThis.window={AudioContext:Context};
  try{
    const a=new RecorderAudio();await a.enable();a.play(81);assert.deepEqual(freqs,[880,1760,2640]);assert.equal(starts,3);
    a.play(81);assert.equal(starts,3);a.play(79);assert.equal(starts,6);assert.equal(stops,3);
    a.stop();assert.equal(stops,6);assert.equal(a.note,null);await a.close();assert.equal(a.context,null);
  }finally{delete globalThis.window;}
});
