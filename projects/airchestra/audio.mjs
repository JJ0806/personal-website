import {frequency} from './engine.mjs';

// One voice, continuously running partials; gain envelopes avoid abrupt edges.
export class RecorderAudio {
  constructor(){this.context=null;this.voice=null;this.note=null;this.volume=.32;}
  async enable(){
    if(!this.context){
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)throw new Error('Web Audio is not supported in this browser.');
      this.context=new Context({latencyHint:'interactive'});
      this.master=this.context.createGain();
      this.master.gain.value=this.volume;
      this.master.connect(this.context.destination);
    }
    if(this.context.state!=='running')await this.context.resume();
  }
  setVolume(value){
    this.volume=Math.max(0,Math.min(1,value))*.45;
    if(this.master)this.master.gain.setTargetAtTime(this.volume,this.context.currentTime,.02);
  }
  play(note){
    if(!this.context||this.context.state!=='running'||note===this.note)return;
    this.stop();
    if(note===null)return;
    const c=this.context,t=c.currentTime;
    const envelope=c.createGain();envelope.gain.setValueAtTime(0,t);
    envelope.gain.linearRampToValueAtTime(.75,t+.022);envelope.connect(this.master);
    const oscillators=[1,2,3].map((harmonic,i)=>{
      const osc=c.createOscillator(),gain=c.createGain();
      osc.type='sine';osc.frequency.value=frequency(note)*harmonic;
      gain.gain.value=[.85,.11,.04][i];osc.connect(gain);gain.connect(envelope);osc.start(t);
      return osc;
    });
    oscillators[0].onended=()=>envelope.disconnect();
    this.voice={envelope,oscillators};this.note=note;
  }
  stop(){
    if(this.voice){
      const {envelope,oscillators}=this.voice,t=this.context.currentTime;
      if(envelope.gain.cancelAndHoldAtTime)envelope.gain.cancelAndHoldAtTime(t);
      else {envelope.gain.cancelScheduledValues(t);envelope.gain.setValueAtTime(envelope.gain.value,t);}
      envelope.gain.linearRampToValueAtTime(0,t+.035);
      oscillators.forEach(o=>o.stop(t+.04));this.voice=null;
    }
    this.note=null;
  }
  async close(){this.stop();if(this.context){await this.context.close();this.context=null;}}
}
