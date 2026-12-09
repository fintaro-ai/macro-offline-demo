/** Fictional GitHub identities and repositories of the Reviews demo. */
import { DEMO_PACK, DEMO_TEAM, demoPerson } from '../../seed/world';

type GithubAccount = { id: string; login: string; userKey?: string };

/** The default cast's GitHub identities (numeric ids as strings). */
const GITHUB_ACCOUNTS: Record<string, GithubAccount> = {
  lena: { id: '81200101', login: 'lena-hofer', userKey: 'lena' },
  max: { id: '81200102', login: 'mgruber', userKey: 'max' },
  david: { id: '81200108', login: 'dnovak', userKey: 'david' },
  elif: { id: '81200109', login: 'elif-yilmaz', userKey: 'elif' },
  lukas: { id: '81200106', login: 'lukas-mayer', userKey: 'lukas' },
  tobias: { id: '81200110', login: 'tschmid', userKey: 'tobias' },
  felix: { id: '81200112', login: 'fbrandstaetter', userKey: 'felix' },
  ci: { id: '91000001', login: 'alpenblick-ci[bot]' },
  reviewbot: { id: '91000002', login: 'review-assistent[bot]' },
  deps: { id: '91000003', login: 'paketwart[bot]' },
};

/**
 * The identities of the active world pack: the default cast's logins, or, in a
 * pack with its own cast, the first name of the person who holds the seat and
 * a bot named after the team.
 */
export function githubPeople(): Record<string, GithubAccount> {
  return Object.fromEntries(
    Object.entries(GITHUB_ACCOUNTS).map(([key, account]) => {
      if (key === 'ci') {
        return [key, { ...account, login: `${DEMO_TEAM.key}-ci[bot]` }];
      }
      const person =
        DEMO_PACK.rewrite && account.userKey
          ? demoPerson(account.userKey)
          : undefined;
      return [
        key,
        person
          ? { ...account, login: person.firstName.toLowerCase() }
          : account,
      ];
    })
  );
}

export const VIEWER_GITHUB_ID = GITHUB_ACCOUNTS.lena!.id;

export const REPOSITORIES: Record<string, string> = {
  cloud: '70100001',
  'techniker-app': '70100002',
  kundenportal: '70100003',
  infra: '70100004',
};

