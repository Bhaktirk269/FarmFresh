-- Remove duplicate public.farmers rows per user_id (keeps newest by updated_at, then largest id).
-- Required before CREATE UNIQUE INDEX on farmers(user_id). Safe to run multiple times (no-op if no dups).

BEGIN;

CREATE TEMP TABLE farmers_user_id_dup_remap AS
WITH dups AS (
  SELECT user_id
  FROM public.farmers
  GROUP BY user_id
  HAVING COUNT(*) > 1
),
keeper AS (
  SELECT DISTINCT ON (f.user_id)
    f.user_id,
    f.id AS keep_id
  FROM public.farmers f
  INNER JOIN dups d ON d.user_id = f.user_id
  ORDER BY f.user_id, f.updated_at DESC NULLS LAST, f.id DESC
)
SELECT f.id AS old_farmer_id, k.keep_id AS new_farmer_id
FROM public.farmers f
INNER JOIN keeper k ON k.user_id = f.user_id
WHERE f.id <> k.keep_id;

-- prime_memberships has UNIQUE (consumer_id, farmer_id)
-- 1) Drop loser rows when the keeper row already exists for that consumer
DELETE FROM public.prime_memberships pm
USING farmers_user_id_dup_remap m
WHERE pm.farmer_id = m.old_farmer_id
  AND EXISTS (
    SELECT 1 FROM public.prime_memberships pm2
    WHERE pm2.consumer_id = pm.consumer_id
      AND pm2.farmer_id = m.new_farmer_id
  );

-- 2) Same consumer may have multiple memberships on different duplicate farmer rows; keep one per (consumer, keeper)
DELETE FROM public.prime_memberships pm
WHERE pm.id IN (
  SELECT id FROM (
    SELECT pm2.id,
      ROW_NUMBER() OVER (
        PARTITION BY pm2.consumer_id, m.new_farmer_id
        ORDER BY pm2.id
      ) AS rn
    FROM public.prime_memberships pm2
    INNER JOIN farmers_user_id_dup_remap m ON pm2.farmer_id = m.old_farmer_id
  ) z
  WHERE z.rn > 1
);

UPDATE public.products p
SET farmer_id = m.new_farmer_id
FROM farmers_user_id_dup_remap m
WHERE p.farmer_id = m.old_farmer_id;

UPDATE public.order_items oi
SET farmer_id = m.new_farmer_id
FROM farmers_user_id_dup_remap m
WHERE oi.farmer_id = m.old_farmer_id;

UPDATE public.enquiries e
SET farmer_id = m.new_farmer_id
FROM farmers_user_id_dup_remap m
WHERE e.farmer_id = m.old_farmer_id;

UPDATE public.farmer_feedback fb
SET farmer_id = m.new_farmer_id
FROM farmers_user_id_dup_remap m
WHERE fb.farmer_id = m.old_farmer_id;

UPDATE public.prime_memberships pm
SET farmer_id = m.new_farmer_id
FROM farmers_user_id_dup_remap m
WHERE pm.farmer_id = m.old_farmer_id;

UPDATE public.refund_requests rr
SET farmer_id = m.new_farmer_id
FROM farmers_user_id_dup_remap m
WHERE rr.farmer_id = m.old_farmer_id;

DELETE FROM public.farmers f
USING farmers_user_id_dup_remap m
WHERE f.id = m.old_farmer_id;

DROP TABLE farmers_user_id_dup_remap;

COMMIT;
