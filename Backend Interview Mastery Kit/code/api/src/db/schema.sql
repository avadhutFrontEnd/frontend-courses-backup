-- #region core
CREATE TABLE users (
  id                integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name              text        NOT NULL,
  email             text        NOT NULL,
  phone             text,
  password_hash     text,
  role              text        NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  email_verified_at timestamptz,
  version           integer     NOT NULL DEFAULT 1,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
-- A@x.com and a@x.com are the same person
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE products (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       text           NOT NULL,
  category   text           NOT NULL,
  price      numeric(12, 2) NOT NULL CHECK (price >= 0),
  stock      integer        NOT NULL DEFAULT 0 CHECK (stock >= 0),
  created_at timestamptz    NOT NULL DEFAULT now()
);
CREATE INDEX products_category_price_idx ON products (category, price, id);

CREATE TABLE orders (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      integer        NOT NULL REFERENCES users (id),
  total_amount numeric(12, 2) NOT NULL DEFAULT 0,
  status       text           NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  created_at   timestamptz    NOT NULL DEFAULT now()
);
-- PostgreSQL does not index foreign keys by itself
CREATE INDEX orders_user_created_idx ON orders (user_id, created_at DESC);

CREATE TABLE order_items (
  order_id   integer        NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id integer        NOT NULL REFERENCES products (id),
  quantity   integer        NOT NULL CHECK (quantity > 0),
  unit_price numeric(12, 2) NOT NULL, -- copied at order time: later price changes must not alter old orders
  PRIMARY KEY (order_id, product_id)
);
CREATE INDEX order_items_product_idx ON order_items (product_id);
-- #endregion

-- #region auth
CREATE TABLE refresh_tokens (
  token_hash text PRIMARY KEY,          -- a hash, so a leaked database does not leak sessions
  user_id    integer     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  family_id  uuid        NOT NULL,      -- one login = one family
  expires_at timestamptz NOT NULL,
  used_at    timestamptz,
  revoked_at timestamptz
);
CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);

CREATE TABLE password_resets (
  token_hash text PRIMARY KEY,
  user_id    integer     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

CREATE TABLE email_otps (
  user_id    integer PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE, -- one active code per user
  code_hash  text        NOT NULL,
  attempts   integer     NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
-- #endregion

-- #region payments
CREATE TABLE payments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         integer        NOT NULL REFERENCES users (id),
  order_id        integer        NOT NULL REFERENCES orders (id),
  amount          numeric(12, 2) NOT NULL,
  status          text           NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'succeeded', 'failed')),
  idempotency_key text           NOT NULL,
  provider_ref    text,
  updated_at      timestamptz    NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)     -- same click, sent twice
);
-- Two tabs with two different keys: still only one live payment per order
CREATE UNIQUE INDEX one_live_payment_per_order ON payments (order_id) WHERE status IN ('pending', 'succeeded');
-- #endregion

-- #region bookings
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE rooms (
  id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE bookings (
  id      integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id integer   NOT NULL REFERENCES rooms (id),
  user_id integer   NOT NULL REFERENCES users (id),
  stay    daterange NOT NULL,
  -- The database itself refuses two bookings of one room with overlapping dates
  CONSTRAINT no_double_booking EXCLUDE USING gist (room_id WITH =, stay WITH &&)
);

-- The other common model: a counter per room type and night
CREATE TABLE room_inventory (
  room_type text    NOT NULL,
  night     date    NOT NULL,
  available integer NOT NULL CHECK (available >= 0),
  PRIMARY KEY (room_type, night)
);
-- #endregion

-- #region outbox
CREATE TABLE outbox (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type       text        NOT NULL,
  payload    jsonb       NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at    timestamptz
);
CREATE INDEX outbox_unsent_idx ON outbox (id) WHERE sent_at IS NULL;
-- #endregion
