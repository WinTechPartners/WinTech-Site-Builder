import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceArea,distanceWords,direction} from '../src/service-area.js';

test('the service area starts at the office, adds nearby towns people search for, and names the metro city',()=>{
  const area=serviceArea({cities:[{name:'Mill Creek',st:'WA',lat:47.8601,lon:-122.2043,hq:true}],address:{}});
  const names=area.cities.map(c=>c.name);
  assert.equal(area.cities[0].name,'Mill Creek');assert.equal(area.cities[0].kind,'hq');
  assert.deepEqual(area.metro,{name:'Seattle',st:'WA'});
  for(const town of ['Woodinville','Bothell','Lynnwood','Seattle'])assert.ok(names.includes(town),town+' is offered');
  for(const cdp of ['Martha Lake','Silver Firs','Mill Creek East'])assert.ok(!names.includes(cdp),cdp+' is a census area, not a town people search for');
  assert.equal(new Set(area.cities.map(c=>c.slug)).size,area.cities.length);
  assert.ok(area.cities.length<=12);
});
test('the office can come from the address, and no location means no pages',()=>{
  const area=serviceArea({cities:[],address:{city:'Plano',state:'TX'}});
  assert.equal(area.cities[0].name,'Plano');assert.equal(area.metro.name,'Dallas');
  assert.deepEqual(serviceArea({cities:[],address:{}}).cities,[]);
});
test('distance and direction read the way people say them',()=>{
  assert.equal(distanceWords(0.4),'under a mile');assert.equal(distanceWords(7.6),'about 8 miles');assert.equal(distanceWords(21.9),'about 20 miles');
  assert.equal(direction({lat:47.75,lon:-122.16},{lat:47.86,lon:-122.20}),'north');
});
