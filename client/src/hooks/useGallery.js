import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

let cache = null;

/** Published albums with photos, fetched once per page load and shared (Gallery section + header nav). */
export function loadGallery() {
  if (!cache) {
    cache = api('/api/gallery')
      .then((d) => (Array.isArray(d?.items) ? d.items : []))
      .catch(() => {
        cache = null;
        return [];
      });
  }
  return cache;
}

export function useGallery() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    let alive = true;
    loadGallery().then((list) => alive && setItems(list));
    return () => {
      alive = false;
    };
  }, []);
  return items;
}
