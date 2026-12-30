-- Small data set where every query below has an interesting answer
INSERT INTO users (name, email, created_at) VALUES
  ('Asha', 'asha@x.com', '2026-01-01'), ('Bilal', 'bilal@x.com', '2026-01-02'),
  ('Chen', 'chen@x.com', '2026-01-03'), ('Divya', 'divya@x.com', '2026-01-04'),
  ('Eli', 'eli@x.com', '2026-01-05'), ('Fatima', 'fatima@x.com', '2026-01-06');
INSERT INTO products (name, category, price, stock) VALUES
  ('Phone', 'electronics', 500, 10), ('Laptop', 'electronics', 900, 10),
  ('Novel', 'books', 10, 100), ('Atlas', 'books', 40, 100), ('Lamp', 'home', 30, 10);
INSERT INTO orders (user_id, total_amount, status, created_at) VALUES
  (1, 500, 'paid', '2026-01-10'), (1, 900, 'paid', '2026-02-11'), (1, 20, 'paid', '2026-02-12'),
  (1, 40, 'paid', '2026-03-01'), (1, 10, 'cancelled', '2026-05-01'), (1, 30, 'paid', '2026-05-02'),
  (2, 900, 'paid', '2026-01-15'), (2, 40, 'paid', '2026-03-15'),
  (3, 500, 'paid', '2026-03-31'), (3, 30, 'pending', '2026-04-01'),
  (4, 10, 'paid', '2026-06-01');
INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
  (1, 1, 1, 500), (2, 2, 1, 900), (3, 3, 2, 10), (4, 4, 1, 40), (5, 3, 1, 10), (6, 5, 1, 30),
  (7, 2, 1, 900), (8, 4, 1, 40), (9, 1, 1, 500), (10, 5, 1, 30), (11, 3, 1, 10);
