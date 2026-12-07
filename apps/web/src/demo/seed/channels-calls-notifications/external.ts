/**
 * External chats: Lena's linked WhatsApp account and its chats with the
 * field technicians, customers and the trade fair booth builder.
 */
import {
  COMMS_KV,
  COMMS_TABLES,
  type ExternalChatRow,
  type ExternalMessageRow,
} from '../../handlers/channels-calls-notifications/model';
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import type { SeedText } from './channels';
import { resolveSeedTime } from './shared';

type ChatMessage = [
  from: string,
  at: string,
  text: SeedText,
  kind?: ExternalMessageRow['kind'],
  call?: ExternalMessageRow['call'],
];

const NO_TEXT: SeedText = { de: '', en: '' };

type ChatSpec = {
  key: string;
  kind: 'group' | 'direct';
  name: SeedText;
  community?: SeedText;
  members: { key: string; name: string; phone: string }[];
  unread: number;
  messages: ChatMessage[];
};

const ME = { key: 'me', name: 'Lena Hofer', phone: '+43 664 555 0101' };

const CHATS: ChatSpec[] = [
  {
    key: 'techniker-wien',
    kind: 'group',
    name: { de: 'Techniker-Team Wien', en: 'Field technicians Vienna' },
    community: { de: 'Alpenblick Service', en: 'Alpenblick Service' },
    members: [
      ME,
      { key: 'hannes', name: 'Hannes Leitgeb', phone: '+43 664 555 2201' },
      { key: 'markus', name: 'Markus Pölzl', phone: '+43 664 555 2202' },
      { key: 'tobias', name: 'Tobias Schmid', phone: '+43 316 555 0110' },
    ],
    unread: 3,
    messages: [
      ['hannes', 'd-2 07:12', { de: 'Guten Morgen! Bin heute beim Umspannwerk Nord, Wartung Trafo 2. Die neue App läuft offline einwandfrei 👌', en: 'Good morning! At substation North today, maintaining transformer 2. The new app works perfectly offline 👌' }],
      ['tobias', 'd-2 07:30', { de: 'Super, danke fürs Feedback! Bitte Fotos direkt im Einsatz hochladen.', en: 'Great, thanks for the feedback! Please upload photos directly in the job.' }],
      ['markus', 'd-1 15:42', { de: 'Ersatzteil für Bäckerei Steinbauer Filiale Urfahr ist da, Termin morgen 8:00.', en: 'The spare part for Bäckerei Steinbauer’s Urfahr branch has arrived, appointment tomorrow at 8:00.' }],
      ['markus', 'd-1 15:43', { de: 'Foto vom Lieferschein', en: 'Photo of the delivery note' }, 'image'],
      ['me', 'd-1 16:10', { de: 'Danke Markus! Bitte den Einsatz danach gleich abschließen, Frau Steinbauer wartet auf den Bericht.', en: 'Thanks Markus! Please close the job right afterwards, Ms Steinbauer is waiting for the report.' }],
      ['hannes', 'm-48', { de: 'Kurze Info: Stau auf der Südosttangente, ich komme 20 Min. später zu Kaltenbach.', en: 'Quick info: traffic jam on the A23, I will be 20 min late to Kaltenbach.' }],
      ['hannes', 'm-47', { de: 'Sprachnachricht', en: 'Voice message' }, 'voice'],
      ['markus', 'm-15', { de: 'Einsatz Urfahr erledigt ✅ Bericht ist im System.', en: 'Urfahr job done ✅ The report is in the system.' }],
      ['hannes', 'd-1 07:05', NO_TEXT, 'call', { outcome: 'answered', video: false, durationSeconds: 252 }],
    ],
  },
  {
    key: 'steinbauer',
    kind: 'direct',
    name: { de: 'Monika Steinbauer', en: 'Monika Steinbauer' },
    members: [ME, { key: 'monika', name: 'Monika Steinbauer', phone: '+43 732 555 7711' }],
    unread: 1,
    messages: [
      ['monika', 'd-3 19:05', { de: 'Guten Abend Frau Hofer, danke nochmals für die schnelle Hilfe bei unserer Kühlanlage letzte Woche!', en: 'Good evening Ms Hofer, thanks again for the quick help with our refrigeration unit last week!' }],
      ['me', 'd-3 19:20', { de: 'Sehr gerne, Frau Steinbauer! Freut mich, dass alles wieder läuft.', en: 'You are very welcome, Ms Steinbauer! Glad everything is running again.' }],
      ['monika', 'd-1 18:30', { de: 'Wir würden gerne alle 12 Filialen umstellen. Können wir das am 11.12. in Linz besprechen?', en: 'We would like to switch all 12 branches. Can we discuss it in Linz on Dec 11?' }],
      ['me', 'd-1 18:45', { de: 'Sehr gerne, ich bin um 10:00 bei Ihnen. Herr Berger kommt auch mit.', en: 'Gladly, I will be with you at 10:00. Mr Berger is coming too.' }],
      ['monika', 'm-90', { de: 'Perfekt, Kaffee und Kipferl stehen bereit ☕🥐', en: 'Perfect, coffee and croissants will be ready ☕🥐' }],
    ],
  },
  {
    key: 'messe-orga',
    kind: 'group',
    name: { de: 'Messe Hamburg – Standbau', en: 'Hamburg fair – booth build' },
    members: [
      ME,
      { key: 'katharina', name: 'Katharina Huber', phone: '+43 1 555 0107' },
      { key: 'sophie', name: 'Sophie Wagner', phone: '+49 89 555 0103' },
      { key: 'jens', name: 'Jens Albers (Messebau Nord)', phone: '+49 40 555 6300' },
    ],
    unread: 0,
    messages: [
      ['jens', 'd-4 11:00', { de: 'Moin! Anbei der finale Standplan, Aufbau am 3.2. ab 7 Uhr.', en: 'Hi! Attached is the final booth plan, setup on Feb 3 from 7 am.' }, 'document'],
      ['katharina', 'd-4 11:20', { de: 'Danke! Können wir die Theke 50 cm nach links schieben?', en: 'Thanks! Can we move the counter 50 cm to the left?' }],
      ['jens', 'd-4 13:05', { de: 'Geht klar, ändere ich.', en: 'No problem, I will change it.' }],
      ['sophie', 'd-2 09:40', { de: 'Wir brauchen zwei Bildschirme für die Live-Demo, 55 Zoll.', en: 'We need two screens for the live demo, 55 inch.' }],
      ['me', 'd-2 10:02', { de: 'Freigabe von meiner Seite, Budget passt. 👍', en: 'Approved from my side, the budget fits. 👍' }],
    ],
  },
  {
    key: 'kaltenbach',
    kind: 'direct',
    name: { de: 'Georg Kaltenbach', en: 'Georg Kaltenbach' },
    members: [ME, { key: 'georg', name: 'Georg Kaltenbach', phone: '+43 662 555 4120' }],
    unread: 0,
    messages: [
      ['georg', 'd-5 17:15', { de: 'Servus Frau Hofer, die Verlängerung ist unterschrieben. Auf weitere gute Zusammenarbeit! 🍺', en: 'Hello Ms Hofer, the renewal is signed. Here’s to continued good cooperation! 🍺' }],
      ['me', 'd-5 17:40', { de: 'Herzlichen Dank, Herr Kaltenbach! Darf Donautal Logistik Sie als Referenz kontaktieren?', en: 'Many thanks, Mr Kaltenbach! May Donautal Logistik contact you as a reference?' }],
      ['georg', 'd-5 18:02', { de: 'Selbstverständlich, gerne.', en: 'Of course, gladly.' }],
    ],
  },
  {
    key: 'feldkirch-pilot',
    kind: 'group',
    name: { de: 'Stadtwerke Feldkirch – Pilot', en: 'Stadtwerke Feldkirch – pilot' },
    members: [
      ME,
      { key: 'fink', name: 'Martin Fink', phone: '+43 5522 555 310' },
      { key: 'max', name: 'Maximilian Gruber', phone: '+43 1 555 0102' },
    ],
    unread: 2,
    messages: [
      ['fink', 'd-2 08:15', { de: 'Guten Morgen! Unsere Monteure haben die Testgeräte bekommen. Wann können wir die Schulung machen?', en: 'Good morning! Our fitters got the test devices. When can we do the training?' }],
      ['max', 'd-2 08:40', { de: 'Wie wäre Donnerstag 13:00 per Video?', en: 'How about Thursday 1 pm by video?' }],
      ['fink', 'm-130', { de: 'Donnerstag passt. Eine Frage noch: Funktioniert die Störungsmeldung auch ohne Netz im Keller?', en: 'Thursday works. One more question: does fault reporting work without signal in the basement?' }],
      ['fink', 'm-129', { de: 'Wir haben in den Umspannwerken oft keinen Empfang.', en: 'We often have no reception in the substations.' }],
    ],
  },
];

const contacts = new Map(
  CHATS.flatMap(({ members }) => members.map((member) => [member.key, member] as const))
);

function contact(key: string) {
  const member = contacts.get(key);
  if (!member) throw new Error(`Unknown WhatsApp demo contact: ${key}`);
  return member;
}

const EXTRA_CHATS: ChatSpec[] = [
  {
    key: 'vor-ort-uebergabe',
    kind: 'group',
    name: { de: 'Vor-Ort-Service – Übergabe', en: 'Field service – handover' },
    community: { de: 'Alpenblick Service', en: 'Alpenblick Service' },
    members: [ME, contact('hannes'), contact('markus')],
    unread: 2,
    messages: [
      ['me', 'd-1 16:00', { de: 'Die Checkliste für die Übergabe ist fertig. Bitte nächstes Mal auch die Seriennummer am Gerät abgleichen.', en: 'The handover checklist is ready. Next time, please also verify the serial number on the device.' }],
      ['hannes', 'm-38', { de: 'Das Leihgerät ist zurück im Lager. Die Seriennummer stimmt mit der Liste überein.', en: 'The loan unit is back in stock. Its serial number matches the list.' }],
      ['markus', 'm-36', { de: 'Danke! Ich übernehme die restlichen Abholungen am Nachmittag.', en: 'Thanks! I will handle the remaining pickups this afternoon.' }],
    ],
  },
  {
    key: 'techniker-tobias',
    kind: 'direct',
    name: { de: 'Tobias Schmid', en: 'Tobias Schmid' },
    members: [ME, contact('tobias')],
    unread: 1,
    messages: [
      ['tobias', 'd-1 11:10', { de: 'Zwei Tablets für die Einweisung sind vor Ort. Eines braucht noch ein Ladegerät.', en: 'Two tablets are on site for the training. One still needs a charger.' }],
      ['me', 'd-1 11:20', { de: 'Ich lege ein Ersatzladegerät zur Abholung bereit.', en: 'I will set a spare charger aside for pickup.' }],
      ['tobias', 'm-31', { de: 'Abgeholt, danke! Beide Tablets sind für die Einweisung einsatzbereit.', en: 'Picked it up, thanks! Both tablets are ready for training.' }],
      ['monika', 'm-175', NO_TEXT, 'call', { outcome: 'missed', video: false }],
    ],
  },
  {
    key: 'messebau-jens',
    kind: 'direct',
    name: { de: 'Jens Albers (Messebau Nord)', en: 'Jens Albers (Messebau Nord)' },
    members: [ME, contact('jens')],
    unread: 0,
    messages: [
      ['jens', 'd-1 13:06', { de: 'Für die Anlieferung gibt es ein separates Zeitfenster. Sind eure Transportkisten beschriftet?', en: 'There is a separate delivery window. Are your transport crates labelled?' }],
      ['me', 'd-1 13:22', { de: 'Ja, alle vier Kisten tragen die Standnummer. Ich bringe noch zwei Ersatzetiketten mit.', en: 'Yes, all four crates have the booth number. I will bring two spare labels.' }],
      ['jens', 'd-1 13:25', { de: 'Perfekt, dann kann das Team sie direkt zum Stand bringen.', en: 'Perfect, then the team can take them straight to the booth.' }],
    ],
  },
];

export function seedExternal(world: DemoWorld, ctx: DemoSeedContext): void {
  const chats: Record<string, ExternalChatRow> = {};
  const messages: Record<string, ExternalMessageRow> = {};
  for (const spec of [...CHATS, ...EXTRA_CHATS]) {
    const id = ctx.ids.uuid(`external-chat:${spec.key}`);
    let last: string | null = null;
    spec.messages.forEach(([from, at, text, kind, call], index) => {
      const member = spec.members.find((candidate) => candidate.key === from) ?? ME;
      const sentAt = resolveSeedTime(at, ctx);
      if (!last || Date.parse(sentAt) > Date.parse(last)) last = sentAt;
      const messageId = ctx.ids.uuid(`external-message:${spec.key}:${index}`);
      messages[messageId] = {
        id: messageId,
        chatId: id,
        senderId: from === 'me' ? 'me' : `wa:${member.phone.replace(/\D/g, '')}`,
        senderName: member.name,
        fromMe: from === 'me',
        text: ctx.text(text),
        sentAt,
        kind: kind ?? 'text',
        attachment:
          kind === 'image'
            ? { name: 'IMG-20261128-WA0012.jpg', mimeType: 'image/jpeg', size: 184_220 }
            : kind === 'voice'
              ? { name: 'PTT-20261129-WA0003.opus', mimeType: 'audio/ogg', size: 41_800, durationSeconds: 14 }
              : kind === 'document'
                ? { name: 'Standplan_Alpenblick_final.pdf', mimeType: 'application/pdf', size: 912_440 }
                : null,
        status: from === 'me' ? 'read' : undefined,
        ...(call ? { call } : {}),
      };
    });
    chats[id] = {
      id,
      provider: 'whatsapp',
      kind: spec.kind,
      name: ctx.text(spec.name),
      remoteId: spec.kind === 'group' ? `1203630${(ctx.ids.uuid(spec.key).replace(/\D/g, '') + '00000000').slice(0, 11)}@g.us` : `${spec.members[1]!.phone.replace(/\D/g, '')}@s.whatsapp.net`,
      canSend: true,
      unreadCount: spec.unread,
      lastMessageAt: last,
      pictureFileId: null,
      community: spec.community ? ctx.text(spec.community) : null,
      members: spec.members.map((member) => ({
        id: member.key === 'me' ? 'me' : `wa:${member.phone.replace(/\D/g, '')}`,
        name: member.name,
        phone: member.phone,
        isMe: member.key === 'me',
      })),
      createdAt: ctx.at({ days: -60 }),
    };
  }
  world.tables[COMMS_TABLES.externalChats] = chats;
  world.tables[COMMS_TABLES.externalMessages] = messages;
  world.kv[COMMS_KV.whatsappAccount] = {
    phone: ME.phone,
    displayName: ME.name,
    linkedAt: ctx.at({ days: -60 }),
    status: 'connected',
  };
}
