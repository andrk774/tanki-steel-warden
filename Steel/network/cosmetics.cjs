const rarity=name=>['Cryosteel','Skin Frost'].includes(name)?1:['Amethyst','Skin Prism'].includes(name)?2:['Aurum','Skin Sovereign'].includes(name)?3:0;
const weight=name=>[12,4,2,1][rarity(name)];
function odds(paints){const names=Object.keys(paints),total=names.reduce((sum,n)=>sum+weight(n),0);return names.map(name=>({name,rarity:rarity(name),chance:weight(name)/total}));}
function pick(paints){const names=Object.keys(paints);let roll=require('crypto').randomInt(names.reduce((sum,n)=>sum+weight(n),0));for(const name of names){roll-=weight(name);if(roll<0)return name;}}
module.exports={rarity,weight,odds,pick};
