mergeInto(LibraryManager.library, {
  ArenaConnect: function(targetPtr, roomPtr, hullPtr, gunPtr, mapPtr, practice, solo, difficulty) {
    if (window.tankiArena) { window.tankiArena.onclose=null; window.tankiArena.onmessage=null; window.tankiArena.close(); }
    var target=UTF8ToString(targetPtr), join={type:'join',protocol:2,practice:practice===1,map:UTF8ToString(mapPtr),room:UTF8ToString(roomPtr),hull:UTF8ToString(hullPtr),gun:UTF8ToString(gunPtr)};
    if(window.wardenEntry && window.wardenEntry.room===join.room && window.wardenEntry.watch)join.watch=window.wardenEntry.watch;
    if(solo>=0){join.solo=solo;join.difficulty=difficulty;}
    clearTimeout(window.tankiReconnectTimer);
    var generation=(window.tankiArenaGeneration||0)+1;window.tankiArenaGeneration=generation;
    var attempts=0;
    function connect(){
      if(window.tankiArenaGeneration!==generation)return;
      var socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/arena');window.tankiArena=socket;
      socket.onopen=function(){socket.send(JSON.stringify(join));};
      socket.onmessage=function(event){if(window.tankiArena===socket){if(event.data.indexOf('{"type":"roster"')!==0)SendMessage(target,'OnArenaPacket',event.data);if(window.wardenPacket)window.wardenPacket(event.data);}};
      socket.onclose=function(event){
        if(window.tankiArena!==socket||window.tankiArenaGeneration!==generation)return;
        if(event.code!==1000&&event.code!==1008&&attempts<5){
          var delay=Math.min(8000,1000*Math.pow(2,attempts++));
          SendMessage(target,'OnArenaClosed','Переподключение '+attempts+'/5. Танк и счёт сохраняются 30 секунд.');
          window.tankiReconnectTimer=setTimeout(connect,delay);
        }else SendMessage(target,'OnArenaClosed',event.reason||'Соединение закрыто. Вернитесь в ангар и подключитесь заново.');
      };
      socket.onerror=function(){};
    }
    connect();
  },
  ArenaSend: function(messagePtr) {var socket=window.tankiArena;if(socket && socket.readyState===1 && socket.bufferedAmount<4096)socket.send(UTF8ToString(messagePtr));},
  ArenaClose: function() {window.wardenEntry=null;window.tankiArenaGeneration=(window.tankiArenaGeneration||0)+1;clearTimeout(window.tankiReconnectTimer);var socket=window.tankiArena;window.tankiArena=null;if(socket){socket.onclose=null;socket.onmessage=null;socket.close();}}
});
