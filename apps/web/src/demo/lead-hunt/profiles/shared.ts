import type { LiveText } from '../../live-edit/types';
import type { Lead } from '../types';

/**
 * Session note when a scout finds a lead. The adapter adds the agent's name
 * as the lead-in, so the line itself names only the finding.
 */
export function foundNote(lead: Lead): LiveText {
  return {
    de: `${lead.company}, ${lead.city} (${lead.country}), ${lead.industry.de}`,
    en: `${lead.company}, ${lead.city} (${lead.country}), ${lead.industry.en}`,
  };
}

/** Session note of the qualifier: the fit score and what it means. */
export function scoredNote(lead: Lead): LiveText {
  const high = lead.fit === 'high';
  return {
    de: `${lead.company}: Eignung ${lead.score}/100, ${high ? 'passt gut' : 'passt teilweise'}`,
    en: `${lead.company}: fit ${lead.score}/100, ${high ? 'strong match' : 'partial match'}`,
  };
}
