'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'../Assets/WebGLTemplates/TankiGarage/skills38.js'),'utf8');

function setup(){
 const listeners={},sent=[];
 function node(){
  return {hidden:false,children:[],style:{setProperty(){}},attrs:{},dataset:{},textContent:'',
   append(...items){this.children.push(...items);},setAttribute(k,v){this.attrs[k]=v;},
   toggleAttribute(k,v){if(v)this.attrs[k]='';else delete this.attrs[k];}};
 }
 const canvas={focus(){}},document={head:node(),body:node(),documentElement:{lang:'ru'},createElement:node,
  querySelector(){return null;},activeElement:canvas,getElementById(){return canvas;}};
 const window={tankiArena:{readyState:1,bufferedAmount:0,send(m){sent.push(JSON.parse(m));}},
  addEventListener(k,fn){listeners[k]=fn;}};
 vm.runInNewContext(script,{document,window});
 const hud=document.body.children[0],button=hud.children.find(c=>c.dataset.skill==='pass');
 const packet=window.wardenSkills38.packet;
 const me={id:'one',team:0,hp:120,x:2,z:3,skillCooldowns:[0,0,0,0]};
 const ally={id:'two',team:0,hp:100,name:'Pilot 2',x:5,z:7};
 const frame={type:'state',started:true,cup:{atlas:8,flags:[{bearer:''},{bearer:me.id}],passTo:''},players:[me,ally]};
 packet({type:'welcome',id:me.id});packet(frame);
 return {render:()=>packet(frame),button,me,ally,frame,hud,sent,window,listeners,
  tap:()=>button.onpointerdown({button:0,preventDefault(){}})};
}

test('CTF allows only an authoritative pass, drops stale names and exposes the real key',()=>{
 const {button,me,ally,frame,render,tap,sent,window,listeners}=setup();
 const [,label,count]=button.children;
 assert(button.disabled && !button.hidden && count.hidden);
 assert.match(label.textContent,/24/);tap();assert.equal(sent.length,0);
 frame.cup.passTo=ally.id;render();
 assert(!button.disabled);assert.match(label.textContent,/Pilot 2/);
 assert.equal(count.textContent,'5 м');assert.equal(count.hidden,false);
 assert.match(button.attrs['aria-label'],/Pilot 2 · 5 м · G/);
 window.wardenPilot={pref:{keys:['KeyG']}};listeners['pilot-settings']();
 assert.doesNotMatch(button.attrs['aria-label'],/ · G$/);
 tap();assert.deepEqual(sent,[{type:'pass'}]);
 frame.cup.passTo='';render();tap();assert.equal(sent.length,1);
 assert(button.disabled && count.hidden);assert.doesNotMatch(button.title,/Pilot 2/);
 frame.cup.passTo=ally.id;me.jet=true;render();tap();
 assert(button.disabled);assert.match(label.textContent,/Приземлитесь/);assert.equal(sent.length,1);
 me.jet=false;frame.cup.flags[1].bearer=ally.id;render();tap();assert(button.hidden);assert.equal(sent.length,1);
});

test('Rugby uses the same action without leaking a hidden player or accepting input after game over',()=>{
 const {button,frame,me,ally,hud,render,tap,sent}=setup();
 frame.cup.flags=[];frame.cup.ball={bearer:me.id};frame.cup.passTo=ally.id;
 frame.players=[me];render();
 assert(!button.disabled && button.children[2].hidden);assert.match(button.title,/Союзник/);
 assert.doesNotMatch(button.title,/Pilot 2|NaN/);
 frame.finished=true;render();tap();assert(hud.hidden);assert.equal(sent.length,0);
});
