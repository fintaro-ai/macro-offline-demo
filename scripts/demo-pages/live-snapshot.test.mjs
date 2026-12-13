import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot, sampler, refresh } from './live-snapshot.mjs';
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

test('only the selected namespace refreshes and errors stop the loop',()=>{
  let reads=0,elapsed=0,failed=0;
  let queue=[],saved=[];
  const cmds=[];
  const get=sampler(args=>{
    cmds.push(args);
    if(args[1]==='current-context')return 'example';
    if(args[1]==='view')return 'sandbox';
    if(++reads===3)throw Error('expired');
    return JSON.stringify({kind:'List',items:[{kind:'Service'}]});
  },()=>new Date(elapsed));
  refresh(get,d=>saved.push(d),(fn,ms)=>queue.push([fn,ms]),()=>failed++);
  assert.equal(saved.length,1);
  assert.equal(saved[0].source,'kubectl-query');
  for(let i=0;i<2;i++){
    const [fn,ms]=queue.shift();
    assert.equal(ms,15000);
    elapsed+=ms; fn();
  }
  assert.equal(failed,1);
  assert.equal(saved.length,2);
  assert.equal(queue.length,0);
  assert.equal(saved[1].observedAt,'1970-01-01T00:00:15.000Z');
  assert.equal(cmds.length,5);
  for(const cmd of cmds.slice(2)){
    assert.equal(cmd[cmd.indexOf('--namespace')+1],'sandbox');
    assert.equal(cmd[cmd.indexOf('--context')+1],'example');
    assert.equal(cmd[0],'get');
  }
  assert.doesNotMatch(JSON.stringify(saved),/sandbox|example/);
});
