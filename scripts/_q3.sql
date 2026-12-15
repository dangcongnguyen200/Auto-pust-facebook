update
  users
set
  "passwordHash" = '$2b$10$6FKiVCR4nozgDp0lrsqsJu0V9Pv1bCOF6tdZchg7RFvx/zgloqQfC'
where
  email = 'admin@ama.local';
select
  email,
  length("passwordHash") as ph_len
from
  users
where
  email = 'admin@ama.local';