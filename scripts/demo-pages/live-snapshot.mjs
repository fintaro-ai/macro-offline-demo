#!/usr/bin/env node
// Run only with an authorized, already scoped Kubernetes context. By default reads only stdin. Live reads require --current-namespace.
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

export function snapshot(list, now = new Date(), sampled = false) {
  if (list?.kind !== 'List' || !Array.isArray(list.items)) throw Error('Expected kubectl get ... -o json with kind List');
  const kinds = new Set(['Node','Namespace','Pod','Deployment','Service','StatefulSet','DaemonSet','PersistentVolumeClaim','Ingress']);
  if (list.items.some(t => !kinds.has(t?.kind))) throw Error('Unexpected resource kind');
  const nodes = [], links = [];
  const items = k => list.items.filter(x => x.kind===k);
  const ready = t => t.status?.conditions?.some(c=>c.type==='Ready' && c.status==='True');
  const running = items('Pod').filter(p=>!['Succeeded','Failed'].includes(p.status?.phase)&&!p.metadata?.deletionTimestamp);
  const healthy = (values,ok) => [values.filter(ok).length,values.length];
  const replicas = type => {
    const sets = items(type);
    const count = key => sets.reduce((sum,t)=>sum+key(t),0);
    const desired = type==='DaemonSet'?t=>t.status?.desiredNumberScheduled??0:t=>t.spec?.replicas??1;
    return [count(t=>Math.min(desired(t),type==='DaemonSet'?t.status?.numberReady??0:t.status?.readyReplicas??0)),count(desired)];
  };
  function add(id,group,label,col,row,[value,max],unit) {
    if (!items(id).length || max===0) return;
    nodes.push({id,group,label,col,row,state:max==null?'unknown':value>=max?'ok':'warn',value,max:max??null,unit});
  }
  add('Node','Cluster','Knoten',0,0,healthy(items('Node'),ready),'bereit');
  add('Namespace','Cluster','Namespaces',0,1,[items('Namespace').length],'Bereiche');
  add('Pod','Laufzeit','Aktive Pods',1,0,healthy(running,ready),'bereit');
  add('Deployment','Laufzeit','Deployments',1,1,replicas('Deployment'),'Replikate bereit');
  add('DaemonSet','Laufzeit','DaemonSets',1,2,replicas('DaemonSet'),'bereit');
  add('StatefulSet','Daten','StatefulSets',2,1,replicas('StatefulSet'),'Replikate bereit');
  add('PersistentVolumeClaim','Daten','Volumes',2,2,healthy(items('PersistentVolumeClaim'),p=>p.status?.phase==='Bound'),'gebunden');
  add('Service','Netz','Services',2,0,[items('Service').length],'Dienste');
  add('Ingress','Netz','Ingress',3,0,[items('Ingress').length],'Regeln');
  if(!nodes.length) throw Error('No supported resources in this selection');
  for(const [a,b] of [['Node','Pod'],['Namespace','Deployment'],['Deployment','Pod'],['DaemonSet','Pod'],['Pod','Service'],['Service','Ingress'],['StatefulSet','PersistentVolumeClaim'],['StatefulSet','Pod']]){
    if([a,b].every(id=>nodes.some(n=>n.id===id))) links.push([a,b]);
  }
  return {version:1,source:sampled?'kubectl-query':'import',title:'Kubernetes · Ausgewählte Ressourcen',observedAt:now.toISOString(),nodes,links};
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const target=process.argv[2];
  if (!target?.endsWith('.json')) throw Error('Provide a private output file outside the web root');
  const sampled=process.argv[3]==='--current-namespace';
  const start=new Date();
  const raw=sampled?execFileSync('kubectl',['get','pods,services,deployments,statefulsets,daemonsets,pvc,ingress','-o','json','--request-timeout=12s'],{encoding:'utf8',timeout:15000,maxBuffer:40*1024*1024}):readFileSync(0,'utf8');
  const data=snapshot(JSON.parse(raw),start,sampled);
  const tmp=target+'.tmp-'+process.pid;
  writeFileSync(tmp,JSON.stringify(data,null,2),{flag:'wx',mode:0o600});
  renameSync(tmp,target);
}
