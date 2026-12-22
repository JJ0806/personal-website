import {holesFor,notesFor,mapNote,frequency,coordinates,bendScore,FingerFilter,calibration,NoteMachine} from './engine.mjs';
import {RecorderAudio} from './audio.mjs';
import {createTracker,identifyHands,drawHands} from './tracker.mjs';

const $=id=>document.getElementById(id);
const audio=new RecorderAudio();
const machine=new NoteMachine();
let mode='quick',filters={},thresholds={},openSamples=null,calJob=null;
let tracker=null,stream=null,raf=0,generation=0,phase='off',lastVideo=-1,lastFrame=0,lastInference=-Infinity,rate=0;
let currentStates=[],tracked=false,manual=null,blowing=false,rendered=null,manualToken=0;
let manualTimer=0,spaceHeld=false,pointerBlow=false;
const camera=$('camera'),video=$('video'),canvas=$('overlay');
audio.setVolume(+$('volume').value/100);
function message(text){$('message').textContent=text;}
function status(text,live=false){$('status').textContent=text;$('status').classList.toggle('live',live);}
function setPhase(value){
  phase=value;camera.textContent=value==='off'?'Start camera':value==='loading'?'Cancel start':'Stop camera';
  $('cal-open').disabled=value!=='running';$('cal-closed').disabled=value!=='running';
}
function resetFilters(){
  filters=Object.fromEntries(holesFor(mode).map(h=>[h,new FingerFilter()]));
  currentStates=holesFor(mode).map(()=>null);tracked=false;machine.reset();audio.stop();rendered=null;
}
function render(){
  const manualNote=notesFor(mode).find(n=>n.midi===manual);
  const states=manualNote?manualNote.pattern.split('').map(Number):currentStates;
  const selected=manual??machine.current;
  const audible=manual!==null||($('breath').value==='auto'||blowing);
  const sounding=audible?selected:null;
  audio.play(sounding);
  const note=notesFor(mode).find(n=>n.midi===selected);
  const active=sounding!==null&&audio.note===sounding;
  const signature=JSON.stringify([states,selected,active,manual,blowing]);
  if(signature===rendered)return;rendered=signature;
  $('note').textContent=note?.name??'—';
  $('note-info').textContent=note?(active?'Playing · ':'Ready · ')+'MIDI '+note.midi+' · '+frequency(note.midi).toFixed(1)+' Hz':'Waiting for valid fingering';
  document.querySelector('.signal').classList.toggle('playing',active);
  document.querySelectorAll('.hole').forEach((el,i)=>{
    const s=states[i];el.classList.toggle('covered',s===1);el.classList.toggle('unknown',s==null);el.querySelector('.dot').textContent=s==null?'?':s===1?'✓':'';
    el.setAttribute('aria-label',el.dataset.label+': '+(s==null?'unknown':s?'covered':'open'));
  });
  document.querySelectorAll('.keys button').forEach(b=>b.classList.toggle('active',+b.dataset.note===manual));
  $('blow').classList.toggle('active',blowing);
}
function releaseManual(){++manualToken;clearTimeout(manualTimer);manual=null;render();}
async function startManual(note,button){
  const token=++manualToken;clearTimeout(manualTimer);manual=note;
  try{await audio.enable();if(token===manualToken)render();}
  catch(e){if(token===manualToken){manual=null;message(e.message);render();}}
  if(button)button.focus({preventScroll:true});
}
function setBlow(){blowing=spaceHeld||pointerBlow;render();}
function rebuild(){
  resetFilters();thresholds={};openSamples=null;calJob=null;manual=null;manualToken++;
  $('cal-info').textContent='Optional calibration: extend all required fingers, capture open, then curl them and capture bent.';
  $('holes').replaceChildren();
  for(const hole of holesFor(mode)){
    const [side,finger]=hole.split(':');const el=document.createElement('div');el.className='hole unknown';el.dataset.label=(side==='L'?'Left ':'Right ')+finger;
    const dot=document.createElement('span');dot.className='dot';dot.textContent='?';const label=document.createElement('span');label.textContent=side+' '+finger.slice(0,3);el.append(dot,label);$('holes').append(el);
  }
  $('keys').replaceChildren();$('guide').replaceChildren();
  notesFor(mode).forEach((n,i)=>{
    const b=document.createElement('button');b.type='button';b.dataset.note=n.midi;b.setAttribute('aria-label','Play '+n.name+' (key '+(i+1)+')');
    const note=document.createElement('b');note.textContent=n.name;const key=document.createElement('small');key.textContent=i+1;b.append(note,key);
    b.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);startManual(n.midi,b);});
    for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,()=>{if(manual===n.midi)releaseManual();});
    b.addEventListener('click',e=>{if(e.detail===0){startManual(n.midi);manualTimer=setTimeout(releaseManual,350);}});
    $('keys').append(b);
    const g=document.createElement('div'),title=document.createElement('strong'),pattern=document.createElement('span');
    title.textContent=n.name;pattern.textContent=n.pattern.replaceAll('1','●').replaceAll('0','○');g.append(title,pattern);$('guide').append(g);
  });
  $('key-max').textContent=notesFor(mode).length;
  $('finger-help').textContent=mode==='quick'?'Curl index for B, index + middle for A, all three for G. Left thumb assumed covered.':'Use both hands. Curl fingers to cover holes; tuck the left thumb for the lower register. The guide below shows every supported pattern.';
  render();
}
function resetCalibration(){thresholds={};openSamples=null;calJob=null;resetFilters();$('cal-info').textContent='Calibration reset. Default bend thresholds active.';render();}
function startCapture(kind){
  if(phase!=='running')return;
  if(kind==='closed'&&!openSamples){$('cal-info').textContent='Capture open fingers first.';return;}
  calJob={kind,start:performance.now(),samples:[]};machine.reset();audio.stop();
  $('cal-info').textContent='Hold the '+(kind==='open'?'extended':'bent')+' position for one second…';
}
function sampleCalibration(scores,now){
  if(!calJob)return;
  if(scores.length===holesFor(mode).length&&scores.every(Number.isFinite))calJob.samples.push([...scores]);
  if(now-calJob.start<1000)return;
  const {kind,samples}=calJob;calJob=null;
  if(samples.length<5){$('cal-info').textContent='Not enough usable frames. Show all required fingers and try again.';return;}
  const average=holesFor(mode).map((_,i)=>samples.reduce((sum,s)=>sum+s[i],0)/samples.length);
  if(kind==='open'){openSamples=average;$('cal-info').textContent='Open pose captured. Curl every required finger, then capture bent.';return;}
  const next=holesFor(mode).map((h,i)=>[h,calibration(openSamples[i],average[i])]);
  if(next.some(([,v])=>!v)){$('cal-info').textContent='Open and bent poses are too similar for '+next.filter(([,v])=>!v).map(([h])=>h).join(', ')+'. Try again with a clearer curl.';return;}
  thresholds=Object.fromEntries(next);resetFilters();$('cal-info').textContent='Calibrated '+next.length+' fingers for this session.';
}
function stopCamera(reason='Camera off'){
  generation++;cancelAnimationFrame(raf);raf=0;
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
  video.pause();video.srcObject=null;video.hidden=true;$('idle').hidden=false;
  if(tracker){tracker.close();tracker=null;}
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  lastVideo=-1;lastInference=-Infinity;lastFrame=0;rate=0;calJob=null;manual=null;manualToken++;clearTimeout(manualTimer);
  spaceHeld=false;pointerBlow=false;blowing=false;resetFilters();setPhase('off');status(reason);
  $('hands').textContent='Hands —';$('fps').textContent='FPS —';$('inference').textContent='Inference —';$('debounce').textContent='Stable —';render();
}
async function startCamera(){
  if(phase!=='off'){stopCamera();message('Camera stopped. Manual notes are available.');return;}
  const token=++generation;setPhase('loading');status('Loading model');message('Downloading the hand-tracking model and runtime…');
  let localTracker=null,localStream=null;
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera access requires HTTPS or localhost.');
    await audio.enable();if(token!==generation)return;
    localTracker=await createTracker();
    if(token!==generation){localTracker.close();return;}
    status('Waiting for camera');message('Allow webcam access when your browser asks.');
    localStream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}});
    if(token!==generation){localStream.getTracks().forEach(t=>t.stop());localTracker.close();return;}
    tracker=localTracker;stream=localStream;localTracker=null;localStream=null;
    stream.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>{if(token===generation){stopCamera('Camera disconnected');message('The camera stream ended. Restart or use manual notes.');}}));
    video.srcObject=stream;await video.play();if(token!==generation)return;
    video.hidden=false;$('idle').hidden=true;setPhase('running');status('Tracking',true);message('Show your left hand or both hands in view. Curl fingers to play; calibrate if needed.');
    raf=requestAnimationFrame(tick);
  }catch(e){
    if(localTracker)localTracker.close();if(localStream)localStream.getTracks().forEach(t=>t.stop());
    if(token!==generation)return;
    stopCamera('Camera unavailable');
    message(e.name==='NotAllowedError'?'Camera permission was denied or blocked. Allow access in browser settings, open the full demo, or use manual notes.':e.name==='NotFoundError'?'No webcam found. Use manual notes.':'Could not start tracking: '+(e.message||String(e))+'. Check network/camera access, or play manually.');
  }
}
function tick(now){
  if(phase!=='running')return;
  try{
    if(video.readyState>=2&&video.currentTime!==lastVideo&&now-lastInference>=25){
      lastVideo=video.currentTime;lastFrame=now;
      const since=performance.now(),result=tracker.detectForVideo(video,now);
      const elapsed=performance.now()-since;
      rate=Number.isFinite(lastInference)?(rate===0?1000/(now-lastInference):.85*rate+.15*1000/(now-lastInference)):0;
      lastInference=now;
      const hands=identifyHands(result,$('swap').checked);drawHands(canvas,hands,video.videoWidth,video.videoHeight);
      const pts=Object.fromEntries(Object.entries(hands).map(([s,h])=>[s,coordinates(h.landmarks,h.world,video.videoWidth,video.videoHeight)]));
      const scores=holesFor(mode).map(h=>{const [side,finger]=h.split(':');return bendScore(pts[side],finger);});
      tracked=scores.every(Number.isFinite);
      currentStates=holesFor(mode).map((h,i)=>filters[h].push(scores[i],thresholds[h]));
      sampleCalibration(scores,now);
      if(calJob){machine.reset();}else machine.update(mapNote(currentStates,mode),tracked,now);
      $('hands').textContent='Hands '+(Object.keys(hands).join(' + ')||'—');
      $('fps').textContent='FPS '+(rate?rate.toFixed(0):'—');
      $('inference').textContent='Inference '+elapsed.toFixed(1)+' ms';
      $('debounce').textContent='Stable '+(machine.transitionMs===null?'—':Math.round(machine.transitionMs)+' ms');
      status(tracked?'Tracking':'Show '+(mode==='quick'?'left hand':'both hands'),tracked);
    }else if(now-lastFrame>=120){
      tracked=false;currentStates=holesFor(mode).map(()=>null);Object.values(filters).forEach(f=>f.reset());machine.update(null,false,now);
      sampleCalibration([],now);canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);status('Waiting for video');
    }
    render();raf=requestAnimationFrame(tick);
  }catch(e){stopCamera('Tracking stopped');message('Tracking error: '+e.message+'. Restart the camera or use manual notes.');}
}
camera.addEventListener('click',startCamera);
$('mode').addEventListener('change',()=>{mode=$('mode').value;rebuild();});
$('swap').addEventListener('change',resetCalibration);
$('volume').addEventListener('input',()=>audio.setVolume(+$('volume').value/100));
$('breath').addEventListener('change',async()=>{
  $('blow').hidden=$('breath').value!=='hold';spaceHeld=false;pointerBlow=false;setBlow();
  try{await audio.enable();render();}catch(e){message(e.message);}
});
$('blow').addEventListener('pointerdown',async e=>{
  if(e.button!==0)return;e.preventDefault();$('blow').setPointerCapture(e.pointerId);pointerBlow=true;
  try{await audio.enable();setBlow();}catch(e){message(e.message);}
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('blow').addEventListener(event,()=>{pointerBlow=false;setBlow();});
$('cal-open').addEventListener('click',()=>startCapture('open'));$('cal-closed').addEventListener('click',()=>startCapture('closed'));$('reset-cal').addEventListener('click',resetCalibration);
window.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
  const note=notesFor(mode)[Number(e.key)-1];
  if(/^[1-8]$/.test(e.key)&&note){e.preventDefault();startManual(note.midi);}
  if(e.code==='Space'&&$('breath').value==='hold'&&!(e.target.closest('button')&&e.target!==$('blow'))){
    e.preventDefault();spaceHeld=true;audio.enable().then(setBlow).catch(err=>message(err.message));
  }
});
window.addEventListener('keyup',e=>{
  const n=notesFor(mode)[Number(e.key)-1];
  if(/^[1-8]$/.test(e.key)&&n?.midi===manual)releaseManual();
  if(e.code==='Space'){spaceHeld=false;setBlow();}
});
window.addEventListener('blur',()=>{manual=null;manualToken++;clearTimeout(manualTimer);spaceHeld=false;pointerBlow=false;blowing=false;machine.reset();audio.stop();render();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopCamera();message('Camera paused when the page was hidden. Start again to resume.');}});
window.addEventListener('pagehide',()=>{stopCamera();audio.close().catch(()=>{});});
rebuild();
