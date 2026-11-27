import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

let cache = null;

/** Published projects, fetched once per page load and shared (gallery + header nav). */
export function loadProjects() {
  if (!cache) {
    cache = api('/api/projects')
      .then((d) => (Array.isArray(d?.items) ? d.items : []))
      .catch(() => {
        cache = null;
        return [];
      });
  }
  return cache;
}

export function useProjects() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    let alive = true;
    loadProjects().then((list) => alive && setItems(list));
    return () => {
      alive = false;
    };
  }, []);
  return items;
}
