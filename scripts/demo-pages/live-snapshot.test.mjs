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
test('surplus replicas cannot compensate for a second deployment and piped files are not live',()=>{
  const data=snapshot({kind:'List',items:[2,0].map(readyReplicas=>({kind:'Deployment',spec:{replicas:1},status:{readyReplicas}}))});
  assert.equal(data.nodes[0].state,'warn');
  assert.equal(data.nodes[0].value,1);
  assert.equal(data.nodes[0].max,2);
  assert.equal(data.source,'import');
});
