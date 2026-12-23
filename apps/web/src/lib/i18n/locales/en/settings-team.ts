// Settings → Team → General: the workspace's own team.
export default {
  title: 'Team',
  general: 'General',
  save: 'Save',
  cancel: 'Cancel',
  name: 'Name',
  nameDescription:
    'What your team is called — shown in invitations and billing.',
  nameOwnerOnly: 'Only the team owner can change the team name.',
  namePlaceholder: 'Enter team name',
  slug: 'Slug',
  slugDescription:
    'Short code in task references like ENG-42 (GitHub, branch names).',
  slugOwnerOnly: 'Only the team owner can change the team slug.',
  slugPlaceholder: 'Enter team slug',
  slugSavedAs: 'Will save as {{slug}}',
  slugCharacters:
    'team slug may only contain ASCII letters, spaces, hyphens, and underscores',
  slugEmpty: 'team slug cannot be empty',
  slugTooLong: 'team slug cannot be longer than {{max}} characters',
  autolink: 'GitHub autolink',
  // The prefix, as code, stands between the two.
  autolinkBefore: 'Use',
  autolinkAfter:
    'as the reference prefix in GitHub, then paste this target URL.',
  copyTargetUrl: 'Copy target URL',
  autolinkCopied: 'GitHub autolink URL copied',
  autolinkCopyFailed: 'Failed to copy GitHub autolink URL',
  linkSharing: 'Default link sharing',
  linkSharingDescription:
    'The link-sharing scope newly shared items start with. None means link sharing starts off.',
  linkSharingScope: 'Default link sharing scope',
  preventBlocked: 'Prevent completing blocked tasks',
  deleteTeam: 'Delete Team',
  // The team's name, emphasized, stands between the two.
  deleteBefore: 'Are you sure you want to delete',
  deleteAfter:
    '? This action cannot be undone and all team members will lose access.',
  // What the owner types to confirm, which stands between the next two.
  deletePhrase: 'Delete {{name}}',
  confirmBefore: 'Type',
  confirmAfter: 'to confirm.',
};
