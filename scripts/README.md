# Scripts

Place repeatable maintenance commands here, such as OpenAPI client generation, catalog imports, and test-data preparation. One-off business logic should not live in this directory.

## Listing candidate import

Validate the researched Bangladesh CPU and motherboard listing CSV without
writing to the database:

```powershell
python scripts/import_listing_candidates.py
```

After applying `202611070002_listing_match_pipeline.sql`, review the merchant
list and then stage the rows with the backend service-role environment:

```powershell
python scripts/import_listing_candidates.py --apply --create-merchants
```

Dry-run is the default. Applying the import writes only to the private
`merchant_listing_candidates` and `product_match_candidates` staging tables.
It never promotes a row to the public `merchant_listings` table and never
auto-approves a match derived from the research CSV.

## Canonical product import

Validate the official-source CPU and motherboard manifest:

```powershell
python scripts/import_canonical_products.py
```

Import its deterministic brands, products, sockets, and specifications:

```powershell
python scripts/import_canonical_products.py --apply
```

The manifest accepts only configured manufacturer domains for specification
sources. Shop pages remain price/listing evidence only. Re-running the import
updates the same deterministic product and specification records.

## Product-match review

List pending private proposals:

```powershell
python scripts/review_product_matches.py list
```

After manually comparing the canonical model and retailer URL, record a
decision with an auditable reviewer ID:

```powershell
python scripts/review_product_matches.py approve <match-uuid> --reviewed-by <user-id> --yes
python scripts/review_product_matches.py reject <match-uuid> --reviewed-by <user-id> --yes
```

Approval atomically creates or updates `merchant_listings`, writes
`price_history` only for a new or changed price, marks competing proposals as
rejected, and links the staged candidate to the promoted listing. Unpriced
candidates cannot be approved.

## Automatic deterministic promotion

Preview or apply automatic promotion for priced, exact normalized-model
matches at 95% confidence or higher:

```powershell
python scripts/auto_promote_matches.py
python scripts/auto_promote_matches.py --apply
```

This is the normal listing path. Manual review remains only as a fallback for
ambiguous title-only matches. The browser reads promoted offers from FastAPI;
it does not scrape retailer sites directly.

## PC Builder stock refresh

Apply migration `202612210001_stock_checked_at.sql` before deploying the API.
From `src/backend`, with the virtual environment active and the backend
Supabase credentials configured, preview with:

```powershell
python -m app.workers.stock_refresh
```

Add `--apply` to save results or `--apply --repeat` to run every six hours
while the process is running. Use `--exclude www.ultratech.com.bd` to skip
a shop. The worker skips checks less than one hour old, respects robots
rules, and reads explicit product availability for configured hosts only.
It leaves prices and price history untouched. Unconfirmed results do not
overwrite the last successful observation. After 24 hours, the API treats
stock as unverified and the builder hides the offer.
## Processor store images

To preview the current retailer photos during local development, run from
`src/backend` in the virtual environment:

```powershell
python -m app.workers.processor_images --preview ../../docs/research/processor-images-review.jsonl
```

Refresh the PC Builder in Next.js development mode. Previews are cached by
slug in the ignored `src/frontend/.processor-previews/` folder. Move a
preview out of that folder to restore the catalog photo or fetch a changed
image on the next run. Previewing writes no database or approval records.
Production continues to use the catalog photos.

From `src/backend` with the backend environment active, run
`python -m app.workers.processor_images --report candidates.jsonl` after
importing and matching listings. This reads active CPU offers from the
configured Supabase database. Use a new report filename for each run.
Use `--include-existing` for replacements and `--slug amd-ryzen-5-5600` to
limit processing to one model. Discovery reads pages only.

The initial review file is `docs/research/processor-images-review.jsonl`.
Open each page and image to verify the model, packaging and photo quality.
Check reuse rights and record the permission or license reference in
`permission` for cleared photos only. Blank entries are skipped. The
worker checks headings and filenames, but cannot verify the actual pixels
or licensing. Review the i5-10500 bundle particularly carefully.

Running the following command with blank permissions creates a local
`.review.html` page next to the input file. Open it in a browser, check
the photos and enter permission references for cleared replacements.
Download the reviewed file and run the same command with its path after
`--apply`. Only reviewed entries will be published.

```powershell
python -m app.workers.processor_images --include-existing --apply ../../docs/research/processor-images-review.jsonl
```

The importer checks the active listing and image URL again, writes a
versioned WebP to `src/frontend/public/products/cpu/store/`, then updates
`products.image_url`. Keep the files with the frontend deployment. Existing
files remain available for rollback using the previous URL printed on apply.
Reimporting the canonical manifest preserves these store URLs. No periodic
image fetching is required.
