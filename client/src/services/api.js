export const fetchHealthStatus = async ({ signal } = {}) => {
  const response = await fetch('/api/health', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Health check failed with HTTP ${response.status}`);
  }

  const data = await response.json();

  if (data?.status !== 'ok') {
    throw new Error('Unexpected health check response payload');
  }

  return data;
};
