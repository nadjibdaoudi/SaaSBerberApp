-- Remove the shared demo looks that were copied into existing shops when the
-- per-shop gallery was introduced. Each shop must now own its own uploaded
-- looks from Settings > Style Gallery; Arwah must not show shared demo looks.
delete from public.shop_style_looks
where image1_url like 'https://arwahthafef.vercel.app/src/assets/images/%'
   or image2_url like 'https://arwahthafef.vercel.app/src/assets/images/%'
   or image3_url like 'https://arwahthafef.vercel.app/src/assets/images/%';
