import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot } from './live-snapshot.mjs';
test('publish aggregate counts only, exclude completed pods and unknown states',()=>{
  const ready={conditions:[{type:'Ready',status:'True'}]};
  const data=snapshot({kind:'List',items:[
    {kind:'Node',metadata:{name:'internal-node'},status:ready},
    {kind:'Service',spec:{clusterIP:'hidden-ip'}},
    {kind:'Pod',spec:{containers:[{env:[{value:'sensitive'}]}]},status:{phase:'Running',...ready}},
    {kind:'Pod',status:{phase:'Pending'}},{kind:'Pod',status:{phase:'Succeeded'}},
  ]});
  assert.equal(data.nodes.length,3);
  assert.equal(data.nodes[1].value,1);
  assert.equal(data.nodes[1].max,2);
  assert.equal(data.nodes[1].state,'warn');
  assert.equal(data.nodes[2].state,'unknown');
  assert.doesNotMatch(JSON.stringify(data),/internal-node|hidden-ip|sensitive/);
  assert.throws(()=>snapshot({kind:'List',items:[{kind:'Secret'}]}));
});