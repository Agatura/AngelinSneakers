let supabaseClient = null;
try {
  if (window.supabase && window.MONIKA_SUPABASE_URL && window.MONIKA_SUPABASE_ANON_KEY) {
    supabaseClient = window.supabase.createClient(window.MONIKA_SUPABASE_URL, window.MONIKA_SUPABASE_ANON_KEY);
  }
} catch (err) {
  console.error('Ошибка инициализации Supabase:', err);
}
const $ = (id) => document.getElementById(id);
let currentUser = null;
let currentProfile = null;
let posts = [];

const defaultPosts = [
  { id: 'welcome-2019', title: 'Небольшой привет от меня ♡', text: 'Добро пожаловать в мой личный уголок. Здесь я собираю стихи, заметки о музыке, идеи для новелл и всё, что дорого мне с 2019 года.', created_at: '2019-12-08T19:42:00Z', author_id: null, image_url: null, sample: true },
  { id: 'music-note', title: 'Между клавишами и кодом', text: 'Всем Приветик, я слабо разбираюсь в создании сайтов, но я бы хотела как-то связаться с другими людьми, если читаете ПРИВЕТ!!! Меня зовут Моникаи это моя страничка, это одно из первых моих интернет пространств, не судите строго #ЛОЛ #РЖУНИМАГУ!!!!', created_at: '2019-12-07T17:30:00Z', author_id: null, image_url: null, sample: true }
];

const ALLOWED_MONIKA_HANDLES = ['neforosov15100', 'agatu534930'];

function normalizeHandle(handle) {
  return String(handle || '').trim().replace(/^@+/, '').toLowerCase();
}

function isApprovedHandle(user, profile) {
  const meta = user?.user_metadata || {};
  const candidates = [
    profile?.username,
    meta.user_name,
    meta.preferred_username,
    meta.full_name,
    meta.name
  ].map(normalizeHandle);
  return candidates.some(h => h && ALLOWED_MONIKA_HANDLES.includes(h));
}

function setMessage(message, isError = false) {
  const el = $('authMessage');
  if (!el) {
    if (isError) console.error(message);
    return;
  }
  el.textContent = message;
  el.classList.toggle('error-text', isError);
}

function getDisplayName(user, profile) {
  const meta = user?.user_metadata || {};
  return profile?.username || meta.user_name || meta.preferred_username || meta.full_name || meta.name || user?.email || 'пользователь X';
}

function getAvatarUrl(user) {
  const meta = user?.user_metadata || {};
  return meta.avatar_url || meta.picture || null;
}

async function signIn() {
  if (!supabaseClient) {
    alert('Авторизация через X на GitHub требует настройки Supabase (URL/ключ и включённый провайдер X).');
    return;
  }
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: 'x',
    options: {
      redirectTo: window.location.origin + window.location.pathname,
      scopes: 'users.read tweet.read'
    }
  });
  if (error) setMessage('Не удалось начать вход через X: ' + error.message, true);
}

async function signOut() {
  const { error } = await supabaseClient.auth.signOut();
  if (error) setMessage('Ошибка при выходе: ' + error.message, true);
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

  const approvedByHandle = isApprovedHandle(currentUser, data || { username });

  if (!data && !error) {
    const insertRes = await supabaseClient
      .from('profiles')
      .insert({ id: currentUser.id, username, avatar_url, can_post: approvedByHandle })
      .select('id, username, avatar_url, can_post, is_admin')
      .single();
    data = insertRes.data;
    error = insertRes.error;
  } else if (data && (data.username !== username || data.avatar_url !== avatar_url || (approvedByHandle && !data.can_post))) {
    const patch = { username, avatar_url };
    if (approvedByHandle && !data.can_post) patch.can_post = true;
    const updateRes = await supabaseClient
      .from('profiles')
      .update(patch)
      .eq('id', currentUser.id)
      .select('id, username, avatar_url, can_post, is_admin')
      .single();
    if (!updateRes.error) data = updateRes.data;
  }

  if (error) {
    setMessage('Ошибка синхронизации профиля: ' + error.message, true);
    currentProfile = null;
    return;
  }
  currentProfile = data;
}

let refreshRunning = false, refreshQueued = false;
async function refreshSession() {
  if (refreshRunning) { refreshQueued = true; return; }
  refreshRunning = true;
  try {
    await refreshSessionInner();
  } finally {
    refreshRunning = false;
    if (refreshQueued) { refreshQueued = false; refreshSession(); }
  }
}

async function refreshSessionInner() {
  if (!supabaseClient) {
    renderAuth();
    renderGuestAuth();
    posts = defaultPosts;
    renderPosts();
    return;
  }
  const { data } = await supabaseClient.auth.getSession();
  currentUser = data.session?.user || null;
  await ensureProfile();
  renderAuth();
  renderGuestAuth();
  await loadPosts();
  await loadGuests();
  if (currentProfile?.is_admin) await loadMembers();
}

function canCurrentUserPost() {
  if (!currentUser) return false;
  return !!(currentProfile?.can_post || currentProfile?.is_admin || isApprovedHandle(currentUser, currentProfile));
}

function renderAuth() {
  const allowed = canCurrentUserPost();
  if ($('signOutBtn')) $('signOutBtn').hidden = !allowed;
  if ($('adminPanel')) $('adminPanel').hidden = !currentProfile?.is_admin;
  if ($('postForm')) $('postForm').hidden = !allowed;
  const loggedIn = !!currentUser;
  if ($('accountStatus')) {
    const who = '@' + String(getDisplayName(currentUser, currentProfile)).replace(/^@+/, '');
    $('accountStatus').textContent = !loggedIn
      ? 'Вы не вошли — вы гость.'
      : who + (currentProfile?.is_admin ? ' · админ' : allowed ? ' · пишет как Моника' : ' · гость');
  }
  if ($('accountSignIn')) $('accountSignIn').hidden = loggedIn;
  if ($('accountSignOut')) $('accountSignOut').hidden = !loggedIn;
}

async function loadPosts() {
  const { data, error } = await supabaseClient
    .from('posts')
    .select('id, title, body, image_url, created_at, author_id')
    .order('created_at', { ascending: false });

  if (error) {
    posts = defaultPosts;
    setMessage('База записей ещё не готова: ' + error.message, true);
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
    date.textContent = new Date(post.created_at).toLocaleString('ru-RU', {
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
      img.alt = post.title || 'Фото к записи';
      body.append(img);
    }

    const footer = document.createElement('div');
    footer.className = 'post-footer';
    const label = document.createElement('span');
    label.textContent = '♡ Автор: Моника';
    footer.append(label);

    const canDelete = !!currentUser && (currentProfile?.is_admin || post.author_id === currentUser.id);
    if (canDelete && !post.sample) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'delete-post';
      remove.textContent = 'Удалить ×';
      remove.addEventListener('click', async () => {
        if (!confirm('Удалить эту запись? Это действие нельзя отменить.')) return;
        const { error } = await supabaseClient.from('posts').delete().eq('id', post.id);
        if (error) alert('Не удалось удалить: ' + error.message);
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
  if (!file.type.startsWith('image/')) throw new Error('Выберите файл изображения.');
  if (file.size > 3 * 1024 * 1024) throw new Error('Размер изображения не должен превышать 3 МБ.');
  const ext = (file.name.split('.').pop() || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase();
  const path = `${currentUser.id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabaseClient.storage.from('post-images').upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw error;
  const { data } = supabaseClient.storage.from('post-images').getPublicUrl(path);
  return data.publicUrl;
}

$('postForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!canCurrentUserPost()) {
    return;
  }
  const title = $('postTitle').value.trim();
  const body = $('postText').value.trim();
  const file = $('postImage').files[0];
  if (!title || !body) return;

  const button = $('postForm').querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Публикую как Моника…';

  try {
    const image_url = await uploadPostImage(file);
    const { error } = await supabaseClient.from('posts').insert({ title, body, image_url, author_id: currentUser.id });
    if (error) throw error;
    $('postForm').reset();
    await loadPosts();
  } catch (error) {
    alert('Не удалось опубликовать: ' + error.message);
  } finally {
    button.disabled = false;
    button.textContent = 'Опубликовать запись ♡';
  }
});

async function loadMembers() {
  const box = $('membersList');
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('id, username, avatar_url, can_post, is_admin')
    .order('username');

  if (error) {
    box.replaceChildren(); box.textContent = 'Не удалось загрузить пользователей: ' + error.message;
    return;
  }
  if (!data?.length) {
    box.replaceChildren(); box.textContent = 'Зарегистрированных пользователей пока нет.';
    return;
  }

  const frag = document.createDocumentFragment();
  data.forEach(member => {
    const row = document.createElement('div');
    row.className = 'member-row';
    const name = document.createElement('span');
    name.textContent = `@${member.username || 'пользователь X'}` + (member.is_admin ? ' · АДМИН' : '');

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
        alert('Не удалось обновить право доступа: ' + updateError.message);
      }
    });

    label.append(checkbox, document.createTextNode(' Может писать как Моника'));
    row.append(name, label);
    frag.append(row);
  });
  box.replaceChildren(frag);
}

if ($('signInBtn')) $('signInBtn').addEventListener('click', signIn);
if ($('signOutBtn')) $('signOutBtn').addEventListener('click', signOut);
if ($('accountSignIn')) $('accountSignIn').addEventListener('click', signIn);
if ($('accountSignOut')) $('accountSignOut').addEventListener('click', signOut);
if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((_event, _session) => {
    setTimeout(refreshSession, 0);
  });
}

// Гостевая книга
function renderGuestAuth() {
  $('guestForm').hidden = !currentUser;
  $('guestAuthNotice').hidden = !!currentUser;
  if ($('guestSignedIn')) $('guestSignedIn').hidden = !currentUser;
  if (!currentUser) clearGuestReply();
  if ($('guestUserName') && currentUser) {
    $('guestUserName').textContent = '@' + String(getDisplayName(currentUser, currentProfile)).replace(/^@+/, '');
  }
}

let guestReplyTo = null;

function clearGuestReply() {
  guestReplyTo = null;
  if ($('guestReplyBox')) $('guestReplyBox').hidden = true;
}

function setGuestReply(entry) {
  const name = '@' + (entry.profiles?.username || 'пользователь X');
  guestReplyTo = entry.id;
  $('guestReplyText').textContent = `Ответ для ${name}: «${shortText(entry.message)}»`;
  $('guestReplyBox').hidden = false;
  const area = $('guestMessage');
  if (!area.value.trim()) area.value = name + ', ';
  $('guestForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
}

function shortText(text, max = 110) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max) + '…' : t;
}

async function loadGuests() {
  const box = $('guestEntries');
  const { data, error } = await supabaseClient
    .from('guestbook')
    .select('id, message, created_at, author_id, reply_to, profiles(username, avatar_url)')
    .order('created_at', { ascending: false });

  if (error) {
    box.replaceChildren(); box.textContent = 'Ошибка гостевой книги: ' + error.message;
    return;
  }

  if (!data?.length) {
    const empty = document.createElement('p');
    empty.className = 'soft';
    empty.textContent = 'Записей пока нет. Будьте первым! ♡';
    box.replaceChildren(empty);
    return;
  }

  const byId = new Map(data.map(e => [e.id, e]));
  const frag = document.createDocumentFragment();
  data.forEach(entry => {
    const item = document.createElement('div');
    item.className = 'guest-entry';
    item.id = 'guest-' + entry.id;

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
    name.textContent = `@${entry.profiles?.username || 'пользователь X'}`;
    authorWrap.append(name);

    const time = document.createElement('time');
    time.textContent = new Date(entry.created_at).toLocaleString('ru-RU', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    header.append(authorWrap, time);

    const message = document.createElement('p');
    message.textContent = entry.message;

    item.append(header);

    if (entry.reply_to) {
      const parent = byId.get(entry.reply_to);
      const quote = document.createElement(parent ? 'a' : 'div');
      quote.className = 'guest-quote';
      if (parent) {
        quote.href = '#guest-' + parent.id;
        quote.addEventListener('click', e => {
          e.preventDefault();
          const target = document.getElementById('guest-' + parent.id);
          if (!target) return;
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.classList.remove('flash');
          void target.offsetWidth;
          target.classList.add('flash');
        });
        quote.textContent = `↪ в ответ @${parent.profiles?.username || 'пользователь X'}: «${shortText(parent.message)}»`;
      } else {
        quote.textContent = '↪ в ответ на удалённое сообщение';
      }
      item.append(quote);
    }

    item.append(message);

    if (currentUser) {
      const reply = document.createElement('button');
      reply.type = 'button';
      reply.className = 'reply-guest';
      reply.textContent = '↩ Ответить';
      reply.addEventListener('click', () => setGuestReply(entry));
      item.append(reply);
    }

    if (currentUser && (currentUser.id === entry.author_id || currentProfile?.is_admin)) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'delete-guest';
      remove.textContent = 'Удалить ×';
      remove.addEventListener('click', async () => {
        if (!confirm('Удалить эту запись из гостевой книги?')) return;
        const { error: deleteError } = await supabaseClient.from('guestbook').delete().eq('id', entry.id);
        if (deleteError) alert('Не удалось удалить: ' + deleteError.message);
        else await loadGuests();
      });
      item.append(remove);
    }

    frag.append(item);
  });
  box.replaceChildren(frag);
}

$('guestSignInBtn').addEventListener('click', signIn);
if ($('guestReplyCancel')) $('guestReplyCancel').addEventListener('click', clearGuestReply);
if ($('guestSignOutBtn')) $('guestSignOutBtn').addEventListener('click', signOut);

$('guestForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!currentUser) return alert('Сначала войдите через X.');
  const message = $('guestMessage').value.trim();
  if (!message) return;

  const button = $('guestForm').querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Отправляю…';

  try {
    await ensureProfile();
    const row = { author_id: currentUser.id, message };
    if (guestReplyTo) row.reply_to = guestReplyTo;
    const { error } = await supabaseClient.from('guestbook').insert(row);
    if (error) throw error;
    $('guestForm').reset();
    clearGuestReply();
    await loadGuests();
  } catch (error) {
    alert('Не удалось сохранить запись: ' + error.message);
  } finally {
    button.disabled = false;
    button.textContent = 'Оставить запись ♥';
  }
});

// Рандомный трек из списка Spotify
const monikaTracks = [
  { title: 'Трек #1 в Spotify', url: 'https://open.spotify.com/track/2kcIpczCfISk5Rc9cCDWtS?si=19bef10a2b5949e6' },
  { title: 'Трек #2 в Spotify', url: 'https://open.spotify.com/track/543V3ywc0wkCGOW2vFeyFT?si=86132814e16e455e' },
  { title: 'Трек #3 в Spotify', url: 'https://open.spotify.com/track/7yw1bKP87Dm7sghpML4vCg?si=58e173387d9c490e' },
  { title: 'Трек #4 в Spotify', url: 'https://open.spotify.com/track/5jib643FzfmJkxlTyzc67N?si=26f531be16844cf5' },
  { title: 'Трек #5 в Spotify', url: 'https://open.spotify.com/track/0ie9KAfKtPjqwdPDDZ8l6t?si=420256b27d7d4e46' },
  { title: 'Трек #6 в Spotify', url: 'https://open.spotify.com/track/4bJygwUKrRgq1stlNXcgMg?si=d4278f63c0784bb9' },
  { title: 'Трек #7 в Spotify', url: 'https://open.spotify.com/track/1IAtShkPcFnvYQPp6Rfv3Q?si=456fd7f80cec4cb7' },
  { title: 'Трек #8 в Spotify', url: 'https://open.spotify.com/track/3MjUtNVVq3C8Fn0MP3zhXa?si=a8de37b3691d49ab' },
  { title: 'Трек #9 в Spotify', url: 'https://open.spotify.com/track/14eJC7KDoLDXcmLxj1E4V6?si=38b11469dbfc456d' },
  { title: 'Трек #10 в Spotify', url: 'https://open.spotify.com/track/4IjiY0sShCYUEEoOSEwsgY?si=2fe32fe7d61b482b' },
  { title: 'Трек #11 в Spotify', url: 'https://open.spotify.com/track/4ueLEzq2XMLQJHD3sitbNA?si=76c988580dfa4b31' },
  { title: 'Трек #12 в Spotify', url: 'https://open.spotify.com/track/0Ooumv9fPKubna7qQlK9Xq?si=6a28f69ea9c74108' },
  { title: 'Трек #13 в Spotify', url: 'https://open.spotify.com/track/4iRg9tHDgmRPvv56IC46Pl?si=771277cfe3e54555' },
  { title: 'Трек #14 в Spotify', url: 'https://open.spotify.com/track/3DNRdudZ2SstnDCVKFdXxG?si=f932fb9d1f124d7a' },
  { title: 'Трек #15 в Spotify', url: 'https://open.spotify.com/track/3zLTPuucd3e6TxZnu2dlVS?si=674edbca4e0d40db' },
  { title: 'Трек #16 в Spotify', url: 'https://open.spotify.com/track/2ygeBLTP9uu3OW3VTulD8N?si=12def2d055c245b1' },
  { title: 'Трек #17 в Spotify', url: 'https://open.spotify.com/track/5p3xMIHQ6YoAIaSgZeOkNa?si=91bbba87fd0d42f4' },
  { title: 'Трек #18 в Spotify', url: 'https://open.spotify.com/track/5OJCtnMqWmeGzkTJE3mpYr?si=581c553e3b544c3a' },
  { title: 'Трек #19 в Spotify', url: 'https://open.spotify.com/track/2MSgFefjK0T7Iwjvr3OKqV?si=f6a702569dcb4c07' },
  { title: 'Трек #20 в Spotify', url: 'https://open.spotify.com/track/6a0G8hYEyxqvEkebVLU5VK?si=c51de802edf44233' },
  { title: 'Трек #21 в Spotify', url: 'https://open.spotify.com/track/2A8g4brfM2DG9tS2BbcrHM?si=67860e6294184b9a' },
  { title: 'Трек #22 в Spotify', url: 'https://open.spotify.com/track/3ty4jnVIJ9My8ZnXFMc0Fg?si=47427970396746a7' }
];

function setRandomMonikaTrack() {
  const link = $('randomTrackLink');
  if (!link || !monikaTracks.length) return;
  const pick = monikaTracks[Math.floor(Math.random() * monikaTracks.length)];
  link.textContent = pick.title;
  link.href = pick.url;
}

setRandomMonikaTrack();

// Просмотр картинок на весь экран (кроме баннера и аватарки)
function openLightbox(src, captionText) {
  const lightbox = $('lightbox');
  $('lightboxImg').src = src;
  $('lightboxImg').alt = captionText || '';
  $('lightboxCaption').textContent = captionText || '';
  $('lightboxCaption').hidden = !captionText;
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  const lightbox = $('lightbox');
  lightbox.hidden = true;
  $('lightboxImg').src = '';
  document.body.style.overflow = '';
}

document.addEventListener('click', event => {
  const img = event.target.closest('.test-grid img, .gallery img, .post-body img');
  if (img) {
    const figureCaption = img.closest('figure')?.querySelector('figcaption')?.textContent?.trim();
    openLightbox(img.src, figureCaption || img.alt || '');
    return;
  }
  if (event.target === $('lightbox') || event.target === $('lightboxClose')) {
    closeLightbox();
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('lightbox').hidden) {
    closeLightbox();
  }
});

const tokyoAnchorDate = new Date();
const tokyoAnchorParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
}).formatToParts(tokyoAnchorDate);

const getPart = (parts, type) => Number(parts.find(p => p.type === type)?.value || 0);
const tokyoAnchorEpochMs = Date.UTC(
  getPart(tokyoAnchorParts, 'year'),
  getPart(tokyoAnchorParts, 'month') - 1,
  getPart(tokyoAnchorParts, 'day'),
  getPart(tokyoAnchorParts, 'hour'),
  getPart(tokyoAnchorParts, 'minute'),
  getPart(tokyoAnchorParts, 'second')
);
const realAnchorMs = Date.now();
const JAVA_TIME_FACTOR = 0.25; // замедление в 4 раза

function updateClock() {
  const elapsedRealMs = Date.now() - realAnchorMs;
  const slowTokyoDate = new Date(tokyoAnchorEpochMs + elapsedRealMs * JAVA_TIME_FACTOR);

  $('clock').textContent = slowTokyoDate.toLocaleTimeString('ru-RU', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  $('date').textContent =
    'время в Java · ' +
    slowTokyoDate.toLocaleDateString('ru-RU', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
}
updateClock();
setInterval(updateClock, 250);
refreshSession();
