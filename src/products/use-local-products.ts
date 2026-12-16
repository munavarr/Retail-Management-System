import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useLayoutTransition } from '@/theme/motion';

import { listLocalProducts } from './local-products';
import type { LocalProduct } from './product-store';

export function useLocalProducts() {
  const animateLayout = useLayoutTransition();
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const requestId = useRef(0);

  const reload = useCallback(
    (animateChanges = false) => {
      if (animateChanges) animateLayout();
      const request = ++requestId.current;
      setLoading(true);
      setLoadError(false);
      void listLocalProducts()
        .then((savedProducts) => {
          if (requestId.current === request) {
            if (animateChanges) animateLayout();
            setProducts(savedProducts);
          }
        })
        .catch(() => {
          if (requestId.current === request) {
            if (animateChanges) animateLayout();
            setLoadError(true);
          }
        })
        .finally(() => {
          if (requestId.current === request) {
            if (animateChanges) animateLayout();
            setLoading(false);
          }
        });
    },
    [animateLayout],
  );

  useFocusEffect(
    useCallback(() => {
      reload();
      return () => {
        requestId.current += 1;
      };
    }, [reload]),
  );

  return { products, loading, loadError, reload };
}
