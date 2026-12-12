// Web Audio 实时合成。音效与音乐盒使用同一组带衰减包络的音色。
const Chime = (() => {
  let context, master, enabled=true, music, endTimer;
  const tunes = {
    mark:[72,79], undo:[69,62], warn:[53,51], mail:[76,79,84],
    launch:[55,62,67,71,74], land:[67,72,76,79,84,88,91],
    open:[67,74], chime:[79,83,86]
  };
  // 岛号决定音高。五声音阶保证绕行、重复访问时也可构成乐句。
  const pitch=[60,67,72,76,79,64,69,62,81];
  function prepare() {
    if(!window.AudioContext) return false;
    if(!context) {
      context=new AudioContext();
      master=context.createGain();
      master.gain.value=enabled?.15:0;
      master.connect(context.destination);
    }
    if(context.state==='suspended')context.resume();
    return true;
  }
  function note(bus,time,key,amplitude,duration,wave='triangle') {
    const tone=context.createOscillator(),volume=context.createGain();
    tone.type=wave;
    tone.frequency.value=440*2**((key-69)/12);
    volume.gain.setValueAtTime(0,time);
    volume.gain.linearRampToValueAtTime(amplitude,time+.012);
    volume.gain.exponentialRampToValueAtTime(.0001,time+duration);
    tone.connect(volume).connect(bus);
    tone.start(time);tone.stop(time+duration+.02);
    tone.onended=()=>{tone.disconnect();volume.disconnect();};
  }
  function play(name,shift=0) {
    if(!enabled)return;
    try {
      if(!prepare())return;
      tunes[name].forEach((key,i)=>note(master,context.currentTime+i*(name==='land'?.125:.065),key+shift,.68,.58));
    } catch {enabled=false;}
  }
  function set(value){
    enabled=value;
    if(master)master.gain.value=value?.15:0;
  }
  function stop(){
    clearTimeout(endTimer);
    if(music){music.disconnect();music=null;}
  }
  // 用户明确点击试听后单独播放。停止时切断整条音乐总线，避免残响叠加。
  function listen(path,done){
    stop();
    if(!prepare())throw Error('浏览器不支持 Web Audio');
    const start=context.currentTime+.05,beat=.43;
    music=context.createGain();music.gain.value=.16;music.connect(context.destination);
    [0,...path].forEach((island,i)=>{
      const key=pitch[island],t=start+i*beat;
      const chord=[48,45,41,43][Math.floor(i/2)%4];
      if(i%2===0){
        note(music,t,i===path.length?48:chord,.38,1.85,'sine');
        note(music,t+beat*.5,chord+7,.2,1.24,'sine');
      }
      note(music,t,key,.75,1.55,'sine');
      note(music,t,key+12,.25,.8);
      note(music,t+.016,key+19,.1,.4,'sine');
      if(i===path.length){
        note(music,t,48,.42,2.25,'sine');
        note(music,t+.075,67,.28,1.75,'sine');
        note(music,t+.16,76,.23,1.75,'sine');
      }
    });
    endTimer=setTimeout(()=>{stop();done();},(beat*path.length+2.3)*1000);
  }
  return {play,set,listen,stop,pitch};
})();
