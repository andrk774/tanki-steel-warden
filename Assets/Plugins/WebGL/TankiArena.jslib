mergeInto(LibraryManager.library, {
  WardenDials: function(on,hp,maxhp,shield,cap,progress,weapon,status,map,goal,clock,a,b,c,d) {
    if(!window.wardenDials)return 0;
    window.wardenDials(on,hp,maxhp,shield,cap,progress,UTF8ToString(weapon),UTF8ToString(status),
      UTF8ToString(map),UTF8ToString(goal),UTF8ToString(clock),[a,b,c,d]);
    return 1;
  },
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
    clearTimeout(window.wardenLease);
    clearTimeout(window.wardenHandshake);
    window.wardenRetryNow=null;
    var attempts=0,deadline=0;
    function connect(){
      if(window.tankiArenaGeneration!==generation)return;
      window.wardenRetryNow=null;
      var socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/arena');window.tankiArena=socket;
      var welcomed=false, stalled=false, silent=0, previous=performance.now();
      // Exclude suspended tabs and main-thread stalls from transport silence.
      function noteTraffic(){
        previous=performance.now();silent=0;
        if(stalled){stalled=false;SendMessage(target,'OnArenaStall','0');}
      }
      window.wardenHandshake=setTimeout(function(){
        if(window.tankiArena===socket&&!welcomed)socket.close(4000,'Welcome timeout');
      },10000);
      socket.onopen=function(){if(window.tankiArena===socket)socket.send(JSON.stringify(join));};
      var ping=setInterval(function(){
        if(window.tankiArena!==socket||window.tankiArenaGeneration!==generation){clearInterval(ping);return;}
        var now=performance.now(), elapsed=now-previous;previous=now;
        if(welcomed&&socket.readyState===1){
          if(elapsed>3000||(typeof document!=='undefined'&&document.hidden))silent=0;
          else silent+=elapsed;
          if(silent>=12000){clearInterval(ping);socket.close(4001,'Arena unresponsive');return;}
          if(silent>=5000&&!stalled){stalled=true;SendMessage(target,'OnArenaStall','1');}
        }
        if(welcomed&&socket.readyState===1&&socket.bufferedAmount<4096)socket.send(JSON.stringify({type:'ping',sent:performance.now()}));
        if(socket.readyState>=2)clearInterval(ping);
      },1500);
      socket.onmessage=function(event){
        if(window.tankiArena!==socket)return;
        var packet=JSON.parse(event.data);noteTraffic();
        if(packet.type==='welcome'){
          if(packet.revision!==3){socket.close(1000);SendMessage(target,'OnArenaClosed','Обновите клиент и сервер / Update required');return;}
          welcomed=true;clearTimeout(window.wardenHandshake);attempts=0;deadline=0;clearTimeout(window.wardenLease);
        }
        window.wardenPilot.packet(packet);
        if(packet.type==='pong'||packet.type==='signal'||packet.type==='notice')return;
        if(packet.type!=='roster')SendMessage(target,'OnArenaPacket',event.data);
        if(window.wardenPacket)window.wardenPacket(event.data);
      };
      socket.onclose=function(event){
        clearInterval(ping);
        if(window.tankiArena!==socket||window.tankiArenaGeneration!==generation)return;
        clearTimeout(window.wardenHandshake);
        if(event.code!==1000&&event.code!==1008){
          if(!deadline){
            deadline=performance.now()+30000;
            window.wardenLease=setTimeout(function(){
              if(window.tankiArenaGeneration!==generation||!deadline)return;
              window.wardenRetryNow=null;
              clearTimeout(window.wardenHandshake);
              clearTimeout(window.tankiReconnectTimer);
              window.tankiArena.onclose=null;window.tankiArena.close();
              SendMessage(target,'OnArenaClosed','Время возврата истекло / Reconnect timed out');
            },30000);
          }
          var delay=Math.min(7000,1000*Math.pow(2,attempts++));
          SendMessage(target,'OnArenaClosed','retry:'+Math.ceil((deadline-performance.now())/1000));
          function retry(){
            if(window.wardenRetryNow!==retry||performance.now()>=deadline)return;
            clearTimeout(window.tankiReconnectTimer);
            connect();
          }
          window.wardenRetryNow=retry;
          if(performance.now()+delay<deadline)window.tankiReconnectTimer=setTimeout(retry,delay);
        }else{
          clearTimeout(window.wardenLease);
          SendMessage(target,'OnArenaClosed',event.reason||'Соединение закрыто / Disconnected');
        }
      };
      socket.onerror=function(){};
    }
    requestAnimationFrame(function(){requestAnimationFrame(connect);});
  },
  ArenaSend: function(messagePtr) {var socket=window.tankiArena;if(socket && socket.readyState===1 && socket.bufferedAmount<4096)socket.send(UTF8ToString(messagePtr));},
  ArenaRetry: function() {if(window.wardenRetryNow)window.wardenRetryNow();},
  ArenaClose: function() {
    window.wardenRetryNow=null;
    clearTimeout(window.wardenHandshake);
    clearTimeout(window.wardenLease);
    window.wardenEntry=null;
    window.tankiArenaGeneration=(window.tankiArenaGeneration||0)+1;
    clearTimeout(window.tankiReconnectTimer);
    var socket=window.tankiArena;
    window.tankiArena=null;
    // A close without a status can reserve this seat for reconnection for 30 s.
    if(socket){socket.onclose=null;socket.onmessage=null;socket.close(1000);}
  }
});
