select
  email,
  role,
  status,
  length("passwordHash") as ph_len
from
  users
where
  email = 'admin@ama.local';