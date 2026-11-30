/** Fictional GitHub identities and repositories of the Reviews demo. */

/** The team's GitHub identities (numeric ids as strings). */
export const GITHUB_PEOPLE: Record<string, { id: string; login: string; userKey?: string }> = {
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

export const VIEWER_GITHUB_ID = GITHUB_PEOPLE.lena!.id;

export const REPOSITORIES: Record<string, string> = {
  cloud: '70100001',
  'techniker-app': '70100002',
  kundenportal: '70100003',
  infra: '70100004',
};

