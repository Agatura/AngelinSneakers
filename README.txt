MONIKA'S LITTLE CORNER — X LOGIN + SUPABASE

1) Upload the contents of this folder to your GitHub Pages repository (replace existing files).
2) config.js already contains your Supabase Project URL and Publishable key.
3) In Supabase > SQL Editor > New query, paste and run the complete supabase_setup.sql file.
4) In Supabase > Authentication > URL Configuration, set Site URL to:
   https://agatura.github.io/AngelinSneakers/
   Add this Redirect URL too:
   https://agatura.github.io/AngelinSneakers/**
5) Open the deployed site and sign in with YOUR X account once.
6) In Supabase > Authentication > Users, copy the UUID of your account.
7) In Supabase > SQL Editor, run this, replacing the placeholder with your UUID:
   update public.profiles set is_admin = true, can_post = true where id = 'YOUR-UUID';
8) Refresh the site (Ctrl+Shift+R). You should see the admin panel. Other users can sign in and write in the guestbook, while only users with "Can post as Monika" enabled can publish diary entries as Monika.
