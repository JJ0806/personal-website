// Pin both the wrapper and its matching WASM distribution.
const VERSION='0.10.21';
const CDN='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@'+VERSION;
const MODEL='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
export async function createTracker(){
  const {FilesetResolver,HandLandmarker}=await import(CDN+'/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks(CDN+'/wasm');
  const options={runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.55,minHandPresenceConfidence:.55,minTrackingConfidence:.55};
  // CPU/WASM is the conservative choice across devices and avoids GPU context contention.
  return HandLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:MODEL,delegate:'CPU'}});
}
export function identifyHands(result,swap=false){
  const hands={};
  const labels=result.handedness??result.handednesses??[];
  (result.landmarks??[]).forEach((landmarks,i)=>{
    const category=labels[i]?.[0];
    if(!category||category.score<.55)return;
    let side=category.categoryName==='Left'?'L':category.categoryName==='Right'?'R':null;
    if(!side)return;
    if(swap)side=side==='L'?'R':'L';
    if(!hands[side]||category.score>hands[side].score)hands[side]={landmarks,world:result.worldLandmarks?.[i],score:category.score};
  });
  return hands;
}
const LINES=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]];
export function drawHands(canvas,hands,width,height){
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,width,height);
  for(const [side,{landmarks:p}] of Object.entries(hands)){
    ctx.strokeStyle=side==='L'?'#99efd3':'#fbd69b';ctx.fillStyle=ctx.strokeStyle;
    ctx.lineWidth=Math.max(2,width/230);ctx.lineJoin='round';ctx.lineCap='round';
    for(const line of LINES){ctx.beginPath();line.forEach((id,i)=>{const x=p[id].x*width,y=p[id].y*height;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}
    for(const point of p){ctx.beginPath();ctx.arc(point.x*width,point.y*height,Math.max(2,width/150),0,Math.PI*2);ctx.fill();}
  }
}
