/**
 * The bytes of the Drive's web link files (`fileType: 'url'`): an internet
 * shortcut per link, the same in both languages.
 */
import {
  internetShortcut,
  WEB_LINK_TARGETS,
} from '../../../seed/storage-drive-projects/web-links';
import { registerAssetGenerator } from '../files/assets';

for (const [key, url] of Object.entries(WEB_LINK_TARGETS)) {
  registerAssetGenerator(
    key,
    () =>
      new Blob([internetShortcut(url)], {
        type: 'application/internet-shortcut',
      })
  );
}
