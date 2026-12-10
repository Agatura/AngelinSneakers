УГОЛОК МОНИКИ — ВХОД ЧЕРЕЗ X + SUPABASE

1) Загрузите файлы из этой папки в ваш репозиторий GitHub Pages (заменив существующие).
2) В config.js уже указаны ваш Supabase Project URL и Publishable-ключ.
3) В Supabase > SQL Editor > New query вставьте и выполните полностью файл supabase_setup.sql.
4) В Supabase > Authentication > URL Configuration укажите Site URL:
   https://agatura.github.io/AngelinSneakers/
   И добавьте Redirect URL:
   https://agatura.github.io/AngelinSneakers/**
5) Откройте опубликованный сайт и один раз войдите через свой аккаунт X.
6) В Supabase > Authentication > Users скопируйте UUID вашего аккаунта.
7) В Supabase > SQL Editor выполните запрос, подставив свой UUID:
   update public.profiles set is_admin = true, can_post = true where id = 'YOUR-UUID';
8) Обновите страницу сайта (Ctrl+Shift+R). Появится панель управления. Другие пользователи смогут входить и писать в гостевую книгу, а публиковать записи в дневник от лица Моники смогут только аккаунты с включённым правом «Может писать как Моника».
