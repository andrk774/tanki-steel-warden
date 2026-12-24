const crypto=require('node:crypto');
function createSupport(db,save,event){
 db.tickets??=[];
 const summary=t=>({id:t.id,player:t.player,name:t.name,subject:t.subject,status:t.status,created:t.created,updated:t.updated,revision:t.revision});
 function text(value,max){if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw Error('Недопустимая длина текста');return value.trim();}
 function handle(p,m,staff=false){
  const action=m.operation||'list';
  if(action==='list')return {tickets:db.tickets.filter(t=>staff||t.player===p.id).map(summary).sort((a,b)=>b.updated-a.updated)};
  let t=db.tickets.find(t=>t.id===m.id&&(staff||t.player===p.id));
  if(action==='get'){if(!t)throw Error('Обращение не найдено');return {ticket:t};}
  if(!staff&&Date.now()-(p.lastSupportAt||0)<10000)throw Error('Подождите 10 секунд перед отправкой');
  if(action==='create'&&!staff){
   if(db.tickets.filter(t=>t.player===p.id&&t.status!=='closed').length>=5)throw Error('Сначала завершите открытые обращения (максимум 5)');
   if(db.tickets.length>=10000)throw Error('Поддержка временно не принимает новые обращения');
   const subject=text(m.subject,120),message=text(m.text,1200),now=Date.now();
   t={id:crypto.randomUUID(),player:p.id,name:p.name,subject,status:'open',created:now,updated:now,revision:1,messages:[{author:'player',text:message,time:now}]};db.tickets.push(t);
  }else{
   if(!t)throw Error('Обращение не найдено');
   if(m.revision!==t.revision)throw Error('Обращение изменилось. Обновите его.');
   if(action==='reply'){
    if(t.messages.length>=100)throw Error('Переписка заполнена. Создайте новое обращение');
    const message=text(m.text,1200);t.messages.push({author:staff?'support':'player',text:message,time:Date.now()});t.status=staff?'waiting':'open';
   }else if(action==='status'&&staff&&['open','waiting','closed'].includes(m.status))t.status=m.status;
   else if(action==='close'&&!staff)t.status='closed';
   else throw Error('Неизвестное действие');
   t.updated=Date.now();t.revision++;
  }
  if(!staff)p.lastSupportAt=Date.now();
  event('Обращение в поддержку',{ticket:t.id,player:t.player,operation:action,staff});save();return {ticket:t};
 }
 return {handle};
}
module.exports={createSupport};
