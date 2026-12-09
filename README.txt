MONIKA'S LITTLE CORNER — X LOGIN + SUPABASE

1) Upload the contents of this folder to your GitHub Pages repository.
2) config.js already contains your Supabase Project URL and Publishable key. The publishable key is intended for browser use; never put a service_role/secret key here.
3) In Supabase > SQL Editor > New query, run the complete supabase_setup.sql file.
4) In Supabase > Authentication > URL Configuration, set Site URL to:
   https://agatura.github.io/AngelinSneakers/
   Add this Redirect URL too:
   https://agatura.github.io/AngelinSneakers/**
5) In Supabase > Authentication > Sign In / Providers, make sure X is enabled and Client ID / Client Secret are saved.
6) In X Developer Portal, OAuth 2.0 redirect/callback URL must be the Supabase callback URL shown by Supabase (usually https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback).
7) Open the deployed site and sign in with YOUR X account once.
8) In Supabase > Authentication > Users, copy the UUID of your account.
9) In Supabase > SQL Editor, run this, replacing the placeholder with your UUID:
   update public.profiles set is_admin = true, can_post = true where id = 'YOUR-UUID';
10) Refresh the site. You should see the admin panel. Other users can sign in, but cannot publish until you enable Can publish next to their account.

IMPORTANT:
- The first user is NOT automatically made admin. You must manually promote your own account using step 9.
- Do not share X Client Secret, Supabase secret/service_role key, or database password. Never put them in GitHub files.
- Supabase OAuth provider name in this client is 'twitter' (Supabase's provider identifier for X/Twitter).
- Guestbook entries remain local to each visitor's browser in this version; blog posts are stored in Supabase and sync for everyone.
- Existing sample posts are displayed as examples in the page code only; new posts are stored in Supabase.
- The images folder is intentionally a placeholder. Add monika.jpg, test1.jpg, test2.jpg, test3.jpg and photo1.jpg through photo12.jpg as described in images/PUT_IMAGES_HERE.txt.

GUESTBOOK UPDATE: Visitors must sign in with X before posting a guestbook message. Messages are stored in Supabase and visible to everyone. Users can delete their own messages; the administrator can delete any message. If you already ran the older SQL setup, run the new guestbook table/policy section from supabase_setup.sql in SQL Editor.
