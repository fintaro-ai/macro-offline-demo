/**
 * Chapter "E-Mail": the inbox sorted by importance, the customer thread
 * about the proposal, a short reply written and sent, and the thread under
 * Sent. The reference for chapters that write in an editor and send.
 */
import { EMAIL_TOUR } from '@app/features/email-view/tour';
import {
  type AgentChapter,
  type AgentScene,
  explainSteps,
  moveTo,
  navigate,
  type ScriptContext,
  say,
  scene,
} from '../core/script';
import { byRole, byText, byTour } from '../core/target';
import { highlight, recap } from '../fx/steps';
import { openArea } from './areas';
import {
  findCompanyByKey,
  findCompanyThread,
  openThreadSteps,
  replySteps,
  showSentSteps,
  threadAnswered,
  threadReadable,
  threadRoute,
} from './mail-steps';
import { replayOf } from './replay';

const CUSTOMER = 'donautal';

/** The reply: a greeting, the answer and a closing, one paragraph each. */
export function replyParagraphs(
  context: ScriptContext,
  recipient: string,
  answer: string
): string[] {
  return [
    context.text({
      de: `Guten Tag ${recipient},`,
      en: `Hello ${recipient},`,
    }),
    answer,
    context.text({
      de: 'Freundliche Grüße aus Wien',
      en: 'Kind regards from Vienna',
    }),
  ];
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const company = findCompanyByKey(context, CUSTOMER);
  const thread = company && findCompanyThread(context, company.id);
  if (!company || !thread) return [];

  const answer = context.text({
    de: 'vielen Dank für Ihre Rückmeldung. Die quartalsweise Abrechnung richten wir gerne ein; das angepasste Angebot erhalten Sie bis Freitag.',
    en: 'thank you for your feedback. We are happy to set up quarterly billing; you will receive the revised proposal by Friday.',
  });
  // A replay shows the reply of the earlier run instead of sending it twice.
  const replay = replayOf((screen) =>
    threadAnswered(screen, thread.id, answer)
  );

  return [
    scene('inbox', t('demo.agentMailSceneInbox'), [
      say(t('demo.agentMailIntro')),
      ...openArea(context, 'mail'),
      moveTo(byTour(EMAIL_TOUR.signalNoise, EMAIL_TOUR.list)),
      say(t('demo.agentMailInbox')),
    ]),
    scene('read', t('demo.agentMailSceneRead'), [
      navigate('/mail'),
      say(t('demo.agentMailOpen', { company: company.name })),
      ...openThreadSteps(context, thread),
      // A phone opens a thread that has a draft with the reply sheet on top.
      moveTo(byRole('heading', thread.subject, { contains: true }), {
        label: 'point at the subject',
        when: threadReadable(thread),
      }),
      say(t('demo.agentMailThread')),
    ]),
    scene('reply', t('demo.agentMailSceneReply'), [
      navigate(threadRoute(context, thread)),
      replay.look,
      ...replay.first([
        say(t('demo.agentMailReply', { name: thread.sender })),
        ...explainSteps(
          replySteps(context, replyParagraphs(context, thread.sender, answer), {
            send: say(t('demo.agentMailSend')),
          }),
          {
            'write the reply': t('demo.agentCalloutMailWrite'),
            send: t('demo.agentCalloutMailSend'),
          }
        ),
        say(t('demo.agentMailSent')),
      ]),
      ...replay.again([
        say(t('demo.agentMailReplyAgain', { name: thread.sender })),
      ]),
    ]),
    scene('sent', t('demo.agentMailSceneSent'), [
      navigate(threadRoute(context, thread)),
      ...showSentSteps(context, thread),
      highlight(
        byText(thread.subject, { within: byRole('grid'), contains: true })
      ),
      ...replay.first([
        recap(
          t('demo.agentMailRecapSent', {
            name: thread.sender,
            subject: thread.subject,
          })
        ),
      ]),
      ...replay.again([
        recap(t('demo.agentReplayRecap', { item: thread.subject })),
      ]),
      say(t('demo.agentMailDone')),
    ]),
  ];
}

export const MAIL_CHAPTER: AgentChapter = {
  id: 'e-mail',
  titleKey: 'demo.agentChapterMailTitle',
  summaryKey: 'demo.agentChapterMailSummary',
  touch: true,
  names: ['e mail*', 'email*', 'mail*', 'posteingang', 'inbox'],
  build,
};
