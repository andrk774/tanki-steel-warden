'use strict';
const assert=require('node:assert/strict');
const {supplySites}=require('../network/supply-drops.cjs');
const {MAPS}=require('../network/matchmaking.cjs');
const {geometry}=require('../network/geometry.cjs');
const results=MAPS.map(name=>{
 const data=require('../Builds/arena-'+name+'.json');
 const map=geometry(data),sites=supplySites(data,map);
 const near=sites.map(p=>Math.min(...data.spawns.map(s=>Math.hypot(s.x-p.x,s.z-p.z))));
 assert(sites.length>1&&near.every(d=>d>=7&&d<=72),name+' drops');
 return {name,sites:sites.length,maxDistanceM:+Math.max(...near).toFixed(1)};
});
console.log(JSON.stringify(results,null,2));
