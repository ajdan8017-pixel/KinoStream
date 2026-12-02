import {spawn, spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SPRING_HOST = '127.0.0.1';
const SPRING_PORT = 8081;
const PROXY_PORT = 3000;
const LIBRARY_DIR = path.resolve(__dirname, 'library');
const JAR_PATH = path.resolve(LIBRARY_DIR, 'target', 'cinema-rental-1.0.0.jar');
const CSS_PATH = path.resolve(LIBRARY_DIR, 'src', 'main', 'resources', 'static', 'css', 'style.css');

function isPortOpen(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(500);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

function hasJavaAndJar(): boolean {
  if (!fs.existsSync(JAR_PATH)) {
    return false;
  }
  const check = spawnSync('java', ['-version'], {stdio: 'ignore'});
  return check.status === 0;
}

function isHttpsRequest(req: http.IncomingMessage): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '');
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const origin = String(req.headers.origin || '');
  const referer = String(req.headers.referer || '');
  return (
    forwardedProto === 'https' ||
    origin.startsWith('https://') ||
    referer.startsWith('https://') ||
    /\.run\.app$/i.test(forwardedHost.split(':')[0])
  );
}

function rewriteSetCookie(cookies: string[] | string | undefined, isHttps: boolean): string[] | undefined {
  if (!cookies) return undefined;
  const list = Array.isArray(cookies) ? cookies : [cookies];
  if (!isHttps) return list;
  return list.map((cookie) => {
    let updated = cookie.replace(/;\s*(SameSite|Secure|Partitioned)(=[^;]*)?/gi, '');
    updated += '; Secure; SameSite=None; Partitioned';
    return updated;
  });
}

async function startSpringProxy() {
  const alreadyUp = await isPortOpen(SPRING_PORT, SPRING_HOST);
  if (!alreadyUp) {
    console.log(`[proxy] Starting Spring Boot JAR on port ${SPRING_PORT}: ${JAR_PATH}`);
    const child = spawn('java', ['-jar', JAR_PATH, `--server.port=${SPRING_PORT}`], {
      cwd: LIBRARY_DIR,
      stdio: 'inherit',
    });

    child.on('error', (err) => {
      console.error('[proxy] Failed to start Spring Boot:', err);
    });

    child.on('exit', (code) => {
      console.error(`[proxy] Spring Boot process exited with code ${code}`);
    });

    process.on('SIGTERM', () => child.kill('SIGTERM'));
    process.on('SIGINT', () => child.kill('SIGINT'));

    // Wait briefly up to 15s for Tomcat to bind so initial preview requests do not fail
    for (let i = 0; i < 30; i++) {
      if (await isPortOpen(SPRING_PORT, SPRING_HOST)) break;
      await new Promise((r) => setTimeout(r, 500));
    }
  } else {
    console.log(`[proxy] Spring Boot is already listening on ${SPRING_HOST}:${SPRING_PORT}`);
  }

  const server = http.createServer((req, res) => {
    const isHttps = isHttpsRequest(req);
    const forwardedHost = String(req.headers['x-forwarded-host'] || '');

    const headers: http.OutgoingHttpHeaders = {...req.headers};
    headers.host = `${SPRING_HOST}:${SPRING_PORT}`;
    if (forwardedHost && !/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(forwardedHost)) {
      headers['x-forwarded-host'] = forwardedHost;
    } else if (req.headers.host && !/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.host)) {
      headers['x-forwarded-host'] = req.headers.host;
    } else {
      delete headers['x-forwarded-host'];
    }
    headers['x-forwarded-proto'] = isHttps ? 'https' : String(req.headers['x-forwarded-proto'] || 'http');

    const proxyReq = http.request(
      {
        hostname: SPRING_HOST,
        port: SPRING_PORT,
        path: req.url,
        method: req.method,
        headers,
      },
      (proxyRes) => {
        const responseHeaders: http.OutgoingHttpHeaders = {...proxyRes.headers};

        if (typeof responseHeaders.location === 'string') {
          try {
            const parsed = new URL(responseHeaders.location, 'http://localhost');
            if (
              /^(127\.0\.0\.1|localhost)$/i.test(parsed.hostname) ||
              (forwardedHost && parsed.host.toLowerCase() === forwardedHost.toLowerCase()) ||
              /\.run\.app$/i.test(parsed.hostname)
            ) {
              responseHeaders.location = `${parsed.pathname}${parsed.search}${parsed.hash}` || '/';
            }
          } catch {
            // Keep relative location as-is
          }
        }

        const rewrittenCookies = rewriteSetCookie(responseHeaders['set-cookie'], isHttps);
        if (rewrittenCookies) {
          responseHeaders['set-cookie'] = rewrittenCookies;
        }

        res.writeHead(proxyRes.statusCode || 502, responseHeaders);
        proxyRes.pipe(res, {end: true});
      }
    );

    proxyReq.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(503, {'Content-Type': 'text/html; charset=utf-8'});
        res.end(
          `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta http-equiv="refresh" content="2"><title>KinoStream — Запуск</title></head><body style="background:#141414;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;"><div style="text-align:center;"><h2>Запуск Spring Boot сервера KinoStream...</h2><p style="color:#b3b3b3;">Страница обновится автоматически через пару секунд.</p></div></body></html>`
        );
      }
    });

    req.pipe(proxyReq, {end: true});
  });

  server.listen(PROXY_PORT, '0.0.0.0', () => {
    console.log(`[proxy] Listening on http://0.0.0.0:${PROXY_PORT} -> http://${SPRING_HOST}:${SPRING_PORT}`);
  });
}

// Fallback Express server in case container restarted without Java/Maven preinstalled
function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function startFallbackExpress() {
  console.log('[fallback] Java or JAR missing after container reset — starting KinoStream Express fallback on port 3000');

  interface MovieRec {
    id: number;
    title: string;
    genre: string;
    releaseYear: number;
    durationMinutes: number;
    rating: number;
    director: string;
    description: string;
    posterUrl: string;
    backdropUrl: string;
    trailerUrl: string;
    rentPrice: number;
    buyPrice: number;
    popular: boolean;
    newRelease: boolean;
    featured: boolean;
  }

  interface UserRec {
    id: number;
    username: string;
    email: string;
    passwordHash: string;
    role: 'USER' | 'ADMIN';
  }

  interface OrderItemRec {
    movieId: number;
    movieTitle: string;
    posterUrl: string;
    purchaseType: 'RENT' | 'BUY';
    quantity: number;
    unitPrice: number;
  }

  interface OrderRec {
    id: number;
    username: string;
    customerName: string;
    customerEmail: string;
    paymentMethod: string;
    status: string;
    createdAt: string;
    totalAmount: number;
    items: OrderItemRec[];
  }

  interface SessionRec {
    username?: string;
    cart: Record<number, number>;
    cartTypes: Record<number, 'RENT' | 'BUY'>;
    flashSuccess?: string;
    flashError?: string;
  }

  let nextMovieId = 11;
  let nextUserId = 3;
  let nextOrderId = 2;

  const users: UserRec[] = [
    {id: 1, username: 'admin', email: 'admin@kinostream.local', passwordHash: hashPassword('admin123'), role: 'ADMIN'},
    {id: 2, username: 'user', email: 'user@kinostream.local', passwordHash: hashPassword('user123'), role: 'USER'},
  ];

  const movies: MovieRec[] = [
    {id: 1, title: 'Дюна: Часть вторая', genre: 'Фантастика', releaseYear: 2024, durationMinutes: 166, rating: 8.8, director: 'Дени Вильнёв', description: 'Пол Атрейдес объединяется с Чани и фременами, чтобы отомстить заговорщикам, уничтожившим его семью.', posterUrl: 'https://picsum.photos/seed/dune2/400/600', backdropUrl: 'https://picsum.photos/seed/dune2-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/Way9Dexny3w', rentPrice: 249, buyPrice: 599, popular: true, newRelease: true, featured: true},
    {id: 2, title: 'Интерстеллар', genre: 'Фантастика', releaseYear: 2014, durationMinutes: 169, rating: 9.0, director: 'Кристофер Нолан', description: 'Когда засуха приводит человечество к кризису, команда исследователей отправляется через червоточину в поисках новой планеты.', posterUrl: 'https://picsum.photos/seed/interstellar/400/600', backdropUrl: 'https://picsum.photos/seed/interstellar-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/zSWdZVtXT7E', rentPrice: 199, buyPrice: 499, popular: true, newRelease: false, featured: false},
    {id: 3, title: 'Оппенгеймер', genre: 'Драма', releaseYear: 2023, durationMinutes: 180, rating: 8.6, director: 'Кристофер Нолан', description: 'История американского физика-теоретика Роберта Оппенгеймера и Манхэттенского проекта.', posterUrl: 'https://picsum.photos/seed/oppenheimer/400/600', backdropUrl: 'https://picsum.photos/seed/oppenheimer-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/uYPbbksJxIg', rentPrice: 229, buyPrice: 549, popular: true, newRelease: true, featured: false},
    {id: 4, title: 'Джон Уик 4', genre: 'Боевик', releaseYear: 2023, durationMinutes: 169, rating: 8.2, director: 'Чад Стахелски', description: 'Джон Уик находит способ одержать победу над Правлением Кланов и сражается с новым могущественным врагом.', posterUrl: 'https://picsum.photos/seed/johnwick4/400/600', backdropUrl: 'https://picsum.photos/seed/johnwick4-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/qEVUtrk8_B4', rentPrice: 199, buyPrice: 479, popular: true, newRelease: false, featured: false},
    {id: 5, title: 'Начало', genre: 'Триллер', releaseYear: 2010, durationMinutes: 148, rating: 8.9, director: 'Кристофер Нолан', description: 'Кобб — талантливый вор в искусстве извлечения секретов из глубин подсознания во время сна.', posterUrl: 'https://picsum.photos/seed/inception/400/600', backdropUrl: 'https://picsum.photos/seed/inception-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/YoHD9XEInc0', rentPrice: 179, buyPrice: 449, popular: true, newRelease: false, featured: false},
    {id: 6, title: 'Джентльмены', genre: 'Боевик', releaseYear: 2019, durationMinutes: 113, rating: 8.6, director: 'Гай Ричи', description: 'Выпускник Оксфорда пытается продать свою империю в Лондоне, что запускает цепочку интриг и шантажа.', posterUrl: 'https://picsum.photos/seed/gentlemen/400/600', backdropUrl: 'https://picsum.photos/seed/gentlemen-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/Ify9S7hj480', rentPrice: 169, buyPrice: 429, popular: true, newRelease: false, featured: false},
    {id: 7, title: 'Головоломка 2', genre: 'Анимация', releaseYear: 2024, durationMinutes: 96, rating: 8.1, director: 'Келси Манн', description: 'Головной отдел сознания повзрослевшей Райли пополняется новыми эмоциями: Тревожностью, Завистью и Смущением.', posterUrl: 'https://picsum.photos/seed/insideout2/400/600', backdropUrl: 'https://picsum.photos/seed/insideout2-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/LEjhY15eCx0', rentPrice: 249, buyPrice: 599, popular: false, newRelease: true, featured: false},
    {id: 8, title: 'Бегущий по лезвию 2049', genre: 'Фантастика', releaseYear: 2017, durationMinutes: 164, rating: 8.3, director: 'Дени Вильнёв', description: 'Офицер полиции Кей раскрывает тайну и отправляется на поиски пропавшего Рика Декарда.', posterUrl: 'https://picsum.photos/seed/bladerunner2049/400/600', backdropUrl: 'https://picsum.photos/seed/bladerunner2049-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/gCcx85zbxz4', rentPrice: 189, buyPrice: 459, popular: false, newRelease: false, featured: false},
    {id: 9, title: 'Достать ножи', genre: 'Триллер', releaseYear: 2019, durationMinutes: 130, rating: 8.1, director: 'Райан Джонсон', description: 'За расследование загадочной смерти автора детективов берётся эксцентричный сыщик Бенуа Блан.', posterUrl: 'https://picsum.photos/seed/knivesout/400/600', backdropUrl: 'https://picsum.photos/seed/knivesout-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/qGqiHJTsRkQ', rentPrice: 159, buyPrice: 399, popular: false, newRelease: true, featured: false},
    {id: 10, title: 'Гранд Будапешт', genre: 'Комедия', releaseYear: 2014, durationMinutes: 99, rating: 8.1, director: 'Уэс Андерсон', description: 'Приключения легендарного консьержа Густава и портье Зеро в европейском отеле.', posterUrl: 'https://picsum.photos/seed/budapest/400/600', backdropUrl: 'https://picsum.photos/seed/budapest-bg/1400/700', trailerUrl: 'https://www.youtube.com/embed/1Fg5iWmQjwk', rentPrice: 149, buyPrice: 379, popular: false, newRelease: true, featured: false},
  ];

  const orders: OrderRec[] = [
    {
      id: 1,
      username: 'user',
      customerName: 'Александр Смирнов',
      customerEmail: 'user@kinostream.local',
      paymentMethod: 'Банковская карта',
      status: 'ОПЛАЧЕН',
      createdAt: '28.11.2026 14:30',
      totalAmount: 748,
      items: [
        {movieId: 1, movieTitle: 'Дюна: Часть вторая', posterUrl: movies[0].posterUrl, purchaseType: 'RENT', quantity: 1, unitPrice: 249},
        {movieId: 2, movieTitle: 'Интерстеллар', posterUrl: movies[1].posterUrl, purchaseType: 'BUY', quantity: 1, unitPrice: 499},
      ],
    },
  ];

  const sessions = new Map<string, SessionRec>();

  const app = express();
  app.use(express.urlencoded({extended: true}));

  function getSession(req: express.Request, res: express.Response): SessionRec {
    const cookieHeader = req.headers.cookie || '';
    const match = cookieHeader.match(/KS_SID=([a-f0-9]+)/);
    let sid = match?.[1];
    if (!sid || !sessions.has(sid)) {
      sid = crypto.randomBytes(16).toString('hex');
      sessions.set(sid, {cart: {}, cartTypes: {}});
      const isHttps = isHttpsRequest(req);
      res.setHeader(
        'Set-Cookie',
        `KS_SID=${sid}; Path=/; HttpOnly${isHttps ? '; Secure; SameSite=None; Partitioned' : ''}`
      );
    }
    return sessions.get(sid)!;
  }

  function currentUser(session: SessionRec): UserRec | null {
    return session.username ? users.find((u) => u.username === session.username) || null : null;
  }

  function renderPage(title: string, session: SessionRec, bodyHtml: string): string {
    const user = currentUser(session);
    const cartCount = Object.keys(session.cart).length;
    const flashSuccess = session.flashSuccess;
    const flashError = session.flashError;
    session.flashSuccess = undefined;
    session.flashError = undefined;

    return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>${escapeHtml(title)} — KinoStream</title>
  <link rel="stylesheet" href="/css/style.css"/>
</head>
<body>
<header class="navbar">
  <div class="container navbar-inner">
    <a href="/" class="brand"><span class="brand-mark">KINO</span><span class="brand-accent">STREAM</span></a>
    <nav class="nav-links">
      <a href="/" class="nav-link">Главная</a>
      <a href="/movies" class="nav-link">Каталог</a>
      <a href="/cart" class="nav-link nav-cart">Корзина ${cartCount > 0 ? `<span class="cart-badge">${cartCount}</span>` : ''}</a>
      ${user ? `<a href="/orders" class="nav-link">Мои заказы</a>` : ''}
      ${user?.role === 'ADMIN' ? `<a href="/admin" class="nav-link nav-admin">Админ-панель</a>` : ''}
    </nav>
    <div class="nav-actions">
      <form action="/movies" method="get" class="nav-search">
        <input type="text" name="query" placeholder="Поиск фильмов..."/>
        <button type="submit">Найти</button>
      </form>
      ${
        user
          ? `<div class="user-menu"><span class="user-badge">${escapeHtml(user.username)}</span><form action="/logout" method="post" class="inline-form"><button type="submit" class="btn btn-outline btn-sm">Выйти</button></form></div>`
          : `<div class="auth-buttons"><a href="/login" class="btn btn-outline btn-sm">Войти</a><a href="/register" class="btn btn-primary btn-sm">Регистрация</a></div>`
      }
    </div>
  </div>
</header>
<div class="container alerts-wrapper">
  ${flashSuccess ? `<div class="alert alert-success">${escapeHtml(flashSuccess)}</div>` : ''}
  ${flashError ? `<div class="alert alert-error">${escapeHtml(flashError)}</div>` : ''}
</div>
${bodyHtml}
<footer class="footer">
  <div class="container footer-inner">
    <div><span class="brand-mark">KINO</span><span class="brand-accent">STREAM</span><p class="footer-note">Онлайн-кинотеатр и сервис видеопроката.</p></div>
    <div class="footer-links"><a href="/">Главная</a><a href="/movies">Каталог</a><a href="/cart">Корзина</a><a href="/orders">Мои заказы</a></div>
  </div>
</footer>
</body>
</html>`;
  }

  function movieCardHtml(m: MovieRec, redirectTo: string): string {
    return `<article class="movie-card">
      <a href="/movies/${m.id}" class="poster-wrap">
        <img src="${escapeHtml(m.posterUrl)}" alt="${escapeHtml(m.title)}" class="movie-poster"/>
        <span class="card-rating">★ ${m.rating.toFixed(1)}</span>
        <span class="card-badge">${escapeHtml(m.genre)}</span>
      </a>
      <div class="movie-card-body">
        <a href="/movies/${m.id}" class="movie-title">${escapeHtml(m.title)}</a>
        <div class="movie-meta"><span>${m.releaseYear}</span><span>•</span><span>${m.durationMinutes} мин</span></div>
        <div class="movie-prices"><span>Аренда: <strong>${m.rentPrice.toFixed(2)} ₽</strong></span><span>Покупка: <strong>${m.buyPrice.toFixed(2)} ₽</strong></span></div>
        <div class="card-actions">
          <form action="/cart/add/${m.id}" method="post" class="inline-form"><input type="hidden" name="type" value="RENT"/><input type="hidden" name="redirect" value="${escapeHtml(redirectTo)}"/><button type="submit" class="btn btn-primary btn-sm full-width">В корзину</button></form>
          <a href="/movies/${m.id}" class="btn btn-outline btn-sm">Детали</a>
        </div>
      </div>
    </article>`;
  }

  app.get('/css/style.css', (_req, res) => {
    res.type('text/css; charset=utf-8').sendFile(CSS_PATH);
  });

  app.get('/', (req, res) => {
    const session = getSession(req, res);
    const featured = movies.find((m) => m.featured) || movies[0];
    const genres = Array.from(new Set(movies.map((m) => m.genre))).sort();
    const popular = movies.filter((m) => m.popular);
    const newest = movies.filter((m) => m.newRelease);

    const body = `<main>
      ${
        featured
          ? `<section class="hero" style="background-image: linear-gradient(90deg, rgba(20,20,20,0.96) 0%, rgba(20,20,20,0.75) 55%, rgba(20,20,20,0.35) 100%), url(${escapeHtml(featured.backdropUrl)});">
              <div class="container hero-content">
                <span class="hero-tag">Выбор редакции</span>
                <h1 class="hero-title">${escapeHtml(featured.title)}</h1>
                <div class="hero-meta"><span class="rating-pill">★ ${featured.rating.toFixed(1)}</span><span>${featured.releaseYear}</span><span>${escapeHtml(featured.genre)}</span><span>${featured.durationMinutes} мин.</span></div>
                <p class="hero-description">${escapeHtml(featured.description)}</p>
                <div class="hero-actions">
                  <form action="/cart/add/${featured.id}" method="post" class="inline-form"><input type="hidden" name="type" value="RENT"/><input type="hidden" name="redirect" value="/cart"/><button type="submit" class="btn btn-primary btn-lg">Арендовать за ${featured.rentPrice.toFixed(2)} ₽</button></form>
                  <a href="/movies/${featured.id}" class="btn btn-secondary btn-lg">Подробнее и трейлер</a>
                </div>
              </div>
            </section>`
          : ''
      }
      <section class="container section">
        <div class="section-header"><h2>Жанры</h2><a href="/movies" class="section-link">Весь каталог →</a></div>
        <div class="genre-strip"><a href="/movies" class="genre-chip active">Все фильмы</a>${genres.map((g) => `<a href="/movies?genre=${encodeURIComponent(g)}" class="genre-chip">${escapeHtml(g)}</a>`).join('')}</div>
      </section>
      <section class="container section">
        <div class="section-header"><h2>Популярное сейчас</h2><a href="/movies" class="section-link">Смотреть все →</a></div>
        <div class="movie-grid">${popular.map((m) => movieCardHtml(m, '/')).join('')}</div>
      </section>
      <section class="container section">
        <div class="section-header"><h2>Новинки проката</h2><a href="/movies" class="section-link">Смотреть все →</a></div>
        <div class="movie-grid">${newest.map((m) => movieCardHtml(m, '/')).join('')}</div>
      </section>
    </main>`;
    res.send(renderPage('Главная', session, body));
  });

  app.get('/movies', (req, res) => {
    const session = getSession(req, res);
    const query = String(req.query.query || '').trim().toLowerCase();
    const genre = String(req.query.genre || '').trim();
    const genres = Array.from(new Set(movies.map((m) => m.genre))).sort();
    const filtered = movies.filter(
      (m) =>
        (!genre || m.genre.toLowerCase() === genre.toLowerCase()) &&
        (!query || m.title.toLowerCase().includes(query) || m.director.toLowerCase().includes(query))
    );

    const body = `<main class="container page-content">
      <div class="catalog-header"><div><h1>Каталог фильмов</h1><p class="subtitle">Выбирайте фильмы в HD и 4K для аренды или покупки.</p></div></div>
      <form action="/movies" method="get" class="filter-bar">
        <div class="filter-group filter-grow"><label for="query">Поиск</label><input id="query" type="text" name="query" value="${escapeHtml(req.query.query || '')}" placeholder="Например: Дюна, Нолан..."/></div>
        <div class="filter-group"><label for="genre">Жанр</label><select id="genre" name="genre"><option value="">Все жанры</option>${genres.map((g) => `<option value="${escapeHtml(g)}" ${g === genre ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('')}</select></div>
        <div class="filter-actions"><button type="submit" class="btn btn-primary">Применить</button><a href="/movies" class="btn btn-outline">Сбросить</a></div>
      </form>
      ${
        filtered.length === 0
          ? `<div class="empty-state"><h3>Фильмы не найдены</h3><a href="/movies" class="btn btn-primary">Показать весь каталог</a></div>`
          : `<div class="movie-grid">${filtered.map((m) => movieCardHtml(m, '/movies')).join('')}</div>`
      }
    </main>`;
    res.send(renderPage('Каталог фильмов', session, body));
  });

  app.get('/movies/:id', (req, res) => {
    const session = getSession(req, res);
    const movie = movies.find((m) => m.id === Number(req.params.id));
    if (!movie) return res.redirect('/movies');
    const related = movies.filter((m) => m.genre === movie.genre && m.id !== movie.id).slice(0, 4);

    const body = `<main class="container page-content">
      <a href="/movies" class="back-link">← Назад в каталог</a>
      <section class="detail-layout">
        <div class="detail-poster-col"><img src="${escapeHtml(movie.posterUrl)}" alt="${escapeHtml(movie.title)}" class="detail-poster"/></div>
        <div class="detail-info-col">
          <div class="detail-badges"><span class="rating-pill">★ ${movie.rating.toFixed(1)}</span><span class="tag-pill">${escapeHtml(movie.genre)}</span><span class="tag-pill">${movie.releaseYear} г.</span><span class="tag-pill">${movie.durationMinutes} мин.</span></div>
          <h1 class="detail-title">${escapeHtml(movie.title)}</h1>
          <p class="detail-director">Режиссёр: <strong>${escapeHtml(movie.director)}</strong></p>
          <p class="detail-description">${escapeHtml(movie.description)}</p>
          <div class="detail-purchase-box">
            <div class="purchase-option"><div><h3>Аренда на 48 часов</h3><p>Просмотр в течение двух суток</p></div><form action="/cart/add/${movie.id}" method="post"><input type="hidden" name="type" value="RENT"/><input type="hidden" name="redirect" value="/movies/${movie.id}"/><button type="submit" class="btn btn-secondary btn-lg">Арендовать за ${movie.rentPrice.toFixed(2)} ₽</button></form></div>
            <div class="purchase-option"><div><h3>Покупка навсегда</h3><p>Останется в коллекции без ограничений</p></div><form action="/cart/add/${movie.id}" method="post"><input type="hidden" name="type" value="BUY"/><input type="hidden" name="redirect" value="/movies/${movie.id}"/><button type="submit" class="btn btn-primary btn-lg">Купить за ${movie.buyPrice.toFixed(2)} ₽</button></form></div>
          </div>
        </div>
      </section>
      <section class="section"><div class="section-header"><h2>Трейлер</h2></div><div class="trailer-wrapper"><iframe src="${escapeHtml(movie.trailerUrl)}" allowfullscreen></iframe></div></section>
      ${related.length ? `<section class="section"><div class="section-header"><h2>Похожие фильмы</h2></div><div class="movie-grid">${related.map((m) => movieCardHtml(m, `/movies/${movie.id}`)).join('')}</div></section>` : ''}
    </main>`;
    res.send(renderPage(movie.title, session, body));
  });

  app.post('/cart/add/:id', (req, res) => {
    const session = getSession(req, res);
    const id = Number(req.params.id);
    const movie = movies.find((m) => m.id === id);
    if (!movie) return res.redirect('/movies');
    const type = req.body.type === 'BUY' ? 'BUY' : 'RENT';
    session.cart[id] = (session.cart[id] || 0) + 1;
    session.cartTypes[id] = type;
    session.flashSuccess = `Фильм «${movie.title}» (${type === 'BUY' ? 'Покупка' : 'Аренда'}) добавлен в корзину.`;
    const redirect = String(req.body.redirect || '/cart');
    res.redirect(redirect.startsWith('/') ? redirect : '/cart');
  });

  app.post('/cart/update/:id', (req, res) => {
    const session = getSession(req, res);
    const id = Number(req.params.id);
    const qty = Number(req.body.quantity || 0);
    if (qty <= 0) {
      delete session.cart[id];
      delete session.cartTypes[id];
    } else {
      session.cart[id] = Math.min(qty, 10);
      if (req.body.type === 'BUY' || req.body.type === 'RENT') {
        session.cartTypes[id] = req.body.type;
      }
    }
    res.redirect('/cart');
  });

  app.post('/cart/remove/:id', (req, res) => {
    const session = getSession(req, res);
    const id = Number(req.params.id);
    delete session.cart[id];
    delete session.cartTypes[id];
    res.redirect('/cart');
  });

  app.post('/cart/clear', (req, res) => {
    const session = getSession(req, res);
    session.cart = {};
    session.cartTypes = {};
    res.redirect('/cart');
  });

  app.get('/cart', (req, res) => {
    const session = getSession(req, res);
    const lines = Object.entries(session.cart)
      .map(([idStr, qty]) => {
        const movie = movies.find((m) => m.id === Number(idStr));
        if (!movie || qty <= 0) return null;
        const type = session.cartTypes[movie.id] === 'BUY' ? 'BUY' : 'RENT';
        const unitPrice = type === 'BUY' ? movie.buyPrice : movie.rentPrice;
        return {movie, type, qty, unitPrice, lineTotal: unitPrice * qty};
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const totalAmount = lines.reduce((acc, l) => acc + l.lineTotal, 0);
    const totalCount = lines.reduce((acc, l) => acc + l.qty, 0);

    const body = `<main class="container page-content">
      <div class="section-header"><h1>Корзина</h1>${lines.length ? `<form action="/cart/clear" method="post"><button type="submit" class="btn btn-outline btn-sm">Очистить корзину</button></form>` : ''}</div>
      ${
        lines.length === 0
          ? `<div class="empty-state"><h3>Корзина пока пуста</h3><a href="/movies" class="btn btn-primary">Перейти в каталог</a></div>`
          : `<div class="cart-layout">
              <div class="cart-list">${lines
                .map(
                  (l) => `<div class="cart-item">
                    <img src="${escapeHtml(l.movie.posterUrl)}" alt="${escapeHtml(l.movie.title)}" class="cart-poster"/>
                    <div class="cart-item-info"><a href="/movies/${l.movie.id}" class="movie-title">${escapeHtml(l.movie.title)}</a><p class="cart-price-unit">Цена: ${l.unitPrice.toFixed(2)} ₽</p></div>
                    <form action="/cart/update/${l.movie.id}" method="post" class="cart-controls">
                      <select name="type"><option value="RENT" ${l.type === 'RENT' ? 'selected' : ''}>Аренда 48 ч.</option><option value="BUY" ${l.type === 'BUY' ? 'selected' : ''}>Покупка навсегда</option></select>
                      <input type="number" name="quantity" min="1" max="10" value="${l.qty}"/>
                      <button type="submit" class="btn btn-outline btn-sm">Обновить</button>
                    </form>
                    <div class="cart-line-total"><strong>${l.lineTotal.toFixed(2)} ₽</strong><form action="/cart/remove/${l.movie.id}" method="post"><button type="submit" class="btn btn-danger btn-sm">Удалить</button></form></div>
                  </div>`
                )
                .join('')}</div>
              <aside class="cart-summary">
                <h2>Итого по заказу</h2>
                <div class="summary-row"><span>Позиций</span><span>${totalCount}</span></div>
                <div class="summary-row summary-total"><span>К оплате</span><span>${totalAmount.toFixed(2)} ₽</span></div>
                <a href="/checkout" class="btn btn-primary btn-lg full-width">Оформить заказ</a>
                <a href="/movies" class="btn btn-outline full-width">Продолжить выбор</a>
              </aside>
            </div>`
      }
    </main>`;
    res.send(renderPage('Корзина', session, body));
  });

  app.get('/login', (req, res) => {
    const session = getSession(req, res);
    const hasErr = req.query.error !== undefined;
    const body = `<main class="container auth-page">
      <div class="panel-card auth-card">
        <h1>Вход в аккаунт</h1>
        <p class="subtitle">Войдите, чтобы оформлять заказы и смотреть историю покупок.</p>
        ${hasErr ? `<div class="alert alert-error">Неверный логин или пароль.</div>` : ''}
        <form action="/login" method="post" class="form-stack">
          <div class="form-group"><label for="username">Логин</label><input id="username" type="text" name="username" required placeholder="user"/></div>
          <div class="form-group"><label for="password">Пароль</label><input id="password" type="password" name="password" required placeholder="••••••"/></div>
          <button type="submit" class="btn btn-primary btn-lg full-width">Войти</button>
        </form>
        <div class="demo-credentials"><p><strong>Демо-доступы:</strong></p><p>Пользователь: <code>user</code> / <code>user123</code></p><p>Администратор: <code>admin</code> / <code>admin123</code></p></div>
        <p class="auth-switch">Нет аккаунта? <a href="/register">Зарегистрироваться</a></p>
      </div>
    </main>`;
    res.send(renderPage('Вход', session, body));
  });

  app.post('/login', (req, res) => {
    const session = getSession(req, res);
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const user = users.find((u) => u.username === username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.redirect('/login?error');
    }
    session.username = user.username;
    res.redirect('/');
  });

  app.post('/logout', (req, res) => {
    const session = getSession(req, res);
    session.username = undefined;
    res.redirect('/');
  });

  app.get('/register', (req, res) => {
    const session = getSession(req, res);
    const body = `<main class="container auth-page">
      <div class="panel-card auth-card">
        <h1>Создать аккаунт</h1>
        <form action="/register" method="post" class="form-stack">
          <div class="form-group"><label for="username">Логин</label><input id="username" type="text" name="username" required minlength="3"/></div>
          <div class="form-group"><label for="email">Email</label><input id="email" type="email" name="email" required/></div>
          <div class="form-group"><label for="password">Пароль</label><input id="password" type="password" name="password" required minlength="6"/></div>
          <div class="form-group"><label for="confirmPassword">Повторите пароль</label><input id="confirmPassword" type="password" name="confirmPassword" required/></div>
          <button type="submit" class="btn btn-primary btn-lg full-width">Зарегистрироваться</button>
        </form>
        <p class="auth-switch">Уже есть аккаунт? <a href="/login">Войти</a></p>
      </div>
    </main>`;
    res.send(renderPage('Регистрация', session, body));
  });

  app.post('/register', (req, res) => {
    const session = getSession(req, res);
    const username = String(req.body.username || '').trim();
    const email = String(req.body.email || '').trim();
    const password = String(req.body.password || '');
    const confirm = String(req.body.confirmPassword || '');
    if (username.length < 3 || password.length < 6 || password !== confirm) {
      session.flashError = 'Проверьте корректность полей и совпадение паролей.';
      return res.redirect('/register');
    }
    if (users.some((u) => u.username === username || u.email === email)) {
      session.flashError = 'Пользователь с таким логином или email уже существует.';
      return res.redirect('/register');
    }
    users.push({id: nextUserId++, username, email, passwordHash: hashPassword(password), role: 'USER'});
    session.flashSuccess = 'Регистрация прошла успешно! Войдите под своим логином.';
    res.redirect('/login');
  });

  app.get('/checkout', (req, res) => {
    const session = getSession(req, res);
    const user = currentUser(session);
    if (!user) return res.redirect('/login');
    const lines = Object.entries(session.cart)
      .map(([idStr, qty]) => {
        const movie = movies.find((m) => m.id === Number(idStr));
        if (!movie || qty <= 0) return null;
        const type = session.cartTypes[movie.id] === 'BUY' ? 'BUY' : 'RENT';
        const unitPrice = type === 'BUY' ? movie.buyPrice : movie.rentPrice;
        return {movie, type, qty, unitPrice, lineTotal: unitPrice * qty};
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    if (lines.length === 0) return res.redirect('/cart');
    const total = lines.reduce((a, b) => a + b.lineTotal, 0);

    const body = `<main class="container page-content"><h1>Оформление заказа</h1>
      <div class="cart-layout">
        <form action="/checkout" method="post" class="panel-card form-stack">
          <div class="form-group"><label>Имя и фамилия</label><input type="text" name="customerName" value="${escapeHtml(user.username)}" required/></div>
          <div class="form-group"><label>Email</label><input type="email" name="customerEmail" value="${escapeHtml(user.email)}" required/></div>
          <div class="form-group"><label>Способ оплаты</label><select name="paymentMethod"><option value="Банковская карта">Банковская карта</option><option value="СБП">СБП</option></select></div>
          <button type="submit" class="btn btn-primary btn-lg full-width">Оплатить ${total.toFixed(2)} ₽</button>
        </form>
        <aside class="cart-summary"><h2>Ваш заказ</h2><div class="summary-row summary-total"><span>Итого</span><span>${total.toFixed(2)} ₽</span></div></aside>
      </div></main>`;
    res.send(renderPage('Оформление заказа', session, body));
  });

  app.post('/checkout', (req, res) => {
    const session = getSession(req, res);
    const user = currentUser(session);
    if (!user) return res.redirect('/login');
    const items: OrderItemRec[] = [];
    let total = 0;
    for (const [idStr, qty] of Object.entries(session.cart)) {
      const movie = movies.find((m) => m.id === Number(idStr));
      if (!movie || qty <= 0) continue;
      const type = session.cartTypes[movie.id] === 'BUY' ? 'BUY' : 'RENT';
      const unitPrice = type === 'BUY' ? movie.buyPrice : movie.rentPrice;
      items.push({movieId: movie.id, movieTitle: movie.title, posterUrl: movie.posterUrl, purchaseType: type, quantity: qty, unitPrice});
      total += unitPrice * qty;
    }
    if (!items.length) return res.redirect('/cart');
    const order: OrderRec = {
      id: nextOrderId++,
      username: user.username,
      customerName: String(req.body.customerName || user.username),
      customerEmail: String(req.body.customerEmail || user.email),
      paymentMethod: String(req.body.paymentMethod || 'Банковская карта'),
      status: 'ОПЛАЧЕН',
      createdAt: new Date().toLocaleString('ru-RU'),
      totalAmount: total,
      items,
    };
    orders.unshift(order);
    session.cart = {};
    session.cartTypes = {};
    session.flashSuccess = `Заказ №${order.id} успешно оформлен!`;
    res.redirect('/orders');
  });

  app.get('/orders', (req, res) => {
    const session = getSession(req, res);
    const user = currentUser(session);
    if (!user) return res.redirect('/login');
    const userOrders = orders.filter((o) => o.username === user.username);
    const body = `<main class="container page-content"><h1>Мои заказы</h1>
      ${
        userOrders.length === 0
          ? `<div class="empty-state"><h3>У вас пока нет заказов</h3><a href="/movies" class="btn btn-primary">Открыть каталог</a></div>`
          : `<div class="orders-list">${userOrders
              .map(
                (o) => `<article class="panel-card order-card">
                  <div class="order-header"><div><h3>Заказ №${o.id}</h3><span class="muted-small">${escapeHtml(o.createdAt)} • ${escapeHtml(o.paymentMethod)}</span></div><div class="order-header-right"><span class="status-badge">${escapeHtml(o.status)}</span><strong class="order-total">${o.totalAmount.toFixed(2)} ₽</strong></div></div>
                  <div class="order-items-grid">${o.items.map((it) => `<div class="order-item-chip"><img src="${escapeHtml(it.posterUrl)}" alt="${escapeHtml(it.movieTitle)}"/><div><a href="/movies/${it.movieId}" class="movie-title">${escapeHtml(it.movieTitle)}</a><div class="muted-small">${it.purchaseType === 'BUY' ? 'Покупка' : 'Аренда'} • ${it.quantity} шт. × ${it.unitPrice.toFixed(2)} ₽</div></div></div>`).join('')}</div>
                </article>`
              )
              .join('')}</div>`
      }</main>`;
    res.send(renderPage('Мои заказы', session, body));
  });

  app.get('/admin', (req, res) => {
    const session = getSession(req, res);
    const user = currentUser(session);
    if (!user) return res.redirect('/login');
    if (user.role !== 'ADMIN') return res.status(403).send('Доступ запрещён');
    const editMovie = req.query.editId ? movies.find((m) => m.id === Number(req.query.editId)) : undefined;

    const body = `<main class="container page-content">
      <div class="section-header"><h1>Панель администратора</h1>${editMovie ? `<a href="/admin" class="btn btn-outline btn-sm">Отменить редактирование</a>` : ''}</div>
      <section class="panel-card admin-form-card">
        <h2>${editMovie ? 'Редактировать фильм' : 'Добавить новый фильм'}</h2>
        <form action="/admin/movies/save" method="post" class="admin-grid-form">
          <input type="hidden" name="id" value="${editMovie ? editMovie.id : ''}"/>
          <div class="form-group"><label>Название *</label><input type="text" name="title" required value="${escapeHtml(editMovie?.title || '')}"/></div>
          <div class="form-group"><label>Жанр *</label><input type="text" name="genre" required value="${escapeHtml(editMovie?.genre || '')}"/></div>
          <div class="form-group"><label>Режиссёр *</label><input type="text" name="director" required value="${escapeHtml(editMovie?.director || '')}"/></div>
          <div class="form-group"><label>Год выпуска *</label><input type="number" name="releaseYear" required value="${editMovie?.releaseYear || 2024}"/></div>
          <div class="form-group"><label>Длительность (мин) *</label><input type="number" name="durationMinutes" required value="${editMovie?.durationMinutes || 120}"/></div>
          <div class="form-group"><label>Рейтинг *</label><input type="number" step="0.1" name="rating" required value="${editMovie?.rating || 8.0}"/></div>
          <div class="form-group"><label>Цена аренды (₽) *</label><input type="number" step="0.01" name="rentPrice" required value="${editMovie?.rentPrice || 199}"/></div>
          <div class="form-group"><label>Цена покупки (₽) *</label><input type="number" step="0.01" name="buyPrice" required value="${editMovie?.buyPrice || 499}"/></div>
          <div class="form-group span-2"><label>URL постера *</label><input type="text" name="posterUrl" required value="${escapeHtml(editMovie?.posterUrl || 'https://picsum.photos/seed/newmovie/400/600')}"/></div>
          <div class="form-group span-2"><label>URL трейлера *</label><input type="text" name="trailerUrl" required value="${escapeHtml(editMovie?.trailerUrl || 'https://www.youtube.com/embed/dQw4w9WgXcQ')}"/></div>
          <div class="form-group span-2"><label>Описание *</label><textarea rows="3" name="description" required>${escapeHtml(editMovie?.description || '')}</textarea></div>
          <div class="span-2"><button type="submit" class="btn btn-primary btn-lg">${editMovie ? 'Сохранить изменения' : 'Добавить фильм'}</button></div>
        </form>
      </section>
      <section class="section">
        <div class="section-header"><h2>Фильмы в каталоге (${movies.length})</h2></div>
        <div class="table-wrapper panel-card"><table class="data-table"><thead><tr><th>ID</th><th>Название</th><th>Жанр</th><th>Год</th><th>Цена</th><th>Действия</th></tr></thead><tbody>
          ${movies
            .map(
              (m) => `<tr><td>${m.id}</td><td>${escapeHtml(m.title)}</td><td>${escapeHtml(m.genre)}</td><td>${m.releaseYear}</td><td>${m.rentPrice} ₽ / ${m.buyPrice} ₽</td><td><div class="table-actions"><a href="/admin?editId=${m.id}" class="btn btn-outline btn-sm">Изменить</a><form action="/admin/movies/delete/${m.id}" method="post" class="inline-form"><button type="submit" class="btn btn-danger btn-sm">Удалить</button></form></div></td></tr>`
            )
            .join('')}
        </tbody></table></div>
      </section>
    </main>`;
    res.send(renderPage('Админ-панель', session, body));
  });

  app.post('/admin/movies/save', (req, res) => {
    const session = getSession(req, res);
    const user = currentUser(session);
    if (!user || user.role !== 'ADMIN') return res.status(403).send('Доступ запрещён');
    const id = req.body.id ? Number(req.body.id) : null;
    const movieData: MovieRec = {
      id: id || nextMovieId++,
      title: String(req.body.title || 'Без названия'),
      genre: String(req.body.genre || 'Драма'),
      director: String(req.body.director || 'Не указан'),
      releaseYear: Number(req.body.releaseYear || 2024),
      durationMinutes: Number(req.body.durationMinutes || 120),
      rating: Number(req.body.rating || 8.0),
      rentPrice: Number(req.body.rentPrice || 199),
      buyPrice: Number(req.body.buyPrice || 499),
      posterUrl: String(req.body.posterUrl || 'https://picsum.photos/seed/newmovie/400/600'),
      backdropUrl: String(req.body.posterUrl || 'https://picsum.photos/seed/newmovie/1400/700'),
      trailerUrl: String(req.body.trailerUrl || 'https://www.youtube.com/embed/dQw4w9WgXcQ'),
      description: String(req.body.description || ''),
      popular: false,
      newRelease: true,
      featured: false,
    };
    const idx = movies.findIndex((m) => m.id === movieData.id);
    if (idx >= 0) {
      movies[idx] = {...movies[idx], ...movieData};
      session.flashSuccess = `Фильм «${movieData.title}» обновлён.`;
    } else {
      movies.unshift(movieData);
      session.flashSuccess = `Фильм «${movieData.title}» добавлен.`;
    }
    res.redirect('/admin');
  });

  app.post('/admin/movies/delete/:id', (req, res) => {
    const session = getSession(req, res);
    const user = currentUser(session);
    if (!user || user.role !== 'ADMIN') return res.status(403).send('Доступ запрещён');
    const id = Number(req.params.id);
    const idx = movies.findIndex((m) => m.id === id);
    if (idx >= 0) movies.splice(idx, 1);
    session.flashSuccess = 'Фильм удалён.';
    res.redirect('/admin');
  });

  app.listen(PROXY_PORT, '0.0.0.0', () => {
    console.log(`[fallback] KinoStream Express fallback listening on http://0.0.0.0:${PROXY_PORT}`);
  });
}

if (hasJavaAndJar()) {
  startSpringProxy();
} else {
  startFallbackExpress();
}
