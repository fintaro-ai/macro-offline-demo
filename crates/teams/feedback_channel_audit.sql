-- Run with psql -v feedback_contacts="$TEAM_FEEDBACK_CHANNEL_CONTACTS" -f <this file>.
-- Only active memberships are reported. Output contains user account identifiers.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '60s';

WITH configured_contacts AS (
    SELECT 'macro|' || lower(contact) AS user_id
    FROM regexp_split_to_table(:'feedback_contacts', '[,;[:space:]]+') AS contact
    WHERE contact <> ''
), operator_team AS (
    SELECT (array_agg(DISTINCT membership.team_id))[1] AS id
    FROM configured_contacts contact
    JOIN team_user membership USING (user_id)
    HAVING count(DISTINCT membership.team_id) = 1
)
SELECT team.feedback_channel_id AS channel_id,
       team.id AS customer_team,
       participant.user_id AS participant_id
FROM team
JOIN comms_channel_participants participant
  ON participant.channel_id = team.feedback_channel_id AND participant.left_at IS NULL
LEFT JOIN team_user membership ON membership.user_id = participant.user_id
LEFT JOIN "User" account ON account.id = membership.user_id
LEFT JOIN operator_team ON true
WHERE team.feedback_channel_id IS NOT NULL
  AND NOT COALESCE(
      CASE WHEN membership.team_id = team.id THEN NOT account."isAgent"
           ELSE membership.team_id = operator_team.id
      END,
      false
  )
ORDER BY channel_id, participant_id;

COMMIT;
