mergeInto(LibraryManager.library, {
 WardenStationLighting: function(batches) {window.wardenStation39=batches;},
 WardenCinema: function() {
  var pilot=window.wardenPilot;
  return pilot && pilot.cinemaFlags ? pilot.cinemaFlags()|0 : 1;
 },
 WardenDeploy: function(scene,progress,room,mission,trial) {
  if(window.wardenDeploy)window.wardenDeploy(UTF8ToString(scene),progress,room?UTF8ToString(room):"",mission,trial?UTF8ToString(trial):"");
 },
 TankiGarageReady: function(target) {window.tankiGarageTarget=UTF8ToString(target);window.dispatchEvent(new Event('tanki-garage-ready'));},
 TankiLobbyOpen: function() {if(window.openTankiLobby)window.openTankiLobby();},
 TankiLobbyResult: function(success,message) {if(window.tankiLobbyResult)window.tankiLobbyResult(success===1,UTF8ToString(message));},
 TankiMovementKeys: function() {
  if(!window.tankiMovementKeysInstalled){
   window.tankiMovementKeysInstalled=true;window.tankiMovementKeysPending=0;
   window.addEventListener('keydown',function(e){
    if(document.activeElement!==document.getElementById('unity-canvas')||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    var bit=e.code==='Period'?1:e.code==='Slash'?2:e.code==='F8'?4:0;
    if(bit){window.tankiMovementKeysPending|=bit;e.preventDefault();}
   });
   window.addEventListener('blur',function(){window.tankiMovementKeysPending=0;});
  }
  var keys=window.tankiMovementKeysPending||0;window.tankiMovementKeysPending=0;return keys;
 },
 TankiCanvasFocused: function() {return document.activeElement===document.getElementById('unity-canvas')?1:0;},
 TankiStartupStatus: function(state,message) {
  window.dispatchEvent(new CustomEvent('tanki-startup',{detail:{state:UTF8ToString(state),message:UTF8ToString(message)}}));
 },
 TankiSceneChanged: function(scene) {
  var name=UTF8ToString(scene);document.body.dataset.tankiScene=name;
  if(name!=='StationBattle')window.wardenStation39=0;
  if(name!=='Garage')window.tankiGarageTarget=null;
  window.dispatchEvent(new CustomEvent('tanki-scene',{detail:name}));
 },
 WardenHangar: function(ptr) {
  if(typeof window.wardenHangar !== 'function')return 0;
  try { return window.wardenHangar(UTF8ToString(ptr)) ? 1 : 0; }
  catch(err){ console.error(err);return 0; }
 },
 TankiLocaleGet: function() {
  var language='ru';try {language=localStorage.getItem('tanki.language')==='en'?'en':'ru';}catch(e){}
  var result=_malloc(lengthBytesUTF8(language)+1);stringToUTF8(language,result,lengthBytesUTF8(language)+1);return result;
 }
});
