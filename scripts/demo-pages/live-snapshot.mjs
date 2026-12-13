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

// Hold no long-lived Kubernetes credentials in this process. Each poll uses
// the chosen context and namespace. Do not follow a context switch silently.
export function sampler(query, clock = () => new Date()) {
  const target=query(['config','current-context']).trim();
  if (!target || target.startsWith('-')) throw Error('Expected a Kubernetes context');
  const scope=query(['config','view','--minify','--context',target,'-o','jsonpath={.contexts[0].context.namespace}']).trim() || 'default';
  const args=['get','pods,services,deployments,statefulsets,daemonsets,pvc,ingress','--context',target,'--namespace',scope,'-o','json','--request-timeout=12s'];
  return () => {
    const before=clock();
    return snapshot(JSON.parse(query(args)),before,true);
  };
}

export function refresh(collect, save, schedule, failed) {
  function run() {
    try { save(collect()); }
    catch { failed(); return; }
    schedule(run,15000);
  }
  run();
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const [target,mode,watch,...extra]=process.argv.slice(2);
  if (!target?.endsWith('.json') || (mode!==undefined && mode!=='--current-namespace') ||
      (watch!==undefined && watch!=='--watch') || extra.length)
    throw Error('Usage: live-snapshot.mjs PRIVATE.json [--current-namespace [--watch]]');
  function save(data) {
    const tmp=target+'.tmp-'+process.pid;
    writeFileSync(tmp,JSON.stringify(data,null,2),{flag:'wx',mode:0o600});
    renameSync(tmp,target);
  }
  function failed() {
    console.error('Snapshot stopped. Check input, scoped kubectl access and private output path. No retry scheduled.');
    process.exitCode=1;
  }
  try {
    if (!mode) save(snapshot(JSON.parse(readFileSync(0,'utf8'))));
    else {
      const collect=sampler(args=>execFileSync('kubectl',args,{
        encoding:'utf8',timeout:15000,maxBuffer:40*1024*1024,stdio:['ignore','pipe','pipe']
      }));
      if (watch) refresh(collect,save,setTimeout,failed);
      else save(collect());
    }
  } catch { failed(); }
}
