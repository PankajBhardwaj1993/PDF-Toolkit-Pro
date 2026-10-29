import React from 'react';

/**
 * Robust wrapper for React.lazy that automatically retries dynamic module imports
 * if a network glitch, temporary dev-server compilation delay, or timeout occurs.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 3,
  interval = 700
): React.LazyExoticComponent<T> {
  return React.lazy(() =>
    new Promise<{ default: T }>((resolve, reject) => {
      const attempt = (remaining: number) => {
        factory()
          .then(resolve)
          .catch((error) => {
            if (remaining <= 0) {
              console.error('Dynamic module import failed after retries:', error);
              reject(error);
              return;
            }
            setTimeout(() => {
              attempt(remaining - 1);
            }, interval);
          });
      };
      attempt(retries);
    })
  );
}

export default lazyWithRetry;
