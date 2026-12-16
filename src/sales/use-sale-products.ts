import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { listLocalSaleProducts } from '@/products/local-products';

import type { SaleProduct } from './sale';

export function useSaleProducts() {
  const [products, setProducts] = useState<SaleProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const requestId = useRef(0);
  const reload = useCallback(() => {
    const request = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    void listLocalSaleProducts()
      .then((items) => {
        if (requestId.current === request) setProducts(items);
      })
      .catch(() => {
        if (requestId.current === request) setLoadError(true);
      })
      .finally(() => {
        if (requestId.current === request) setLoading(false);
      });
  }, []);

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
