mergeInto(LibraryManager.library, {
  WardenMetrics: function(fps,allocatedMiB,texturesMiB) {
    window.wardenMetrics={fps:fps,allocatedMiB:allocatedMiB,texturesMiB:texturesMiB};
  },
  WardenFocus: function(enabled) { if(window.wardenPilot)window.wardenPilot.focus(!!enabled); },
  WardenPoll: function(ptr) {
    if(!window.wardenPilot)return 0;
    HEAPF32.set(window.wardenPilot.read(),ptr>>2);return 1;
  },
  WardenLabel: function(i,ptr) {
    stringToUTF8(window.wardenPilot?window.wardenPilot.keyNames()[i]:'',ptr,24);
  },
  ArenaConnect: function(targetPtr, roomPtr, hullPtr, gunPtr, mapPtr, practice, solo, difficulty) {
    if (window.tankiArena) { window.tankiArena.onclose=null; window.tankiArena.onmessage=null; window.tankiArena.close(); }
    var target=UTF8ToString(targetPtr), join={type:'join',protocol:2,revision:3,practice:practice===1,map:UTF8ToString(mapPtr),room:UTF8ToString(roomPtr),hull:UTF8ToString(hullPtr),gun:UTF8ToString(gunPtr)};
    if(window.wardenEntry && window.wardenEntry.room===join.room && window.wardenEntry.watch)join.watch=window.wardenEntry.watch;
    if(solo>=0){join.solo=solo;join.difficulty=difficulty;}
    clearTimeout(window.tankiReconnectTimer);
    var generation=(window.tankiArenaGeneration||0)+1;window.tankiArenaGeneration=generation;
    var attempts=0,deadline=0;
    function connect(){
      if(window.tankiArenaGeneration!==generation)return;
      var socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/arena');window.tankiArena=socket;
      socket.onopen=function(){socket.send(JSON.stringify(join));};
      var ping=setInterval(function(){
        if(socket.readyState===1&&socket.bufferedAmount<4096)socket.send(JSON.stringify({type:'ping',sent:performance.now()}));
        if(socket.readyState>=2)clearInterval(ping);
      },1500);
      socket.onmessage=function(event){
        if(window.tankiArena!==socket)return;
        var packet=JSON.parse(event.data);
        if(packet.type==='welcome'){
          if(packet.revision!==3){socket.close(1000);SendMessage(target,'OnArenaClosed','Обновите клиент и сервер / Update required');return;}
          attempts=0;deadline=0;clearTimeout(window.wardenLease);
        }
        window.wardenPilot.packet(packet);
        if(packet.type==='pong'||packet.type==='signal'||packet.type==='notice')return;
        if(packet.type!=='roster')SendMessage(target,'OnArenaPacket',event.data);
        if(window.wardenPacket)window.wardenPacket(event.data);
      };
      socket.onclose=function(event){
        clearInterval(ping);
        if(window.tankiArena!==socket||window.tankiArenaGeneration!==generation)return;
        if(event.code!==1000&&event.code!==1008){
          if(!deadline){
            deadline=performance.now()+30000;
            window.wardenLease=setTimeout(function(){
              if(window.tankiArenaGeneration!==generation||!deadline)return;
              clearTimeout(window.tankiReconnectTimer);
              window.tankiArena.onclose=null;window.tankiArena.close();
              SendMessage(target,'OnArenaClosed','Время возврата истекло / Reconnect timed out');
            },30000);
          }
          var delay=Math.min(7000,1000*Math.pow(2,attempts++));
          SendMessage(target,'OnArenaClosed','retry:'+Math.ceil((deadline-performance.now())/1000));
          if(performance.now()+delay<deadline)window.tankiReconnectTimer=setTimeout(connect,delay);
        }else{
          clearTimeout(window.wardenLease);
          SendMessage(target,'OnArenaClosed',event.reason||'Соединение закрыто / Disconnected');
        }
      };
      socket.onerror=function(){};
    }
    // Warm up the scene before the handshake. connect checks generation.
    requestAnimationFrame(function(){requestAnimationFrame(connect);});
  },
  ArenaSend: function(messagePtr) {var socket=window.tankiArena;if(socket && socket.readyState===1 && socket.bufferedAmount<4096)socket.send(UTF8ToString(messagePtr));},
  ArenaClose: function() {clearTimeout(window.wardenLease);window.wardenEntry=null;window.tankiArenaGeneration=(window.tankiArenaGeneration||0)+1;clearTimeout(window.tankiReconnectTimer);var socket=window.tankiArena;window.tankiArena=null;if(socket){socket.onclose=null;socket.onmessage=null;socket.close();}}
});
