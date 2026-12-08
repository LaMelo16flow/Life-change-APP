import { useEffect, useState } from 'react';

// Small router: every page has its own address under the site base, e.g.
//   /shop  /cart  /orders  /notifications  /profile           (customer)
//   /admin/overview  /admin/products  /admin/orders ...       (staff)
// Back/forward, refresh and shared links open the right page. On GitHub
// Pages a deep link is served by 404.html, a copy of index.html.

const BASE = import.meta.env.BASE_URL.replace(/\/$/, ''); // '/Life-change-APP' or ''

export interface Route {
  admin: boolean;
  page: string; // '' when none
}

export function parsePath(pathname: string = window.location.pathname): Route {
  let p = pathname;
  if (BASE && p.startsWith(BASE)) p = p.slice(BASE.length);
  const parts = p.split('/').filter(Boolean);
  if (parts[0] === 'admin') return { admin: true, page: parts[1] || '' };
  return { admin: false, page: parts[0] || '' };
}

export function routePath(route: Route): string {
  const path = route.admin ? `/admin/${route.page || 'overview'}` : `/${route.page || 'shop'}`;
  return `${BASE}${path}`;
}

const EVENT = 'lc:navigate';

/** Go to a page. `replace` rewrites the current history entry (redirects). */
export function navigate(route: Route, replace = false) {
  const url = routePath(route) + window.location.search + window.location.hash;
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (url === current) return;
  if (replace) window.history.replaceState(window.history.state, '', url);
  else window.history.pushState(null, '', url);
  window.dispatchEvent(new Event(EVENT));
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parsePath());
  useEffect(() => {
    const update = () => setRoute(parsePath());
    window.addEventListener('popstate', update);
    window.addEventListener(EVENT, update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener(EVENT, update);
    };
  }, []);
  return route;
}
