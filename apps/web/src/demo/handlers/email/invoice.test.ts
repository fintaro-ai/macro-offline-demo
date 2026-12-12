import { describe, expect, it } from 'vitest';
import { executeDemoGraphql } from '../../graphql/executor';
import { handleDemoRequest } from '../../runtime/router';
import { ids } from '../../store/ids';
import { demoSeedVersion, seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/email';
import { TASKS } from '../../seed/tasks-projects-databases/work';
import { DEMO_LINK_PRESETS, presetLink } from '../../settings/link';
import { setDemoStore } from '../../store/current';
import { invoiceWorkspace } from '../../finance/workspace';
import { memoryPersistence } from '../../store/persistence';
import { DemoStore } from '../../store/store';
import { assetBlob } from '../documents-editors/files/assets';
import '../documents-editors/generate';
import './index';
import { emailDocument } from '../../assets/email/documents';
import { emailTables, toBase64 } from './model';

describe.each(['de', 'en'] as const)('invoice review in %s', (locale) => {
  it('keeps the previous mailbox intact and resumes only compatible work', async () => {
    const db = memoryPersistence();
    const key = `v1:${locale}`;
    const version = demoSeedVersion();
    const requestId = ids.uuid('email-message:kaltenbach-rechnung:0');
    const original = seedWorld(locale, new Date());
    const previous = structuredClone(original);
    previous.tables.email_messages[requestId] = { attachments: [{}] };
    previous.kv['personal-note'] = 'kept in original mailbox';
    await db.write(key, previous);
    const workspace = invoiceWorkspace(db, version, requestId);
    expect(await workspace.read(key)).toBeUndefined();
    await workspace.write(key, original);
    expect(await db.read(key)).toEqual(previous);
    expect(await invoiceWorkspace(db, version, requestId).read(key)).toEqual(original);

    const compatible = memoryPersistence();
    original.kv['personal-note'] = 'edited in previous invoice build';
    await compatible.write(key, original);
    expect(await invoiceWorkspace(compatible, version, requestId).read(key)).toEqual(
      original
    );
    expect(
      await invoiceWorkspace(compatible, version + 1, requestId).read(key)
    ).toBeUndefined();
  });

  it('keeps the FIMURA mailbox separate from both previous demos', async () => {
    const db = memoryPersistence();
    const key = `v1:${locale}`;
    const version = demoSeedVersion();
    const id = ids.uuid('email-message:kaltenbach-rechnung:0');
    const original = seedWorld(locale, new Date());
    const fintaro = invoiceWorkspace(db, version, id);
    const fimura = invoiceWorkspace(db, version, id, 'fimura');
    await db.write(key, original);
    await fintaro.write(key, original);
    expect(await fimura.read(key)).toBeUndefined();
    const edited = structuredClone(original);
    edited.kv['note'] = 'FIMURA';
    await fimura.write(key, edited);
    expect(await invoiceWorkspace(db, version, id, 'fimura').read(key)).toEqual(edited);
    expect(await fintaro.read(key)).toEqual(original);
    expect(await db.read(key)).toEqual(original);
  });

  it('opens the actual invoice reply, preserves it on reload and sends once on approval', async () => {
    const preset = DEMO_LINK_PRESETS.find((entry) => entry.id === 'fintaro-rechnung');
    if (!preset) throw new Error('Missing invoice link');
    const url = new URL(presetLink('file:///Demo.html?demo-tour#/home', preset));
    expect(url.searchParams.get('demo-brand')).toBe('fintaro-workspace');
    expect(url.searchParams.get('demo-preset')).toBe('minimal');
    for (const key of ['demo-tour', 'demo-reset', 'demo-start', 'demo-tools']) {
      expect(url.searchParams.has(key)).toBe(false);
    }
    const threadId = url.hash.split('#/mail/')[1];
    const variant = DEMO_LINK_PRESETS.find((entry) => entry.id === 'fimura-rechnung');
    if (!variant) throw new Error('Missing FIMURA link');
    const link = new URL(presetLink('file:///Demo.html?demo-reset#/home', variant));
    expect(link.searchParams.get('demo-brand')).toBe('fimura');
    expect(link.searchParams.has('demo-reset')).toBe(false);
    expect(link.hash).toBe(url.hash);
    const persistence = memoryPersistence();
    const open = async () => {
      const store = new DemoStore(locale);
      setDemoStore(store);
      await store.load({
        locale,
        version: demoSeedVersion(),
        seed: seedWorld,
        persistence,
        hooks: [],
      });
      return store;
    };
    const first = await open();
    const db = emailTables(first);
    const messages = db.messages.list((m) => m.threadId === threadId);
    expect(messages).toHaveLength(2);
    const request = messages.find((m) => !m.isDraft);
    const reply = messages.find((m) => m.isDraft);
    if (!request || !reply) throw new Error('Expected request and draft');
    expect(reply.replyingToId).toBe(request.id);
    expect(reply.to.map((r) => r.email)).toEqual([request.from.email]);
    expect(reply.bodyText).toContain('PO-4410');
    expect(reply.bodyText).toContain('BK-4471');
    expect(reply.scheduledSendTime).toBeNull();
    expect(db.sends.count()).toBe(0);
    expect(request.attachments[0]?.asset).toBe('pdf:rechnung-kaltenbach');
    const preview = (id: string) =>
      handleDemoRequest(
        new Request(`https://demo.invalid/email/email/attachments/${id}/document_id`)
      );
    const [attachment] = request.attachments;
    if (!attachment) throw new Error('Missing customer attachment');
    expect((await preview('missing')).status).toBe(404);
    const response = await preview(attachment.id);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      attachment_id: attachment.id,
      document_id: ids.uuid('doc:ausgangsrechnung-kaltenbach'),
    });
    const pdf = emailDocument('rechnung-kaltenbach', locale);
    const drive = await assetBlob('ausgangsrechnung-kaltenbach', locale, 'application/pdf');
    if (!pdf || !drive) throw new Error('Missing invoice');
    const reader = new FileReader();
    const read = new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
    });
    reader.readAsDataURL(drive);
    expect(await read).toBe(`data:application/pdf;base64,${toBase64(pdf.bytes)}`);
    const task = TASKS.find((t) => t.key === 'kaltenbach-rechnung');
    expect(task?.t[locale]).toContain('2026-1187');
    expect(task?.md?.[locale]).toContain('PO-4410');
    expect(task?.md?.[locale]).toContain('BK-4471');
    expect(task?.md?.[locale]).not.toMatch(/\[\[doc:|Staging|Release Notes/);
    await first.flush();
    const reopened = emailTables(await open());
    expect(reopened.messages.get(reply.id)).toMatchObject({
      isDraft: true,
      isSent: false,
      bodyText: reply.bodyText,
    });
    expect(reopened.sends.count()).toBe(0);
    const input = {
      attempt: {
        linkId: reply.linkId,
        attemptId: 'eb390001-5555-4444-8111-111111111111',
      },
      message: {
        draftId: reply.id,
        draftGeneration: reply.draftGeneration,
        threadDbId: threadId,
        replyingToId: request.id,
        subject: reply.subject,
        to: reply.to.map(({ email }) => ({ email })),
        bodyText: reply.bodyText,
      },
      attachmentIds: [],
      forwardedAttachmentIds: [],
    };
    for (let i = 0; i < 2; i++) {
      const result = await executeDemoGraphql({
        query:
          'mutation($input:SendEmailAttemptInput!){sendEmailAttempt(input:$input){attempt{status} thread{id}}}',
        variables: { input },
      });
      expect(result.errors).toBeUndefined();
      expect(result.data).toMatchObject({
        sendEmailAttempt: {
          attempt: { status: 'SENT' },
          thread: { id: threadId },
        },
      });
    }
    expect(reopened.sends.count()).toBe(1);
    expect(reopened.messages.count((m) => m.threadId === threadId && m.isSent)).toBe(1);
  });
});
