var e=`diff --git a/apps/web/src/components/app/sidebar-next/queries/use-sidebar-unread.ts b/apps/web/src/components/app/sidebar-next/queries/use-sidebar-unread.ts
index 1111111..2222222 100644
--- a/apps/web/src/components/app/sidebar-next/queries/use-sidebar-unread.ts
+++ b/apps/web/src/components/app/sidebar-next/queries/use-sidebar-unread.ts
@@ -7,7 +7,8 @@
 import { createMemo } from 'solid-js';
 
 import { useAgentSessionsQuery } from '@queries/agent/sessions';
-import type { AgentSessionSummary } from '@service-agent-fold/generated/types';
+import { hasUnreadActivity } from '@block-agent/state/unread';
+import type { AgentSessionSummary } from '@service-agent-fold/generated/types';
 
 import type { SidebarItemId } from '../nav-items';
 
@@ -19,12 +20,15 @@ const DOTTED: readonly SidebarItemId[] = ['inbox', 'channels', 'agents'];
 export function useSidebarUnread(): (id: SidebarItemId) => boolean {
   const sessions = useAgentSessionsQuery();
 
-  // Activity after the read marker lights the dot.
-  const agentsUnread = createMemo(() =>
-    (sessions.data ?? []).some(
-      (session: AgentSessionSummary) => session.lastEventAt > session.lastReadAt
-    )
-  );
+  // Archiving takes a session off the inbox, so its activity stops being
+  // news. The rail has to ask the same question the agents list asks,
+  // through the same predicate.
+  const agentsUnread = createMemo(() =>
+    (sessions.data ?? []).some((session: AgentSessionSummary) =>
+      hasUnreadActivity(session)
+    )
+  );
 
   return (id) => (id === 'agents' ? agentsUnread() : false);
 }
diff --git a/apps/web/src/features/block-agent/state/unread.ts b/apps/web/src/features/block-agent/state/unread.ts
new file mode 100644
index 0000000..3333333
--- /dev/null
+++ b/apps/web/src/features/block-agent/state/unread.ts
@@ -0,0 +1,14 @@
+import type { AgentSessionSummary } from '@service-agent-fold/generated/types';
+
+/** An archived session is off the inbox, so its activity is not news. */
+export function isArchived(session: AgentSessionSummary): boolean {
+  return session.archivedAt != null;
+}
+
+export function hasUnreadActivity(session: AgentSessionSummary): boolean {
+  if (isArchived(session)) return false;
+  const lastEventAt = session.lastEventAt;
+  if (lastEventAt == null) return false;
+  return lastEventAt > (session.lastReadAt ?? 0);
+}
+
diff --git a/crates/macro_agent_sessions/src/service.rs b/crates/macro_agent_sessions/src/service.rs
index 4444444..5555555 100644
--- a/crates/macro_agent_sessions/src/service.rs
+++ b/crates/macro_agent_sessions/src/service.rs
@@ -85,8 +85,14 @@ impl SessionService {
     #[instrument(skip(self), fields(session_id = %id))]
     pub async fn archive(&self, id: AgentSessionId) -> Result<(), ArchiveError> {
-        self.repo.set_archived(id, Utc::now()).await?;
-        Ok(())
+        let now = Utc::now();
+        let mut tx = self.repo.begin().await?;
+
+        self.repo.set_archived(&mut tx, id, now).await?;
+        self.repo.mark_read(&mut tx, id, now).await?;
+
+        tx.commit().await?;
+        Ok(())
     }
 
     #[instrument(skip(self), fields(owner = %owner))]
diff --git a/crates/macro_agent_sessions/src/legacy_unread.rs b/crates/macro_agent_sessions/src/legacy_unread.rs
deleted file mode 100644
index 6666666..0000000
--- a/crates/macro_agent_sessions/src/legacy_unread.rs
+++ /dev/null
@@ -1,3 +0,0 @@
-pub fn unread(last_event_at: i64, last_read_at: i64) -> bool {
-    last_event_at > last_read_at
-}
diff --git a/crates/macro_db_client/migrations/20260914042311_agent_session_archived_index.sql b/crates/macro_db_client/migrations/20260914042311_agent_session_archived_index.sql
new file mode 100644
index 0000000..7777777
--- /dev/null
+++ b/crates/macro_db_client/migrations/20260914042311_agent_session_archived_index.sql
@@ -0,0 +1,5 @@
+-- Archived sessions drop out of the unread count. Without a partial index
+-- the filter falls back to a sequential scan on long workspace histories.
+CREATE INDEX CONCURRENTLY IF NOT EXISTS agent_sessions_unread_active_idx
+    ON agent_sessions (owner_id, last_event_at DESC)
+    WHERE archived_at IS NULL;
`,t=[{path:`apps/web/src/components/app/sidebar-next/queries/use-sidebar-unread.ts`,kind:`modified`,additions:10,deletions:7,binary:!1,patchOmitted:!1},{path:`apps/web/src/features/block-agent/state/unread.ts`,kind:`added`,additions:14,deletions:0,binary:!1,patchOmitted:!1},{path:`crates/macro_agent_sessions/src/service.rs`,kind:`modified`,additions:8,deletions:2,binary:!1,patchOmitted:!1},{path:`crates/macro_agent_sessions/src/legacy_unread.rs`,kind:`deleted`,additions:0,deletions:3,binary:!1,patchOmitted:!1},{path:`crates/macro_db_client/migrations/20260914042311_agent_session_archived_index.sql`,kind:`added`,additions:5,deletions:0,binary:!1,patchOmitted:!1},{path:`docs/agents/unread.md`,previousPath:`docs/unread.md`,kind:`renamed`,additions:0,deletions:0,binary:!1,patchOmitted:!1},{path:`static_assets/logo.png`,kind:`modified`,additions:0,deletions:0,binary:!0,patchOmitted:!1}],n=[`apps/web/src/features/inbox/components`,`apps/web/src/features/inbox/queries`,`apps/web/src/lib/core/util`,`crates/macro_inbox/src`,`crates/macro_inbox/src/outbound`,`packages/email-renderer/src`];function r(e){let t=[],r=[];for(let i=0;i<e;i+=1){let e=n[i%n.length],a=e.startsWith(`crates`)?`rs`:`ts`,o=`${e}/${`generated_${String(i).padStart(3,`0`)}.${a}`}`,s=8+i%5*6,c=[],l=0;for(let e=1;e<=s;e+=1)e%4==0?(l+=1,c.push(`-const value${e} = ${e};`),c.push(`+const value${e} = ${e*2};`)):c.push(` const value${e} = ${e};`);r.push([`diff --git a/${o} b/${o}`,`index 1111111..2222222 100644`,`--- a/${o}`,`+++ b/${o}`,`@@ -1,${s} +1,${s} @@`,...c].join(`
`)),t.push({path:o,kind:`modified`,additions:l,deletions:l,binary:!1,patchOmitted:!1})}return{files:t,patch:`${r.join(`
`)}\n`}}var i=[40,41].map(e=>({path:`example/added-${e}.ts`,kind:`added`,additions:e,deletions:0,binary:!1,patchOmitted:!1})),a=i.map(e=>[`diff --git a/${e.path} b/${e.path}`,`new file mode 100644`,`--- /dev/null`,`+++ b/${e.path}`,`@@ -0,0 +1,${e.additions} @@`,...Array.from({length:e.additions},(e,t)=>`+export const value${t+1} = ${t+1};`),``].join(`
`)).join(``);export{r as a,e as i,a as n,t as r,i as t};