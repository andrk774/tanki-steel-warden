'use strict';
const hulls=['H01','H02','H03','H04','H05','H06'],guns=['T01','T02','T03','T04','T05','T06'];
const weaponBase=id=>({T01:'Smoky',T02:'Twins',T03:'Railgun',T04:'Firebird',T05:'M65 Vulcan',T06:'Twins'}[id]||id);
module.exports={hulls,guns,weaponBase};
