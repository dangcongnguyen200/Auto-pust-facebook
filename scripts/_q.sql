select
  email,
  role,
  status,
  length("passwordHash") as ph_len,
  left("passwordHash", 4) as prefix
from
  users
limit
  6;