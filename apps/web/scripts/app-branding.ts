import type { Plugin } from 'vite';

/** Keep the initial HTML title and description aligned with the app label. */
export function appBranding(): Plugin {
  let name = 'Macro';
  return {
    name: 'app-branding',
    configResolved(config) {
      name = config.env.VITE_APP_NAME?.trim() || 'Macro';
    },
    transformIndexHtml(html) {
      const escapedName = name.replace(/[&<>"']/g, (character) => {
        switch (character) {
          case '&':
            return '&amp;';
          case '<':
            return '&lt;';
          case '>':
            return '&gt;';
          case '"':
            return '&quot;';
          default:
            return '&#39;';
        }
      });
      return html.replaceAll('__APP_NAME__', () => escapedName);
    },
  };
}
