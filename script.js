const supabaseClient = window.supabase.createClient(window.MONIKA_SUPABASE_URL, window.MONIKA_SUPABASE_ANON_KEY);
const $ = (id) => document.getElementById(id);
let currentUser = null;
let currentProfile = null;
let posts = [];

const defaultPosts = [
  { id: 'welcome-2017', title: 'A little hello from me ♡', text: 'Hi there! Thank you for visiting my page. I thought it would be nice to have a little corner where I can collect thoughts, photos and things I love. If we have something in common, do say hello!', created_at: '2017-12-08T19:42:00Z', author_id: null, image_url: null, sample: true },
  { id: 'music-note', title: "Today's little thought", text: "I've been listening to music and writing in my notebook today. It's funny how one song can make an ordinary afternoon feel special. What's everyone listening to lately? ♪", created_at: '2017-12-07T17:30:00Z', author_id: null, image_url: null, sample: true }
];

function setMessage(message, isError = false) {
  $('authMessage').textContent = message;
  $('authMessage').classList.toggle('error-text', isError);
}

function getDisplayName(user, profile) {
  const meta = user?.user_metadata || {};
  return profile?.username || meta.user_name || meta.preferred_username || meta.full_name || meta.name || user?.email || 'X user';
}

function getAvatarUrl(user) {
  const meta = user?.user_metadata || {};
  return meta.avatar_url || meta.picture || null;
}

async function signIn() {
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: 'x',
    options: {
      redirectTo: window.location.origin + window.location.pathname,
      scopes: 'users.read tweet.read'
    }
  });
  if (error) setMessage('Could not start X sign-in: ' + error.message, true);
}

async function signOut() {
  const { error } = await supabaseClient.auth.signOut();
  if (error) setMessage('Sign out failed: ' + error.message, true);
  await refreshSession();
}

async function ensureProfile() {
  if (!currentUser) {
    currentProfile = null;
    return;
  }

  const username = getDisplayName(currentUser, null);
  const avatar_url = getAvatarUrl(currentUser);

  let { data, error } = await supabaseClient
    .from('profiles')
    .select('id, username, avatar_url, can_post, is_admin')
    .eq('id', currentUser.id)
    .maybeSingle();

  if (!data && !error) {
    const insertRes = await supabaseClient
      .from('profiles')
      .insert({ id: currentUser.id, username, avatar_url })
      .select('id, username, avatar_url, can_post, is_admin')
      .single();
    data = insertRes.data;
    error = insertRes.error;
  } else if (data && (data.username !== username || data.avatar_url !== avatar_url)) {
    const updateRes = await supabaseClient
      .from('profiles')
      .update({ username, avatar_url })
      .eq('id', currentUser.id)
      .select('id, username, avatar_url, can_post, is_admin')
      .single();
    if (!updateRes.error) data = updateRes.data;
  }

  if (error) {
    setMessage('Profile sync error: ' + error.message, true);
    currentProfile = null;
    return;
  }
  currentProfile = data;
}

async function refreshSession() {
  const { data } = await supabaseClient.auth.getSession();
  currentUser = data.session?.user || null;
  await ensureProfile();
  renderAuth();
  renderGuestAuth();
  await loadPosts();
  await loadGuests();
  if (currentProfile?.is_admin) await loadMembers();
}

function renderAuth() {
  $('signInBtn').hidden = !!currentUser;
  $('signOutBtn').hidden = !currentUser;
  $('authIdentity').textContent = currentUser
    ? `Signed in as @${getDisplayName(currentUser, currentProfile)}`
    : 'You are browsing as a guest.';
  $('adminPanel').hidden = !currentProfile?.is_admin;

  const allowed = !!(currentProfile?.can_post || currentProfile?.is_admin);
  $('postForm').hidden = !allowed;
  $('postPermission').hidden = allowed;

  if (!currentUser) {
    setMessage('Sign in with X to leave a note in the guestbook.');
  } else if (currentProfile?.is_admin) {
    setMessage('Administrator mode: you can post as Monika and manage permissions.');
  } else if (currentProfile?.can_post) {
    setMessage('You have special permission to write entries as Monika ♡');
  } else {
    setMessage('Signed in! You can write in the guestbook below, but only Monika can post diary entries.');
  }
}

async function loadPosts() {
  const { data, error } = await supabaseClient
    .from('posts')
    .select('id, title, body, image_url, created_at, author_id')
    .order('created_at', { ascending: false });

  if (error) {
    posts = defaultPosts;
    setMessage('Posts database is not ready yet: ' + error.message, true);
  } else {
    posts = data?.length ? data : defaultPosts;
  }
  renderPosts();
}

function renderPosts() {
  const box = $('postsContainer');
  box.replaceChildren();

  posts.forEach(post => {
    const article = document.createElement('article');
    article.className = 'post';

    const header = document.createElement('div');
    header.className = 'post-header';
    const title = document.createElement('h3');
    title.textContent = post.title;
    const date = document.createElement('time');
    date.textContent = new Date(post.created_at).toLocaleString([], {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    header.append(title, date);

    const body = document.createElement('div');
    body.className = 'post-body';
    const paragraph = document.createElement('p');
    paragraph.textContent = post.body ?? post.text ?? '';
    body.append(paragraph);

    const imageUrl = post.image_url || post.image;
    if (imageUrl) {
      const img = document.createElement('img');
      img.src = imageUrl;
      img.alt = 'Photo attached to this entry';
      body.append(img);
    }

    const footer = document.createElement('div');
    footer.className = 'post-footer';
    const label = document.createElement('span');
    label.textContent = '♡ Posted by Monika';
    footer.append(label);

    const canDelete = !!currentUser && (currentProfile?.is_admin || post.author_id === currentUser.id);
    if (canDelete && !post.sample) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'delete-post';
      remove.textContent = 'Delete ×';
      remove.addEventListener('click', async () => {
        if (!confirm('Delete this entry? This cannot be undone.')) return;
        const { error } = await supabaseClient.from('posts').delete().eq('id', post.id);
        if (error) alert('Could not delete: ' + error.message);
        else await loadPosts();
      });
      footer.append(remove);
    }

    article.append(header, body, footer);
    box.append(article);
  });
}

async function uploadPostImage(file) {
  if (!file) return null;
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  if (file.size > 3 * 1024 * 1024) throw new Error('Please choose an image smaller than 3 MB.');
  const ext = (file.name.split('.').pop() || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const path = `${currentUser.id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabaseClient.storage.from('post-images').upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw error;
  const { data } = supabaseClient.storage.from('post-images').getPublicUrl(path);
  return data.publicUrl;
}

$('postForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!currentUser || !(currentProfile?.can_post || currentProfile?.is_admin)) {
    return alert('Only Monika can publish diary entries.');
  }
  const title = $('postTitle').value.trim();
  const body = $('postText').value.trim();
  const file = $('postImage').files[0];
  if (!title || !body) return;

  const button = $('postForm').querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Publishing as Monika…';

  try {
    const image_url = await uploadPostImage(file);
    const { error } = await supabaseClient.from('posts').insert({ title, body, image_url, author_id: currentUser.id });
    if (error) throw error;
    $('postForm').reset();
    await loadPosts();
  } catch (error) {
    alert('Could not publish: ' + error.message);
  } finally {
    button.disabled = false;
    button.textContent = 'Publish entry ♡';
  }
});

async function loadMembers() {
  const box = $('membersList');
  box.replaceChildren();
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('id, username, avatar_url, can_post, is_admin')
    .order('username');

  if (error) {
    box.textContent = 'Could not load members: ' + error.message;
    return;
  }
  if (!data?.length) {
    box.textContent = 'No registered members yet.';
    return;
  }

  data.forEach(member => {
    const row = document.createElement('div');
    row.className = 'member-row';
    const name = document.createElement('span');
    name.textContent = `@${member.username || 'X user'}` + (member.is_admin ? ' · ADMIN' : '');

    const label = document.createElement('label');
    label.className = 'permission-toggle';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = !!member.can_post;
    checkbox.disabled = member.is_admin;

    checkbox.addEventListener('change', async () => {
      const { error: updateError } = await supabaseClient
        .from('profiles')
        .update({ can_post: checkbox.checked })
        .eq('id', member.id);
      if (updateError) {
        checkbox.checked = !checkbox.checked;
        alert('Permission update failed: ' + updateError.message);
      }
    });

    label.append(checkbox, document.createTextNode(' Can post as Monika'));
    row.append(name, label);
    box.append(row);
  });
}

$('signInBtn').addEventListener('click', signIn);
$('signOutBtn').addEventListener('click', signOut);
supabaseClient.auth.onAuthStateChange((_event, _session) => {
  setTimeout(refreshSession, 0);
});

// Guestbook
function renderGuestAuth() {
  $('guestForm').hidden = !currentUser;
  $('guestAuthNotice').hidden = !!currentUser;
}

async function loadGuests() {
  const box = $('guestEntries');
  box.replaceChildren();

  const { data, error } = await supabaseClient
    .from('guestbook')
    .select('id, message, created_at, author_id, profiles(username, avatar_url)')
    .order('created_at', { ascending: false });

  if (error) {
    box.textContent = 'Guestbook error: ' + error.message;
    return;
  }

  if (!data?.length) {
    const empty = document.createElement('p');
    empty.className = 'soft';
    empty.textContent = 'No messages yet. Be the first to say hi! ♡';
    box.append(empty);
    return;
  }

  data.forEach(entry => {
    const item = document.createElement('div');
    item.className = 'guest-entry';

    const header = document.createElement('div');
    header.className = 'guest-entry-header';

    const authorWrap = document.createElement('div');
    authorWrap.className = 'guest-author';

    if (entry.profiles?.avatar_url) {
      const avatar = document.createElement('img');
      avatar.src = entry.profiles.avatar_url;
      avatar.alt = '';
      avatar.className = 'guest-avatar';
      authorWrap.append(avatar);
    }

    const name = document.createElement('b');
    name.textContent = `@${entry.profiles?.username || 'X user'}`;
    authorWrap.append(name);

    const time = document.createElement('time');
    time.textContent = new Date(entry.created_at).toLocaleString([], {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    header.append(authorWrap, time);

    const message = document.createElement('p');
    message.textContent = entry.message;

    item.append(header, message);

    if (currentUser && (currentUser.id === entry.author_id || currentProfile?.is_admin)) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'delete-guest';
      remove.textContent = 'Delete ×';
      remove.addEventListener('click', async () => {
        if (!confirm('Delete this guestbook message?')) return;
        const { error: deleteError } = await supabaseClient.from('guestbook').delete().eq('id', entry.id);
        if (deleteError) alert('Could not delete: ' + deleteError.message);
        else await loadGuests();
      });
      item.append(remove);
    }

    box.append(item);
  });
}

$('guestSignInBtn').addEventListener('click', signIn);

$('guestForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!currentUser) return alert('Please sign in with X first.');
  const message = $('guestMessage').value.trim();
  if (!message) return;

  const button = $('guestForm').querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Signing…';

  try {
    await ensureProfile();
    const { error } = await supabaseClient.from('guestbook').insert({ author_id: currentUser.id, message });
    if (error) throw error;
    $('guestForm').reset();
    await loadGuests();
  } catch (error) {
    alert('Could not sign guestbook: ' + error.message);
  } finally {
    button.disabled = false;
    button.textContent = 'Sign guestbook ♥';
  }
});

function updateClock() {
  const now = new Date();
  $('clock').textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('date').textContent = now.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}
updateClock();
setInterval(updateClock, 1000);
refreshSession();
