const test=require('node:test'),assert=require('node:assert/strict');
const {createSupport}=require('../network/support.cjs');
test('support: ownership, revision, replies, closed state and safe data',()=>{
 const db={tickets:[]},p={id:'one',name:'Player'},other={id:'two'};let saves=0;
 const support=createSupport(db,()=>saves++,()=>{});
 const t=support.handle(p,{operation:'create',subject:'<b>Issue</b>',text:'Description'}).ticket;
 assert.equal(support.handle(other,{operation:'list'}).tickets.length,0);
 assert.throws(()=>support.handle(other,{operation:'get',id:t.id}));
 assert.throws(()=>support.handle(null,{operation:'reply',id:t.id,revision:0,text:'Reply'},true));
 support.handle(null,{operation:'reply',id:t.id,revision:1,text:'Answer'},true);
 assert.equal(t.status,'waiting');assert.equal(t.messages[1].author,'support');
 support.handle(null,{operation:'status',id:t.id,revision:2,status:'closed'},true);
 assert.equal(t.status,'closed');assert.equal(saves,3);assert.equal(t.subject,'<b>Issue</b>');
});
