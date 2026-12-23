/**
 * The shapes of the demo world: people, the team, the companies and the
 * world pack that bundles the first two for one brand. Pure types; the data
 * lives in `alpenblick.ts` and `kira.ts`, the active pack in `../world.ts`.
 */

export type DemoText = { de: string; en: string };

export type DemoGroupKey =
  | 'management'
  | 'sales'
  | 'product'
  | 'success'
  | 'finance'
  | 'marketing'
  | 'people';

export type DemoTeamRole = 'owner' | 'admin' | 'member';

export type DemoSeatPlan = 'premium' | 'business' | 'max';

export type DemoPerson = {
  /** Stable seed key, e.g. `lena`; use it in `ids.uuid('…:lena')`. */
  key: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  role: DemoText;
  location: string;
  groups: readonly DemoGroupKey[];
  phone: string;
  avatarUrl: string;
  teamRole: DemoTeamRole;
  seatPlan: DemoSeatPlan;
  /** Days before the demo date the person joined the team. */
  joinedDaysAgo: number;
  /** An account several people share (`Technik`), not a person. */
  shared?: true;
};

export type DemoCompanyStage =
  | 'lead'
  | 'qualified'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'customer'
  | 'lost'
  | 'partner'
  | 'service-provider'
  | 'supplier';

export type DemoContact = {
  key: string;
  name: string;
  email: string;
  role: DemoText;
  phone: string;
};

export type DemoCompany = {
  key: string;
  name: string;
  domain: string;
  city: string;
  country: 'AT' | 'DE';
  industry: DemoText;
  stage: DemoCompanyStage;
  status: DemoText;
  /** Expected annual value in euros; `null` for partners and suppliers. */
  pipelineValueEur: number | null;
  contacts: readonly DemoContact[];
};

export type DemoLinkCard = { title: string; description: string };

export type DemoGroup = { key: DemoGroupKey; name: DemoText };

export type DemoTeam = {
  key: string;
  name: string;
  /** The name in running text and file headers (`Alpenblick`, `KIRA`). */
  shortName: string;
  /** The prefix of task numbers (`ALP-42`). */
  taskPrefix: string;
  slug: string;
  domain: string;
  city: string;
  description: DemoText;
  /** Monthly price per user in euros; Enterprise is priced on request. */
  plans: readonly { key: string; name: string; priceEur: number | null }[];
  groups: readonly DemoGroup[];
};

/** What a pack's people are made from: a person without what the builder derives. */
export type DemoPersonInput = Omit<
  DemoPerson,
  'userId' | 'email' | 'name' | 'avatarUrl'
> & { localPart: string };

/**
 * One brand's cast: the team, its people and what ties them to the seeds
 * that were written for the default cast (Alpenblick). A seed asks for a
 * person by the key it was written with (`demoPerson('anna')`); a pack with
 * fewer people than keys maps the extra keys onto the people who stand in.
 */
export type DemoWorldPack = {
  id: string;
  /** The mail domain of the team's people (`.example` only). */
  domain: string;
  team: DemoTeam;
  /** Unique people; `people[0]` is the signed-in user. */
  people: readonly DemoPerson[];
  /** A newcomer who onboards with `?demo-start=onboarding`. */
  newHire: DemoPerson;
  /** A seed key that has no person of its own, to the key of the stand-in. */
  aliases: Readonly<Record<string, string>>;
  /** Keys whose person has no CRM access (the setting's one example). */
  noCrmAccess: readonly string[];
  /** The mail address of the second, still pending invitation. */
  pendingInvite: string;
  /** The footer of the seeded mail signatures: address block per language. */
  signatureFooter: DemoText;
  /** Whether the team's mail senders carry its logo image. */
  mailLogo: boolean;
  /** A short description per person key (the digital workspace's people). */
  blurbs?: Readonly<Record<string, string>>;
  /** The house AI of the brand's kits, when the pack belongs to a brand. */
  houseAi?: { personaId: string; role: DemoText };
  /** The link preview of the team's own website, per language. */
  siteCard: { de: DemoLinkCard; en: DemoLinkCard };
  /** The Branding Studio kits that open this pack's world. */
  kitIds: readonly string[];
  /** What of the demo belongs to another brand and never shows here. */
  omits?: DemoWorldOmissions;
  /**
   * Replaces the default cast's names in text the seeds wrote literally.
   * Absent for the default pack: its world is never rewritten.
   */
  rewrite?: DemoWorldRewrite;
};

/**
 * Ids the pack's world leaves out whatever the presenter chose under "Tailor
 * the demo"; `settings/access.ts` answers with them.
 */
export type DemoWorldOmissions = {
  /** Navigation entries, by nav id. */
  nav?: readonly string[];
  /** First segments of app paths; they open the start page instead. */
  routes?: readonly string[];
  /** Live agent chapters. */
  chapters?: readonly string[];
  /** Live agent commands. */
  commands?: readonly string[];
  /** Branding Studio kits the demo's own pickers offer. */
  kits?: readonly string[];
};

/** What the rewrite needs to turn the default cast's words into the pack's. */
export type DemoWorldRewrite = {
  /** The default cast, for the words to replace. */
  from: {
    domain: string;
    people: readonly DemoPerson[];
    teamName: string;
    taskPrefix: string;
  };
};
