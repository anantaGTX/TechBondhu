alter table public.merchant_listings
    add column if not exists stock_checked_at timestamptz;
notify pgrst, 'reload schema';
