delete from
  refresh_tokens
where
  "tokenHash" is null;
select
  count(*) as total_after_cleanup,
  count("token") as plaintext_remaining,
  count("tokenHash") as hashed
from
  refresh_tokens;